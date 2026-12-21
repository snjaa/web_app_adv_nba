// The scoreboard calendar skips idle days and uses Eastern game dates.
const base = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/';
const eastern = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

async function feed(path) {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw Error('ESPN feed unavailable');
  return response.json();
}

function bestPlayer(boxscore) {
  let best = null,
    bestScore = -Infinity;
  for (const { team, statistics } of boxscore?.players || []) {
    for (const group of statistics || []) {
      for (const { athlete, stats, didNotPlay } of group.athletes || []) {
        if (didNotPlay || !athlete?.displayName || !stats?.length) continue;
        const values = {};
        group.labels.forEach((label, i) => {
          const value = stats[i];
          if (/^\d+$/.test(value)) values[label] = Number(value);
          if (['FG', '3PT', 'FT'].includes(label) && /^\d+-\d+$/.test(value)) values[label] = value;
          if (label === '3PT' && /^\d+-\d+$/.test(value))
            values['3PM'] = Number(value.split('-')[0]);
        });
        if (!Number.isFinite(values.PTS)) continue;
        const { PTS, REB = 0, AST = 0, STL = 0, BLK = 0, TO = 0 } = values;
        const score = PTS + 1.2 * REB + 1.5 * AST + 2 * (STL + BLK) - TO;
        if (score <= bestScore) continue;
        bestScore = score;
        best = {
          id: athlete.id,
          name: athlete.displayName,
          photo: athlete.headshot?.href,
          position: athlete.position?.abbreviation,
          jersey: athlete.jersey,
          team: team.displayName,
          alias: team.abbreviation,
          logo: team.logo,
          stats: values,
        };
      }
    }
  }
  return best;
}

export async function recentPerformances(now = new Date()) {
  const today = eastern.format(now);
  const games = new Map();
  let date = today;
  // Usually only today and the previous game day are needed.
  for (let reads = 0; games.size < 3 && reads < 10; reads++) {
    const board = await feed('scoreboard?dates=' + date.replaceAll('-', ''));
    if (!Array.isArray(board.events)) throw Error('Invalid scoreboard');
    for (const event of board.events) {
      if (
        !event.status?.type?.completed ||
        event.status.type.name !== 'STATUS_FINAL' ||
        !/^\d+$/.test(event.id) ||
        !Number.isFinite(Date.parse(event.date))
      )
        continue;
      const sides = event.competitions?.[0]?.competitors || [];
      const ordered = ['away', 'home']
        .map((role) => sides.find((s) => s.homeAway === role))
        .filter(Boolean);
      const line = ordered.map((side) =>
        [side.team?.abbreviation, side.score].filter(Boolean).join(' ')
      );
      games.set(event.id, {
        id: event.id,
        sides: ordered.map((s) => ({
          alias: s.team?.abbreviation,
          logo: s.team?.logo,
          score: s.score,
        })),
        date: event.date,
        matchup: line.join(' · ') || event.shortName,
      });
    }
    const prior = (board.leagues?.[0]?.calendar || [])
      .filter((d) => typeof d === 'string')
      .map((d) => d.slice(0, 10))
      .filter((d) => d < date && /^\d{4}-\d{2}-\d{2}$/.test(d))
      .sort()
      .reverse();
    const previous = new Date(Date.parse(date + 'T00:00:00Z') - 86400000);
    date = prior[0] || previous.toISOString().slice(0, 10);
    // A preseason calendar can begin before any games in that season are final.
    // The June scoreboard carries the preceding season's playoff calendar.
    if (!prior.length && reads >= 2 && previous.getUTCMonth() >= 6 && previous.getUTCMonth() <= 9)
      date = previous.getUTCFullYear() + '-06-30';
  }
  const latest = [...games.values()]
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || b.id.localeCompare(a.id))
    .slice(0, 3);
  const items = await Promise.all(
    latest.map(async (game) => {
      try {
        const { boxscore } = await feed('summary?event=' + game.id);
        return { ...game, player: bestPlayer(boxscore) };
      } catch {
        return { ...game, player: null };
      }
    })
  );
  return { games: items };
}
