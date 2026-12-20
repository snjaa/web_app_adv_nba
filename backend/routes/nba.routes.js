import { tooManyNBARequests } from '../middleware/rate-limit.js';
import { json } from '../utils/http.js';
import { nbaAPI, nbaPath } from '../services/nba.service.js';

import { localNBACache } from '../services/local-nba-cache.js';

// Identical concurrent reads on this Node process share one upstream request.
const pending = new Map();
async function readFeed(req, url, path) {
  if (path && pending.has(path)) return (await pending.get(path)).clone();
  const task = nbaAPI(
    new Request(url, { method: req.method }),
    {
      SPORTRADAR_API_KEY: process.env.SPORTRADAR_API_KEY,
      NBA_CACHE: localNBACache,
    },
    { waitUntil() {} }
  );
  if (!path) return task;
  pending.set(path, task);
  try {
    return (await task).clone();
  } finally {
    pending.delete(path);
  }
}

// GET /api/nba?type=...  (validated, cached proxy to the NBA provider)
export async function nbaRoutes({ url, req, res, user }) {
  if (url.pathname !== '/api/nba') return false;
  // Home/replay share aggregate feeds; detailed profile and roster require login.
  if (
    req.method === 'GET' &&
    nbaPath(url) &&
    !user &&
    ['players', 'profile', 'roster', 'standings', 'team-stats', 'injuries', 'hierarchy'].includes(
      url.searchParams.get('type')
    )
  ) {
    json(res, { error: 'Please sign in to access detailed analytics.' }, 401);
    return true;
  }
  if (tooManyNBARequests(req.socket.remoteAddress)) {
    res.setHeader('Retry-After', '60');
    json(res, { error: 'Too many NBA requests. Try again in one minute.' }, 429);
    return true;
  }
  if (req.method === 'GET' && url.searchParams.get('type') === 'availability') {
    json(res, { live: Boolean(process.env.SPORTRADAR_API_KEY) });
    return true;
  }
  const r = await readFeed(req, url, req.method === 'GET' ? nbaPath(url) : null);
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(await r.text());
  return true;
}
