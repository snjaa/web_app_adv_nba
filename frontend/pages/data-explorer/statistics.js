export function combine(records) {
  const total = {};
  for (const r of records)
    for (const [k, v] of Object.entries(r.total || {}))
      if (typeof v === 'number' && !k.endsWith('_pct') && !k.includes('ratio'))
        total[k] = (total[k] || 0) + v;
  const average = {};
  if (total.games_played > 0)
    for (const [k, v] of Object.entries(total)) average[k] = v / total.games_played;
  for (const key of ['field_goals', 'two_points', 'three_points', 'free_throws'])
    total[key + '_pct'] =
      total[key + '_att'] > 0 ? total[key + '_made'] / total[key + '_att'] : null;
  return { total, average };
}
export function rating(p) {
  const a = p?.average;
  if (!a || !Number.isFinite(a.points)) return null;
  return (
    a.points +
    1.2 * (a.rebounds || 0) +
    1.5 * (a.assists || 0) +
    2 * (a.steals || 0) +
    2 * (a.blocks || 0) -
    (a.turnovers || 0)
  );
}
