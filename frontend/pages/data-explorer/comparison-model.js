const categories = {
  Overview: ['points', 'rebounds', 'assists', 'steals', 'blocks', 'turnovers', 'personal_fouls'],
  Offense: ['points', 'assists', 'off_rebounds', 'turnovers', 'fast_break_pts', 'points_in_paint'],
  Defense: ['def_rebounds', 'steals', 'blocks', 'allowed'],
  Shooting: ['field_goals_pct', 'three_points_pct', 'two_points_pct', 'free_throws_pct'],
  Advanced: ['offensive_rating', 'defensive_rating', 'net_rating', 'pace', 'true_shooting_pct'],
};

const playerCategories = {
  ...categories,
  Shooting: [...categories.Shooting, 'three_points_made', 'two_points_made', 'free_throws_made'],
  Advanced: ['true_shooting_pct', 'effective_fg_pct'],
};

const definitions = {
  points: ['Points', 'Points scored per game.'],
  rebounds: ['Rebounds', 'Missed shots recovered per game.'],
  assists: ['Assists', 'Passes leading directly to a basket.'],
  steals: ['Steals', 'Times a defender takes the ball away.'],
  blocks: ['Blocks', 'Opponent shots stopped by a defender.'],
  turnovers: ['Turnovers', 'Possessions lost before a shot.'],
  personal_fouls: ['Personal fouls', 'Illegal contact called against the team.'],
  off_rebounds: ['Offensive rebounds', 'Own misses recovered for another chance.'],
  def_rebounds: ['Defensive rebounds', 'Opponent misses recovered by the defense.'],
  fast_break_pts: ['Fast break points', 'Points scored before the defense sets up.'],
  points_in_paint: ['Points in the paint', 'Points scored inside the lane near the basket.'],
  allowed: ['Opponent points', 'Points allowed per game.'],
  field_goals_pct: ['Field goal %', 'Share of all shots from the floor made.'],
  three_points_pct: ['Three-point %', 'Share of attempts made from beyond the arc.'],
  two_points_pct: ['Two-point %', 'Share of two-point attempts made.'],
  free_throws_pct: ['Free throw %', 'Share of free throws made.'],
  offensive_rating: ['Offensive rating', 'Points scored per 100 possessions.'],
  defensive_rating: ['Defensive rating', 'Points allowed per 100 possessions.'],
  net_rating: ['Net rating', 'Points scored minus points allowed per 100 possessions.'],
  pace: ['Pace', 'Possessions per 48 minutes. A faster pace means more possessions.'],
  three_points_made: ['Threes made', 'Shots made from beyond the arc per game.'],
  two_points_made: ['Two-pointers made', 'Two-point baskets per game.'],
  free_throws_made: ['Free throws made', 'Free throws made per game.'],
  effective_fg_pct: [
    'Effective field goal %',
    'Field goal accuracy adjusted for the extra point on threes.',
  ],
  true_shooting_pct: ['True shooting %', 'Scoring efficiency including threes and free throws.'],
};

export function teamValues(data) {
  const { average = {}, total = {} } = data?.own_record || {};
  const values = { ...average, allowed: data?.opponents?.average?.points };
  for (const key of [...categories.Shooting, ...categories.Advanced]) {
    values[key] = total[key] ?? average[key];
  }
  if (
    !Number.isFinite(values.pace) &&
    total.minutes > 0 &&
    [total.possessions, total.opponent_possessions, total.minutes].every(Number.isFinite)
  ) {
    // Team minutes include all five players and overtime.
    values.pace = (((total.possessions + total.opponent_possessions) / 2) * 240) / total.minutes;
  }
  return values;
}

export function playerValues({ total, average }) {
  const values = {
    ...average,
    off_rebounds: average.offensive_rebounds,
    def_rebounds: average.defensive_rebounds,
  };
  for (const key of categories.Shooting) {
    if (key.endsWith('_pct')) values[key] = total[key];
  }
  if (total.true_shooting_att > 0 && Number.isFinite(total.points))
    values.true_shooting_pct = total.points / (2 * total.true_shooting_att);
  if (
    total.field_goals_att > 0 &&
    [total.field_goals_made, total.three_points_made].every(Number.isFinite)
  )
    values.effective_fg_pct =
      (total.field_goals_made + 0.5 * total.three_points_made) / total.field_goals_att;
  return values;
}

export function comparisonGroups(left, right, kind = 'team') {
  const groups = {};
  for (const [group, keys] of Object.entries(kind === 'player' ? playerCategories : categories)) {
    const rows = [];
    for (const key of keys) {
      const percent = key.endsWith('_pct');
      const values = [left, right].map((side) =>
        Number.isFinite(side?.[key]) ? Math.round(side[key] * (percent ? 1000 : 10)) / 10 : null
      );
      if (values.every((v) => v === null)) continue;
      const [a, b] = values;
      const lower = ['turnovers', 'personal_fouls', 'allowed', 'defensive_rating'].includes(key);
      const diff = values.includes(null) ? null : Math.abs(a - b);
      const winner = !diff || key === 'pace' ? null : Number(lower ? b < a : b > a);
      const min = Math.min(0, a ?? 0, b ?? 0);
      const max = Math.max(0, a ?? 0, b ?? 0);
      const widths = values.map((v) =>
        v === null || max === min ? 0 : (100 * (v - min)) / (max - min)
      );
      const [label, help] = definitions[key];
      rows.push({ key, label, help, values, widths, percent, lower, winner, diff });
    }
    if (rows.length) groups[group] = rows;
  }
  return groups;
}

export function summarize(rows) {
  const leads = [0, 0];
  let ties = 0;
  const insights = [];
  for (const row of rows) {
    if (row.diff === null || row.key === 'pace') continue;
    if (!row.diff) {
      ties++;
      continue;
    }
    leads[row.winner]++;
    insights.push(row);
  }
  const relativeGap = (row) => row.diff / Math.max(...row.values.map(Math.abs));
  insights.sort((a, b) => relativeGap(b) - relativeGap(a));
  return { leads, ties, count: leads[0] + leads[1] + ties, insights: insights.slice(0, 3) };
}

export function recentMeetings(games, a, b) {
  const matches = new Map();
  for (const game of games || []) {
    const { home, away, home_points, away_points, scheduled, status } = game;
    if (
      !['complete', 'closed'].includes(status) ||
      !Number.isFinite(Date.parse(scheduled)) ||
      ![home_points, away_points].every((v) => Number.isInteger(v) && v >= 0) ||
      home_points === away_points
    )
      continue;
    if (home?.id === a && away?.id === b)
      matches.set(game.id || scheduled, { scheduled, scores: [home_points, away_points] });
    if (home?.id === b && away?.id === a)
      matches.set(game.id || scheduled, { scheduled, scores: [away_points, home_points] });
  }
  return [...matches.values()]
    .sort((x, y) => Date.parse(y.scheduled) - Date.parse(x.scheduled))
    .slice(0, 5);
}
