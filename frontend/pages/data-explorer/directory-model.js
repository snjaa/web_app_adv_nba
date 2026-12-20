export const columns = [
  ['Season', 'year'],
  ['GP', 'games_played', 'total'],
  ['PTS', 'points'],
  ['REB', 'rebounds'],
  ['AST', 'assists'],
  ['STL', 'steals'],
  ['BLK', 'blocks'],
  ['TO', 'turnovers'],
  ['FG%', 'field_goals_pct', 'total'],
  ['3PT%', 'three_points_pct', 'total'],
  ['FT%', 'free_throws_pct', 'total'],
];
export function value(row, [, key, source = 'average']) {
  return key === 'year' ? Number(row.year) : row.stat[source]?.[key];
}
export function sortCareer(rows, key, desc = true) {
  const column = columns.find((c) => c[1] === key);
  return [...rows].sort((a, b) => {
    const x = value(a, column),
      y = value(b, column);
    if (Number.isFinite(x) !== Number.isFinite(y)) return Number.isFinite(x) ? -1 : 1;
    return (desc ? y - x : x - y) || b.year - a.year;
  });
}
