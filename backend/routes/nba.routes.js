import { tooManyNBARequests } from '../middleware/rate-limit.js';
import { json } from '../utils/http.js';
import { nbaAPI, nbaPath } from '../services/nba.service.js';

// GET /api/nba?type=...  (validated, cached proxy to the NBA provider)
export async function nbaRoutes({ url, req, res, user }) {
  if (url.pathname !== '/api/nba') return false;
  // Home/replay share aggregate feeds; detailed profile and roster require login.
  if (
    req.method === 'GET' &&
    nbaPath(url) &&
    !user &&
    ['profile', 'roster', 'standings', 'team-stats', 'injuries', 'hierarchy'].includes(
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
  const r = await nbaAPI(new Request(url, { method: req.method }), process.env);
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(await r.text());
  return true;
}
