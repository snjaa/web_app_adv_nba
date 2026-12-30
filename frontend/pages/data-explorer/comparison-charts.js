import { h, useMemo, useRef, useEffect, useState } from '../../js/core/runtime.js';
import { icon } from '../../js/components/NavigationIcon.js';

export const num = (v, pct = false) =>
  Number.isFinite(v) ? (v * (pct ? 100 : 1)).toFixed(1) + (pct ? '%' : '') : '—';
export const panel = (cls, ...children) => h('div', { className: 'cx-panel ' + cls }, ...children);
export const row = (...children) =>
  h(
    'div',
    { className: 'cx-flex' },
    ...children.map((x) => (typeof x === 'string' ? h('span', null, x) : x))
  );
export const heading = (glyph, title) => h('h3', null, icon(glyph), title);
export const tabs = (label, items, current, change) =>
  h(
    'div',
    { className: 'ui-tabs cx-tabs', role: 'group', 'aria-label': label },
    items.map((item) =>
      h(
        'button',
        {
          key: item,
          type: 'button',
          'aria-pressed': item === current,
          onClick: () => change(item),
        },
        item
      )
    )
  );
export const menu = (label, choices, selected, set) =>
  h(
    'select',
    { 'aria-label': label, value: selected, onChange: (e) => set(e.target.value) },
    Object.entries(choices).map(([k, v]) => h('option', { key: k, value: k }, v))
  );
export function legend(sides) {
  return h(
    'div',
    { className: 'cx-key' },
    sides.map((s, i) => h('span', { className: 'cx-' + i }, h('i'), s.name))
  );
}
function svg(tag, attrs, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children.flat());
  return el;
}
function target(node, text, focus, click) {
  node.setAttribute('tabindex', 0);
  node.setAttribute('aria-label', text);
  node.setAttribute('role', click ? 'button' : 'img');
  node.append(svg('title', {}, text));
  for (const type of ['pointerenter', 'focus', 'pointerdown']) node.addEventListener(type, focus);
  if (click) {
    node.addEventListener('click', click);
    node.addEventListener('keydown', (e) => {
      if (['Enter', ' '].includes(e.key)) {
        e.preventDefault();
        click();
      }
    });
  }
  return node;
}
const colors = ['var(--a)', 'var(--b)'];
const percent = (k) => k.endsWith('_pct');
export const form = {
  points: 'Points',
  rebounds: 'Rebounds',
  assists: 'Assists',
  true_shooting_pct: 'True shooting %',
};
const metrics = {
  ...form,
  steals: 'Steals',
  blocks: 'Blocks',
  turnovers: 'Turnovers',
  field_goals_pct: 'Field goal %',
  three_points_made: 'Threes made',
  three_points_att: 'Three attempts',
  three_points_pct: 'Three-point %',
};
export const trends = {
  player: {
    ...metrics,
    personal_fouls: 'Personal fouls',
    minutes: 'Minutes',
    free_throws_made: 'Free throws made',
    free_throws_att: 'Free throw attempts',
  },
  team: {
    ...metrics,
    allowed: 'Opponent points',
    margin: 'Point differential',
    offensive_rating: 'Offensive rating',
    defensive_rating: 'Defensive rating',
    net_rating: 'Net rating',
    pace: 'Pace',
  },
};
const empty = h('div', { className: 'cx-empty' }, 'No recorded values for this selection.');
export function Lines({ sides, series, metric, labels, active = -1, choose, scope }) {
  const ref = useRef(),
    box = useRef(),
    [width, setWidth] = useState(520);
  useEffect(() => {
    const o = new ResizeObserver(([entry]) =>
      setWidth(Math.min(890, Math.max(246, Math.round(entry.contentRect.width))))
    );
    o.observe(box.current);
    return () => o.disconnect();
  }, []);
  const pct = percent(metric),
    values = series.map((rows) => rows.map((r) => r?.[metric]));
  const chart = useMemo(() => {
    const all = values.flat().filter(Number.isFinite);
    if (!all.length) return empty;
    const high = Math.max(...all),
      low = Math.min(...all),
      pad = Math.max((high - low) * 0.22, Math.abs(high) * 0.05, 0.05);
    const min = low >= 0 ? Math.max(0, low - pad) : low - pad,
      max = high + pad;
    const x = (i) => 68 + (width - 100) * (labels.length === 1 ? 0.5 : i / (labels.length - 1)),
      y = (v) => 24 + (154 * (max - v)) / (max - min);
    const plot = svg('svg', {
      viewBox: '0 0 ' + width + ' 230',
      class: 'cx-plot',
      'aria-label': 'Trend by ' + (choose ? 'quarter' : 'game'),
    });
    const text = (x, y, label, fill = 'var(--text-muted)', anchor = 'middle') =>
      svg('text', { x, y, fill, 'text-anchor': anchor }, label);
    for (let j = 0; j <= 4; j++) {
      const v = min + ((max - min) * j) / 4;
      plot.append(
        svg('path', {
          d: 'M40 ' + y(v) + 'H' + (width - 8),
          stroke: 'var(--line)',
          'stroke-dasharray': '3 4',
        }),
        text(35, y(v) + 4, num(v, pct), 'var(--text-muted)', 'end')
      );
    }
    const step = (width - 100) / Math.max(1, labels.length - 1);
    if (active >= 0)
      plot.append(
        svg('rect', {
          x: x(active) - Math.min(26, step * 0.44),
          y: 5,
          width: Math.min(52, step * 0.88),
          height: 222,
          rx: 8,
          fill: 'var(--violet)',
          opacity: 0.11,
        })
      );
    const markers = [];
    values.forEach((line, i) => {
      const color = colors[i],
        id = 'wash-' + scope + i;
      plot.append(
        svg(
          'linearGradient',
          { id, x2: 0, y2: '100%' },
          svg('stop', { offset: 0, 'stop-color': color, 'stop-opacity': 0.24 }),
          svg('stop', { offset: 1, 'stop-color': color, 'stop-opacity': 0 })
        )
      );
      let part = [];
      line.forEach((v, j) => {
        if (!Number.isFinite(v)) return;
        part.push([x(j), y(v)]);
        if (!Number.isFinite(line[j + 1])) {
          const d = 'M' + part.join(' L');
          plot.append(
            svg('path', { d: d + ' V180 H' + part[0][0] + ' Z', fill: 'url(#' + id + ')' }),
            svg('path', {
              d,
              fill: 'none',
              stroke: color,
              'stroke-width': 2.8,
              'stroke-dasharray': i ? '7 4' : 'none',
              'stroke-linecap': 'round',
              'stroke-linejoin': 'round',
              class: 'cx-curve',
            })
          );
          part = [];
        }
        markers.push(
          svg('circle', {
            cx: x(j),
            cy: y(v),
            r: active === j ? 6 : 4,
            stroke: color,
            fill: 'var(--surface)',
            'stroke-width': 2.6,
          })
        );
        if (choose) {
          const other = values[1 - i][j];
          const below = Number.isFinite(other) && (v < other || (v === other && i));
          markers.push(text(x(j), y(v) + (below ? 18 : -10), num(v, pct), color));
        }
      });
    });
    plot.append(...markers);
    const stride = Math.ceil(28 / step);
    labels.forEach((label, j) => {
      if (j % stride === 0 || j === labels.length - 1)
        plot.append(text(x(j), 221, label, active === j ? 'var(--text)' : 'var(--text-muted)'));
      const detail =
        label +
        ' · ' +
        sides
          .map(
            (s, i) =>
              s.alias +
              ' ' +
              num(values[i][j], pct) +
              (choose
                ? ' (' + (series[i][j]?.count || 0) + ' GP)'
                : series[i][j]?.date
                  ? ' · ' + series[i][j].date
                  : '')
          )
          .join('  /  ');
      const hit = svg('rect', {
        x: x(j) - Math.min(step / 2, 30),
        y: 0,
        width: Math.min(step, 60),
        height: 230,
        fill: 'transparent',
        rx: 6,
      });
      plot.append(
        target(
          hit,
          detail,
          () => {
            ref.current.textContent = detail;
          },
          choose ? () => choose(j) : null
        )
      );
    });
    return plot;
  }, [JSON.stringify(series), metric, active, width, sides.map((s) => s.id).join()]);
  const gaps = labels
    .map((q, i) => ({
      q,
      d: values.every((v) => Number.isFinite(v[i])) ? values[0][i] - values[1][i] : null,
    }))
    .filter((o) => Number.isFinite(o.d))
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const best = gaps[0];
  const baseline =
    choose && best && Math.abs(best.d) * (pct ? 100 : 1) >= 0.05
      ? 'Widest gap in ' +
        best.q +
        ' · ' +
        sides[best.d > 0 ? 0 : 1].alias +
        ' ' +
        (best.d ? '+' + num(Math.abs(best.d) * (pct ? 100 : 1)) + (pct ? ' pp' : '') : '') +
        ' ' +
        trends[scope][metric].toLowerCase()
      : chart === empty
        ? 'Choose another metric or matchup.'
        : 'Hover or tap a point for both values.';
  useEffect(() => {
    if (ref.current) ref.current.textContent = baseline;
  }, [chart, baseline]);
  return h(
    'div',
    { className: 'cx-graph', ref: box, onPointerleave: () => (ref.current.textContent = baseline) },
    chart,
    h('div', { className: 'cx-detail', ref })
  );
}

export function dimensions(values, pool, kind) {
  const defs =
    kind === 'team'
      ? [
          ['Offense', 'points'],
          ['Defense', 'allowed', true],
          ['Rebounding', 'rebounds'],
          ['Shooting', 'effective_fg_pct'],
          ['Ball movement', 'assists'],
          ['Efficiency', 'true_shooting_pct'],
        ]
      : [
          ['Scoring', 'points'],
          ['Playmaking', 'assists'],
          ['Rebounding', 'rebounds'],
          ['Shooting', 'effective_fg_pct'],
          ['Defense', 'stocks'],
          ['Efficiency', 'true_shooting_pct'],
        ];
  return defs.map(([name, k, lower]) => {
    const sample = pool.map((v) => v[k]).filter(Number.isFinite),
      raw = values.map((v) => v[k]);
    const ranks = raw.map((v) =>
      !Number.isFinite(v) || sample.length < 2
        ? null
        : sample.reduce((n, a) => n + (a === v ? 0.5 : (lower ? a > v : a < v) ? 1 : 0), 0) /
          sample.length
    );
    return { name, k, raw, ranks, n: sample.length };
  });
}
export function Radar({ values, pool, kind, sides, period }) {
  const ref = useRef(),
    dims = dimensions(values, pool, kind);
  const data = dims.filter((d) => d.ranks.every(Number.isFinite));
  const wins = sides.map((s, i) => data.filter((d) => d.ranks[i] > d.ranks[1 - i]).length);
  const summary =
    (wins[0] === wins[1] ? 'Even' : sides[+(wins[1] > wins[0])].alias + ' leads') +
    ' · ' +
    wins.join(' – ') +
    ' across ' +
    data.length +
    ' dimensions';
  useEffect(() => {
    if (ref.current) ref.current.textContent = summary;
  }, [summary, period, values[0]?.count, values[1]?.count, JSON.stringify(dims)]);
  const chart = useMemo(() => {
    if (data.length < 3)
      return h(
        'div',
        { className: 'cx-empty' },
        'At least three shared dimensions with a comparison sample are needed.'
      );
    const plot = svg('svg', {
      viewBox: '-20 0 400 230',
      class: 'cx-radar',
      'aria-label': 'Performance percentiles',
    });
    const point = (j, r) => [
      180 + Math.sin((j * 2 * Math.PI) / data.length) * r,
      115 - Math.cos((j * 2 * Math.PI) / data.length) * r,
    ];
    for (const r of [86, 69, 52, 35, 18])
      plot.append(
        svg('polygon', {
          points: data.map((_, j) => point(j, r)).join(' '),
          stroke: 'var(--line)',
          fill: 'none',
        })
      );
    data.forEach((d, j) =>
      plot.append(svg('path', { d: 'M180 115L' + point(j, 86), stroke: 'var(--line)' }))
    );
    sides.forEach((s, i) => {
      const points = data.map((d, j) => point(j, 86 * d.ranks[i]));
      plot.append(
        svg('polygon', {
          points: points.join(' '),
          stroke: colors[i],
          'stroke-width': 2.4,
          'stroke-dasharray': i ? '6 3' : 'none',
          fill: colors[i],
          'fill-opacity': 0.2,
          class: 'cx-shape',
        })
      );
      points.forEach(([cx, cy]) =>
        plot.append(svg('circle', { cx, cy, r: 4, fill: colors[i], stroke: 'var(--surface)' }))
      );
    });
    data.forEach((d, j) => {
      const [x, y] = point(j, 104),
        [a, b] = point(j, 86);
      const detail =
        ({
          effective_fg_pct: 'eFG%',
          true_shooting_pct: 'TS%',
          stocks: 'Steals + blocks',
          allowed: 'Opponent points',
        }[d.k] || d.k.replaceAll('_', ' ')) +
        ' · ' +
        sides
          .map(
            (s, i) =>
              s.alias + ' ' + num(d.raw[i], percent(d.k)) + ' (' + num(d.ranks[i] * 100) + ' / 100)'
          )
          .join(' · ') +
        ' · n=' +
        d.n;
      const g = svg(
        'g',
        {},
        svg('path', { d: 'M180 115L' + a + ' ' + b, stroke: 'transparent', 'stroke-width': 28 }),
        svg(
          'text',
          {
            x,
            y: y + 4,
            fill: 'var(--text-muted)',
            'text-anchor': x < 170 ? 'end' : x > 190 ? 'start' : 'middle',
          },
          d.name
        )
      );
      plot.append(target(g, detail, () => (ref.current.textContent = detail)));
    });
    return plot;
  }, [JSON.stringify(dims), sides.map((s) => s.id).join()]);
  return panel(
    'cx-radarbox',
    row(
      heading('target', 'Performance Radar'),
      h(
        'details',
        { className: 'cx-help' },
        h('summary', { 'aria-label': 'About percentiles' }, icon('alert')),
        h(
          'p',
          null,
          'Percentiles from ' +
            (period
              ? 'participants in loaded games for this quarter'
              : 'the loaded season directory') +
            '. Ties share their midpoint. Shooting uses eFG%, efficiency uses TS%, defense uses ' +
            (kind === 'team'
              ? 'fewer opponent points and movement uses assists.'
              : 'steals plus blocks.') +
            ' Only shared dimensions are plotted.'
        )
      )
    ),
    legend(sides),
    h(
      'div',
      { className: 'cx-graph', onPointerleave: () => (ref.current.textContent = summary) },
      chart,
      h('div', { className: 'cx-detail', ref })
    )
  );
}

// Coordinates in feet, hoop at (0, 5.25), corner lines at ±22.
const edge = 5.25 + Math.sqrt(23.75 ** 2 - 22 ** 2),
  mid = 5.25 + Math.sqrt(23.75 ** 2 - 8 ** 2);
const wedge = 23.75 / Math.hypot(1, 0.35),
  wx = wedge * 0.35,
  wy = 5.25 + wedge;
const arc = 'A23.75 23.75 0 0 1 ';
const inside = 'M-22 0H22V' + edge + arc + '-22 ' + edge + 'Z';
const outside = 'M-25 0H25V47H-25Z' + inside;
const circle = (r) =>
  'M-' +
  r +
  ' 5.25a' +
  r +
  ' ' +
  r +
  ' 0 1 0 ' +
  2 * r +
  ' 0a' +
  r +
  ' ' +
  r +
  ' 0 1 0 -' +
  2 * r +
  ' 0';
const lane = 'M-8 0H8V19H-8Z';
const detailed = [
  ['At rim', circle(2), 0, 5.25],
  ['Restricted area', circle(4) + circle(2), 0, 8.25],
  ['Paint', lane + circle(4), 0, 14],
  ['Left mid-range', 'M-22 0H-8V' + mid + arc + '-22 ' + edge + 'Z', -14, 12],
  ['Right mid-range', 'M8 0H22V' + edge + arc + '8 ' + mid + 'Z', 14, 12],
  ['Center mid-range', 'M-8 19H8V' + mid + arc + '-8 ' + mid + 'Z', 0, 24],
  ['Left corner three', 'M-25 0H-22V' + edge + 'H-25Z', -23.5, 7],
  ['Right corner three', 'M22 0H25V' + edge + 'H22Z', 23.5, 7],
  [
    'Left wing three',
    'M-25 ' + edge + 'H-22A23.75 23.75 0 0 0 -' + wx + ' ' + wy + 'L-14.6125 47H-25Z',
    -17,
    30,
  ],
  ['Right wing three', 'M25 ' + edge + 'H22' + arc + wx + ' ' + wy + 'L14.6125 47H25Z', 17, 30],
  [
    'Above the break',
    'M' + wx + ' ' + wy + arc + '-' + wx + ' ' + wy + 'L-14.6125 47H14.6125Z',
    0,
    36,
  ],
];
const broad = [
  ['Two-pointers', inside, 0, 13],
  ['Three-pointers', outside, 0, 35],
];
const modes = ['Accuracy', 'Attempts', 'Makes', 'Points', 'Frequency'];
export function zoneStats(sample, full, dense) {
  const total = sample.shots.length;
  return (dense ? detailed : broad).map(([name], idx) => {
    const rows = sample.shots.filter(([z]) => z === idx);
    const key = idx ? 'three_points' : 'two_points';
    const a = dense ? rows.length : full[key + '_att'],
      m = dense ? rows.filter((r) => r[1]).length : full[key + '_made'];
    const p = Number.isFinite(m) ? m * (idx >= (dense ? 6 : 1) ? 3 : 2) : null;
    const attempts = dense ? total : full.field_goals_att;
    const pct = a > 0 && Number.isFinite(m) ? (100 * m) / a : null;
    return {
      name,
      a,
      m,
      p,
      pct,
      values: [pct, a, m, p, attempts > 0 && Number.isFinite(a) ? (100 * a) / attempts : null],
    };
  });
}
export function Shots({ samples, values, sides }) {
  const [mode, set] = useState(modes[0]),
    idx = modes.indexOf(mode),
    pct = idx === 0 || idx === 4;
  const dense = samples.every((s) => s.shots.length > 0);
  const number = (v) => (Number.isFinite(v) ? (dense ? String(v) : num(v)) : '—');
  const defs = dense ? detailed : broad;
  const stats = samples.map((s, i) => zoneStats(s, values[i], dense));
  const max = Math.max(
    1,
    ...stats
      .flat()
      .map((r) => r.values[idx])
      .filter(Number.isFinite)
  );
  const root = useRef();
  const plots = useMemo(() => {
    function show(j) {
      const host = root.current;
      if (!host) return;
      for (const node of host.querySelectorAll('[data-z]'))
        node.classList.toggle('hot', +node.dataset.z === j);
      const pair = stats.map((rows) => rows[j]);
      const [a, b] = pair.map((r) => (Number.isFinite(r.values[idx]) ? +num(r.values[idx]) : null));
      const gap =
        Number.isFinite(a) && Number.isFinite(b)
          ? a === b
            ? 'Even'
            : sides[+(a < b)].alias + ' +' + num(Math.abs(a - b)) + (pct ? ' pp' : '')
          : 'No shared value';
      host.querySelector('.cx-gap').textContent = pair[0].name + ' · ' + gap;
      host.querySelectorAll('.cx-break').forEach((node, i) => {
        const { a, m, p, pct } = pair[i];
        node.textContent =
          dense && !samples[i].shots.length
            ? 'No shot locations'
            : number(m) +
              ' / ' +
              number(a) +
              ' FG  ·  ' +
              num(pct) +
              (pct == null ? '' : '%') +
              '  ·  ' +
              number(p) +
              ' PTS';
      });
    }
    return stats.map((rows, i) => {
      const plot = svg('svg', {
        viewBox: '-25.3 -.3 50.6 47.6',
        class: 'cx-map',
        'aria-label': sides[i].name + ' shooting zones',
      });
      const labels = [];
      defs.forEach(([label, d, x, y], j) => {
        const v = rows[j].values[idx];
        const value = Number.isFinite(v) ? (pct ? num(v) + '%' : number(v)) : '—';
        const path = svg('path', {
          d,
          'data-z': j,
          'fill-rule': 'evenodd',
          fill: 'var(--side)',
          'fill-opacity': Number.isFinite(v) ? 0.08 + (0.68 * v) / max : 0,
        });
        plot.append(
          target(
            path,
            label + ' · ' + value,
            () => show(j),
            () => show(j)
          )
        );
        if (value !== '—' && (!dense || j !== 0))
          labels.push(
            svg(
              'text',
              {
                x,
                y,
                transform: dense && [6, 7].includes(j) ? 'rotate(-90 ' + x + ' ' + y + ')' : '',
                'font-size': dense && j === 1 ? 1.27 : 1.7,
              },
              String(value)
            )
          );
      });
      plot.append(
        svg('path', {
          class: 'cx-lines',
          d:
            'M-25 0H25V47H-25Z' +
            lane +
            'M-22 0V' +
            edge +
            'A23.75 23.75 0 0 0 22 ' +
            edge +
            'V0M-6 19a6 6 0 0 0 12 0M-4 4v1.25a4 4 0 0 0 8 0V4M-3 4H3M-6 47a6 6 0 0 1 12 0' +
            circle(0.75),
        }),
        svg('path', { class: 'cx-lines', d: 'M-6 19a6 6 0 0 1 12 0', 'stroke-dasharray': '.7 .6' }),
        ...labels
      );
      return plot;
    });
  }, [JSON.stringify(stats), idx, dense, sides.map((s) => s.id).join()]);
  useEffect(() => {
    root.current
      .querySelector('[data-z="' + (dense ? 2 : 0) + '"]')
      ?.dispatchEvent(new Event('pointerenter'));
  }, [plots]);
  return panel(
    'cx-shots',
    row(heading('arena', 'Shooting Zones'), tabs('Shot measure', modes, mode, set)),
    h(
      'p',
      null,
      dense
        ? 'Located attempts · ' +
            samples
              .map((s, i) => sides[i].alias + ' ' + s.shots.length + ' of ' + (s.attempts ?? '—'))
              .join(' / ') +
            ' · Recent sample totals'
        : 'Two- and three-point averages · Insufficient locations for a detailed comparison.'
    ),
    h(
      'div',
      { ref: root },
      h('div', { className: 'cx-gap', 'aria-live': 'polite' }),
      h(
        'div',
        { className: 'cx-pair' },
        plots.map((plot, i) =>
          h(
            'div',
            { className: 'cx-' + i },
            h('strong', null, sides[i].name),
            plot,
            h('div', { className: 'cx-break' })
          )
        )
      )
    ),
    h(
      'p',
      null,
      'Stronger color indicates a higher value on the shared scale. Select a zone to compare both sides.'
    )
  );
}
