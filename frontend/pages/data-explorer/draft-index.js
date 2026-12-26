// Counts in the bundled archive, including seasons with forfeited selections.
const counts = [
  54,
  54,
  54,
  54,
  54,
  54,
  58,
  58,
  57,
  58,
  58,
  58,
  57,
  57,
  58,
  59,
  ...Array(17).fill(60),
  58,
  58,
  58,
  59,
  60,
];
export function normalize(value) {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/ø/g, 'o')
    .replace(/ł/g, 'l')
    .replace(/đ/g, 'd')
    .replace(/ß/g, 'ss')
    .replace(/[^\p{L}\p{N}]/gu, '');
}
const aliases = {
  GS: 'GSW',
  NO: 'NOP',
  NY: 'NYK',
  WSH: 'WAS',
  SA: 'SAS',
  UTAH: 'UTA',
  PHO: 'PHX',
  BRK: 'BKN',
};
export function draftIndex(data) {
  const clubKeys = new Map(Object.entries(data.clubs).map(([key, name]) => [key, normalize(name)]));
  const byYear = new Map(),
    byPick = new Map();
  let incomplete = false;
  for (const year of Object.keys(data.years).sort((a, b) => b - a)) {
    const rows = data.years[year];
    if (!/^\d{4}$/.test(year) || !Array.isArray(rows)) {
      incomplete = true;
      continue;
    }
    const records = [];
    for (const row of rows) {
      if (!Array.isArray(row)) {
        incomplete = true;
        continue;
      }
      const [round, pick, name, pos, original, snapshot, id, ref] = row;
      const key = year + ':' + pick;
      if (
        ![1, 2].includes(round) ||
        !Number.isInteger(pick) ||
        pick < 1 ||
        typeof name !== 'string' ||
        !name.trim() ||
        !pos ||
        !clubKeys.has(original) ||
        byPick.has(key)
      ) {
        incomplete = true;
        continue;
      }
      const surname = name
        .trim()
        .replace(/\s+(?:jr\.?|sr\.?|ii|iii|iv|v)$/i, '')
        .split(/\s+/)
        .at(-1);
      const record = {
        key,
        year,
        round,
        pick,
        name,
        pos,
        original,
        snapshot,
        id,
        ref: ref || data.portraits?.[key],
        full: normalize(name),
        surname: normalize(surname),
      };
      byPick.set(key, record);
      records.push(record);
    }
    if (records.length)
      byYear.set(
        year,
        records.sort((a, b) => a.pick - b.pick)
      );
  }
  if (!byYear.size) throw Error('No draft records');
  incomplete ||= counts.some((n, i) => byYear.get(String(1989 + i))?.length !== n);
  const years = [...byYear.keys()];
  const all = [...byYear.values()].flat();
  // Stable buckets retain descending year and ascending pick within each tier.
  function find(text, year, round, current = (r) => r.snapshot) {
    const query = normalize(text);
    const accepts = (r) => !round || r.round === Number(round);
    if (!text.trim()) return (byYear.get(String(year)) || []).filter(accepts);
    if (!query) return [];
    const clubs = new Set();
    for (const [key, full] of clubKeys) {
      if (
        normalize(key).includes(query) ||
        full.includes(query) ||
        aliases[query.toUpperCase()] === key
      )
        clubs.add(key);
    }
    const groups = [[], [], [], [], []];
    for (const r of all) {
      if (!accepts(r)) continue;
      if (r.full === query) groups[0].push(r);
      else if (r.surname === query) groups[1].push(r);
      else if (r.full.startsWith(query)) groups[2].push(r);
      else if (r.full.includes(query)) groups[3].push(r);
      else if (clubs.has(r.original) || clubs.has(current(r))) groups[4].push(r);
    }
    return groups.flat();
  }
  return { years, byPick, find, incomplete };
}
