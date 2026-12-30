import { LoadingIndicator } from './LoadingIndicator.js';
import { h, useState, useEffect, useMemo } from '../core/runtime.js';
import { PlayerSearch } from './PlayerSearch.js';
import { icon } from './NavigationIcon.js';
import { teamLogoUrl, matchupColors } from '../core/theme.js';
import { comparisonGroups, summarize } from '../../pages/data-explorer/comparison-model.js';
import { aggregate, history, schedule } from '../../pages/data-explorer/compare-history.js';
import {
  Lines,
  Radar,
  Shots,
  num,
  heading,
  menu,
  legend,
  row,
  panel,
  tabs,
  trends,
} from '../../pages/data-explorer/comparison-charts.js';
import { More, extras } from '../../pages/data-explorer/comparison-more.js';

const quarters = ['Full Game', 'Q1', 'Q2', 'Q3', 'Q4'];
const digits = (id) => /^\d+$/.test(String(id));
function badge(s, cls) {
  const code = s.teamAlias || s.alias,
    alt = teamLogoUrl(code);
  return h('img', {
    key: code + cls,
    className: cls,
    alt: '',
    src: digits(s.reference)
      ? 'https://cdn.nba.com/logos/nba/' + s.reference + '/primary/L/logo.svg'
      : alt,
    onError: (e) => {
      const img = e.currentTarget;
      if (img.src !== alt) img.src = alt;
      else img.hidden = true;
    },
  });
}
function portrait(s) {
  const path = 'https://cdn.nba.com/headshots/nba/latest/';
  return h(
    'button',
    { className: 'cx-art', onClick: s.onOpen, 'aria-label': 'View ' + s.name + ' profile' },
    badge(s, 'cx-watermark'),
    digits(s.portrait) &&
      h('img', {
        className: 'cx-cut',
        alt: '',
        src: path + '1040x760/' + s.portrait + '.png',
        onError: (e) => {
          const img = e.currentTarget;
          if (img.src.includes('/1040x760/')) img.src = path + '260x190/' + s.portrait + '.png';
          else img.hidden = true;
        },
      })
  );
}
function identity({ sides, options, onSelect, kind }, i, v) {
  const side = sides[i],
    other = sides[1 - i].id,
    player = kind === 'player';
  const win = side.values.win_pct;
  const meta = [
    side.record,
    !player && Number.isFinite(win) && num(win, true),
    player && side.ids.length > 1 ? side.note || 'All clubs · most GP shown' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return h(
    'div',
    { className: 'cx-side cx-' + i },
    h(
      'div',
      { key: side.id + (side.teamAlias || ''), className: 'cx-image' },
      player ? portrait(side) : badge(side, 'cx-logo')
    ),
    h(
      'div',
      { className: 'cx-identity' },
      h(
        'div',
        { className: 'cx-club' },
        player && badge(side, 'cx-mini'),
        player ? side.club : side.alias
      ),
      player
        ? h(PlayerSearch, { side, options, other, index: i, onSelect })
        : h(
            'label',
            { className: 'cx-name' },
            h('span', null, side.name),
            h('i', { className: 'duel-lens' }),
            h(
              'select',
              {
                'aria-label': 'Select team ' + (i ? 'B' : 'A'),
                value: side.id,
                onChange: (e) => {
                  if (e.target.value === other) e.target.value = side.id;
                  else onSelect(i, e.target.value);
                },
              },
              options.map((o) =>
                h('option', { key: o.id, value: o.id, disabled: o.id === other }, o.name)
              )
            )
          ),
      h('div', { className: 'cx-meta' }, meta),
      h(
        'div',
        { className: 'cx-pra' },
        ['points', 'rebounds', 'assists'].map((k, j) =>
          h('span', null, ['PTS', 'REB', 'AST'][j], h('b', { key: num(v[k]) }, num(v[k])))
        )
      )
    )
  );
}
function header(props, values, summary, active) {
  const { sides, season, onSwap, kind } = props;
  const [year, stage] = season.split(' · '),
    { leads, count, ties } = summary;
  const score = (i) =>
    h('div', { className: 'cx-' + i }, sides[i].alias, h('strong', { key: leads[i] }, leads[i]));
  const swap = icon('compare');
  swap.innerHTML = '<path d="M3 8h17l-5-5M21 16H4l5 5"/>';
  return panel(
    'cx-top',
    h(
      'div',
      { className: 'cx-hero cx-' + kind },
      identity(props, 0, values[0]),
      h(
        'div',
        { className: 'cx-center' },
        h('strong', null, 'VS'),
        h(
          'span',
          null,
          year,
          h('br'),
          { REG: 'Regular season', PST: 'Playoffs', PRE: 'Preseason', PIT: 'Play-in' }[stage] ||
            stage
        ),
        h(
          'button',
          {
            'aria-label': 'Swap ' + kind + 's',
            title: 'Swap ' + kind + 's',
            onClick: (e) => {
              if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
                e.currentTarget.animate(
                  [{ transform: 'rotate(0)' }, { transform: 'rotate(180deg)' }],
                  { duration: 300, easing: 'ease-out' }
                );
              onSwap();
            },
          },
          swap
        )
      ),
      identity(props, 1, values[1])
    ),
    h(
      'div',
      { className: 'cx-score', 'aria-live': 'polite' },
      row(
        score(0),
        h(
          'div',
          null,
          h('b', null, 'Categories Led'),
          h('small', null, active + ' · ' + count + ' compared · ' + ties + ' tied')
        ),
        score(1)
      ),
      h(
        'div',
        { className: 'cx-track', 'aria-hidden': true },
        Array.from({ length: count || 1 }, (_, i) =>
          h('i', {
            className: i < leads[0] ? 'cx-0' : count && i >= count - leads[1] ? 'cx-1' : '',
          })
        )
      )
    )
  );
}
function metric(r, sides) {
  const { winner, diff, lower, percent } = r;
  const lead = winner !== null ? sides[winner].alias : 'Gap';
  const gap =
    diff === null
      ? 'Unavailable'
      : !diff
        ? 'Even'
        : lead +
          ' ' +
          (winner === null ? '' : lower ? '−' : '+') +
          num(diff) +
          (percent ? ' pp' : '');
  const side = (i) =>
    h(
      'div',
      { className: 'cx-value cx-' + i + (winner === i ? ' cx-win' : '') },
      h('b', { key: r.display[i] }, r.display[i]),
      h('div', { className: 'cx-rail' }, h('i', { style: { width: r.widths[i] + '%' } }))
    );
  return h(
    'div',
    { className: 'cx-stat', key: r.key },
    side(0),
    h(
      'div',
      { className: 'cx-label' },
      h(
        'button',
        {
          'aria-label': r.label + ' explained',
          onClick: (e) => e.currentTarget.focus(),
          onKeyDown: (e) => {
            if (e.key === 'Escape') e.currentTarget.blur();
          },
        },
        r.label,
        icon('alert'),
        h(
          'span',
          { role: 'tooltip' },
          r.help + ' ' + (r.neutral ? 'Neutral.' : lower ? 'Lower is better.' : 'Higher is better.')
        )
      ),
      h('small', { className: 'cx-' + winner }, gap)
    ),
    side(1)
  );
}
function insights(rows, sides, period, values) {
  const eligible = rows.filter((r) => r.winner !== null && r.key !== 'streak');
  const preferred = [
    'points',
    'allowed',
    'assists',
    'rebounds',
    'three_points_pct',
    'true_shooting_pct',
    'turnovers',
    'offensive_rating',
    'defensive_rating',
    'steals',
    'blocks',
  ];
  const ranked = preferred.map((key) => eligible.find((r) => r.key === key)).filter(Boolean);
  const top = (ranked.length >= 3 ? ranked : eligible).slice(0, 4);
  if (!top.length) return null;
  const small = values.some((v) => (v.count ?? v.games_played ?? 0) < 5);
  return panel(
    'cx-insights',
    heading('predict', 'Key Insights'),
    small && h('p', null, 'Limited sample · These differences describe the available games only.'),
    h(
      'div',
      null,
      top.map((r) => {
        const side = sides[r.winner],
          what = r.label.toLowerCase().replace(' %', ' percentage');
        const msg = [
          'points',
          'rebounds',
          'assists',
          'steals',
          'blocks',
          'turnovers',
          'personal_fouls',
          'allowed',
        ].includes(r.key)
          ? (r.key === 'allowed' ? 'allows ' : r.lower ? 'commits ' : 'averages ') +
            num(r.diff) +
            (r.lower ? ' fewer ' : ' more ') +
            (r.key === 'allowed' ? 'points' : what) +
            (period ? ' per appearance' : ' per game')
          : r.percent
            ? what + ' is ' + num(r.diff) + ' percentage points ' + (r.lower ? 'lower' : 'higher')
            : what + ' is ' + num(r.diff) + (r.lower ? ' lower' : ' higher');
        return h(
          'div',
          { className: 'cx-' + r.winner },
          icon('standings'),
          h(
            'span',
            null,
            h('b', null, side.alias + ' '),
            msg + (period ? ' in Q' + period : '') + '.'
          )
        );
      })
    )
  );
}
function useHistory(props, limit, meet, revision) {
  const { kind, games, archive, sides, season } = props;
  const key =
    season +
    sides
      .map((s) => s.id + s.ids.join())
      .sort()
      .join();
  const list = useMemo(() => schedule(games, sides, limit, meet), [games, key, limit, meet]);
  const [state, set] = useState({ logs: [] });
  useEffect(() => {
    const root = document.getElementById(kind === 'team' ? 'teams' : 'duel');
    let abort, timer;
    function sync() {
      clearTimeout(timer);
      abort?.abort();
      if (!root.classList.contains('active')) return;
      const { signal } = (abort = new AbortController());
      const allowed = new Set(list.map((g) => g.id));
      const pending = (logs, failed = 0) =>
        set((prev) => {
          const fresh = new Map(logs.map((l) => [l.g.id, l]));
          if (prev.key === key)
            for (const l of prev.logs)
              if (allowed.has(l.g.id) && !fresh.has(l.g.id)) fresh.set(l.g.id, l);
          return {
            key,
            logs: [...fresh.values()].sort(
              (a, b) => Date.parse(b.g.scheduled) - Date.parse(a.g.scheduled)
            ),
            failed,
            busy: !!list.length,
          };
        });
      pending([]);
      if (!list.length) return;
      timer = setTimeout(async () => {
        let failed = 0;
        const logs = await history(list, signal, archive, (rows, n) => {
          failed = n;
          if (!signal.aborted) pending(rows, n);
        }).catch(() => []);
        if (!signal.aborted) set({ key, logs, failed, busy: false });
      }, 350);
    }
    const obs = new MutationObserver(sync);
    obs.observe(root, { attributes: true, attributeFilter: ['class'] });
    sync();
    return () => {
      clearTimeout(timer);
      abort?.abort();
      obs.disconnect();
    };
  }, [list, revision, archive]);
  return state.key === key ? state : { logs: [] };
}
export function Comparison(props) {
  const { kind, league, status, loading } = props;
  let sides = props.sides;
  const [tab, setTab] = useState('Overview'),
    [period, setPeriod] = useState(0),
    [metricKey, setMetric] = useState('points');
  const [open, toggle] = useState(false),
    [extra, setExtra] = useState(extras[0]),
    [limit, expand] = useState(3),
    [revision, retry] = useState(0);
  const {
    logs: historyLogs,
    busy,
    failed,
  } = useHistory(
    props,
    open ? Math.max(limit, 5) : 3,
    kind === 'player' && open && extra === extras[5],
    revision
  );
  const pair = sides.map((s) => s.id).join();
  // Deeper form and head-to-head requests must never change the main sample.
  const recent = useMemo(
    () => new Set(schedule(props.games, sides, 3).map((g) => g.id)),
    [props.games, pair, sides.map((s) => s.ids.join()).join()]
  );
  const logs = useMemo(() => historyLogs.filter((l) => recent.has(l.g.id)), [recent, historyLogs]);
  const series = useMemo(
    () => sides.map((s) => [1, 2, 3, 4].map((q) => aggregate(logs, s.id, [q]))),
    [logs, pair]
  );
  const samples = period
    ? series.map((q) => q[period - 1])
    : sides.map((s) => aggregate(logs, s.id));
  if (period && kind === 'player' && sides.some((s) => s.ids.length > 1)) {
    sides = sides.map((s, i) => {
      const stint = s.stints.find((t) => t.teamId === samples[i].teams?.[0]);
      return stint ? { ...s, ...stint, note: 'Latest sampled club' } : { ...s };
    });
    matchupColors(sides);
  }
  const values = period ? samples : sides.map((s) => s.values);
  const pool = useMemo(
    () =>
      period
        ? [
            ...new Set(
              logs.flatMap((l) =>
                Object.keys(l.entries).filter((id) => !!l.entries[id].team === (kind === 'team'))
              )
            ),
          ].map((id) => aggregate(logs, id, [period]))
        : league,
    [logs, period, league]
  );
  const groups = comparisonGroups(...values, kind);
  const active = groups[tab] ? tab : Object.keys(groups)[0] || 'Overview',
    rows = groups[active] || [],
    summary = summarize(rows);
  const all = Object.values(groups)
    .flat()
    .filter((r, i, a) => a.findIndex((s) => s.key === r.key) === i);
  const counts = samples.map((s, i) => sides[i].alias + ' ' + s.count + ' GP').join(' · ');
  return h(
    'div',
    {
      className: 'cx',
      role: 'region',
      'aria-label': 'Compare ' + kind + 's',
      style: { '--left': sides[0].color, '--right': sides[1].color },
    },
    header({ ...props, sides }, values, summary, active),
    h(
      'div',
      { className: 'cx-period' },
      tabs('Period', quarters, quarters[period], (q) => setPeriod(quarters.indexOf(q))),
      h(
        'div',
        { className: 'cx-sample' },
        period ? 'Per quarter played · ' : 'Season averages · Recent splits ',
        counts
      )
    ),
    h(
      'div',
      { role: 'status' },
      (loading || busy) && h(LoadingIndicator, { message: loading || 'Reading completed games…' }),
      status && h('p', null, status),
      !busy &&
        !!failed &&
        h(
          'button',
          { className: 'cx-retry', onClick: () => retry((n) => n + 1) },
          'Retry missing game data'
        ),
      h(
        'small',
        null,
        samples.some((s) => !s.count)
          ? 'No verified period data for one or both selections. '
          : samples.some((s) => s.count < 5)
            ? 'Small sample. '
            : '',
        'Splits use up to three recent completed games per side. Overtime is excluded from Q1–Q4.',
        kind === 'team' ? ' Period ratings and pace use estimated possessions.' : ''
      )
    ),
    h(
      'div',
      { className: 'cx-grid' },
      panel(
        'cx-linebox',
        row(
          heading('predict', 'Quarter Trends'),
          menu('Trend metric', trends[kind], metricKey, setMetric)
        ),
        legend(sides),
        h(Lines, {
          scope: kind,
          series,
          sides,
          metric: metricKey,
          labels: quarters.slice(1),
          active: period - 1,
          choose: (j) => setPeriod(j + 1),
        })
      ),
      h(Radar, { kind, values, pool, sides, period })
    ),
    panel(
      'cx-table',
      tabs('Statistic categories', Object.keys(groups), active, setTab),
      row(sides[0].alias, quarters[period], sides[1].alias),
      rows.length
        ? rows.map((r) => metric(r, sides))
        : h('p', null, 'No recorded statistics for this period.')
    ),
    insights(all, sides, period, values),
    h(Shots, { samples, values, sides }),
    h(More, {
      ...props,
      sides,
      logs: historyLogs,
      values,
      period,
      open,
      toggle,
      tab: extra,
      setTab: setExtra,
      limit: Math.max(limit, 5),
      expand,
    })
  );
}
