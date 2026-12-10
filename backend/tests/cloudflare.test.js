import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import worker from '../../cloudflare/worker.js';

test('Cloudflare API contracts, SQLite migrations, R2 image and shared KV cache', async t => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  for (const name of ['0001_cloudflare_schema', '0002_nba_snapshot']) {
    sqlite.exec(await readFile(new URL(`../../migrations/${name}.sql`, import.meta.url), 'utf8'));
  }
  const db = {
    archiveReads: 0,
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      return {
        bind: (...values) => ({
          run: () => ({ meta: { changes: stmt.run(...values).changes } }),
          first: () => stmt.get(...values) ?? null,
          raw: () => {
            if (sql.includes('FROM nba_archive')) db.archiveReads++;
            return stmt.all(...values).map(Object.values);
          },
        }),
      };
    },
    batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(stmt => stmt.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const photo = await readFile(new URL('../../frontend/assets/anthony-edwards.png', import.meta.url));
  const imageMetadata = {
    httpEtag: '"hero-test-etag"', size: photo.byteLength,
    writeHttpMetadata: headers => headers.set('Content-Type', 'image/png'),
  };
  const cache = new Map();
  const allow = { limit: async () => ({ success: true }) };
  const env = {
    DB: db,
    NBA_CACHE: { get: key => cache.get(key) ?? null, put: async (key, value) => cache.set(key, value) },
    IMAGES: {
      get: (key, { onlyIf }) => key === 'anthony-edwards.png'
        ? (onlyIf.get('if-none-match') === imageMetadata.httpEtag ? imageMetadata : { ...imageMetadata, body: photo })
        : null,
      head: key => key === 'anthony-edwards.png' ? imageMetadata : null,
    },
    ASSETS: { fetch: () => new Response('asset') },
    AUTH_LIMIT: allow,
    NBA_LIMIT: allow,
  };
  const origin = 'https://court.example';
  const get = (path, options) => worker.fetch(new Request(origin + path, options), env, { waitUntil() {} });
  const post = (path, data, cookie) => get(path, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
    body: JSON.stringify(data),
  });

  assert.equal((await get('/api/nba?type=availability').then(r => r.json())).archiveSeason, '2025');
  assert.equal((await get('/api/nba?type=hierarchy')).status, 401);
  const leaders = '/api/nba?type=leaders&season=2025&stage=REG';
  const cold = await get(leaders);
  assert.equal(cold.headers.get('X-NBA-Cache'), 'D1');
  const data = await cold.json();
  assert.ok(data.data.categories.length > 0);
  const warm = await get(leaders);
  assert.equal(warm.headers.get('X-NBA-Cache'), 'KV');
  assert.deepEqual(await warm.json(), data);
  assert.equal(db.archiveReads, 1);
  const replayDay = await get('/api/nba?type=schedule&date=2025-10-21').then(r => r.json());
  const replay = await get(`/api/nba?type=pbp&game=${replayDay.data.games[0].id}`).then(r => r.json());
  assert.equal(replay.data.home.alias, 'OKC');
  assert.equal(replay.data.away.alias, 'HOU');
  assert.ok(replay.data.periods.length >= 4);

  const image = await get('/assets/anthony-edwards.png');
  assert.equal(image.headers.get('Content-Type'), 'image/png');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), photo);
  assert.equal((await get('/assets/anthony-edwards.png', { method: 'HEAD' })).headers.get('Content-Length'), String(photo.byteLength));
  assert.equal((await get('/assets/anthony-edwards.png', { headers: { 'If-None-Match': imageMetadata.httpEtag } })).status, 304);

  const credentials = { email: 'worker@example.test', password: 'local-test-only-123456' };
  const registration = await post('/api/auth', { action: 'signup', ...credentials });
  assert.equal(registration.status, 200);
  assert.match(registration.headers.get('Set-Cookie'), /HttpOnly; SameSite=Strict; Path=\/; Max-Age=86400; Secure/);
  const session = registration.headers.get('Set-Cookie').split(';')[0];
  const asUser = { headers: { Cookie: session } };
  assert.equal((await post('/api/auth', { action: 'signup', ...credentials })).status, 409);
  assert.equal((await get('/api/account', asUser).then(r => r.json())).user.email, credentials.email);

  const standings = await get('/api/nba?type=standings&season=2025&stage=REG', asUser).then(r => r.json());
  const teams = standings.data.conferences.flatMap(c => c.divisions.flatMap(d => d.teams));
  assert.equal(teams.length, 30);
  const teamStats = await get(`/api/nba?type=team-stats&team=${teams[0].id}&season=2025&stage=REG`, asUser).then(r => r.json());
  assert.ok(teamStats.data.players.length > 0);
  const preferences = { players: [], teams: [], theme: 'team', themeTeam: 'OKC' };
  assert.equal((await post('/api/preferences', preferences, session)).status, 200);
  assert.deepEqual(await get('/api/preferences', asUser).then(r => r.json()), preferences);
  const before = sqlite.prepare('SELECT total_changes() AS n').get().n;
  assert.equal((await post('/api/preferences', preferences, session)).status, 200);
  assert.equal(sqlite.prepare('SELECT total_changes() AS n').get().n, before);
  assert.equal((await post('/api/account', { displayName: 'Courtside Tester', favoriteTeam: 'OKC', proInterest: true }, session)).status, 200);
  assert.equal((await get('/api/account', asUser).then(r => r.json())).profile.displayName, 'Courtside Tester');
  assert.equal((await post('/api/auth', { action: 'logout' }, session)).status, 200);
  assert.equal((await get('/api/preferences', asUser)).status, 401);
  assert.equal((await post('/api/auth', { action: 'login', ...credentials })).status, 200);
});
