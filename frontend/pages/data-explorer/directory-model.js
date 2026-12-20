export const PAGE_SIZE = 20;
const fold = (value) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
export function pageOf(players, filters, page) {
  const query = fold(filters.query);
  const rows = players
    .filter(
      (p) =>
        fold(p.full_name || [p.first_name, p.last_name].join(' ')).includes(query) &&
        (filters.team === 'all' || p.records.has(filters.team)) &&
        (filters.position === 'all' ||
          (p.position || p.primary_position || '').includes(filters.position))
    )
    .sort(
      (a, b) =>
        (b.average?.points ?? -1) - (a.average?.points ?? -1) ||
        String(a.full_name).localeCompare(String(b.full_name)) ||
        a.id.localeCompare(b.id)
    );
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.max(1, Math.min(page, pages));
  return { pages, current, rows: rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE) };
}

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
