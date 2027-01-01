// Priority order also determines which two effects fit on a marker.
export const states = [
  ['crown', 'Triple-double', '#ffdb67', 'Double digits in three of PTS, REB, AST, STL and BLK.'],
  [
    'fire',
    'On Fire',
    '#ffa362',
    '28 points or four straight field goals. Flames grow at 35 and 45 points.',
  ],
  ['shield', 'Lockdown Defender', '#82b5ff', 'Three steals or three blocks.'],
  ['bolt', 'Playmaker', '#63f7da', 'Nine assists.'],
  ['glass', 'Glass Cleaner', '#d2aaff', 'Ten rebounds.'],
  ['ice', 'Ice Cold', '#9ee7ff', 'Five straight missed field goals. Clears on the next make.'],
  [
    'drops',
    'Heavy Minutes',
    '#6edaff',
    '38 minutes played, with faster drops at 42. Shows workload only, not measured fatigue.',
  ],
].map(([key, name, color, guide]) => ({ key, name, color, guide }));

export function thresholds(minutes) {
  const scale = minutes / 12;
  return {
    points: Math.max(4, Math.ceil(scale * 28)),
    hot: Math.max(2, Math.ceil(scale * 4)),
    defense: Math.max(1, Math.ceil(scale * 3)),
    assists: Math.max(2, Math.ceil(scale * 9)),
    boards: Math.max(2, Math.ceil(scale * 10)),
    cold: Math.max(2, Math.ceil(scale * 5)),
    workload: Math.round(2280 * scale),
  };
}
const nba = thresholds(12);
export function effectGuide(f, limits) {
  if (!limits) return f.guide;
  return (
    {
      fire: limits.points + ' points or ' + limits.hot + ' straight field goals.',
      ice: limits.cold + ' straight missed field goals.',
      shield:
        limits.defense === 1
          ? 'One steal or one block.'
          : limits.defense + ' steals or ' + limits.defense + ' blocks.',
      glass: limits.boards + ' rebounds.',
      bolt: limits.assists + ' assists.',
      drops:
        Math.floor(limits.workload / 60) +
        ':' +
        String(limits.workload % 60).padStart(2, '0') +
        ' on court.',
    }[f.key] || f.guide
  );
}
export function qualifies(a, limits = nba) {
  const { pts, reb, ast, stl, blk, streak } = a;
  return {
    crown: [pts, reb, ast, stl, blk].filter((v) => v >= 10).length >= 3,
    fire: pts >= limits.points || streak >= limits.hot,
    shield: stl >= limits.defense || blk >= limits.defense,
    bolt: ast >= limits.assists,
    glass: reb >= limits.boards,
    ice: streak <= -limits.cold,
  };
}

// Replace instead of mutating the activation times held by older snapshots.
export function recordEffects(row, t, limits) {
  const now = qualifies(row, limits);
  const since = {};
  for (const key in now) if (now[key]) since[key] = row.since?.[key] ?? t;
  row.since = since;
}

export function minutesAt(s, id) {
  return s.e.tracked ? s.rows.get(id).min + (s.e.line.includes(id) ? s.elapsed : 0) : null;
}
export function playerState(s, id) {
  const a = s.rows.get(id),
    min = minutesAt(s, id);
  const limits = s.fx || nba;
  const since = a.since || {};
  const active = states.filter(({ key }) =>
    key === 'drops' ? min >= limits.workload : since[key] != null
  );
  const times = { ...since };
  if (min >= limits.workload)
    times.drops =
      a.workloadAt ?? s.e.t + ((limits.workload - a.min) * (s.b.t - s.e.t)) / (s.e.left - s.b.left);
  const values = {
    crown: ['pts', 'reb', 'ast', 'stl', 'blk']
      .filter((k) => a[k] >= 10)
      .map((k) => a[k] + ' ' + k.toUpperCase())
      .join(' · '),
    fire: a.pts >= limits.points ? a.pts + ' PTS' : a.streak + ' straight FG',
    shield: a.stl >= limits.defense ? a.stl + ' STL' : a.blk + ' BLK',
    bolt: a.ast + ' AST',
    glass: a.reb + ' REB',
    ice: -a.streak + ' misses',
    drops: Math.floor(min / 60) + ' MIN',
  };
  return { a, min, active, times, values };
}
export const shooting = (a) =>
  [
    ['Field goals', a.fg, a.fga],
    ['Two-pointers', a.fg - a.three, a.fga - a.ta],
    ['Three-pointers', a.three, a.ta],
    ['Free throws', a.ft, a.fta],
    ['True shooting', a.pts, 2 * (a.fga + 0.44 * a.fta)],
  ].map(([label, made, attempts]) => ({
    label,
    made,
    attempts,
    pct: attempts ? (100 * made) / attempts : null,
  }));
