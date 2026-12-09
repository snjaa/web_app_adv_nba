// NBA provider proxy: request validation, Sportradar fetch, and in-memory cache.
const memory = new Map();
let memoryBytes = 0;
export function nbaPath(url) {
  const kind = url.searchParams.get('type'),
    id = url.searchParams.get('game'),
    date = url.searchParams.get('date');
  if (kind === 'schedule' && /^\d{4}-\d{2}-\d{2}$/.test(date || '')) {
    const d = new Date(date + 'T00:00:00Z');
    if (!isNaN(d) && d.toISOString().slice(0, 10) === date)
      return `games/${date.replaceAll('-', '/')}/schedule.json`;
  }
  if (
    ['pbp', 'summary'].includes(kind) &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id || '')
  )
    return `games/${id}/${kind}.json`;
  const uuid = (v) =>
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v || '');
  const team = url.searchParams.get('team'),
    player = url.searchParams.get('player'),
    season = url.searchParams.get('season'),
    stage = url.searchParams.get('stage') || 'REG';
  if (['teams', 'injuries', 'seasons', 'hierarchy'].includes(kind)) return `league/${kind}.json`;
  if (kind === 'roster' && uuid(team)) return `teams/${team}/profile.json`;
  if (kind === 'profile' && uuid(player)) return `players/${player}/profile.json`;
  if (!/^\d{4}$/.test(season || '') || +season < 1990 || +season > new Date().getUTCFullYear() + 1)
    return null;
  if (kind === 'season-schedule' && ['REG', 'PRE', 'PST', 'PIT', 'IST'].includes(stage))
    return `games/${season}/${stage}/schedule.json`;
  if (!['REG', 'PRE', 'PST'].includes(stage)) return null;
  if (['standings', 'leaders'].includes(kind)) return `seasons/${season}/${stage}/${kind}.json`;
  if (kind === 'team-stats' && uuid(team))
    return `seasons/${season}/${stage}/teams/${team}/statistics.json`;
  return null;
}
export async function nbaAPI(request, env) {
  if (request.method !== 'GET')
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  const path = nbaPath(new URL(request.url));
  if (!path) return Response.json({ error: 'Invalid NBA request' }, { status: 400 });
  if (!env.SPORTRADAR_API_KEY)
    return Response.json({ error: 'NBA API access has not been configured.' }, { status: 503 });
  const hit = memory.get(path);
  if (hit && hit.until > Date.now())
    return Response.json(hit.body, { headers: { 'Cache-Control': 'private, max-age=10' } });
  try {
    const res = await fetch('https://api.sportradar.com/nba/trial/v8/en/' + path, {
      headers: { 'x-api-key': env.SPORTRADAR_API_KEY, accept: 'application/json' },
      signal: AbortSignal.timeout(18000),
    });
    if (!res.ok) {
      const status = res.status === 429 ? 429 : res.status === 404 ? 404 : 502;
      return Response.json(
        {
          error:
            res.status === 429
              ? 'NBA request limit reached. Wait a minute and retry.'
              : [401, 403].includes(res.status)
                ? 'The key does not currently authorize this NBA feed.'
                : res.status === 404
                  ? 'No NBA data is available for this selection.'
                  : 'NBA feed is temporarily unavailable.',
        },
        { status }
      );
    }
    const data = await res.json(),
      body = { data, fetchedAt: new Date().toISOString(), source: 'Sportradar NBA v8' };
    const done = ['closed', 'complete'].includes(data.status);
    const bytes = JSON.stringify(body).length * 2;
    if (bytes > 24000000)
      return Response.json(body, { headers: { 'Cache-Control': 'private, max-age=10' } });
    while (memory.size && (memory.size >= 70 || memoryBytes + bytes > 24000000)) {
      const first = memory.keys().next().value;
      memoryBytes -= memory.get(first).bytes || 0;
      memory.delete(first);
    }
    if (memory.has(path)) memoryBytes -= memory.get(path).bytes || 0;
    memoryBytes += bytes;
    memory.set(path, {
      body,
      bytes,
      until:
        Date.now() +
        (done
          ? 3600000
          : path.includes('schedule')
            ? 60000
            : path.startsWith('games/')
              ? 20000
              : 3600000),
    });
    return Response.json(body, { headers: { 'Cache-Control': 'private, max-age=10' } });
  } catch {
    return Response.json({ error: 'Unable to reach the NBA feed. Please retry.' }, { status: 502 });
  }
}
