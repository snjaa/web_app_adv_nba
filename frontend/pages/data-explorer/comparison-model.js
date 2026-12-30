const list = (text) => text.trim().split(/\s+/);
const shooting = list(
  'field_goals_pct field_goals_made field_goals_att two_points_pct two_points_made two_points_att three_points_pct three_points_made three_points_att free_throws_pct free_throws_made free_throws_att rim_pct restricted_pct paint_pct mid_pct corner_pct arc_pct effective_fg_pct true_shooting_pct three_rate_pct'
);
const categories = {
  Overview: list(
    'points rebounds assists steals blocks turnovers personal_fouls allowed margin games_played wins losses win_pct rank home_pct road_pct last_10_pct streak'
  ),
  Offense: list(
    'points offensive_rating ppp pace field_goals_att three_points_att free_throws_att off_rebounds ore_pct assists assist_pct ato points_in_paint fast_break_pts second_chance_pts bench_points points_off_turnovers'
  ),
  Defense: list(
    'defensive_rating allowed opp_fg_pct opp_three_pct opp_fta opp_reb opp_ast forced steals blocks def_rebounds dre_pct opp_paint opp_fast'
  ),
  Shooting: shooting,
  Advanced: list(
    'offensive_rating defensive_rating net_rating pace possessions effective_fg_pct turnover_pct ore_pct ft_rate_pct assist_pct rebound_pct margin true_shooting_pct'
  ),
};
const playerCategories = {
  Overview: list(
    'points rebounds assists steals blocks turnovers personal_fouls minutes field_goals_pct three_points_pct free_throws_pct plus_minus games_played games_started double_doubles triple_doubles'
  ),
  Offense: list(
    'points per36 field_goals_made field_goals_att three_points_made three_points_att free_throws_made free_throws_att off_rebounds points_in_paint fast_break_pts second_chance_pts assists ato usage_pct created court_offense'
  ),
  Defense: list(
    'def_rebounds steals blocks personal_fouls stocks court_defense dre_pct steal_pct block_pct'
  ),
  Shooting: shooting,
  Advanced: list(
    'true_shooting_pct effective_fg_pct turnover_pct three_rate_pct ft_rate_pct usage_pct player_ast_pct rebound_pct court_offense court_defense court_net court_ppp pr pa ra pra game_score'
  ),
};
const neutralKeys = list(
  'games_played games_started minutes pace field_goals_att two_points_att three_points_att free_throws_att possessions three_rate_pct'
);
const lowerKeys = list(
  'turnovers personal_fouls losses rank allowed defensive_rating turnover_pct opp_fg_pct opp_three_pct opp_fta opp_reb opp_ast opp_paint opp_fast court_defense'
);
const extra = {
  restricted_pct: 'Restricted area %',
  created: 'Points from assists',
  usage_pct: 'Usage %',
  player_ast_pct: 'Assist %',
  steal_pct: 'Steal %',
  block_pct: 'Block %',
  court_offense: 'On-court offensive rating',
  court_defense: 'On-court defensive rating',
  court_net: 'On-court net rating',
  court_ppp: 'On-court points per possession',
  games_played: 'Games played',
  games_started: 'Starts',
  minutes: 'Minutes',
  plus_minus: 'Plus/minus',
  double_doubles: 'Double-doubles',
  triple_doubles: 'Triple-doubles',
  per36: 'Points per 36 minutes',
  field_goals_made: 'Field goals made',
  field_goals_att: 'Field goal attempts',
  two_points_att: 'Two-point attempts',
  three_points_att: 'Three-point attempts',
  free_throws_att: 'Free throw attempts',
  second_chance_pts: 'Second-chance points',
  ato: 'Assists per turnover',
  stocks: 'Steals + blocks',
  rim_pct: 'At rim %',
  paint_pct: 'In the paint %',
  mid_pct: 'Mid-range %',
  corner_pct: 'Corner three %',
  arc_pct: 'Above the break %',
  turnover_pct: 'Turnover %',
  three_rate_pct: '3PA / FGA',
  ft_rate_pct: 'FTA / FGA',
  pr: 'Points + rebounds',
  pa: 'Points + assists',
  ra: 'Rebounds + assists',
  pra: 'Points + rebounds + assists',
  game_score: 'Game Score',
  margin: 'Scoring margin',
  wins: 'Wins',
  losses: 'Losses',
  win_pct: 'Win %',
  rank: 'Conference rank',
  home_pct: 'Home record',
  road_pct: 'Road record',
  last_10_pct: 'Last 10',
  streak: 'Current streak',
  ppp: 'Points per possession',
  ore_pct: 'Offensive rebound %',
  assist_pct: 'Assisted baskets %',
  bench_points: 'Bench points',
  points_off_turnovers: 'Points off turnovers',
  opp_fg_pct: 'Opponent FG%',
  opp_three_pct: 'Opponent 3P%',
  opp_fta: 'Opponent FTA',
  opp_reb: 'Opponent rebounds',
  opp_ast: 'Opponent assists',
  forced: 'Forced turnovers',
  dre_pct: 'Defensive rebound %',
  opp_paint: 'Opponent paint points',
  opp_fast: 'Opponent fast break points',
  possessions: 'Possessions',
  rebound_pct: 'Rebound %',
};
const seasonOnly = list(
  'games_played games_started wins losses rank win_pct home_pct road_pct last_10_pct streak double_doubles triple_doubles'
);
const finite = Number.isFinite;
const ratio = (m, a) => (finite(m) && finite(a) && a > 0 ? m / a : null);
const sum = (...v) => (v.every(finite) ? v.reduce((a, b) => a + b) : undefined);
const difference = (a, b) => (finite(a) && finite(b) ? a - b : undefined);

function rates(v, t) {
  for (const [key, feed] of Object.entries({
    field_goals: 'field_goals',
    two_points: 'two_points',
    three_points: 'three_points',
    free_throws: 'free_throws',
    rim: 'field_goals_at_rim',
    restricted: 'restricted',
    paint: 'points_in_paint',
    mid: 'field_goals_at_midrange',
    corner: 'corner',
    arc: 'arc',
  })) {
    const n = t[feed + '_att'];
    if (finite(n)) v[key + '_pct'] = ratio(t[feed + '_made'], n);
    else if (finite(t[feed + '_pct'])) v[key + '_pct'] = t[feed + '_pct'];
  }
  const {
    field_goals_att: fga,
    field_goals_made: fg,
    three_points_made: three,
    free_throws_att: fta,
    turnovers: to,
  } = t;
  const tsa = sum(fga, 0.44 * fta) ?? t.true_shooting_att;
  v.true_shooting_pct = ratio(t.points, 2 * tsa) ?? (tsa == null ? t.true_shooting_pct : null);
  v.effective_fg_pct =
    ratio(sum(fg, 0.5 * three), fga) ?? (fga == null ? t.effective_fg_pct : null);
  v.ato = ratio(t.assists, to);
  v.turnover_pct = ratio(to, sum(fga, 0.44 * fta, to));
  v.three_rate_pct = ratio(t.three_points_att, fga);
  v.ft_rate_pct = ratio(fta, fga);
  v.off_rebounds = v.offensive_rebounds ?? v.off_rebounds;
  v.def_rebounds = v.defensive_rebounds ?? v.def_rebounds;
  return v;
}
export function teamValues(data, record) {
  const { average = {}, total: t = {} } = data?.own_record || {};
  const { average: o = {}, total: ot = {} } = data?.opponents || {};
  // Use the same base totals for rates, per-game counts and scoring mix.
  const perGame = (avg, total) => {
    const out = { ...avg };
    if (total.games_played > 0)
      for (const key of [
        'points',
        'rebounds',
        'assists',
        'steals',
        'blocks',
        'turnovers',
        'personal_fouls',
        'offensive_rebounds',
        'defensive_rebounds',
        'field_goals_made',
        'field_goals_att',
        'two_points_att',
        'two_points_made',
        'three_points_made',
        'three_points_att',
        'free_throws_att',
        'free_throws_made',
        'points_in_paint',
        'fast_break_pts',
        'second_chance_pts',
        'bench_points',
        'points_off_turnovers',
      ]) {
        if (finite(total[key])) out[key] = total[key] / total.games_played;
      }
    return rates(out, total);
  };
  const v = perGame(average, t),
    opp = perGame(o, ot);
  v.points ??= record?.points_for;
  v.allowed = opp.points ?? record?.points_against;
  v.margin = difference(v.points, v.allowed);
  for (const key of ['offensive_rating', 'defensive_rating', 'net_rating', 'pace'])
    v[key] = t[key] ?? average[key];
  if (!finite(v.pace)) v.pace = ratio(120 * sum(t.possessions, t.opponent_possessions), t.minutes);
  v.possessions = ratio(t.possessions, t.games_played);
  v.ppp = ratio(t.points, t.possessions);
  v.assist_pct = ratio(t.assists, t.field_goals_made);
  v.ore_pct = ratio(t.offensive_rebounds, sum(t.offensive_rebounds, ot.defensive_rebounds));
  v.dre_pct = ratio(t.defensive_rebounds, sum(t.defensive_rebounds, ot.offensive_rebounds));
  v.rebound_pct = ratio(t.rebounds, sum(t.rebounds, ot.rebounds));
  Object.assign(v, {
    opp_fg_pct: opp.field_goals_pct,
    opp_three_pct: opp.three_points_pct,
    opp_fta: opp.free_throws_att,
    opp_reb: opp.rebounds,
    opp_ast: opp.assists,
    forced: opp.turnovers,
    opp_paint: opp.points_in_paint,
    opp_fast: opp.fast_break_pts,
  });
  const { wins, losses, rank, records = [], streak } = record || {};
  Object.assign(v, {
    wins,
    losses,
    rank: rank?.conference,
    games_played: sum(wins, losses) ?? t.games_played,
    win_pct: ratio(wins, sum(wins, losses)),
    formats: {},
  });
  for (const { record_type: k, wins: w, losses: l } of records) {
    if (!['home', 'road', 'last_10'].includes(k)) continue;
    v[k + '_pct'] = ratio(w, sum(w, l));
    v.formats[k + '_pct'] = w + '–' + l;
  }
  if (['win', 'loss'].includes(streak?.kind) && finite(streak.length)) {
    v.streak = streak.length * (streak.kind === 'win' ? 1 : -1);
    v.formats.streak = (v.streak > 0 ? 'W' : 'L') + streak.length;
  }
  return v;
}

// Estimate season opportunities separately for each stint before pooling them.
// Never scale a partial team archive up to a full league baseline.
function seasonContext(records, feeds) {
  if (!records?.size || !feeds) return;
  const parts = [];
  for (const [id, r] of records) {
    if (r.total?.games_played === 0) continue;
    const feed = feeds.get(id),
      a = feed?.own_record?.total,
      b = feed?.opponents?.total;
    if (!a || !b || !finite(r.total?.minutes) || !(a.minutes > 0)) return;
    const share = (5 * r.total.minutes) / a.minutes;
    parts.push({ share, a, b });
  }
  if (!parts.length) return;
  const total = (side, key) => sum(...parts.map((p) => p.share * p[side][key]));
  return {
    fga: total('a', 'field_goals_att'),
    fta: total('a', 'free_throws_att'),
    to: total('a', 'turnovers'),
    fg: total('a', 'field_goals_made'),
    opp2: total('b', 'two_points_att'),
    oppPoss: total('a', 'opponent_possessions'),
    reb: sum(total('a', 'rebounds'), total('b', 'rebounds')),
    dreb: sum(total('a', 'defensive_rebounds'), total('b', 'offensive_rebounds')),
  };
}
export function playerValues({ total: t = {}, average = {}, records }, feeds, court) {
  const v = rates({ ...average }, t);
  for (const k of seasonOnly) v[k] = t[k];
  v.plus_minus = ratio(difference(t.plus, t.minus), t.games_played) ?? average.plus_minus;
  v.per36 = ratio(36 * t.points, t.minutes);
  const ctx = court ?? seasonContext(records, feeds);
  if (ctx) {
    const share = (a, b) => {
      const n = ratio(a, b);
      return n > 1 ? null : n;
    };
    v.usage_pct = share(
      sum(t.field_goals_att, 0.44 * t.free_throws_att, t.turnovers),
      sum(ctx.fga, 0.44 * ctx.fta, ctx.to)
    );
    v.player_ast_pct = share(t.assists, difference(ctx.fg, t.field_goals_made));
    v.steal_pct = share(t.steals, ctx.oppPoss);
    v.block_pct = share(t.blocks, ctx.opp2);
    v.rebound_pct = share(t.rebounds, ctx.reb);
    v.dre_pct = share(t.defensive_rebounds, ctx.dreb);
    if (court) {
      v.court_offense = ratio(100 * ctx.pts, ctx.poss);
      v.court_defense = ratio(100 * ctx.allowed, ctx.oppPoss);
      v.court_net = difference(v.court_offense, v.court_defense);
      v.court_ppp = ratio(ctx.pts, ctx.poss);
    }
  }
  v.stocks = sum(v.steals, v.blocks);
  v.pr = sum(v.points, v.rebounds);
  v.pa = sum(v.points, v.assists);
  v.ra = sum(v.assists, v.rebounds);
  v.pra = sum(v.points, v.ra);
  v.game_score = sum(
    v.points,
    0.4 * v.field_goals_made,
    -0.7 * v.field_goals_att,
    -0.4 * difference(v.free_throws_att, v.free_throws_made),
    0.7 * v.off_rebounds,
    0.3 * v.def_rebounds,
    v.steals,
    0.7 * v.assists,
    0.7 * v.blocks,
    -0.4 * v.personal_fouls,
    -v.turnovers
  );
  return v;
}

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
      const lower = lowerKeys.includes(key);
      const diff = values.includes(null) ? null : Math.abs(a - b);
      const neutral = neutralKeys.includes(key);
      const winner = !diff || neutral ? null : Number(lower ? b < a : b > a);
      const min = Math.min(0, a ?? 0, b ?? 0);
      const max = Math.max(0, a ?? 0, b ?? 0);
      const widths = values.map((v) =>
        v === null || max === min ? 0 : (100 * (v - min)) / (max - min)
      );
      const label = definitions[key]?.[0] ?? extra[key];
      const help =
        definitions[key]?.[1] ??
        {
          usage_pct:
            'Share of team attempts and turnovers, weighting free throws by 0.44. Season opportunities are estimated from minutes per club.',
          player_ast_pct:
            'Assists divided by teammate baskets. Season opportunities are estimated from minutes per club.',
          court_defense: 'Opponent points per 100 estimated possessions with this player on court.',
          court_offense: 'Team points per 100 estimated possessions with this player on court.',
          court_net: 'On-court offensive rating minus defensive rating.',
          court_ppp: 'Team points per estimated possession during this player’s minutes.',
          created: 'Points scored directly off the player’s assists.',
          block_pct: 'Share of opponent two-point attempts blocked during this player’s minutes.',
          steal_pct: 'Steals per 100 estimated opponent possessions.',
          game_score:
            'Weighted box-score productivity, including shooting, rebounds, defense, fouls and turnovers.',
          turnover_pct: 'Turnovers divided by FGA + 0.44 × FTA + turnovers.',
          streak: 'Consecutive wins or losses. Winning streaks rank above losing streaks.',
          ore_pct: 'Own offensive rebounds as a share of available offensive rebounds.',
          dre_pct: 'Own defensive rebounds as a share of available defensive rebounds.',
          ft_rate_pct: 'Free throw attempts per 100 field goal attempts.',
          three_rate_pct: 'Percentage of field goal attempts taken from three.',
        }[key] ??
        (seasonOnly.includes(key)
          ? label + ' for this season.'
          : percent
            ? label + ' based on combined totals.'
            : label + ' per appearance in the selected period.');
      const display = [left, right].map((s, i) =>
        values[i] === null
          ? '—'
          : (s?.formats?.[key] ??
            values[i].toFixed(seasonOnly.includes(key) && !percent ? 0 : 1) + (percent ? '%' : ''))
      );
      rows.push({
        key,
        label,
        help,
        display,
        values,
        widths,
        percent,
        neutral,
        lower,
        winner,
        diff,
      });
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
    if (row.diff === null || row.neutral) continue;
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
