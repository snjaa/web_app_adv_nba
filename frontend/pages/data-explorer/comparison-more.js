import { h, useState } from '../../js/core/runtime.js';
import { aggregate } from './compare-history.js';
import { Lines, num, form, menu, tabs, legend, row, heading, panel } from './comparison-charts.js';

export function variation(values) {
  if (!values.length)
    return { Average: null, Median: null, Best: null, Lowest: null, 'Std. deviation': null };
  const sorted = [...values].sort((a, b) => a - b),
    n = values.length;
  const mean = values.reduce((a, b) => a + b) / n;
  return {
    Average: mean,
    Median: (sorted[Math.floor(n / 2)] + sorted[Math.floor((n - 1) / 2)]) / 2,
    Best: sorted.at(-1),
    Lowest: sorted[0],
    'Std. deviation':
      n < 2 ? null : Math.sqrt(values.reduce((sum, x) => sum + (x - mean) ** 2, 0) / n),
  };
}
function distribution(values, sides) {
  return h(
    'div',
    null,
    sides.map((s, i) => {
      const v = values[i],
        weights = [2 * v.two_points_made, 3 * v.three_points_made, v.free_throws_made],
        total = weights.reduce((a, b) => a + b);
      if (!(total > 0)) return h('p', null, s.name + ' · Scoring mix unavailable');
      return h(
        'div',
        { className: 'cx-mix cx-' + i },
        h('strong', null, s.name),
        h(
          'div',
          null,
          weights.map((w) => h('i', { style: { width: (100 * w) / total + '%' } }))
        ),
        row(
          ...weights.map((w, j) =>
            h('span', null, ['2PT', '3PT', 'FT'][j] + ' · ' + num((100 * w) / total) + '%')
          )
        )
      );
    })
  );
}
function splitRows(sides, rows) {
  return h(
    'div',
    { className: 'cx-splits' },
    row(sides[0].alias, 'Metric', sides[1].alias),
    Object.keys(rows[0]).map((k) => row(num(rows[0][k]), k, num(rows[1][k])))
  );
}
const date = (g) =>
  new Date(g.scheduled).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'America/New_York',
  });
function meetingsList({ meetings, logs, sides, kind }) {
  const entries =
    kind === 'team'
      ? meetings.map((m) => ({ when: date(m), scores: m.scores, clubs: sides.map((s) => s.alias) }))
      : logs.flatMap((log) => {
          const p = sides.map((s) => log.entries[s.id]);
          if (!p[0] || !p[1] || p[0].k === p[1].k) return [];
          return [
            {
              when: date(log.g),
              scores: p.map((r) => log.scores[r.k]),
              clubs: p.map((r) => log.g[r.k ? 'home' : 'away'].alias),
              stats: sides.map((s) => aggregate([log], s.id)),
            },
          ];
        });
  return entries.length
    ? h(
        'div',
        null,
        entries.map(({ when, scores, clubs, stats }) =>
          h(
            'div',
            { className: 'cx-meet' },
            h('time', null, when),
            sides.map((s, i) =>
              h(
                'div',
                { className: 'cx-' + i },
                h(
                  'strong',
                  null,
                  clubs[i] + ' ' + scores[i] + (scores[i] > scores[1 - i] ? ' · Win' : '')
                ),
                stats &&
                  h(
                    'small',
                    null,
                    s.alias +
                      ' · ' +
                      ['points', 'rebounds', 'assists'].map((k) => stats[i][k]).join(' / ') +
                      ' PTS / REB / AST'
                  )
              )
            )
          )
        )
      )
    : h(
        'p',
        null,
        kind === 'team'
          ? 'No completed meetings in the schedule.'
          : 'No verified games with both players on opposing teams in the loaded sample.'
      );
}
export const extras = [
  'Recent form',
  'Scoring mix',
  'Halves',
  'Fourth quarter',
  'Consistency',
  'Head-to-head',
];
export function More(props) {
  const { logs, sides, values, kind, period, open, toggle, tab, setTab, limit, expand } = props;
  const [metric, setMetric] = useState('points');
  function body() {
    if (tab === extras[1]) return distribution(values, sides);
    if (tab === extras[5]) return meetingsList(props);
    const asPercent = (x) => (Number.isFinite(x) ? 100 * x : null);
    const games = sides.map((s) => logs.filter((l) => l.entries[s.id]).slice(0, limit));
    if (tab === extras[2] || tab === extras[3]) {
      const rows = sides.map((s, i) => {
        const part = (q) => aggregate(games[i], s.id, q);
        if (tab === extras[2]) {
          const first = part([1, 2]),
            last = part([3, 4]);
          return {
            'First half · GP': first.count,
            'Points · 1H': first.points,
            'TS% · 1H': asPercent(first.true_shooting_pct),
            'Turnovers · 1H': first.turnovers,
            'Second half · GP': last.count,
            'Points · 2H': last.points,
            'TS% · 2H': asPercent(last.true_shooting_pct),
            'Turnovers · 2H': last.turnovers,
            'Scoring change': last.points - first.points,
          };
        }
        const q = part([4]),
          clutch = part();
        return {
          'Q4 appearances': q.count,
          Points: q.points,
          'True shooting %': asPercent(q.true_shooting_pct),
          Turnovers: q.turnovers,
          [kind === 'team' ? 'Scoring margin' : 'On-court +/−']: q.margin ?? q.plus_minus,
          'Clutch games': clutch.clutchGames,
          'Clutch points': clutch.clutch,
        };
      });
      return h(
        'div',
        null,
        splitRows(sides, rows),
        h(
          'p',
          null,
          tab === extras[3]
            ? 'Clutch points per qualifying game in the last five minutes of Q4 or overtime, within five points before the play.'
            : 'Regulation only. Each half uses appearances in that half.'
        )
      );
    }
    const series = sides.map((s, i) =>
      games[i]
        .map((l) => ({ ...aggregate([l], s.id, period ? [period] : null), date: date(l.g) }))
        .reverse()
    );
    if (tab === extras[4])
      return h(
        'div',
        null,
        splitRows(
          sides,
          series.map((rows) => {
            const points = rows.map((v) => v.points).filter(Number.isFinite);
            return { Appearances: points.length, ...variation(points) };
          })
        ),
        h(
          'p',
          null,
          'Population standard deviation measures how far scoring varies from the mean. Lower means steadier scoring. At least two appearances are required.'
        )
      );
    const n = Math.max(...series.map((rows) => rows.length));
    return h(
      'div',
      null,
      row(
        menu('Form metric', form, metric, setMetric),
        tabs('Recent games', ['5', '10', '15', '20'], String(Math.max(5, limit)), (n) => expand(+n))
      ),
      legend(sides),
      h(Lines, {
        scope: kind + '-form',
        sides,
        metric,
        labels: Array.from({ length: n }, (_, i) => String(i + 1)),
        series: series.map((rows) =>
          Array(n - rows.length)
            .fill(null)
            .concat(rows)
        ),
      }),
      h(
        'p',
        null,
        'Oldest to newest · Available appearances in the selected game window. Full games include overtime. Gaps indicate missing periods.'
      )
    );
  }
  return panel(
    'cx-more',
    h(
      'button',
      { className: 'cx-toggle', 'aria-expanded': open, onClick: () => toggle(!open) },
      heading('grid', 'More Analytics'),
      h('span', null, open ? '−' : '+')
    ),
    open &&
      h(
        'div',
        null,
        tabs('More analytics', extras, tab, setTab),
        h(
          'p',
          null,
          [2, 3, 5].includes(extras.indexOf(tab))
            ? 'Season matchups and period splits'
            : (period ? 'Q' + period : 'Full Game') +
                ' · ' +
                (tab === extras[1] && !period ? 'Season totals' : 'Recent sample')
        ),
        body()
      )
  );
}
