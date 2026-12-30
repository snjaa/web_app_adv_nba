import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { WebSocketServer } from 'ws';
import { currentUser } from '../services/session.service.js';
import { arenaUsers } from '../services/users.service.js';
import { dataDir, projectRoot } from '../config/index.js';
import { catalog } from './ratings.js';
import { channel } from './transport.js';

const sql = (name) => readFileSync(join(projectRoot, 'migrations', name + '.sql'), 'utf8');
export function adapter(db) {
  return {
    prepare(query) {
      const stmt = db.prepare(query);
      let args = [];
      return {
        bind(...params) {
          args =
            /\?\d/.test(query) && params.length
              ? [Object.fromEntries(params.map((x, i) => [i + 1, x]))]
              : params;
          return this;
        },
        all: () => ({ results: stmt.all(...args) }),
        first: () => stmt.get(...args),
        run: () => ({ meta: stmt.run(...args) }),
      };
    },
    batch(entries) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = entries.map((e) => e.run());
        db.exec('COMMIT');
        return result;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
}
export async function localCatalog(season = 2025) {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(sql('0001_cloudflare_schema'));
    db.exec(sql('0002_nba_snapshot'));
    const dir = join(projectRoot, 'migrations');
    for (const file of readdirSync(dir)
      .filter((name) => /^\d{4}_nba_snapshot_\d{4}\.sql$/.test(name))
      .sort())
      db.exec(readFileSync(join(dir, file), 'utf8'));
    return await catalog(adapter(db), null, season);
  } finally {
    db.close();
  }
}
export function setup(db) {
  db.exec(
    'PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username_key TEXT,favorite_team TEXT);'
  );
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='arena_profiles'").get())
    db.exec('BEGIN;' + sql('0005_arena') + 'COMMIT;');
  if (!db.prepare("SELECT 1 FROM pragma_table_info('users') WHERE name='display_name'").get())
    db.exec('ALTER TABLE users ADD COLUMN display_name TEXT');
  if (!db.prepare("SELECT 1 FROM pragma_table_info('arena_links') WHERE name='requested_at'").get())
    db.exec('BEGIN;' + sql('0006_arena_friends') + 'COMMIT;');
  if (!db.prepare("SELECT 1 FROM pragma_table_info('users') WHERE name='avatar_frame'").get())
    db.exec('BEGIN;' + sql('0007_profile_photos') + 'COMMIT;');
  db.exec(`CREATE TABLE IF NOT EXISTS streams(id TEXT PRIMARY KEY REFERENCES arena_matches(id) ON DELETE CASCADE, body TEXT);
 CREATE TABLE IF NOT EXISTS archives(path TEXT PRIMARY KEY, body TEXT);`);
}
let sync;
export const syncArenaUsers = () => sync?.();
export function attachArena(server, config) {
  const db = new DatabaseSync(join(dataDir, 'arena.sqlite'));
  setup(db);
  const updateUsers = () => {
    const users = arenaUsers();
    const update = db.prepare(
      'INSERT INTO users(id,username_key,favorite_team,display_name) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET username_key=excluded.username_key,favorite_team=excluded.favorite_team,display_name=excluded.display_name'
    );
    for (const { id, username, favorite, displayName } of users)
      update.run(id, username, favorite, displayName);
    const put = db.prepare(
      'INSERT INTO arena_profiles(id,avatar_path,entered_arena) VALUES(?,?,0) ON CONFLICT(id) DO UPDATE SET avatar_path=excluded.avatar_path WHERE avatar_path IS NOT excluded.avatar_path'
    );
    for (const u of users) {
      if (u.avatar) put.run(u.id, u.avatar);
      else
        db.prepare(
          'UPDATE arena_profiles SET avatar_path=NULL WHERE id=? AND avatar_path IS NOT NULL'
        ).run(u.id);
    }
    for (const { id } of db.prepare('SELECT id FROM users').all())
      if (!users.some((u) => u.id === id)) db.prepare('DELETE FROM users WHERE id=?').run(id);
    db.exec(
      'DELETE FROM archives WHERE path IN (SELECT path FROM arena_cleanup);DELETE FROM arena_cleanup;'
    );
  };
  updateUsers();
  sync = () => {
    updateUsers();
    actors
      .get('')
      ?.run((h) => h.refresh(undefined, true))
      .catch(() => console.error('Arena profile refresh delayed'));
  };
  let pool;
  const actors = new Map(),
    ipCounts = new Map();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  function get(id) {
    if (!actors.has(id)) {
      let timer;
      const io = {
        db: adapter(db),
        eloK: process.env.ARENA_ELO_K,
        players: pool,
        start: (key) => get(key).run((a) => a.start()),
        notify: () =>
          get('')
            .run((h) => h.refresh())
            .catch((e) => console.error(e.message)),
        save: (r) =>
          db.prepare('INSERT OR REPLACE INTO streams VALUES(?,?)').run(id, JSON.stringify(r)),
        load: () =>
          JSON.parse(db.prepare('SELECT body FROM streams WHERE id=?').get(id)?.body || 'null'),
        read: (key) =>
          JSON.parse(db.prepare('SELECT body FROM archives WHERE path=?').get(key)?.body || 'null'),
        write: (key, value) =>
          db.prepare('INSERT OR REPLACE INTO archives VALUES(?,?)').run(key, JSON.stringify(value)),
        clear() {
          clearTimeout(timer);
          actors.delete(id);
          db.prepare('DELETE FROM streams WHERE id=?').run(id);
        },
        alarm(at) {
          clearTimeout(timer);
          timer = setTimeout(
            () =>
              actor
                .run((a) => a.tick())
                .catch((e) => {
                  console.error(e.message);
                  io.alarm(Date.now() + 2000);
                }),
            Math.max(1, at - Date.now())
          );
          timer.unref();
        },
      };
      const actor = channel(io, id);
      actors.set(id, actor);
    }
    return actors.get(id);
  }
  let loading;
  async function initialize() {
    pool = await localCatalog(process.env.ARENA_SEASON);
    for (const { id } of db.prepare('SELECT id FROM arena_matches WHERE finished IS NULL').all())
      await get(id).run((a) => a.start());
  }
  if (db.prepare('SELECT 1 FROM arena_seats').get()) loading = initialize();
  server.on('upgrade', async (req, socket, head) => {
    try {
      const url = new URL(req.url, config.origin),
        origin = req.headers.origin;
      if (
        url.pathname !== '/api/arena' ||
        !config.allowedOrigins.includes(origin) ||
        new URL(origin).host !== req.headers.host
      )
        return socket.destroy();
      const addr = socket.remoteAddress;
      if (!ipCounts.has(addr)) {
        ipCounts.set(addr, 0);
        setTimeout(() => ipCounts.delete(addr), 60000).unref();
      }
      ipCounts.set(addr, ipCounts.get(addr) + 1);
      if (ipCounts.get(addr) > 60) return socket.destroy();
      const user = await currentUser(req);
      if (!user) return socket.destroy();
      const id = url.searchParams.get('room') || '';
      await (loading ??= initialize());
      updateUsers();
      if (id && !db.prepare('SELECT 1 FROM arena_matches WHERE id=? AND finished IS NULL').get(id))
        return socket.destroy();
      wss.handleUpgrade(req, socket, head, (ws) => {
        const link = get(id).attach(
          ws,
          user.id,
          async () => (await currentUser(req))?.id === user.id
        );
        ws.on('message', (raw, binary) => link.message(binary ? null : raw.toString()));
        ws.on('close', link.end);
        ws.on('error', () => ws.terminate());
      });
    } catch (e) {
      console.error(e.message);
      socket.destroy();
    }
  });
}
