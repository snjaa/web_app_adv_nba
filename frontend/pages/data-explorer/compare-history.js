import { indexGame, duration } from '../live-replay/history.js';
import { cache as replayCache } from '../live-replay/game-feed.js';
import { request } from '../../js/services/api.js';
import { playerValues, teamValues } from './comparison-model.js';

const names = {
  pts: 'points',
  reb: 'rebounds',
  oreb: 'offensive_rebounds',
  dreb: 'defensive_rebounds',
  ast: 'assists',
  stl: 'steals',
  blk: 'blocks',
  to: 'turnovers',
  pf: 'personal_fouls',
  fg: 'field_goals_made',
  fga: 'field_goals_att',
  three: 'three_points_made',
  ta: 'three_points_att',
  ft: 'free_throws_made',
  fta: 'free_throws_att',
  paint: 'points_in_paint',
  fast: 'fast_break_pts',
  second: 'second_chance_pts',
  min: 'minutes',
  pm: 'plus_minus',
};
const final = (g) => ['closed', 'complete'].includes(g.status);
const points = (g, key) => g[key + '_points'] ?? g[key]?.points;
export function zone(e) {
  if (e.xy?.length !== 2 || !e.xy.every(Number.isFinite)) return null;
  const [x, y] = e.xy;
  if (x < 0 || x > 94 || y < 0 || y > 50) return null;
  const side = e.right ? 25 - y : y - 25,
    depth = (e.right ? 94 - x : x) - 5.25;
  if (e.shot.three_point_shot) {
    if (depth < Math.sqrt(23.75 ** 2 - 22 ** 2)) return side > 0 ? 7 : 6;
    return Math.abs(side) < depth * 0.35 ? 10 : side > 0 ? 9 : 8;
  }
  const radius = Math.hypot(side, depth);
  if (radius <= 2) return 0;
  if (radius <= 4) return 1;
  if (Math.abs(side) <= 8 && depth <= 13.75) return 2;
  return Math.abs(side) <= 8 ? 5 : side > 0 ? 4 : 3;
}

// Work from cumulative replay snapshots, including the actual substitutions and elapsed clock.
export function extract(data) {
  if (!final(data)) throw Error('Not a final game');
  const game = indexGame(data),
    n = game.events.at(-1)?.q;
  if (!(n >= 4)) throw Error('Incomplete game');
  const ids = [data.away.id, data.home.id],
    scores = [data.away.points, data.home.points];
  const entries = Object.create(null);
  const tracked = game.events.at(-1).tracked;
  ids.forEach((id, k) => (entries[id] = { k, team: true, periods: [] }));
  let prev;
  for (let q = 1; q <= n; q++) {
    const end = game.events.findLast((e) => e.q === q);
    if (!end || end.left !== 0) throw Error('Missing period');
    const snap = game.at(end.t);
    if (
      snap.totals.some(
        (r, i) =>
          r.pts !== end.score[i] || (q === n && Number.isFinite(scores[i]) && r.pts !== scores[i])
      )
    )
      throw Error('Partial scoring');
    function delta(row, before) {
      const line = { shots: [] };
      for (const [k, name] of Object.entries(names)) line[name] = row[k] - (before?.[k] ?? 0);
      line.minutes /= 60;
      line.two_points_att = line.field_goals_att - line.three_points_att;
      line.two_points_made = line.field_goals_made - line.three_points_made;
      return line;
    }
    ids.forEach((id, k) => {
      const l = delta(snap.totals[k], prev?.totals[k]);
      l.minutes = (duration(q) / 60) * 5;
      delete l.plus_minus;
      entries[id].periods.push(l);
    });
    if (tracked && end.tracked)
      for (const [id, p] of game.people) {
        const l = delta(snap.rows.get(id), prev?.rows.get(id));
        l.created = 0;
        l.court = {
          pts: 0,
          allowed: 0,
          fga: 0,
          fg: 0,
          fta: 0,
          to: 0,
          reb: 0,
          dreb: 0,
          opp2: 0,
          oreb: 0,
          oppOreb: 0,
          oppFga: 0,
          oppFta: 0,
          oppTo: 0,
        };
        if (
          !l.minutes &&
          !l.field_goals_att &&
          !l.free_throws_att &&
          !l.assists &&
          !l.rebounds &&
          !l.personal_fouls &&
          !l.turnovers &&
          !l.steals &&
          !l.blocks
        )
          continue;
        (entries[id] ??= { k: p.k, periods: Array(n).fill(null) }).periods[q - 1] = l;
      }
    prev = snap;
  }
  for (const [i, e] of game.events.entries()) {
    if (tracked) {
      // Use the replay's verified five on each side, including substitutions.
      for (const id of e.line) {
        const entry = entries[id],
          l = entry?.periods[e.q - 1];
        if (!l?.court) continue;
        const c = l.court;
        c.pts += e.delta[entry.k];
        c.allowed += e.delta[1 - entry.k];
        for (const stat of e.statistics) {
          const k = stat.team?.id ? ids.indexOf(stat.team.id) : e.k;
          if (k < 0) continue;
          const own = entry.k === k;
          if (stat.type === 'assist' && stat.player?.id === id) l.created += e.delta[k];
          if (stat.type === 'fieldgoal') {
            c[own ? 'fga' : 'oppFga']++;
            if (own && stat.made) c.fg++;
            if (!own && !stat.three_point_shot) c.opp2++;
          }
          if (stat.type === 'freethrow') c[own ? 'fta' : 'oppFta']++;
          if (stat.type === 'turnover') c[own ? 'to' : 'oppTo']++;
          if (stat.type === 'rebound' && stat.player?.id) {
            c.reb++;
            if (stat.rebound_type === 'offensive') c[own ? 'oreb' : 'oppOreb']++;
            if (
              (own && stat.rebound_type === 'defensive') ||
              (!own && stat.rebound_type === 'offensive')
            )
              c.dreb++;
          }
        }
      }
    }
    // Season REB and TOV exclude unassigned team credits. Keep team
    // turnovers separately when estimating possessions.
    for (const stat of e.statistics) {
      if (stat.player?.id) continue;
      const l = entries[stat.team?.id ?? ids[e.k]]?.periods[e.q - 1];
      if (!l) continue;
      if (stat.type === 'rebound') {
        l.rebounds--;
        if (['offensive', 'defensive'].includes(stat.rebound_type))
          l[stat.rebound_type + '_rebounds']--;
      } else if (stat.type === 'turnover') {
        l.turnovers--;
        l.team_turnovers = (l.team_turnovers || 0) + 1;
      }
    }
    const before = game.events[i - 1]?.score || [0, 0];
    if (e.q >= 4 && e.left <= 300 && Math.abs(before[0] - before[1]) <= 5) {
      for (const [id, entry] of Object.entries(entries)) {
        const l = entry.periods[e.q - 1];
        if (!l || (!entry.team && !e.line.includes(id))) continue;
        l.clutch =
          (l.clutch || 0) +
          (entry.team ? e.delta[entry.k] : e.shot?.player?.id === id ? e.delta[entry.k] : 0);
      }
    }
    if (e.shot?.type !== 'fieldgoal') continue;
    const z = zone(e);
    if (z === null) continue;
    for (const id of [e.shot.player?.id, e.shot.team?.id ?? ids[e.k]])
      entries[id]?.periods[e.q - 1]?.shots.push([z, +!!e.shot.made]);
  }
  return { entries, ids, scores: prev.e.score };
}

function totals(lines) {
  const t = { shots: [] };
  for (const l of lines) {
    for (const [k, v] of Object.entries(l)) if (Number.isFinite(v)) t[k] = (t[k] ?? 0) + v;
    t.shots.push(...l.shots);
  }
  if (t.shots.length === t.field_goals_att) {
    for (const [key, test] of Object.entries({
      field_goals_at_rim: (z) => z === 0,
      restricted: (z) => z <= 1,
      points_in_paint: (z) => z <= 2,
      field_goals_at_midrange: (z) => z >= 3 && z <= 5,
      corner: (z) => z === 6 || z === 7,
      arc: (z) => z >= 8,
    })) {
      const rows = t.shots.filter(([z]) => test(z));
      t[key + '_att'] = rows.length;
      t[key + '_made'] = rows.reduce((v, r) => v + r[1], 0);
    }
  }
  return t;
}
const select = (entry, qs) =>
  (qs ? qs.map((q) => entry.periods[q - 1]) : entry.periods).filter(Boolean);
export function aggregate(logs, id, qs) {
  const lines = [],
    opp = [],
    teams = new Set();
  let count = 0,
    clutchGames = 0;
  for (const { entries, ids } of logs) {
    const entry = entries[id];
    if (!entry) continue;
    const played = select(entry, qs);
    if (!played.length) continue;
    count++;
    if (played.some((l) => Number.isFinite(l.clutch))) clutchGames++;
    lines.push(...played);
    teams.add(ids[entry.k]);
    if (entry.team) opp.push(...select(entries[ids[1 - entry.k]], qs));
  }
  if (!count) return { count: 0, shots: [] };
  const t = totals(lines),
    o = totals(opp);
  const pack = (total) => ({
    total: { ...total, games_played: count },
    average: Object.fromEntries(
      Object.entries(total)
        .filter(([, v]) => Number.isFinite(v))
        .map(([k, v]) => [k, v / count])
    ),
  });
  let v;
  if (opp.length) {
    // Symmetric estimate, including team possessions in overtime.
    const poss = (r) =>
      r.field_goals_att +
      0.44 * r.free_throws_att -
      r.offensive_rebounds +
      r.turnovers +
      (r.team_turnovers || 0);
    const p = (poss(t) + poss(o)) / 2;
    if (p > 0)
      Object.assign(t, {
        possessions: p,
        opponent_possessions: p,
        offensive_rating: (100 * t.points) / p,
        defensive_rating: (100 * o.points) / p,
        net_rating: (100 * (t.points - o.points)) / p,
      });
    v = teamValues({ own_record: pack(t), opponents: pack(o) });
  } else {
    let ctx;
    if (lines.every((l) => l.court)) {
      ctx = {};
      for (const l of lines)
        for (const [k, n] of Object.entries(l.court)) ctx[k] = (ctx[k] || 0) + n;
      ctx.poss = ctx.fga + 0.44 * ctx.fta - ctx.oreb + ctx.to;
      ctx.oppPoss = ctx.oppFga + 0.44 * ctx.oppFta - ctx.oppOreb + ctx.oppTo;
    }
    v = playerValues(pack(t), null, ctx);
  }
  delete v.games_played;
  return {
    ...v,
    count,
    teams: [...teams],
    shots: t.shots,
    attempts: t.field_goals_att,
    clutch: clutchGames ? t.clutch / clutchGames : null,
    clutchGames,
  };
}
export function schedule(games, sides, limit, meet = false) {
  const sorted = games
    .filter(
      (g) =>
        g.id && final(g) && g.away?.id && g.home?.id && Number.isFinite(Date.parse(g.scheduled))
    )
    .sort((a, b) => Date.parse(b.scheduled) - Date.parse(a.scheduled));
  const matches = (g, s) => s.ids.includes(g.home.id) || s.ids.includes(g.away.id);
  const lists = sides.map((s) => sorted.filter((g) => matches(g, s)).slice(0, limit));
  const meetings = meet
    ? sorted
        .filter(
          (g) =>
            sides.every((s) => matches(g, s)) &&
            sides.some((s) => s.ids.includes(g.home.id)) &&
            sides.some((s) => s.ids.includes(g.away.id))
        )
        .slice(0, 10)
    : [];
  return [
    ...new Map(
      [...meetings, ...lists[0].flatMap((g, i) => [g, lists[1][i]]), ...lists[1]]
        .filter(Boolean)
        .map((g) => [g.id, g])
    ).values(),
  ];
}

const memory = new Map();
async function read(g, signal, pace) {
  const key = '/comparison/v4/' + g.id;
  const disk = await globalThis.caches?.open('iq-comparison-v4').catch(() => null);
  const cached =
    memory.get(key) ??
    (await disk
      ?.match(key)
      .then((r) => r?.json())
      .catch(() => null));
  const valid = (r) =>
    ['away', 'home'].every(
      (side, i) =>
        g[side].id === r.ids[i] &&
        (!Number.isFinite(points(g, side)) || points(g, side) === r.scores[i])
    );
  if (cached?.expires > Date.now() && valid(cached)) return cached;
  let data = replayCache.get('pbp' + g.id);
  if (!data) {
    await pace();
    signal.throwIfAborted();
    ({ data } = await request(
      '/api/nba?' + new URLSearchParams({ type: 'pbp', game: g.id }),
      undefined,
      { signal }
    ));
  }
  if (data.id !== g.id) throw Error('Wrong matchup');
  const parsed = extract(data);
  if (!valid(parsed)) throw Error('Inconsistent final score');
  parsed.expires = Date.now() + 86400000;
  if (memory.size >= 100) memory.delete(memory.keys().next().value);
  memory.set(key, parsed);
  await disk?.put(key, new Response(JSON.stringify(parsed))).catch(() => {});
  return parsed;
}
export async function history(games, signal, archive, update) {
  const logs = [];
  let last = 0,
    failed = 0;
  async function pace() {
    const delay = last + 1100 - Date.now();
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    last = archive ? 0 : Date.now();
  }
  for (const g of games) {
    try {
      signal.throwIfAborted();
      const result = await read(g, signal, pace);
      logs.push({ ...result, g });
    } catch (e) {
      signal.throwIfAborted();
      failed++;
      if (/quota|rate limit|too many|429/i.test(e.message)) {
        update([...logs], failed);
        break;
      }
    }
    signal.throwIfAborted();
    update(
      [...logs].sort((a, b) => Date.parse(b.g.scheduled) - Date.parse(a.g.scheduled)),
      failed
    );
  }
  return logs.sort((a, b) => Date.parse(b.g.scheduled) - Date.parse(a.g.scheduled));
}
