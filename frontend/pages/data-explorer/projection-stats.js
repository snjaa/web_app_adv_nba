import { seasonAverages, matchupData } from './projection-model.js';
export const num = Number.isFinite;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const sum = (xs) => (xs.every(num) ? xs.reduce((a, b) => a + b, 0) : null);
export function mean(xs) {
  const vs = xs.filter(num);
  return vs.length ? sum(vs) / vs.length : null;
}
export const ratio = (a, b, k = 1) => (num(a) && num(b) && b > 0 ? (a / b) * k : null);
export const fields = {
  two: 'two_points_made',
  twoA: 'two_points_att',
  three: 'three_points_made',
  ta: 'three_points_att',
  ft: 'free_throws_made',
  fta: 'free_throws_att',
  oreb: 'offensive_rebounds',
  dreb: 'defensive_rebounds',
  ast: 'assists',
  to: 'turnovers',
  stl: 'steals',
  blk: 'blocks',
  pf: 'personal_fouls',
  min: 'minutes',
  paint: 'points_in_paint',
  mid: 'field_goals_at_midrange_made',
  second: 'second_chance_pts',
  rim: 'field_goals_at_rim_made',
  rimA: 'field_goals_at_rim_att',
  paintA: 'points_in_paint_att',
  midA: 'field_goals_at_midrange_att',
};
export const keys = Object.keys(fields);
export function derived(s) {
  const { two, twoA, three, ta, ft, fta, oreb, dreb, ast, to, stl, blk, pf, min } = s;
  const fg = sum([two, three]),
    fga = sum([twoA, ta]),
    reb = sum([oreb, dreb]);
  const pts = [two, three, ft].every(num) ? 2 * two + 3 * three + ft : null;
  const tsa = num(fga) && num(fta) ? fga + 0.44 * fta : null;
  const efficiency = [pts, reb, ast, stl, blk, fga, fg, fta, ft, to].every(num)
    ? pts + reb + ast + stl + blk - (fga - fg) - (fta - ft) - to
    : null;
  return {
    ...s,
    pts,
    fg,
    fga,
    reb,
    fgPct: ratio(fg, fga, 100),
    threePct: ratio(three, ta, 100),
    twoPct: ratio(two, twoA, 100),
    ftPct: ratio(ft, fta, 100),
    atr: ratio(ast, to),
    efg: num(fg) ? ratio(fg + 0.5 * three, fga, 100) : null,
    ts: ratio(pts, tsa, 50),
    tpar: ratio(ta, fga, 100),
    ftr: ratio(fta, fga, 100),
    per36: ratio(pts, min, 36),
    to36: ratio(to, min, 36),
    efficiency,
    pr: sum([pts, reb]),
    pa: sum([pts, ast]),
    ra: sum([reb, ast]),
    pra: sum([pts, reb, ast]),
    stocks: sum([stl, blk]),
  };
}
export const combineLines = (rows) =>
  derived(Object.fromEntries(keys.map((k) => [k, sum(rows.map((r) => r[k]))])));
export function seasonLine(player) {
  const a = seasonAverages(player),
    t = player.total || {},
    gp = t.games_played;
  const read = (k) => (a[k] === null ? null : (ratio(t[k], gp) ?? a[k] ?? null));
  const s = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, read(v)]));
  s.oreb ??= a.off_rebounds;
  s.dreb ??= a.def_rebounds;
  if (num(s.mid)) s.mid *= 2;
  for (const [key, made] of [
    ['twoA', 'two'],
    ['ta', 'three'],
    ['fta', 'ft'],
  ])
    if (num(s[key]) && num(s[made])) s[made] = Math.min(s[key], s[made]);
  const row = derived(s);
  row.pts ??= read('points');
  row.reb ??= read('rebounds');
  row.dd = ratio(t.double_doubles, gp, 100);
  row.td = ratio(t.triple_doubles, gp, 100);
  return row;
}
// Four-factor possession estimate. Pull totals in preference to rounded per-game feeds.
function club(record) {
  const t = record?.total ?? {},
    a = record?.average ?? {};
  const get = (k) => ratio(t[k], t.games_played) ?? a[k] ?? null;
  const fga = get('field_goals_att'),
    fta = get('free_throws_att'),
    oreb = get('offensive_rebounds') ?? a.off_rebounds,
    to = get('turnovers');
  const poss = [fga, fta, oreb, to].every(num) ? fga + 0.44 * fta - oreb + to : null;
  return { get, poss, to, games: t.games_played };
}
export const comparison = {
  rating: 'Defensive rating',
  allowed: 'Points allowed',
  ppp: 'Points per possession',
  pace: 'Pace',
  threePct: 'Perimeter · 3PT%',
  ta: '3PT attempts',
  paint: 'Interior · paint PTS',
  reb: 'Rebounds',
  ast: 'Assists',
  to: 'Turnovers forced',
};
export function leagueProfile(data) {
  const league = matchupData(data.teams, data.feeds, data.standings);
  for (const team of league.opponents) {
    const feed = data.feeds.get(team.id),
      o = club(feed?.opponents),
      own = club(feed?.own_record);
    const get = o.get,
      poss = mean([o.poss, own.poss]);
    const minutes = own.get('minutes');
    const pace = num(poss) && minutes >= 230 ? ratio(poss, minutes, 240) : poss;
    const allowed = get('points') ?? team.allowed;
    Object.assign(team, {
      rating: ratio(allowed, poss, 100),
      ppp: ratio(allowed, poss),
      pace,
      ta: get('three_points_att'),
      threePct: ratio(get('three_points_made'), get('three_points_att'), 100),
      paint: get('points_in_paint'),
      reb: get('rebounds'),
      ast: get('assists'),
      to: o.to,
      games: o.games ?? own.games,
      own,
    });
  }
  league.avg = {};
  for (const key in comparison) {
    const values = league.opponents.map((t) => t[key]);
    league.avg[key] = values.every(num) ? mean(values) : null;
  }
  return league;
}
export function matchup(league, opponent, own, base) {
  const avg = league.avg,
    opp = league.opponents.find((t) => t.id === opponent);
  const team = league.opponents.find((t) => t.id === own);
  const pace = mean([opp?.pace, team?.pace]) ?? avg.pace;
  const get = team?.own.get,
    used =
      num(base.fga) && num(base.fta) && num(base.to) ? base.fga + 0.44 * base.fta + base.to : null;
  const volume = get
    ? sum([
        get('field_goals_att'),
        get('turnovers'),
        num(get('free_throws_att')) ? 0.44 * get('free_throws_att') : null,
      ])
    : null;
  const usage = ratio(used, volume, 100);
  const shrink = num(opp?.games) ? opp.games / (opp.games + 10) : 0.5;
  function adjust(key, weight = 1) {
    let factor = ratio(opp?.[key], avg[key]);
    if (!num(factor)) return null;
    if (['ast', 'reb', 'to', 'ta', 'paint'].includes(key) && avg.pace && opp.pace)
      factor *= avg.pace / opp.pace;
    return 1 + clamp(factor - 1, -0.2, 0.2) * shrink * weight;
  }
  const scoring = adjust('rating') ?? adjust('allowed') ?? 1;
  return {
    opp,
    avg,
    pace,
    teamPace: team?.pace ?? avg.pace,
    usage: usage > 0 && base.min > 0 ? clamp(ratio(usage, base.min, 48), 0, 100) : null,
    factors: {
      two: adjust('paint', 0.65) ?? scoring,
      three: adjust('threePct') ?? scoring,
      ta: adjust('ta', 0.7) ?? 1,
      ft: 1,
      fta: 1 + (scoring - 1) * 0.5,
      ast: adjust('ast') ?? 1,
      oreb: adjust('reb') ?? 1,
      dreb: adjust('reb') ?? 1,
      to: adjust('to') ?? 1,
    },
  };
}
