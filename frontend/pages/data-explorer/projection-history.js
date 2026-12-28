import { indexGame } from '../live-replay/history.js';
import { keys, derived, combineLines } from './projection-stats.js';
import { request } from '../../js/services/api.js';

// Rotate both baskets to the top of a 50 ft court. Three-point status is
// official even if a recorded coordinate lies on the other side of the arc.
function zone(e) {
  if (!e.xy) return null;
  const [x, y] = e.xy,
    side = e.right ? 25 - y : y - 25,
    depth = (e.right ? 94 - x : x) - 5.25;
  const right = side > 0;
  if (e.shot.three_point_shot) {
    if (depth < Math.sqrt(23.75 ** 2 - 22 ** 2)) return right ? 6 : 5;
    return Math.abs(side) < depth * 0.35 ? 9 : right ? 8 : 7;
  }
  if (Math.hypot(side, depth) <= 4) return 0;
  if (Math.abs(side) <= 8 && depth <= 13.75) return 1;
  return Math.abs(side) <= 8 ? 4 : right ? 3 : 2;
}
export function gameLines(data) {
  if (!['closed', 'complete'].includes(data.status)) throw Error('Game not final');
  const game = indexGame(data);
  const ends = [1, 2, 3, 4].map((q) => game.events.findLast((e) => e.q === q));
  if (ends.some((e) => !e || e.left > 0 || !e.tracked)) throw Error('Missing regulation rotations');
  const snapshots = ends.map((e) => game.at(e.t));
  if (snapshots.some((s) => s.totals.some((row, i) => row.pts !== s.e.score[i])))
    throw Error('Unreconciled scoring');
  const players = {};
  for (const [id, p] of game.people) {
    const quarters = snapshots.map(({ rows }, i) => {
      const prev = snapshots[i - 1]?.rows.get(id),
        row = rows.get(id);
      const diff = (k) => row[k] - (prev?.[k] ?? 0);
      const raw = Object.fromEntries(
        keys.map((k) => [k, Number.isFinite(diff(k)) ? diff(k) : null])
      );
      return {
        ...raw,
        min: diff('min') / 60,
        two: diff('fg') - diff('three'),
        twoA: diff('fga') - diff('ta'),
        mid: 2 * (diff('fg') - diff('three')) - diff('paint'),
        zones: [],
      };
    });
    if (quarters.some((q) => q.min > 0 || q.twoA || q.ta || q.fta))
      players[id] = { home: p.k === 1, quarters };
  }
  for (const e of game.events) {
    if (e.q > 4 || e.shot?.type !== 'fieldgoal') continue;
    const q = players[e.shot.player?.id]?.quarters[e.q - 1],
      idx = zone(e);
    if (q && idx !== null) q.zones.push([idx, +!!e.shot.made]);
  }
  return players;
}
const games = new Map();
async function readGame(id, signal, beforeRead) {
  const key = '/projection-logs/v1/' + id;
  let disk;
  try {
    disk = await caches.open('iq-projection-lines-v1');
  } catch {}
  const hit =
    games.get(id) ??
    (await disk
      ?.match(key)
      .then((r) => r?.json())
      .catch(() => null));
  if (hit?.expires > Date.now()) return hit.players;
  await beforeRead();
  signal.throwIfAborted();
  const { data } = await request(
    '/api/nba?' + new URLSearchParams({ type: 'pbp', game: id }),
    undefined,
    { signal }
  );
  signal.throwIfAborted();
  if (data.id !== id) throw Error('Game mismatch');
  const entry = {
    players: gameLines(data),
    expires: Date.now() + 86400000 * (data.status === 'closed' ? 30 : 1),
  };
  if (games.size >= 100) games.delete(games.keys().next().value);
  games.set(id, entry);
  disk?.put(key, Response.json(entry)).catch(() => {});
  return entry.players;
}
const et = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export const day = (t) => Date.parse(et.format(t) + 'T00:00:00Z') / 86400000;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
// One schedule per season and one compact cache entry shared by both rosters.
// Stop after three automatic reads. Deeper history is explicitly requested.
export async function historyFor(player, data, signal, progress) {
  const { data: schedule } = await data.schedule();
  signal.throwIfAborted();
  const relevant = (schedule.games || [])
    .filter((g) => player.records.has(g.home.id) || player.records.has(g.away.id))
    .sort((a, b) => Date.parse(b.scheduled) - Date.parse(a.scheduled));
  const now = Date.now();
  const closed = relevant.filter(
    (g) => ['closed', 'complete'].includes(g.status) && Date.parse(g.scheduled) < now
  );
  const upcoming = relevant
    .filter((g) => g.status === 'scheduled' && Date.parse(g.scheduled) > now)
    .at(-1);
  const nextDay = upcoming ? day(Date.parse(upcoming.scheduled)) : null;
  const last = closed[0] && day(Date.parse(closed[0].scheduled));
  const rest =
    player.records.size === 1 && nextDay && last && nextDay - last <= 10
      ? Math.max(0, nextDay - last - 1)
      : null;
  let i = 0,
    log = [],
    missing = 0,
    lastRead = data.archive ? 0 : Date.now();
  // Pace only cache misses. Loading a previously visited roster stays local.
  async function beforeRead() {
    if (lastRead) await pause(Math.max(0, 1100 - (Date.now() - lastRead)));
    lastRead = Date.now();
  }
  async function more(n = 5) {
    if (signal.aborted) return;
    const end = Math.min(i + n, closed.length);
    const report = (busy = false, error = false) =>
      progress({
        log: [...log],
        rest,
        remaining: closed.length - i,
        busy,
        error,
        more,
        missing,
        nextDay,
        coverageStart: !missing && i ? day(Date.parse(closed[i - 1].scheduled)) : null,
      });
    report(true);
    while (i < end) {
      const g = closed[i];
      try {
        signal.throwIfAborted();
        const lines = await readGame(g.id, signal, beforeRead),
          p = lines[player.id];
        signal.throwIfAborted();
        if (p) {
          const quarters = p.quarters.map(derived);
          log.unshift({
            day: day(Date.parse(g.scheduled)),
            date: et.format(Date.parse(g.scheduled)),
            home: p.home,
            opp: p.home ? g.away : g.home,
            quarters,
            ...combineLines(quarters),
          });
        }
        i++;
        // Rebuild the walk-forward test only once for a long cached batch.
        if (i < end && i < 3) report(true);
      } catch (e) {
        if (signal.aborted) return;
        if (/Missing regulation|Unreconciled|No recorded plays/.test(e.message)) {
          missing++;
          i++;
          continue;
        }
        report(false, true);
        return;
      }
    }
    report();
  }
  let batch = 3;
  while (batch < closed.length && games.get(closed[batch].id)?.expires > Date.now()) batch++;
  await more(batch);
}
