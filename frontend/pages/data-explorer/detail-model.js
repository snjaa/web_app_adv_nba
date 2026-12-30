import { playerValues, teamValues } from './comparison-model.js';

const finite = Number.isFinite;
export const primary = ['points', 'rebounds', 'assists', 'steals', 'blocks', 'turnovers'];
export const shots = ['field_goals', 'two_points', 'three_points', 'free_throws'];
export const shooting = shots.flatMap((k) => [k + '_made', k + '_att', k + '_pct']);
export const basic = [
  'games_played',
  'games_started',
  'minutes',
  ...primary,
  'personal_fouls',
  'field_goals_pct',
  'three_points_pct',
  'free_throws_pct',
];
export const advanced = [
  'true_shooting_pct',
  'effective_fg_pct',
  'ato',
  'usage_pct',
  'offensive_rating',
  'defensive_rating',
  'net_rating',
  'double_doubles',
  'triple_doubles',
];
export const short = {
  points: 'PTS',
  rebounds: 'REB',
  assists: 'AST',
  steals: 'STL',
  blocks: 'BLK',
  turnovers: 'TO',
  minutes: 'MIN',
  personal_fouls: 'PF',
  games_played: 'GP',
  games_started: 'GS',
  pra: 'PRA',
  field_goals_made: 'FGM',
  field_goals_att: 'FGA',
  field_goals_pct: 'FG%',
  two_points_made: '2PM',
  two_points_att: '2PA',
  two_points_pct: '2PT%',
  three_points_made: '3PM',
  three_points_att: '3PA',
  three_points_pct: '3PT%',
  free_throws_made: 'FTM',
  free_throws_att: 'FTA',
  free_throws_pct: 'FT%',
  true_shooting_pct: 'TS%',
  effective_fg_pct: 'eFG%',
  ato: 'AST/TO',
  usage_pct: 'Usage%',
  offensive_rating: 'OffRtg',
  defensive_rating: 'DefRtg',
  net_rating: 'NetRtg',
  double_doubles: 'DD',
  triple_doubles: 'TD',
  pace: 'Pace',
  ore_pct: 'OREB%',
  dre_pct: 'DREB%',
  allowed: 'Opp PTS',
  margin: 'Diff',
};
export const seasonLabel = (year) => year + '–' + String(+year + 1).slice(-2);
export const person = (p) =>
  p?.full_name || [p?.first_name, p?.last_name].filter(Boolean).join(' ') || p?.name || 'Player';
export const club = (t) =>
  [t?.market, t?.name].filter(Boolean).join(' ') || t?.alias || 'Team unavailable';
export const number = (v, key) =>
  !finite(v)
    ? '—'
    : key.endsWith('_pct')
      ? (v * 100).toFixed(1) + '%'
      : ['games_played', 'games_started', 'double_doubles', 'triple_doubles'].includes(key)
        ? String(v)
        : v.toFixed(key === 'ato' ? 2 : 1);
export function change(now, before, key) {
  if (!finite(now) || !finite(before)) return null;
  const delta = +(now - before).toFixed(1);
  return { delta, good: key === 'turnovers' ? delta < 0 : delta > 0 };
}

// Only pool additive totals present for every stint. Rates need their original denominators.
export function playerLine(stints) {
  const parts = stints.filter((t) => t.total?.games_played !== 0);
  const single = parts.length === 1 ? parts[0] : null;
  const total = { ...single?.total },
    average = { ...single?.average };
  if (!parts.length) return stints.length ? { games_played: 0 } : {};
  const sum = (k) =>
    parts.every((t) => finite(t.total?.[k]))
      ? parts.reduce((n, t) => n + t.total[k], 0)
      : undefined;
  for (const key of [...basic, ...shooting, 'double_doubles', 'triple_doubles']) {
    if (!key.endsWith('_pct')) total[key] = sum(key);
  }
  for (const suffix of ['_made', '_att']) {
    const fg = total['field_goals' + suffix],
      three = total['three_points' + suffix];
    if (finite(fg) && finite(three) && fg >= three) total['two_points' + suffix] ??= fg - three;
  }
  const gp = total.games_played;
  if (gp > 0)
    for (const key of [...primary, 'personal_fouls', 'minutes', ...shooting]) {
      if (key.endsWith('_pct')) continue;
      if (finite(total[key])) average[key] = total[key] / gp;
      else if (parts.every((t) => finite(t.average?.[key])))
        average[key] = parts.reduce((n, t) => n + t.average[key] * t.total.games_played, 0) / gp;
    }
  const line = playerValues({ total, average });
  // Sportradar supplies usage in percentage points, shooting rates as fractions.
  line.usage_pct = finite(total.usage_pct) ? total.usage_pct / 100 : undefined;
  for (const key of ['offensive_rating', 'defensive_rating', 'net_rating'])
    line[key] = total[key] ?? average[key];
  if (finite(line.offensive_rating) && finite(line.defensive_rating))
    line.net_rating ??= line.offensive_rating - line.defensive_rating;
  return line;
}
export function careerRows(seasons, stage) {
  return seasons
    .filter((s) => s.type === stage && s.teams?.length && finite(+s.year))
    .map((s) => ({
      ...playerLine(s.teams),
      year: +s.year,
      teams: s.teams,
      team: s.teams.map((t) => t.alias || t.name).join(' / '),
    }))
    .sort((a, b) => b.year - a.year);
}

export function statusOf(p, report) {
  const raw = report?.injuries?.[0]?.status || (p.two_way ? 'two-way' : p.status);
  const key = raw?.toLowerCase().replace(/[ _-]/g, '');
  const labels = {
    act: 'Active',
    active: 'Active',
    inj: 'Injured',
    injured: 'Injured',
    out: 'Out',
    doubtful: 'Doubtful',
    questionable: 'Questionable',
    daytoday: 'Day to day',
    tw: 'Two-way',
    two: 'Two-way',
    twoway: 'Two-way',
    ina: 'Inactive',
    inactive: 'Inactive',
    sus: 'Suspended',
    suspended: 'Suspended',
    probable: 'Probable',
  };
  return labels[key] || raw || 'Unavailable';
}
export function rosterRows(roster, stats, injuries) {
  const season = new Map((stats?.players || []).map((p) => [p.id, p]));
  return (roster?.players ?? stats?.players ?? []).map((p) => {
    const entry = season.get(p.id);
    const player = { ...entry, ...p };
    return {
      ...playerLine(entry ? [entry] : []),
      player,
      name: person(player),
      position: player.primary_position || player.position,
      jersey: player.jersey_number,
      status: statusOf(
        player,
        injuries?.find((i) => i.id === p.id)
      ),
    };
  });
}
export function teamGames(games, id) {
  return games
    .flatMap((game) => {
      if (
        !['closed', 'complete', 'completed', 'final'].includes(game.status) ||
        !game.id ||
        !finite(Date.parse(game.scheduled))
      )
        return [];
      const home = game.home?.id === id;
      if (!home && game.away?.id !== id) return [];
      const side = home ? 'home' : 'away',
        other = home ? 'away' : 'home',
        opponent = game[other];
      const scored = game[side + '_points'] ?? game[side]?.points,
        allowed = game[other + '_points'] ?? opponent?.points;
      const diff = finite(scored) && finite(allowed) ? scored - allowed : null;
      return [
        {
          game,
          side,
          opponent,
          against: club(opponent),
          date: Date.parse(game.scheduled),
          venue: home ? 'Home' : 'Away',
          scored,
          allowed,
          diff,
          result: diff ? (diff > 0 ? 'W' : 'L') : null,
        },
      ];
    })
    .sort((a, b) => b.date - a.date);
}

export function teamLine(stats, record) {
  const v = teamValues(stats, record);
  const t = stats?.own_record?.total,
    other = stats?.opponents?.total;
  const per100 = (p, n) => (finite(p) && n > 0 ? (100 * p) / n : undefined);
  v.offensive_rating ??= per100(t?.points, t?.possessions);
  v.defensive_rating ??= per100(other?.points, t?.opponent_possessions ?? other?.possessions);
  if (finite(v.offensive_rating) && finite(v.defensive_rating))
    v.net_rating ??= v.offensive_rating - v.defensive_rating;
  return v;
}
