import { photo } from './avatar.js';
export { ArenaObject } from './arena/object.js';
import { arenaSocket, cleanArchives } from './arena/object.js';
import { accountAPI, currentUser, privateJSON } from './account.js';
import { nbaAPI, nbaPath } from '../backend/services/nba.service.js';

const detailed = new Set(['players', 'profile', 'roster', 'standings', 'team-stats', 'injuries', 'hierarchy']);
const imagePath = /^\/assets\/((?:[\w-]+\/)*[\w.-]+\.(?:png|jpe?g|webp|avif|gif|svg))$/i;

async function imageResponse(request, key, bucket) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
  const conditional = new Headers();
  const etag = request.headers.get('If-None-Match');
  if (etag) conditional.set('If-None-Match', etag);
  const object = request.method === 'HEAD'
    ? await bucket.head(key)
    : await bucket.get(key, { onlyIf: conditional });
  if (!object) return new Response('Image not found', { status: 404 });
  const headers = new Headers({
    ETag: object.httpEtag,
    'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
  });
  object.writeHttpMetadata(headers);
  if (key.endsWith('.svg')) headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
  if (request.method === 'GET' && !('body' in object)) return new Response(null, { status: 304, headers });
  headers.set('Content-Length', String(object.size));
  return new Response(request.method === 'HEAD' ? null : object.body, { headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const image = imagePath.exec(url.pathname);
    try {
      if (url.pathname.startsWith('/avatars/')) return await photo(request, url.pathname, env);
      // Versioned photos must always go through the current profile check.
      if (image?.[1].startsWith('avatars/')) return new Response(null, { status: 404 });
      if (image) return await imageResponse(request, image[1], env.IMAGES);
      switch (url.pathname) {
        case '/api/arena': return await arenaSocket(request, url, env);
        case '/api/auth':
        case '/api/avatar':
        case '/api/account':
        case '/api/preferences': {
          const result = await accountAPI(request, url, env);
          const profile = ['/api/avatar', '/api/account'].includes(url.pathname);
          if (profile && result.ok && request.method !== 'GET' && env.ARENA) {
            const hub = env.ARENA.get(env.ARENA.idFromName('hub'));
            ctx.waitUntil(hub.fetch('https://arena.internal/refresh?profile=1')
              .catch(() => console.error('Arena profile refresh delayed')));
          }
          return result;
        }
        case '/api/nba': {
          const type = url.searchParams.get('type');
          if (type === 'availability' && request.method === 'GET') {
            return privateJSON({ live: Boolean(env.SPORTRADAR_API_KEY), archiveSeason: '2025' });
          }
          if (request.method === 'GET' && nbaPath(url) && detailed.has(type) && !await currentUser(request, env.DB)) {
            return privateJSON({ error: 'Please sign in to access detailed analytics.' }, 401);
          }
          const { success } = await env.NBA_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') || 'local' });
          if (!success) return privateJSON({ error: 'Too many NBA requests. Try again in one minute.' }, 429, { 'Retry-After': '60' });
          return await nbaAPI(request, env, ctx);
        }
        default:
          if (url.pathname.startsWith('/api/')) return privateJSON({ error: 'Not found' }, 404);
          return await env.ASSETS.fetch(request);
      }
    } catch (error) {
      console.error(error instanceof Error ? error.message : 'Worker request failed');
      return privateJSON({ error: 'Internal server error' }, 500);
    }
  },

  async scheduled(_event, env) {
    if (env.ARENA) await cleanArchives(env);
    await env.DB.prepare(`
      DELETE FROM sessions WHERE token_hash IN (
        SELECT token_hash FROM sessions WHERE expires_at <= ? ORDER BY expires_at LIMIT 2000
      )
    `).bind(Date.now()).run();
  },
};
