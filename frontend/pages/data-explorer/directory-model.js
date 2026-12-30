// Used by the career, roster and game tables. Missing values always sort last.
const missing = (v) => v == null || v === '' || (typeof v === 'number' && !Number.isFinite(v));
export function sortRows(rows, key, desc = true, read = (row) => row[key]) {
  return [...rows].sort((a, b) => {
    const x = read(a),
      y = read(b);

    if (missing(x) || missing(y)) return Number(missing(x)) - Number(missing(y));
    if (x === y && a.year && b.year) return b.year - a.year;
    return (
      (desc ? -1 : 1) *
      (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'en', { numeric: true }))
    );
  });
}

// Legacy season rows keep counting stats and averages in separate objects.
export function sortCareer(rows, key, desc = true) {
  return sortRows(rows, key, desc, (row) =>
    key === 'year'
      ? Number(row.year)
      : key.startsWith('games_') || key.endsWith('_pct')
        ? row.stat.total?.[key]
        : row.stat.average?.[key]
  );
}
