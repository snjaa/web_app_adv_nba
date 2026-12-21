// NBA provider proxy: request validation, Sportradar fetch, and in-memory cache.
import { playerPage } from './player-pages.js';
import { recentPerformances } from './recent-performances.js';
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
  if (
    /^\d{4}$/.test(season || '') &&
    +season >= 1990 &&
    +season <= new Date().getUTCFullYear() + 1 &&
    ['REG', 'PRE', 'PST'].includes(stage)
  ) {
    // Distinct local request keys keep Node's request coalescing page- and filter-specific.
    if (kind === 'players') return 'players:' + url.search;
    if (kind === 'season-schedule') return `games/${season}/${stage}/schedule.json`;
    if (['standings', 'leaders'].includes(kind)) return `seasons/${season}/${stage}/${kind}.json`;
    if (kind === 'team-stats' && uuid(team))
      return `seasons/${season}/${stage}/teams/${team}/statistics.json`;
  }
  return null;
}
function seasonTTL(path) {
  if (path === 'league/hierarchy.json' || path === 'league/teams.json') return 7 * 86400;
  if (path.endsWith('/statistics.json')) return 48 * 3600;
  if (path.endsWith('/profile.json')) return 24 * 3600;
  if (path.endsWith('/leaders.json') || path.endsWith('/standings.json')) return 6 * 3600;
  return 3600;
}
const archiveVersion = '2025-v1';
const feedHeaders = { 'Cache-Control': 'private, max-age=10' };

function nbaResponse(body, cache) {
  return Response.json(body, { headers: { ...feedHeaders, 'X-NBA-Cache': cache } });
}

// Live polling uses memory for short-lived feeds. KV is for shared results that
// can remain fresh for longer, so each active game does not consume KV writes.
function memoryResponse(path, body, ttl) {
  const bytes = JSON.stringify(body).length * 2;
  if (bytes > 24_000_000) return;
  if (memory.has(path)) memoryBytes -= memory.get(path).bytes;
  memory.delete(path);
  while (memory.size && (memory.size >= 70 || memoryBytes + bytes > 24_000_000)) {
    const first = memory.keys().next().value;
    memoryBytes -= memory.get(first).bytes;
    memory.delete(first);
  }
  memoryBytes += bytes;
  memory.set(path, { body, bytes, until: Date.now() + ttl });
}

async function kvGet(env, key, type) {
  if (!env.NBA_CACHE) return null;
  try {
    return await env.NBA_CACHE.get(key, { type });
  } catch (error) {
    console.warn('NBA KV read failed:', error.message);
    return null;
  }
}

function kvPut(env, ctx, key, value, expirationTtl) {
  if (env.NBA_CACHE && ctx) {
    ctx.waitUntil(
      env.NBA_CACHE.put(key, value, { expirationTtl }).catch((error) =>
        console.warn('NBA KV write failed:', error.message)
      )
    );
  }
}

async function archiveResponse(path, env, ctx) {
  if (!env.DB) return null;
  // Imported D1 snapshots use the original seasons/ key for season schedules.
  if (/^games\/\d{4}\/[A-Z]{3}\/schedule\.json$/.test(path))
    path = path.replace('games/', 'seasons/');
  const cacheKey = `archive:${archiveVersion}:${path}`;
  let packed = await kvGet(env, cacheKey, 'arrayBuffer');
  let source = 'KV';
  if (packed === null) {
    const rows = await env.DB.prepare(
      'SELECT body FROM nba_archive WHERE path = ? ORDER BY chunk_number'
    )
      .bind(path)
      .raw();
    if (rows.length === 0) return null;

    const parts = rows.map(([chunk]) => new Uint8Array(chunk));
    const bytes = new Uint8Array(parts.reduce((size, part) => size + part.byteLength, 0));
    let offset = 0;
    for (const part of parts) {
      bytes.set(part, offset);
      offset += part.byteLength;
    }
    packed = bytes.buffer;
    kvPut(env, ctx, cacheKey, packed, 86_400);
    source = 'D1';
  }

  const metadata = `,"fetchedAt":null,"source":"Project NBA archive"}`;
  // Compose the existing {data,fetchedAt,source} envelope without parsing
  // and re-serializing large archived play-by-play payloads in the Worker.
  const data = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const reader = data.getReader();
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('{"data":'));
    },
    async pull(controller) {
      const { value, done } = await reader.read();
      if (!done) {
        controller.enqueue(value);
        return;
      }
      controller.enqueue(encoder.encode(metadata));
      controller.close();
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
  return new Response(body, {
    headers: {
      ...feedHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'X-NBA-Cache': source,
      'X-NBA-Source': 'archive',
    },
  });
}

function unavailable(message, status) {
  return Response.json({ error: message }, { status });
}

// Scoreboard dates follow the NBA's Eastern time zone, including evening games
// whose UTC tip-off falls on the next day.
async function upcomingSchedule() {
  const now = Date.now();
  const cached = memory.get('upcoming');
  if (cached?.until > now) return nbaResponse(cached.body, 'memory');
  const day = 86_400_000;
  const end = now + 3 * day;
  const eastern = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const calendarDay = (time) => Date.parse(eastern.format(time) + 'T00:00:00Z');
  const dates = [];
  for (let date = calendarDay(now); date <= calendarDay(end); date += day) {
    dates.push(new Date(date).toISOString().slice(0, 10).replaceAll('-', ''));
  }
  const results = await Promise.allSettled(
    dates.map(async (date) => {
      const response = await fetch(
        'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=' + date,
        {
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!response.ok) throw Error('Schedule unavailable');
      const { events } = await response.json();
      if (!Array.isArray(events)) throw Error('Invalid schedule');
      return events;
    })
  );
  const partial = results.some((r) => r.status === 'rejected');
  if (results.every((r) => r.status === 'rejected'))
    return unavailable('The current NBA schedule is temporarily unavailable.', 502);
  const games = new Map();
  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    for (const event of result.value) {
      const tip = Date.parse(event.date);
      if (!(tip >= now && tip < end) || event.status?.type?.name !== 'STATUS_SCHEDULED') continue;
      const teams = event.competitions?.[0]?.competitors || [];
      const side = (role) => {
        const t = teams.find((c) => c.homeAway === role)?.team;
        return t && { name: t.displayName, alias: t.abbreviation };
      };
      const home = side('home'),
        away = side('away');
      if (home && away)
        games.set(event.id, { scheduled: event.date, home, away, status: 'Scheduled' });
    }
  }
  const body = {
    data: { games: [...games.values()], partial },
    source: 'ESPN',
    fetchedAt: new Date(now).toISOString(),
  };
  memoryResponse('upcoming', body, partial ? 30_000 : 300_000);
  return nbaResponse(body, 'provider');
}

let recentTask;
async function recentResponse(env, ctx) {
  const key = 'espn:recent-performances:v1';
  const hit = memory.get(key);
  if (hit?.until > Date.now()) return nbaResponse(hit.body, 'memory');
  const cached = await kvGet(env, key, 'json');
  if (cached) return nbaResponse(cached, 'KV');
  try {
    recentTask ??= recentPerformances()
      .then((data) => {
        const body = { data, source: 'ESPN', fetchedAt: new Date().toISOString() };
        const ttl = data.games.length && data.games.every((g) => g.player) ? 600 : 60;
        memoryResponse(key, body, ttl * 1000);
        kvPut(env, ctx, key, JSON.stringify(body), ttl);
        return body;
      })
      .finally(() => {
        recentTask = null;
      });
    return nbaResponse(await recentTask, 'provider');
  } catch {
    return unavailable('Recent game results are temporarily unavailable.', 502);
  }
}

export async function nbaAPI(request, env, ctx) {
  if (request.method !== 'GET') return unavailable('Method not allowed', 405);
  const url = new URL(request.url);
  if (url.searchParams.get('type') === 'upcoming') return upcomingSchedule();
  if (url.searchParams.get('type') === 'recent-performances') return recentResponse(env, ctx);
  const path = nbaPath(url);
  if (!path) return unavailable('Invalid NBA request', 400);
  if (path.startsWith('players:')) {
    const prefix = env.SPORTRADAR_API_KEY ? 'player-block:v1:' : 'player-block:archive-v1:';
    return playerPage(url, (feed, onMiss) => readNBAFeed(feed, env, ctx, onMiss), {
      peek(key) {
        const hit = memory.get(prefix + key);
        return hit?.until > Date.now() ? hit.body : null;
      },
      remember(key, rows) {
        memoryResponse(prefix + key, rows, 300000);
      },
      async get(key) {
        const hit = memory.get(prefix + key);
        if (hit?.until > Date.now()) return hit.body;
        const value = await kvGet(env, prefix + key, 'json');
        const block = typeof value === 'string' ? JSON.parse(value) : value;
        if (block) memoryResponse(prefix + key, block, 300000);
        return block;
      },
      put(key, block) {
        memoryResponse(prefix + key, block, 3600000);
        kvPut(env, ctx, prefix + key, JSON.stringify(block), 3600);
      },
    });
  }
  return readNBAFeed(path, env, ctx);
}

let nextPlayerRead = 0;
async function readNBAFeed(path, env, ctx, onPlayerMiss) {
  if (!env.SPORTRADAR_API_KEY) {
    return (
      (await archiveResponse(path, env, ctx)) ||
      unavailable(
        env.DB
          ? 'This selection is outside the project archive. Live NBA API access has not been configured.'
          : 'NBA API access has not been configured.',
        503
      )
    );
  }

  const hit = memory.get(path);
  if (hit && hit.until > Date.now()) return nbaResponse(hit.body, 'memory');
  const key = `provider:v1:${path}`;
  const cached = await kvGet(env, key, 'json');
  if (cached?.missing) {
    return (
      (await archiveResponse(path, env, ctx)) ||
      unavailable('No NBA data is available for this selection.', 404)
    );
  }
  if (cached !== null) return nbaResponse(cached, 'KV');

  let failure;
  try {
    if (onPlayerMiss) {
      // Match this project's provider pacing across successive page clicks.
      // Cached reads do not wait or count toward the cold request budget.
      onPlayerMiss();
      const now = Date.now();
      const wait = Math.max(0, nextPlayerRead - now);
      if (wait > 6000) return unavailable('Player data is busy. Please retry.', 429);
      nextPlayerRead = now + wait + 1050;
      if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    }
    const response = await fetch('https://api.sportradar.com/nba/trial/v8/en/' + path, {
      headers: { 'x-api-key': env.SPORTRADAR_API_KEY, accept: 'application/json' },
      signal: AbortSignal.timeout(18_000),
    });
    if (response.ok) {
      const data = await response.json();
      const body = { data, fetchedAt: new Date().toISOString(), source: 'Sportradar NBA v8' };
      const completed = ['closed', 'complete'].includes(data.status);
      const isIDGame = /^games\/[^/]+\/(pbp|summary)\.json$/.test(path);
      const isGameDate = /^games\/\d{4}\/\d{2}\/\d{2}\/schedule\.json$/.test(path);
      const ttl = isIDGame ? (completed ? 86_400 : 20) : isGameDate ? 60 : seasonTTL(path);
      if (ttl >= 3_600 && env.NBA_CACHE && ctx) {
        const value = JSON.stringify(body);
        if (new TextEncoder().encode(value).byteLength <= 24_000_000)
          kvPut(env, ctx, key, value, ttl);
      }
      memoryResponse(path, body, Math.min(ttl, 3_600) * 1000);
      return nbaResponse(body, 'provider');
    }
    if (response.status === 429)
      failure = unavailable('NBA request limit reached. Wait a minute and retry.', 429);
    else if (response.status === 404) {
      kvPut(env, ctx, key, JSON.stringify({ missing: true }), 300);
      failure = unavailable('No NBA data is available for this selection.', 404);
    } else if ([401, 403].includes(response.status))
      failure = unavailable('The key does not currently authorize this NBA feed.', 502);
    else failure = unavailable('NBA feed is temporarily unavailable.', 502);
  } catch {
    failure = unavailable('Unable to reach the NBA feed. Please retry.', 502);
  }

  return (await archiveResponse(path, env, ctx)) || failure;
}
