// Sportradar statistics arrive one club at a time. An alphabetical club order
// lets the API stop after the first extra match, without ranking the whole NBA.
const size = 20;
const fold = (value) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const respond = (data, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

function summaries(data) {
  return (data.players || [])
    .filter((p) => p.id)
    .map((p) => {
      const {
        id,
        full_name,
        first_name,
        last_name,
        reference,
        jersey_number,
        position,
        primary_position,
      } = p;
      const { points, rebounds, assists } = p.average || {};
      const total = p.total || {};
      return {
        id,
        full_name: full_name || [first_name, last_name].filter(Boolean).join(' '),
        reference,
        jersey_number,
        position,
        primary_position,
        team: data.id,
        average: { points, rebounds, assists },
        total: {
          games_played: total.games_played,
          points: total.points,
          rebounds: total.rebounds,
          assists: total.assists,
        },
      };
    })
    .sort(
      (a, b) => (b.average.points ?? -1) - (a.average.points ?? -1) || a.id.localeCompare(b.id)
    );
}

export async function playerPage(url, read, cache) {
  const params = url.searchParams;
  const page = params.get('page') ?? '1',
    team = params.get('team') ?? 'all',
    position = params.get('position') ?? 'all',
    text = params.get('query') ?? '',
    season = params.get('season'),
    stage = params.get('stage') || 'REG';
  if (
    !/^[1-9]\d{0,2}$/.test(page) ||
    !['G', 'F', 'C', 'all'].includes(position) ||
    text.length > 100
  )
    return respond({ error: 'Invalid player filters or page.' }, 400);
  const query = fold(text),
    offset = (Number(page) - 1) * size;
  let cold = 0;
  async function feed(path) {
    return read(path, () => {
      cold++;
    });
  }
  const hierarchy = await feed('league/hierarchy.json');
  if (!hierarchy.ok) return hierarchy;
  const { data } = await hierarchy.json();
  const clubs = (data.conferences || [])
    .flatMap((c) => (c.divisions || []).flatMap((d) => d.teams || []))
    .filter((t) => t.alias && t.id)
    .map(({ id, alias, name, market, reference }) => ({ id, alias, name, market, reference }))
    .sort(
      (a, b) =>
        (a.market + ' ' + a.name).localeCompare(b.market + ' ' + b.name, 'en') ||
        a.id.localeCompare(b.id)
    );
  if (!clubs.length) return respond({ error: 'Team directory unavailable.' }, 503);
  const targets = team === 'all' ? clubs : clubs.filter((t) => t.id === team);
  if (!targets.length) return respond({ error: 'Invalid team.' }, 400);
  const seen = new Set(),
    rows = [];
  let count = 0,
    hasNext = false;
  // Read compact blocks from KV once visited. Never cache a partial page or
  // a user search. A team filter goes straight to that team's statistics.
  const prefix = 'seasons/' + season + '/' + stage + '/teams/';
  const blockSize = 5;
  outer: for (let start = 0; start < targets.length; start += blockSize) {
    const block = targets.slice(start, start + blockSize);
    const key = prefix + block.map((t) => t.id).join('-');
    const cached = block.length > 1 ? await cache.get(key) : null;
    const built = [];
    for (const [i, t] of block.entries()) {
      const teamKey = prefix + t.id;
      let players = cached?.[i] ?? cache.peek(teamKey);
      if (!players) {
        // Bound cold searches to short requests. The next request resumes
        // from already cached blocks. No player data goes to the UI yet.
        if (cold >= 6) return respond({ pending: true }, 202);
        const response = await feed(prefix + t.id + '/statistics.json');
        if (!response.ok && response.status !== 404) return response;
        if (response.ok) {
          const { data: stats } = await response.json();
          if (stats?.id !== t.id || !Array.isArray(stats.players))
            return respond({ error: 'Invalid team statistics.' }, 502);
          players = summaries(stats);
          cache.remember(teamKey, players);
        } else players = [];
      }
      if (!cached) built.push(players);
      for (const p of players) {
        if (
          seen.has(p.id) ||
          (query && !fold(p.full_name).includes(query)) ||
          (position !== 'all' && !(p.position || p.primary_position || '').includes(position))
        )
          continue;
        seen.add(p.id);
        if (count++ < offset) continue;
        if (rows.length === size) {
          hasNext = true;
          break outer;
        }
        rows.push(p);
      }
    }
    if (!cached && block.length > 1 && built.every((list) => list.length)) cache.put(key, built);
  }
  return respond({
    data: {
      players: rows,
      page: Number(page),
      hasNext,
      ...(params.get('clubs') === '1' ? { clubs } : {}),
    },
  });
}
