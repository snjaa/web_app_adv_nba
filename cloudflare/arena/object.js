import { channel } from '../../backend/arena/transport.js';
import { catalog } from '../../backend/arena/ratings.js';
import { currentUser } from '../account.js';

const stub = (env, id) => env.ARENA.get(env.ARENA.idFromName(id || 'hub'));
export async function arenaSocket(request, url, env) {
  if (
    request.method !== 'GET' ||
    request.headers.get('Upgrade')?.toLowerCase() !== 'websocket' ||
    request.headers.get('Origin') !== url.origin
  )
    return new Response(null, { status: 403 });
  const id = url.searchParams.get('room') || '';
  if (id && !/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 400 });
  if (
    !(await env.NBA_LIMIT.limit({ key: 'arena:' + request.headers.get('CF-Connecting-IP') }))
      .success
  )
    return new Response(null, { status: 429 });
  const user = await currentUser(request, env.DB);
  if (!user) return new Response(null, { status: 401 });
  if (
    id &&
    !(await env.DB.prepare('SELECT 1 FROM arena_matches WHERE id=? AND finished IS NULL')
      .bind(id)
      .first())
  )
    return new Response(null, { status: 404 });
  return stub(env, id).fetch(request);
}
export async function cleanArchives(env) {
  const { results } = await env.DB.prepare('SELECT path FROM arena_cleanup LIMIT 100').all();
  if (!results.length) return;
  await env.IMAGES.delete(results.map((r) => r.path));
  await env.DB.batch(
    results.map((r) => env.DB.prepare('DELETE FROM arena_cleanup WHERE path=?').bind(r.path))
  );
}
export class ArenaObject {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }
  async open(id) {
    const { env, ctx } = this,
      s = ctx.storage;
    if (!this.actor) {
      const players = await catalog(env.DB, env.NBA_CACHE, env.ARENA_SEASON);
      this.actor ??= channel(
        {
          db: env.DB,
          eloK: env.ARENA_ELO_K,
          players,
          async start(key) {
            const response = await stub(env, key).fetch('https://arena.internal/start?room=' + key);
            if (!response.ok) throw Error('Room initialization failed');
          },
          notify() {
            ctx.waitUntil(stub(env, '').fetch('https://arena.internal/refresh'));
          },
          async save(r, f) {
            const { frames, ...room } = r;
            const values = { room };
            if (f) values['event:' + String(frames.length).padStart(6, '0')] = f;
            await s.put(values);
          },
          async load() {
            const room = await s.get('room');
            if (room) room.frames = Array.from((await s.list({ prefix: 'event:' })).values());
            return room;
          },
          clear: async () => {
            await s.deleteAlarm();
            await s.deleteAll();
          },
          alarm: (at) => s.setAlarm(at),
          write: (key, body) => env.IMAGES.put(key, JSON.stringify(body)),
          read: async (key) => (await env.IMAGES.get(key))?.json(),
        },
        id
      );
    }
    return this.actor;
  }
  async fetch(request) {
    const url = new URL(request.url),
      id = url.searchParams.get('room') || '';
    const actor = await this.open(id);
    if (url.pathname === '/start') {
      await actor.run((a) => a.start());
      return new Response(null);
    }
    if (url.pathname === '/refresh') {
      await actor.run((a) => a.refresh(undefined, url.searchParams.has('profile')));
      return new Response(null);
    }
    const auth = new Request('https://arena.internal/', {
      headers: { cookie: request.headers.get('Cookie') || '' },
    });
    const verify = () => currentUser(auth, this.env.DB);
    const user = await verify();
    if (!user) return new Response(null, { status: 401 });
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    const stream = actor.attach(server, user.id, async () => (await verify())?.id === user.id);
    server.addEventListener('message', (e) => stream.message(e.data));
    server.addEventListener('close', stream.end);
    server.addEventListener('error', stream.end);
    return new Response(null, { status: 101, webSocket: client });
  }
  async alarm() {
    const room = await this.ctx.storage.get('room');
    if (!room) return;
    if (
      !(await this.env.DB.prepare('SELECT 1 FROM arena_matches WHERE id=? AND finished IS NULL')
        .bind(room.id)
        .first())
    ) {
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      return;
    }
    const actor = await this.open(room.id);
    await actor.run((a) => a.tick());
  }
}
