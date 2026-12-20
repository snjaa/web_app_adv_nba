// The feeds publish per-game values at display precision. For traded players
// use combined totals instead, so short stints don't get equal weight.
export function seasonAverages(player) {
  const records = [...player.records.values()];
  if (records.length === 1) return { ...player.average, ...records[0].average };
  const averages = { ...player.average };
  for (const key of Object.keys(averages)) {
    if (records.some(({ total }) => total?.games_played > 0 && !Number.isFinite(total[key])))
      averages[key] = null;
  }
  return averages;
}

const valid = (v) => Number.isFinite(v) && v > 0;

export function matchupData(teams, feeds, standings) {
  const against = new Map(standings.map((team) => [team.id, team.points_against]));
  const opponents = teams.map(({ id, alias, market, name }) => {
    const points = feeds.get(id)?.opponents?.average?.points;
    const allowed = valid(points) ? points : against.get(id);
    return {
      id,
      alias,
      name: [market, name].filter(Boolean).join(' ') || alias,
      allowed: valid(allowed) ? allowed : null,
    };
  });
  const ranked = opponents.filter((t) => t.allowed !== null).sort((a, b) => a.allowed - b.allowed);
  // Never present the average of a partially loaded conference as the league average.
  const mean =
    ranked.length && ranked.length === teams.length
      ? ranked.reduce((sum, t) => sum + t.allowed, 0) / ranked.length
      : null;
  const baseline = Math.min(102, Math.floor(ranked[0]?.allowed ?? 102) - 1);
  const range = Math.max(25, (ranked.at(-1)?.allowed ?? baseline) - baseline);
  return { opponents, ranked, mean, baseline, range };
}

export function project(averages, allowed, mean) {
  const factor =
    valid(allowed) && valid(mean) ? Math.min(1.15, Math.max(0.85, allowed / mean)) : null;
  const scoring = [
    ['points', 'Points'],
    ['three_points_made', '3PT made'],
    ['two_points_made', '2PT made'],
    ['free_throws_made', 'FT made'],
  ];
  const other = [
    ['rebounds', 'Rebounds'],
    ['assists', 'Assists'],
    ['steals', 'Steals'],
    ['blocks', 'Blocks'],
    ['turnovers', 'Turnovers'],
    ['personal_fouls', 'Fouls'],
  ];
  function row([key, label], adjust) {
    const season = Number.isFinite(averages[key]) ? averages[key] : null;
    const value = adjust ? (season !== null && factor !== null ? season * factor : null) : season;
    const projected = Number.isFinite(value) ? value : null;
    const decimals = key === 'points' ? 1 : 2;
    const change =
      adjust && projected !== null
        ? Number(projected.toFixed(decimals)) - Number(season.toFixed(decimals))
        : null;
    return { label, season, projected, change, decimals };
  }
  return {
    factor,
    scoring: scoring.map((entry) => row(entry, true)),
    other: other.map((entry) => row(entry, false)),
  };
}
