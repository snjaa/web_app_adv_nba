import {
  box,
  button,
  el,
  hero,
  heading,
  tabs,
  select,
  icon,
  portrait,
  categoryTable,
  empty,
  strip,
  mini,
  rings,
  names,
  glyphs,
  counter,
} from './detail-ui.js';
import { teamLine, teamGames, rosterRows, primary, person, number } from './detail-model.js';
import { trend } from './career-chart.js';
import { history, aggregate } from './compare-history.js';
import { searchKey } from './lineup-model.js';
import { dateLabel, lastFive, recentGames, showGame } from './team-games.js';
import { cache } from '../live-replay/game-feed.js';

function roster(ctx) {
  const { profile, stats, injuries, openPlayer } = ctx;
  const rows = rosterRows(profile, stats, injuries);
  const query = el('input', 'dv-control');
  query.placeholder = 'Search players';
  query.type = 'search';
  query.setAttribute('aria-label', query.placeholder);
  const positions = [...new Set(rows.map((r) => r.position).filter(Boolean))].sort();
  const position = select(
    'Roster position',
    [['', 'All positions'], ...positions.map((k) => [k, k])],
    '',
    () => table.refresh()
  );
  const leading = [
    ['name', 'Player', (r) => box('dv-player', portrait(r.player), el('strong', '', r.name))],
    ['position', 'Pos'],
    ['jersey', '#'],
    [
      'status',
      'Status',
      (r) => {
        const badge = el('span', 'dv-badge', r.status);
        badge.dataset.status = r.status;
        return badge;
      },
    ],
  ];
  const table = categoryTable({
    title: profile ? 'Roster' : 'Season players',
    count: true,
    sort: 'points',
    rows,
    leading,
    tools: [query, position],
    filter: (r) =>
      (!position.value || position.value === r.position) &&
      searchKey(r.name).includes(searchKey(query.value)),
    onPick: (row, tr) => openPlayer(row.player, tr.querySelector('button')),
  });
  query.oninput = () => table.refresh();
  if (!profile || !stats || stats.partial_archive)
    table.root.append(
      el(
        'p',
        'dv-foot',
        !profile
          ? 'Current roster unavailable. Showing players from the season feed.'
          : 'Season statistics are incomplete. Missing values are shown as dashes.'
      )
    );
  return table.root;
}
function leaders({ profile, stats, openPlayer }) {
  const rows = rosterRows(null, stats);
  const section = box('dv-leaders');
  for (const k of [...primary.slice(0, 5), 'three_points_made']) {
    const best = rows
      .filter((r) => Number.isFinite(r[k]) && r.games_played > 0)
      .sort((a, b) => b[k] - a[k] || b.games_played - a.games_played)[0];
    if (!best) continue;
    const p = { ...best.player, ...profile?.players?.find((p) => p.id === best.player.id) };
    const b = button('', () => openPlayer(p, b), 'dv-leader');
    b.append(
      portrait(p),
      box(
        '',
        box('dv-stat-label', icon(glyphs[k]), names[k]),
        counter(best[k], k),
        el(
          'strong',
          '',
          [person(p), p.jersey_number != null ? '#' + p.jersey_number : null]
            .filter(Boolean)
            .join(' · ')
        )
      )
    );
    section.append(b);
  }
  if (!section.children.length) return empty('No season leaders available.');
  return box(
    'dv-stack',
    heading(
      'Team leaders',
      'trophy',
      el(
        'small',
        'dv-caption',
        stats.partial_archive
          ? 'Per game · available players only'
          : 'Per game · season participants'
      )
    ),
    section
  );
}
const mean = (values) =>
  values.length && values.every(Number.isFinite)
    ? values.reduce((a, b) => a + b, 0) / values.length
    : null;
function bar(label, value, max, text) {
  const fill = el('i');
  fill.style.width = (max > 0 ? Math.max(0, (value / max) * 100) : 0) + '%';
  const line = box('dv-bar', el('span', '', label), box('', fill), el('b', '', text));
  line.title = label + ' · ' + text;
  return line;
}
function venues(rows, line) {
  const panel = box('dv-panel', heading('Home vs away', 'dashboard'));
  for (const [venue, k] of [
    ['Home', 'home_pct'],
    ['Away', 'road_pct'],
  ]) {
    const list = rows.filter((r) => r.venue === venue && r.result);
    const wins = list.filter((r) => r.result === 'W').length;
    const rate = line?.[k] ?? (list.length ? wins / list.length : null);
    const record = line?.formats?.[k] ?? (list.length ? wins + '–' + (list.length - wins) : '');
    panel.append(bar(venue, rate, 1, [record, number(rate, k)].filter(Boolean).join(' · ')));
  }
  return panel;
}
function comparisons(ctx, values) {
  const { standings, teamData } = ctx;
  const league = standings.map((s) => teamLine(teamData.get(s.id), s));
  const panel = box('dv-panel');
  const options = [...primary, 'allowed'].filter(
    (k) =>
      Number.isFinite(values[k]) &&
      league.length === 30 &&
      league.every((v) => Number.isFinite(v[k]))
  );
  if (!options.length) return null;
  const body = box('');
  function draw(k) {
    const weighted = league.every((v) => v.games_played > 0);
    const avg = weighted
        ? league.reduce((sum, v) => sum + v[k] * v.games_played, 0) /
          league.reduce((sum, v) => sum + v.games_played, 0)
        : mean(league.map((v) => v[k])),
      max = Math.max(values[k], avg);
    body.replaceChildren(
      bar(ctx.team.alias, values[k], max, number(values[k], k)),
      bar('NBA season', avg, max, number(avg, k))
    );
  }
  panel.append(
    heading(
      'League comparison',
      'standings',
      select(
        'Compare with league',
        options.map((k) => [k, names[k]]),
        options[0],
        draw
      )
    ),
    body
  );
  draw(options[0]);
  return panel;
}
function quarters(ctx, rows) {
  const lines = rows
    .map(
      ({ game, side }) =>
        ctx.periods.get(game.id) ||
        game[side]?.scoring ||
        cache.get('summary' + game.id)?.[side]?.scoring
    )
    .filter((a) => a?.length >= 4 && a.slice(0, 4).every((v) => Number.isFinite(v.points)));
  const panel = box(
    'dv-panel',
    heading(
      'Points by quarter',
      'clock',
      el('small', 'dv-caption', lines.length + ' of ' + rows.length + ' games')
    )
  );
  if (!lines.length) {
    panel.append(empty('Quarter scores unavailable.'));
    return panel;
  }
  const data = [0, 1, 2, 3].map((i) => mean(lines.map((a) => a[i].points)));
  data.forEach((v, i) => panel.append(bar('Q' + (i + 1), v, Math.max(...data), v.toFixed(1))));
  return panel;
}

function dashboard(ctx, games, season, open) {
  const root = box('dv-stack'),
    content = box('dv-stack');
  const complete = games.filter((g) => g.result);
  const options = [
    ['Season', 'Season'],
    ...[5, 10].filter((n) => complete.length >= n).map((n) => [n, 'Last ' + n]),
  ];
  const range = tabs('Team statistics range', options, draw);
  root.append(heading('Team stats', 'standings', options.length > 1 ? range : null), content);
  let request;
  function draw(key) {
    request?.abort();
    request = new AbortController();
    const signal = AbortSignal.any([request.signal, ctx.signal]);
    const full = key === 'Season',
      rows = full ? complete : complete.slice(0, key);
    const trendRows = rows
      .slice(0, 10)
      .reverse()
      .map((r) => ({
        ...r,
        label: dateLabel(r.date) + ' · ' + (r.opponent?.alias || r.against),
        axis: dateLabel(r.date),
      }));
    const chart = box(
      'dv-panel',
      heading(
        'Scoring trend',
        'predict',
        el('small', 'dv-caption', trendRows.length === 1 ? '1 game' : 'Last ' + trendRows.length)
      ),
      trend(trendRows, ['scored', 'allowed'], open, (v) => String(+v.toFixed(1))),
      box('dv-legend', el('span', '', 'Scored'), el('span', '', 'Allowed'))
    );
    if (trendRows.length === 1) {
      const row = trendRows[0],
        max = Math.max(row.scored, row.allowed);
      chart.replaceChildren(
        heading(
          'Scoring',
          'predict',
          button(dateLabel(row.date) + ' · ' + row.against, () => open(row))
        ),
        bar('Scored', row.scored, max, row.scored),
        bar('Allowed', row.allowed, max, row.allowed)
      );
    } else if (!trendRows.length)
      chart.replaceChildren(
        heading('Scoring trend', 'predict'),
        empty('No completed games available.')
      );
    const scores = {
      points: mean(rows.map((g) => g.scored)),
      allowed: mean(rows.map((g) => g.allowed)),
      margin: mean(rows.map((g) => g.diff)),
    };
    const detail = box('dv-stack');
    const progress = el('small', 'dv-caption');
    progress.setAttribute('role', 'status');
    function paint(values) {
      const summary = box('dv-panel', strip(values, null, true));
      const split = box(
        'dv-panel',
        heading('Shooting splits', 'target'),
        rings(values),
        mini(values, ['effective_fg_pct', 'true_shooting_pct'])
      );
      const advanced = box(
        'dv-panel',
        heading('Advanced statistics', 'predict'),
        mini(values, [
          'offensive_rating',
          'defensive_rating',
          'net_rating',
          'pace',
          'ato',
          'ore_pct',
          'dre_pct',
        ])
      );
      const compare = comparisons(ctx, values);
      const places = venues(rows, full ? season : null);
      const secondary = box('dv-pair', places, compare);
      if (!compare) secondary.className = 'dv-stack';
      const q = box('');
      ctx.updateQuarters = () => {
        const panel = quarters(ctx, rows);
        const load = button('Load recent splits', () => {
          load.disabled = true;
          loadLogs(rows.slice(0, 10));
        });
        if (
          full &&
          rows.length &&
          !rows
            .slice(0, 10)
            .every(
              (r) =>
                ctx.periods.has(r.game.id) ||
                r.game[r.side]?.scoring?.length ||
                cache.get('summary' + r.game.id)?.[r.side]?.scoring?.length
            )
        )
          panel.append(load);
        q.replaceChildren(panel);
      };
      ctx.updateQuarters();
      detail.replaceChildren(summary, box('dv-pair', chart, split), advanced, secondary, q);
    }
    content.replaceChildren(detail, progress);
    paint(full ? season : scores);
    async function loadLogs(target) {
      progress.textContent = 'Loading game statistics…';
      const logs = await history(
        target.map((r) => r.game),
        signal,
        ctx.archive,
        (logs, failed) => {
          progress.textContent =
            'Checking games · ' + (logs.length + failed) + ' / ' + target.length;
        }
      ).catch(() => []);
      if (signal.aborted) return;
      for (const log of logs) ctx.periods.set(log.g.id, log.entries[ctx.team.id].periods);
      const all = logs.length === target.length;
      paint(full ? season : all ? aggregate(logs, ctx.team.id) : scores);
      progress.textContent = all
        ? full
          ? 'Quarter breakdown uses available games.'
          : 'Ratings and pace use estimated possessions.'
        : 'Complete play-by-play unavailable. Only verified results are shown.';
      if (!all && !full) progress.append(button('Retry', () => loadLogs(target)));
    }
    if (!full) loadLogs(rows);
  }
  draw('Season');
  return root;
}
export function teamDetail(area, ctx) {
  const { team, profile, stats, record, schedule } = ctx;
  const values = teamLine(stats, record);
  const conference = profile?.conference?.name || record?.conference || team.conference;
  const division = profile?.division?.name || record?.division || team.division;
  const coach = profile?.coaches?.find((c) => /head coach|^hc$/i.test(c.position));
  const tag =
    [
      conference && conference.replace(/ conference$/i, '') + ' Conference',
      division && division.replace(/ division$/i, '') + ' Division',
    ]
      .filter(Boolean)
      .join(' · ') || team.alias;
  const bio = [
    box('dv-inline', icon('dashboard'), team.venue?.name || 'Arena unavailable'),
    box('dv-inline', icon('account'), coach ? person(coach) : 'Head coach unavailable'),
  ];
  const rank = values.rank
    ? '#' +
      values.rank +
      ' ' +
      (/^east/i.test(conference) ? 'East' : /^west/i.test(conference) ? 'West' : '')
    : '—';
  const facts = [
    [
      'Record',
      Number.isFinite(values.wins) && Number.isFinite(values.losses)
        ? values.wins + '–' + values.losses
        : '—',
    ],
    ['Win rate', number(values.win_pct, 'win_pct')],
    ['Conf. rank', rank],
    ['Streak', values.formats.streak],
  ];
  const games = teamGames(schedule, team.id);
  ctx.periods = new Map();
  const open = (row) => showGame(area, row, ctx);
  const panels = new Map(),
    body = box('dv-stack');
  function show(k) {
    if (!panels.has(k))
      panels.set(
        k,
        [
          () => roster(ctx),
          () => dashboard(ctx, games, values, open),
          () => recentGames(games, open),
          () => leaders(ctx),
        ][k]()
      );
    body.replaceChildren(panels.get(k));
  }
  const nav = tabs(
    'Team details',
    [
      [0, 'Roster', 'players'],
      [1, 'Team Stats', 'standings'],
      [2, 'Recent Games', 'replays'],
      [3, 'Team Leaders', 'trophy'],
    ],
    show
  );
  area.append(
    hero(team, null, tag, bio, facts),
    box('dv-nav', nav, games.length ? lastFive(games, open) : null),
    body
  );
  show(0);
}
