import { h, createRoot, useState, useMemo, useEffect } from '../../js/core/runtime.js';
import { active, clockOf, scores, stateOf } from '../live-replay/live-model.js';
import { mean } from '../data-explorer/projection-stats.js';
import { useFollowing } from './following-feed.js';
import { alias, opponent, projections, roundedPeriods } from './following-model.js';
import {
  tabs,
  button,
  div,
  glyph,
  metrics,
  colors,
  logo,
  face,
  flag,
  follow,
  identity,
  bio,
  fmt,
  diff,
  pct,
  date,
  manage,
  empty,
  gameLink,
} from './following-ui.js';

const section = (title, action) => div('fy-between fy-section', h('h3', null, title), action);
const link = (text, go) => button([text, glyph('next')], go);
const blank = (kind) =>
  empty(
    'No ' + kind + ' yet',
    'Follow your favorites to see their games and stats.',
    button('Add ' + (kind === 'teams' ? 'team' : 'player'), () => manage(kind, true), 'fy-cta')
  );
const status = (text) => h('span', { className: 'fy-status', 'data-live': active(text) }, text);
const upcoming = (x, g = x.next) =>
  [g.home.id === x.club.id ? 'vs' : 'at', alias(opponent(x.club, g)), '·', date(g, true)].join(' ');
const box = (s) =>
  [
    ['pts', 'PTS'],
    ['reb', 'REB'],
    ['ast', 'AST'],
  ]
    .filter(([k]) => Number.isFinite(s?.[k]))
    .map(([k, l]) => s[k] + ' ' + l)
    .join(' · ');
const tone = (n) => (n > 0 ? 'fy-good' : n < 0 ? 'fy-bad' : '');
const route = (id) => () => {
  window.navigate(id);
  window.scrollTo(0, 0);
};

function Spark({ values, labels, unit = 'PTS', busy = false }) {
  const [hover, show] = useState(-1);
  const chart = useMemo(() => {
    if (!values.length) return null;
    const floor = Math.min(...values),
      range = Math.max(...values) - floor;
    const points = values.map((v, i) => [
      values.length === 1 ? 50 : 6 + (i * 88) / (values.length - 1),
      range ? 27 - ((v - floor) * 21) / range : 17,
    ]);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 100 34');
    svg.setAttribute('aria-hidden', 'true');
    // Only numeric geometry is serialized. Labels are real focusable controls.
    svg.innerHTML =
      '<polygon points="' +
      points[0][0] +
      ',33 ' +
      points.join(' ') +
      ' ' +
      points.at(-1)[0] +
      ',33" fill="currentColor" opacity=".1"/><polyline points="' +
      points.join(' ') +
      '" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>' +
      points
        .map(
          ([x, y]) =>
            '<circle cx="' +
            x +
            '" cy="' +
            y +
            '" r="3" stroke="currentColor" stroke-width="1.8" fill="var(--surface)"/>'
        )
        .join('');
    return svg;
  }, [values.join(',')]);
  if (!values.length)
    return h(
      'span',
      { className: busy ? 'fy-skeleton' : 'fy-no-log' },
      busy ? 'Loading…' : 'No game log'
    );
  const text = (i) => labels[i] + ' · ' + values[i] + ' ' + unit;
  return h(
    'span',
    { className: 'fy-spark', onPointerLeave: () => show(-1) },
    chart,
    values.map((v, i) =>
      button('', () => show(i), '', {
        'aria-label': text(i),
        onFocus: () => show(i),
        onPointerEnter: () => show(i),
        onBlur: () => show(-1),
      })
    ),
    values[hover] != null && h('span', { role: 'tooltip' }, text(hover))
  );
}
const trend = (x, busy) =>
  h(Spark, {
    values: x.recent.map((s) => s.pts),
    labels: x.recent.map((s) => date(s.g) + ' vs ' + alias(opponent(x.club, s.g))),
    busy,
  });
function Game({ row }) {
  const { g, state, related, priority } = row;
  const pair = scores(g),
    scheduled = state === 'Scheduled',
    live = active(state);
  const names = related.filter((r) => r.source).map((x) => x.name);
  const title = (names.length ? names : related.map((r) => r.name)).join(' · ');
  const side = (t, k) =>
    h(
      'span',
      { className: 'fy-side' },
      logo(t),
      alias(t),
      !scheduled &&
        h(
          'b',
          {
            key: pair[k],
            className: pair[k] > pair[1 - k] && state === 'Final' ? 'fy-winner' : '',
          },
          pair[k]
        )
    );
  return button(
    [
      div(
        'fy-between',
        status(scheduled ? 'Upcoming' : state),
        h(
          'small',
          null,
          priority && glyph('bell'),
          live ? clockOf(g) || 'In progress' : date(g, scheduled)
        )
      ),
      div('fy-pair', side(g.away, 0), h('small', null, scheduled ? 'VS' : '–'), side(g.home, 1)),
      div(
        'fy-between fy-gamefoot',
        h('span', { title }, title),
        h('b', null, live ? 'Live stats' : scheduled ? 'Preview' : 'Recap', glyph('next'))
      ),
    ],
    () => gameLink(g),
    'fy-panel fy-game',
    { 'data-game': g.id }
  );
}
function Player({ x, detail, busy }) {
  const a = x.stats,
    g = x.live || x.next || x.finals[0];
  const last = x.recent.at(-1);
  const availability = !['Active', 'Unavailable', 'Two-way'].includes(x.status) ? x.status : null;
  const note =
    busy && !x.club
      ? 'Loading season…'
      : x.live
        ? [alias(opponent(x.club, g)), box(x.box) || clockOf(g)].filter(Boolean).join(' · ')
        : x.next
          ? upcoming(x)
          : last && last.g.id === g?.id
            ? box(last)
            : g
              ? date(g)
              : 'No game scheduled';
  const [first, ...rest] = x.name.split(' ');
  const length = Math.max(first.length, rest.join(' ').length);
  const name = length > 14 ? 'long' : length > 10 ? 'medium' : '';
  const open = () => CourtData.showPlayer(x.id);
  const delta = Number.isFinite(x.avg) && Number.isFinite(a.pts) ? x.avg - a.pts : null;
  return div(
    'tilt-track',
    div(
      'tilt-surface',
      h(
        'article',
        {
          className: 'fy-panel fy-player',
          style: colors(x.club),
          'data-player': x.id,
          onClick: (e) => {
            if (!e.target.closest('button,.fy-spark')) open();
          },
        },
        button(
          [
            logo(x.club, 'fy-mark'),
            face(x, true),
            h(
              'span',
              { className: 'fy-bio' },
              h('small', null, bio(x)),
              h('strong', { className: name }, first, ' ', h('span', null, rest.join(' ')))
            ),
          ],
          open,
          'fy-hero'
        ),
        flag(x, 'players', 'pinned'),
        div(
          'fy-numbers',
          metrics([
            ['PTS', fmt(a.pts)],
            ['REB', fmt(a.reb)],
            ['AST', fmt(a.ast)],
          ]),
          div(
            'fy-form',
            h(
              'small',
              null,
              x.recent.length === 1
                ? 'Latest · PTS'
                : x.recent.length && x.recent.length < 5
                  ? 'Last ' + x.recent.length + ' · PTS'
                  : 'Last 5 · PTS'
            ),
            trend(x, busy)
          )
        ),
        detail &&
          div(
            'fy-more',
            metrics([
              ['MIN', fmt(a.min)],
              ['STL', fmt(a.stl)],
              ['BLK', fmt(a.blk)],
              ['TO', fmt(a.to)],
              ['FG%', pct(a.fgPct)],
              ['3PT%', pct(a.threePct)],
              ['FT%', pct(a.ftPct)],
            ]),
            x.recent.length > 0 &&
              div(
                'fy-delta',
                h('strong', null, 'Last ' + x.recent.length + ' · '),
                ['pts', 'reb', 'ast']
                  .map((k) => fmt(mean(x.recent.map((r) => r[k]))) + ' ' + k.toUpperCase())
                  .join(' · '),
                Number.isFinite(delta) &&
                  h('span', { className: tone(delta) }, diff(delta) + ' PTS vs season')
              )
          ),
        div(
          'fy-foot',
          g && status(x.live ? 'Live' : x.next ? 'Next' : 'Final'),
          h('span', null, note, availability && h('b', null, ' · ' + availability)),
          follow(x, 'players', true)
        )
      )
    )
  );
}
function Team({ x, detail }) {
  const a = x.stats,
    form = x.results
      .filter((g) => g.result)
      .slice(0, 5)
      .reverse();
  const rate = Number.isFinite(a.win_pct) ? Math.round(100 * a.win_pct) : null;
  return h(
    'article',
    {
      className: 'fy-team',
      style: colors(x.club),
      'data-team': x.id,
      onClick: (e) => {
        if (!e.target.closest('button,.fy-spark')) CourtData.showTeam(x.id);
      },
    },
    div(
      'fy-teamtop',
      identity(x, false),
      div(
        'fy-record',
        h(
          'small',
          null,
          [form.length ? 'Last ' + form.length : 'Streak', a.formats.streak]
            .filter(Boolean)
            .join(' · ')
        ),
        div(
          'fy-wl',
          form.length
            ? form.map((r) =>
                h(
                  'b',
                  {
                    className: tone(r.diff),
                    title: date(r.game) + ' · ' + r.scored + '–' + r.allowed,
                  },
                  r.result
                )
              )
            : '—'
        )
      ),
      h(Spark, {
        values: form.map((r) => r.scored),
        labels: form.map((r) => date(r.game) + ' vs ' + alias(r.opponent)),
      }),
      h(
        'span',
        { className: 'fy-ring', style: { '--rate': (rate ?? 0) + '%' }, title: 'Win percentage' },
        h('strong', null, rate == null ? '—' : rate + '%')
      ),
      flag(x, 'teams', 'pinned'),
      detail && follow(x, 'teams', true)
    ),
    div(
      'fy-teamline',
      h(
        'span',
        null,
        fmt(a.points) + ' PPG · ' + fmt(a.allowed) + ' OPP · ',
        h('b', { className: tone(a.margin) }, diff(a.margin))
      ),
      x.next
        ? button('Next ' + upcoming(x), () => gameLink(x.next))
        : h('span', null, 'No upcoming game')
    ),
    detail &&
      div(
        'fy-teamdetail',
        metrics(
          [
            ['OFF RTG', fmt(a.offensive_rating)],
            ['DEF RTG', fmt(a.defensive_rating)],
            ['NET', diff(a.net_rating)],
            ['PACE', fmt(a.pace)],
            ['Home', a.formats.home_pct],
            ['Away', a.formats.road_pct],
            ['Last 10', a.formats.last_10_pct],
          ].filter(([, value]) => value && value !== '—')
        ),
        div(
          'fy-fixtures',
          div(
            '',
            h('strong', null, 'Recent results'),
            x.results.length
              ? x.results
                  .slice(0, 3)
                  .map((r) =>
                    button(
                      [
                        date(r.game) + ' · ' + alias(r.opponent),
                        h(
                          'b',
                          { className: tone(r.diff) },
                          r.result ? [r.result, r.scored + '–' + r.allowed].join(' ') : 'Final'
                        ),
                      ],
                      () => gameLink(r.game)
                    )
                  )
              : 'No results'
          ),
          div(
            '',
            h('strong', null, 'Upcoming schedule'),
            x.upcoming.length
              ? x.upcoming
                  .slice(0, 3)
                  .map((g) => button([upcoming(x, g), glyph('next')], () => gameLink(g)))
              : 'No upcoming games'
          )
        )
      )
  );
}
function Insights({ rows }) {
  const items = [];
  const game = rows.watch.find((r) => r.related.length > 1 && r.state !== 'Final');
  if (game)
    items.push([
      'arena',
      alias(game.g.away) + ' vs ' + alias(game.g.home),
      game.related.map((x) => x.name).join(' · '),
      () => gameLink(game.g),
    ]);
  const live = rows.players.find((x) => x.live && x.box);
  if (live) items.push(['live', live.name + ' · Live', box(live.box), () => gameLink(live.live)]);
  const form = rows.players
    .filter((x) => x.recent.length >= 2 && Number.isFinite(x.stats.pts))
    .map((x) => ({ ...x, d: x.avg - x.stats.pts }))
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  for (const x of form.slice(0, 1))
    items.push([
      'predict',
      x.name + ' · ' + fmt(x.avg) + ' PPG',
      diff(x.d) + ' points per game vs season over the last ' + x.recent.length + ' games.',
      () => CourtData.showPlayer(x.id),
    ]);
  for (const x of rows.clubs.filter((t) => t.stats.streak || t.results.length).slice(0, 2)) {
    const r = x.results[0],
      s = x.stats.streak;
    items.push([
      'shield',
      x.name,
      s
        ? 'On a ' + Math.abs(s) + '-game ' + (s > 0 ? 'winning' : 'losing') + ' streak.'
        : date(r.game) +
          ' vs ' +
          alias(r.opponent) +
          ' · ' +
          (r.result ? r.scored + '–' + r.allowed : 'Final'),
      () => CourtData.showTeam(x.id),
    ]);
  }
  for (const x of rows.players.filter((x) => x.recent.length).slice(0, 3)) {
    const last = x.recent.at(-1);
    items.push([
      'standings',
      x.name + ' vs ' + alias(opponent(x.club, last.g)),
      box(last),
      () => gameLink(last.g),
    ]);
  }
  return div(
    'fy-panel fy-insights',
    h('h3', null, 'Personal insights'),
    items.length
      ? items
          .slice(0, 3)
          .map(([img, title, body, onClick]) =>
            button(
              [
                glyph(img),
                h('span', null, h('strong', null, title), h('small', null, body)),
                glyph('next'),
              ],
              onClick,
              'fy-insight'
            )
          )
      : h(
          'p',
          null,
          rows.loading || rows.logsPending
            ? 'Checking recent results…'
            : 'Insights appear when game data is available.'
        )
  );
}
const projected = { pts: 'PTS', reb: 'REB', ast: 'AST', three: '3PM', ta: '3PA', min: 'MIN' };
function Projection({ x }) {
  const { model: m, weight } = x,
    a = m.full,
    delta = a.pts - x.stats.pts;
  const lines = Object.keys(projected).map((k) => roundedPeriods(m, k));
  const shares = [
    ['2PT', 2 * a.two],
    ['3PT', 3 * a.three],
    ['FT', a.ft],
  ];
  return h(
    'details',
    { className: 'fy-projection', style: colors(x.club) },
    h(
      'summary',
      null,
      face(x),
      h('span', null, h('strong', null, x.name), h('small', null, upcoming(x))),
      metrics([
        ...Object.entries(projected).map(([k, l]) => [l, fmt(a[k])]),
        ['Fatigue', Number.isFinite(a.load) ? fmt(a.load, 0) + '/100' : '—'],
        ['Δ PTS', h('b', { className: tone(delta) }, diff(delta))],
      ]),
      glyph('down')
    ),
    div(
      'fy-breakdown',
      h(
        'table',
        null,
        h(
          'thead',
          null,
          h(
            'tr',
            null,
            ['Period', ...Object.values(projected)].map((l) => h('th', null, l))
          )
        ),
        h(
          'tbody',
          null,
          ['Q1', 'Q2', 'Q3', 'Q4', 'Game', 'Season'].map((label, i) =>
            h(
              'tr',
              null,
              h('th', null, label),
              Object.keys(projected).map((k, j) =>
                h('td', null, fmt(i < 4 ? lines[j][i] : i === 4 ? a[k] : x.stats[k]))
              )
            )
          )
        )
      ),
      div(
        'fy-distribution',
        h('strong', null, 'Projected scoring mix'),
        div(
          'fy-stack',
          shares.map(([, v]) => h('i', { style: { flexGrow: v || 0 } }))
        ),
        shares.map(([l, v]) => h('small', null, l + ' ' + fmt(v) + ' PTS ')),
        h('p', null, 'FG ' + pct(a.fgPct) + ' · 3PT ' + pct(a.threePct) + ' · FT ' + pct(a.ftPct)),
        div('fy-between', 'Recent scoring', trend(x, false))
      )
    ),
    h(
      'details',
      { className: 'fy-math' },
      h('summary', null, 'How is this calculated?'),
      h(
        'p',
        null,
        (weight
          ? 'The projection blends ' +
            fmt(100 - weight * 100, 0) +
            '% season average with ' +
            fmt(weight * 100, 0) +
            '% recent average across ' +
            x.recent.length +
            (x.recent.length === 1 ? ' game.' : ' games.') +
            ' If any of those games lacks a statistic, the model uses its season average.'
          : 'No recent game logs are available, so this projection starts from season averages.') +
          ' Each available game adds 7 percentage points of recent weight up to 35%. The rotation model splits minutes into four quarters and projects makes from attempts and accuracy. Game totals sum those quarters.'
      ),
      h(
        'p',
        null,
        Number.isFinite(m.match.opp?.allowed)
          ? alias(x.opp) + ' allows ' + fmt(m.match.opp.allowed) + ' PPG. '
          : 'Opponent scoring data unavailable. ',
        'Opponent multipliers for two-point and three-point shooting are ' +
          fmt(m.match.factors.two, 2) +
          '× and ' +
          fmt(m.match.factors.three, 2) +
          '×. Missing comparisons use 1×. Fatigue is a workload estimate based on minutes, pace, usage and available rest. These projections assume the player appears.'
      )
    )
  );
}
function Scoreboard({ games, signed }) {
  const live = [],
    upcoming = [],
    final = [];
  for (const g of games) {
    const state = stateOf(g);
    (active(state) ? live : state === 'Scheduled' ? upcoming : final).push(g);
  }
  // schedule() is already ordered by tip-off.
  const list = [...live, ...upcoming.slice(0, 10), ...final.slice(-8).reverse()];
  if (!list.length) return null;
  return h(
    'section',
    { className: 'fy mobile-scoreboard', 'aria-label': 'Scoreboard' },
    list.map((g) => {
      const state = stateOf(g),
        next = state === 'Scheduled',
        pair = scores(g);
      const when = active(state) ? clockOf(g) : date(g, next);
      const open = () => (!signed && state !== 'Final' ? window.navigate('login') : gameLink(g));
      return h(
        'button',
        { type: 'button', key: g.id, onClick: open, 'data-score': g.id },
        div('fy-between', status(next ? 'Next' : state), h('small', null, when)),
        [g.away, g.home].map((t, i) =>
          h(
            'div',
            { className: 'score-side', style: colors(t) },
            logo(t, 'score-logo'),
            alias(t),
            !next && h('b', null, pair[i])
          )
        )
      );
    })
  );
}

function Dashboard({ prefs, signed, data, rail }) {
  const [tab, select] = useState(0),
    [all, expand] = useState(false),
    [count, more] = useState(12);
  const rows = useFollowing(data, prefs, signed, tab);
  const { players, clubs, watch, loading } = rows;
  useEffect(() => {
    rail.render(rows.scoreboard ? h(Scoreboard, { games: rows.scoreboard, signed }) : null);
  }, [rows.scoreboard, signed, rail]);
  const timezone = (Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local time').replaceAll(
    '_',
    ' '
  );
  const forecasts =
    tab === 3 || tab === 0 ? projections(tab ? players : players.slice(0, 3), data) : [];
  const skeleton = div('fy-grid', ...[0, 1, 2].map(() => div('fy-skeleton', 'Loading…')));
  const sectionTab = (i) => {
    select(i);
    expand(false);
    more(12);
  };
  const title = (label, kind, i) =>
    section(
      label,
      tab
        ? button([glyph('plus'), 'Add ' + kind.slice(0, -1)], () => manage(kind, true))
        : link('View all ' + prefs[kind].length, () => sectionTab(i))
    );
  const noFollows = !players.length && !clubs.length;
  const showGames = all ? watch.slice(0, count) : watch.slice(0, 3);
  return div(
    'fy',
    div(
      'fy-between fy-heading',
      div(
        '',
        h('small', null, 'MY COURTSIDE', h('span', null, ' / ' + data.season)),
        h('h2', null, 'For you')
      ),
      div(
        'fy-settings',
        button([glyph('tune'), 'Manage following'], () => manage(), 'fy-btn'),
        h('small', null, glyph('clock'), timezone)
      )
    ),
    tabs(
      [
        ['Overview', 'grid'],
        ['My Players', 'players'],
        ['My Teams', 'teams'],
        ['Predictions', 'predict'],
      ],
      tab,
      sectionTab,
      'For you'
    ),
    h(
      'div',
      { key: tab, className: 'fy-content' },
      rows.failed &&
        !noFollows &&
        div(
          'fy-between fy-warning',
          'Some game or season data is unavailable.',
          button('Retry', rows.retry)
        ),
      !tab && noFollows
        ? empty(
            'Make your Courtside yours.',
            'Follow players and teams to bring their games, trends and predictions here.',
            div(
              'fy-actions',
              button('Discover players', route('players'), 'fy-cta'),
              button('Explore teams', route('teams'), 'fy-btn')
            )
          )
        : [
            !tab && [
              section(
                'Your watchlist',
                watch.length > 3 &&
                  link(all ? 'Show less' : 'All games (' + watch.length + ')', () => {
                    expand(!all);
                    more(12);
                  })
              ),
              watch.length
                ? div(
                    'fy-grid fy-games',
                    showGames.map((row) => h(Game, { key: row.g.id, row }))
                  )
                : loading
                  ? skeleton
                  : empty(
                      'No matching games',
                      data.scheduleFailed
                        ? 'Check the schedule again later.'
                        : 'Games for your follows will appear here when scheduled.'
                    ),
              all && count < watch.length && button('Show more games', () => more(count + 12)),
            ],
            (tab === 1 || (!tab && players.length > 0)) && [
              title('My players', 'players', 1),
              players.length
                ? div(
                    'fy-grid',
                    players.slice(0, tab ? 30 : 3).map((x) =>
                      h(Player, {
                        key: x.id,
                        x,
                        detail: !!tab,
                        busy: rows.logsPending || loading,
                      })
                    )
                  )
                : blank('players'),
            ],
            (tab === 2 || !tab) &&
              div(
                !tab && clubs.length ? 'fy-split' : 'fy-wide',
                (tab === 2 || clubs.length > 0) &&
                  div(
                    'fy-panel fy-teams',
                    title('My teams', 'teams', 2),
                    clubs.length
                      ? clubs
                          .slice(0, tab ? 30 : 3)
                          .map((x) => h(Team, { key: x.id, x, detail: !!tab }))
                      : blank('teams')
                  ),
                !tab && h(Insights, { rows })
              ),
            (tab === 3 || (!tab && forecasts.length > 0)) && [
              section(
                'Next game projections',
                tab
                  ? link('Full predictions', route('predict'))
                  : link('Predictions', () => sectionTab(3))
              ),
              forecasts.length
                ? div(
                    'fy-panel fy-forecasts',
                    forecasts.map((x) => h(Projection, { key: x.id, x }))
                  )
                : loading
                  ? skeleton
                  : empty(
                      'No upcoming projections',
                      'A scheduled game and season shooting data are needed for a projection.',
                      button('Find players', () => manage('players', true), 'fy-btn')
                    ),
            ],
          ]
    )
  );
}
export function mountFollowing() {
  let root, host, previous, rail, board;
  return (prefs, signed) => {
    const hero = document.querySelector('#dashboard .editorial-hero');
    if (!hero) return;
    if (!host?.isConnected) {
      root?.unmount();
      rail?.unmount();
      board?.remove();
      board = document.createElement('div');
      hero.before(board);
      rail = createRoot(board);
      host = document.createElement('section');
      host.className = 'fy-home';
      host.setAttribute('aria-label', 'For you');
      hero.after(host);
      root = createRoot(host);
      previous = null;
    }
    const data = window.CourtData.snapshot();
    const stamp = [
      data.version,
      data.completed,
      data.ready,
      data.favoritesPending,
      data.failed,
      data.profileFailed,
      data.hierarchyFailed,
      data.scheduleFailed,
      data.schedulePending,
      data.games,
      data.standings.length,
      data.profiles.size,
      data.injuries.length,
      prefs,
      signed,
    ];
    if (previous?.every((v, i) => v === stamp[i])) return;
    previous = stamp;
    root.render(h(Dashboard, { prefs, signed, data, rail, key: signed ? 'account' : 'guest' }));
  };
}
