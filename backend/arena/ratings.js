import {
  positions,
  eligible,
  offenses,
  defenses,
  clamp,
  analyze,
} from '../../frontend/pages/arena/model.js';
import { check } from './store.js';
const rate = (v) => Math.round(clamp(v));
export function playerRating(p, team, games = []) {
  const a = p.average || {},
    t = p.total || {},
    role = p.primary_position;
  const guard = role.endsWith('G'),
    big = ['PF', 'C'].includes(role);
  const points = a.points ?? 10,
    assists = a.assists ?? 2.5,
    rebounds = a.rebounds ?? 4;
  const per = 32 / Math.max(20, a.minutes ?? 28);
  const shooting = (k, base, n = 80) =>
    ((t[k + '_pct'] ?? base) * (t[k + '_att'] ?? 0) + base * n) / ((t[k + '_att'] ?? 0) + n);
  const threePct = shooting('three_points', 0.355),
    twoPct = shooting('two_points', 0.54),
    ftPct = shooting('free_throws', 0.78, 45);
  const inside = rate(66 + (twoPct - 0.54) * 112 + points * 0.5 + (big ? 4 : 0));
  const mid = rate(61 + (twoPct - 0.54) * 65 + (ftPct - 0.78) * 46 + points * 0.48);
  const three = rate(64 + (threePct - 0.355) * 180 + Math.min(16, (a.three_points_att ?? 3) * 2));
  const passing = rate(45 + assists * per * 5 + (guard ? 6 : 0)),
    handle = rate(
      52 + assists * per * 3 + points * 0.75 - (a.turnovers ?? 1.5) * 2 + (guard ? 11 : 0)
    );
  const steal = rate(46 + (a.steals ?? 0.8) * per * 22),
    block = rate(41 + (a.blocks ?? 0.5) * per * 25);
  const glass = rate(39 + rebounds * per * 4.9),
    oreb = rate(39 + (a.off_rebounds ?? 1) * per * 14);
  const paint = rate((block + glass) / 2 + (big ? 12 : 0)),
    perimeter = rate(steal * 0.65 + 23 + (guard ? 6 : 0));
  const defense = rate(big ? 0.66 * paint + 0.34 * perimeter : 0.4 * paint + 0.6 * perimeter);
  const speed = rate((guard ? 78 : big ? 59 : 70) + (a.fast_break_pts ?? 1) * 3);
  const shot = rate(0.42 * three + 0.33 * mid + 0.25 * inside),
    usage = rate(30 + points * 1.55 + assists * 1.8);
  const offense = rate(0.3 * shot + 0.23 * handle + 0.17 * passing + 0.3 * usage);
  const overall = rate(
    9 + offense * 0.48 + defense * 0.24 + glass * (big ? 0.18 : 0.1) + passing * (big ? 0.1 : 0.18)
  );
  // A small-sample form bonus is bounded and only uses verified, completed archive games.
  const form = games.length
    ? clamp(
        ((games.reduce((n, g) => n + g.points, 0) - points * games.length) * 0.35) /
          (games.length + 4),
        -3,
        3
      )
    : 0;
  const salary = Math.max(
    4,
    Math.round(
      4 + (overall - 60) * 0.6 + points * 0.42 + form + (role === 'PG' || role === 'C' ? 1 : 0)
    )
  );
  const roles = [
    role,
    ...String(p.secondary_position || '')
      .split('-')
      .filter((x) => positions.includes(x) && x !== role),
  ];
  return {
    id: p.id,
    name: p.full_name,
    number: p.jersey_number || '0',
    reference: p.reference,
    height: p.height,
    team,
    roles,
    points,
    rebounds,
    assists,
    inside,
    mid,
    three,
    free: rate(ftPct * 100),
    handle,
    passing,
    playmaking: rate((passing + handle) / 2),
    oreb,
    dreb: rate(38 + (a.def_rebounds ?? 3) * per * 6),
    rebounding: glass,
    paint,
    perimeter,
    steal,
    block,
    defense,
    speed,
    shooting: shot,
    offense,
    overall,
    usage,
    iq: rate(49 + (t.assists_turnover_ratio ?? 1.5) * 7 + passing * 0.14),
    stamina: rate(52 + (a.minutes ?? 24) * 1.1),
    clutch: rate(0.5 * usage + 0.5 * shot),
    salary,
    form: games.length
      ? { games: games.length, latest: games[0].date, adjustment: +form.toFixed(2) }
      : null,
    averages: [a.points, a.rebounds, a.assists].map((v) => v ?? null),
    threePct,
    twoPct,
    ftPct,
  };
}
async function unpack(parts) {
  return new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}
async function archived(db, path) {
  const { results } = await db
    .prepare('SELECT body FROM nba_archive WHERE path=? ORDER BY chunk_number')
    .bind(path)
    .all();
  if (results.length) return unpack(results.map((row) => new Uint8Array(row.body)));
}
async function recentGames(db, year) {
  const schedule = await archived(db, 'seasons/' + year + '/REG/schedule.json');
  const games = (schedule?.games ?? [])
    .filter((g) => ['closed', 'complete'].includes(g.status))
    .sort((a, b) => Date.parse(b.scheduled) - Date.parse(a.scheduled))
    .slice(0, 5);
  const form = new Map();
  for (const entry of games) {
    const game = await archived(db, 'games/' + entry.id + '/pbp.json');
    if (
      !game ||
      game.id !== entry.id ||
      game.season?.year != year ||
      game.season.type !== 'REG' ||
      !['closed', 'complete'].includes(game.status)
    )
      continue;
    const points = new Map();
    for (const period of game.periods || [])
      for (const event of period.events || [])
        for (const stat of event.statistics || []) {
          const id = stat.player?.id;
          if (!id) continue;
          const scored = stat.made
            ? stat.type === 'freethrow'
              ? 1
              : stat.type === 'fieldgoal'
                ? stat.three_point_shot
                  ? 3
                  : 2
                : 0
            : 0;
          points.set(id, (points.get(id) || 0) + scored);
        }
    if ([...points.values()].reduce((a, b) => a + b, 0) !== game.home.points + game.away.points)
      continue;
    for (const [id, n] of points) {
      if (!form.has(id)) form.set(id, []);
      form.get(id).push({ points: n, date: game.scheduled.slice(0, 10) });
    }
  }
  return form;
}
export async function catalog(db, cache, year = 2025) {
  check(/^\d{4}$/.test(String(year)), 'Invalid Arena season.');
  const key = 'arena:' + year + ':v2';
  const loaded = await cache?.get(key, 'json').catch(() => null);
  if (loaded) return loaded;
  const prefix = 'seasons/' + year + '/REG/';
  const { results } = await db
    .prepare('SELECT path,body FROM nba_archive WHERE path LIKE ? ORDER BY path,chunk_number')
    .bind(prefix + 'teams/%/statistics.json')
    .all();
  const map = new Map();
  for (const { path, body } of results) {
    if (!map.has(path)) map.set(path, []);
    map.get(path).push(new Uint8Array(body));
  }
  check(map.size === 30, 'Arena needs an archived season with all 30 team feeds.');
  const form = await recentGames(db, year),
    unique = new Map();
  function add(p, team) {
    if (!p?.id || !positions.includes(p.primary_position) || !p.full_name) return;
    unique.set(p.id, { ...playerRating(p, team, form.get(p.id)), season: Number(year) });
  }
  for (const parts of map.values()) {
    const feed = await unpack(parts);
    for (const p of feed.players || [])
      add(p, feed.alias || (feed.name === 'Thunder' ? 'OKC' : 'NBA'));
  }
  // Use a traded player's combined season totals without attributing them to one club.
  const leaders = await archived(db, prefix + 'leaders.json');
  for (const cat of leaders?.categories ?? [])
    for (const row of cat.ranks || []) {
      if (row.teams?.length > 1 && row.average && row.total)
        add({ ...row.player, average: row.average, total: row.total }, 'TOT');
    }
  const players = [...unique.values()].sort(
    (a, b) => b.overall - a.overall || a.id.localeCompare(b.id)
  );
  check(
    positions.every((pos) => players.filter((p) => p.roles[0] === pos).length >= 2) &&
      players.length >= 16,
    'Incomplete NBA archive.'
  );
  if (cache)
    await cache.put(key, JSON.stringify(players), { expirationTtl: 86400 }).catch(() => {});
  return players;
}
export function validateTeam(t, pool) {
  check(
    typeof t?.name === 'string' &&
      /^[\p{L}\p{N} .'-]{1,30}$/u.test(t.name) &&
      t.name.trim() &&
      typeof t.abbr === 'string' &&
      /^[\p{L}\p{N}]{2,4}$/u.test(t.abbr),
    'Use a team name and 2–4 letter abbreviation.'
  );
  check(
    [t.primary, t.secondary, t.jersey].every(
      (x) => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x)
    )
  );
  check(
    offenses.includes(t.offense) &&
      defenses.includes(t.defense) &&
      ['Bolt', 'Crown', 'Star', 'Shield'].includes(t.emblem)
  );
  check([0, 1, 2].includes(t.active) && Array.isArray(t.presets) && t.presets.length === 3);
  for (const ids of t.presets) {
    check(Array.isArray(ids) && ids.length === 8);
    const used = ids.filter((x) => x !== null);
    check(
      used.length === new Set(used).size &&
        ids.every((id, i) => id === null || pool.some((p) => p.id === id && eligible(p, i))),
      'Check for duplicate players or invalid positions.'
    );
  }
  const { name, abbr, primary, secondary, jersey, emblem, offense, defense, presets, active } = t;
  return { name, abbr, primary, secondary, jersey, emblem, offense, defense, presets, active };
}
export function resolvePreset(t, pool, bench) {
  validateTeam(t, pool);
  const ids = t.presets[t.active];
  check(
    ids.slice(0, 5).every(Boolean) && ids.filter(Boolean).length === 5 + bench,
    'Each preset needs five starters and the selected bench size.'
  );
  return ids.filter(Boolean).map((id) => pool.find((p) => p.id === id));
}
export const snake = (n, first) => first ^ Number([1, 2].includes(n % 4));
// Reserve enough of the cheapest legal players to finish BOTH teams.
// Primary roles are disjoint in the snapshot. Exclude chosen IDs from every slot.
export function pick(r, pool, id) {
  const taken = new Set(r.teams.flatMap((t) => t.roster.filter(Boolean).map((p) => p.id)));
  const free = pool.filter((p) => !taken.has(p.id)).sort((a, b) => a.salary - b.salary);
  const p = free.find((x) => x.id === id);
  if (!p) return null;
  const next = r.teams.map((t) => [...t.roster]);
  const index = next[r.turn].findIndex((x, i) => !x && eligible(p, i));
  if (index < 0) return null;
  next[r.turn][index] = p;
  taken.add(id);
  const cap = r.settings.format === 'Salary Cap' ? r.settings.cap : Infinity;
  const budgets = next.map((row) => cap - analyze(row).salary);
  for (const i of [0, 1, 2, 3, 4, 5, 6, 7]) {
    for (const j of budgets[0] <= budgets[1] ? [0, 1] : [1, 0]) {
      if (next[j][i] !== null) continue;
      const cheapest = free.find((x) => !taken.has(x.id) && eligible(x, i));
      if (!cheapest) return null;
      budgets[j] -= cheapest.salary;
      taken.add(cheapest.id);
    }
  }
  if (budgets.some((x) => x < 0)) return null;
  return next[r.turn];
}
export function select(r, pool, id) {
  const row = id
    ? pick(r, pool, id)
    : pool.map((p) => p.id).reduce((found, x) => found || pick(r, pool, x), null);
  check(row, 'Pick a different player. Check position, availability and remaining budget.');
  r.teams[r.turn].roster = row;
  r.pick++;
  r.turn = snake(r.pick, r.first);
  return r.pick === r.teams[0].roster.length * 2;
}
export function randomTeams(r, pool, random) {
  for (let i = 0; i < r.teams[0].roster.length; i++) {
    const options = pool.filter(
      (p) => eligible(p, i) && !r.teams.some((t) => t.roster.includes(p))
    );
    const a = options[Math.floor(random() * options.length)];
    const b = options
      .filter((p) => p !== a)
      .sort((x, y) => Math.abs(x.overall - a.overall) - Math.abs(y.overall - a.overall))[0];
    r.teams[0].roster[i] = a;
    r.teams[1].roster[i] = b;
  }
}
