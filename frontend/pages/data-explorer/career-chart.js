import { box, button, el, empty } from './detail-ui.js';
let serial = 0;
const finite = Number.isFinite;
function svg(tag, attrs, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

export function seasonValue(teams, group, key) {
  if (!teams.length || !teams.every((team) => finite(team[group]?.[key]))) return null;
  const sum = (field) =>
    teams.every((t) => finite(t.total?.[field]))
      ? teams.reduce((v, t) => v + t.total[field], 0)
      : null;
  let value;
  if (teams.length === 1) value = teams[0][group][key];
  else if (key.endsWith('_rating') || key === 'pace') return null;
  else if (group === 'average') {
    const games = sum('games_played');
    if (!games) return null;
    const total = sum(
      { off_rebounds: 'offensive_rebounds', def_rebounds: 'defensive_rebounds' }[key] || key
    );
    value = (total ?? teams.reduce((v, t) => v + t.average[key] * t.total.games_played, 0)) / games;
  } else if (key.endsWith('_pct') || key.endsWith('_ratio')) {
    const base = key.replace(/_pct$/, '');
    let numerator = sum(base + '_made'),
      denominator = sum(base + '_att');
    if (key === 'effective_fg_pct') {
      const fg = sum('field_goals_made'),
        threes = sum('three_points_made');
      numerator = fg === null || threes === null ? null : fg + threes / 2;
      denominator = sum('field_goals_att');
    } else if (key === 'true_shooting_pct') {
      numerator = sum('points');
      denominator = 2 * sum('true_shooting_att');
    } else if (key === 'assists_turnover_ratio') {
      numerator = sum('assists');
      denominator = sum('turnovers');
    }
    if (numerator === null || !denominator) return null;
    value = numerator / denominator;
  } else value = sum(key);
  return key.endsWith('_pct') && key !== 'usage_pct' ? value * 100 : value;
}

// SVG paths scale with the plot. Labels and interaction targets remain in CSS pixels.
export function trend(rows, series, onPick, format, selected) {
  const root = box('dv-trend'),
    plot = box('dv-plot');
  const values = rows.flatMap((r) => series.map((k) => r[k])).filter(finite);
  if (!values.length) return empty('No values for this selection.');
  const min = Math.min(...values),
    max = Math.max(...values),
    span = max - min || Math.max(1, max * 0.1);
  const low = Math.max(min >= 0 ? 0 : -Infinity, min - span * 0.15),
    high = max + span * 0.15;
  const y = (n) => (100 * (high - n)) / (high - low);
  const x = (i) => (100 * (i + 0.5)) / rows.length;
  const id = 'dv-fill-' + ++serial;
  const chart = svg('svg', {
    viewBox: '0 0 100 100',
    preserveAspectRatio: 'none',
    'aria-hidden': true,
  });
  const gradient = svg('linearGradient', { id, x1: 0, x2: 0, y1: 0, y2: 1 });
  gradient.append(
    svg('stop', { 'stop-color': 'var(--dv-accent)', 'stop-opacity': 0.24 }),
    svg('stop', { offset: 1, 'stop-color': 'var(--dv-accent)', 'stop-opacity': 0.01 })
  );
  chart.append(gradient);
  plot.append(chart);
  for (let i = 0; i <= 3; i++) {
    const tick = el('span', 'dv-tick', format(high - ((high - low) * i) / 3));
    tick.style.top = (i * 100) / 3 + '%';
    plot.append(tick);
  }
  for (const [j, key] of series.entries()) {
    let path = '',
      last,
      start;
    function finish() {
      if (!path) return;
      if (!j)
        chart.append(
          svg('path', {
            d: path + ' L' + last + ' 100 L' + start + ' 100Z',
            fill: 'url(#' + id + ')',
          })
        );
      chart.append(
        svg('path', {
          d: path,
          'vector-effect': 'non-scaling-stroke',
          class: 'dv-path' + (j ? ' dv-other' : ''),
        })
      );
      path = '';
    }
    rows.forEach((r, i) => {
      if (!finite(r[key])) return finish();
      if (r.year && i && r.year !== rows[i - 1].year + 1) finish();
      if (!path) {
        start = x(i);
        path = 'M' + start + ' ' + y(r[key]);
      } else {
        const mid = (last + x(i)) / 2;
        path +=
          ' C' +
          mid +
          ' ' +
          y(rows[i - 1][key]) +
          ' ' +
          mid +
          ' ' +
          y(r[key]) +
          ' ' +
          x(i) +
          ' ' +
          y(r[key]);
      }
      last = x(i);
    });
    finish();
  }
  const step = Math.max(1, Math.ceil(rows.length / 5));
  rows.forEach((r, i) => {
    const hit = button('', () => onPick(r), 'dv-point');
    hit.style.left = x(i) + '%';
    hit.style.width = 100 / rows.length + '%';
    if (selected != null) hit.setAttribute('aria-pressed', String(selected === r.year));
    const label = r.label + ' · ' + series.map((k) => format(r[k])).join(' – ');
    hit.setAttribute('aria-label', label);
    const tip = el('span', 'dv-tooltip', label);
    if (x(i) < 25) tip.style.left = '0';
    if (x(i) > 75) tip.style.right = '0';
    hit.append(tip);
    if (i === rows.length - 1 || (i % step === 0 && rows.length - 1 - i >= step))
      hit.append(el('span', 'dv-axis', r.axis));
    series.forEach((k, j) => {
      if (!finite(r[k])) return;
      const dot = el('i', j ? 'dv-other' : '');
      dot.style.top = y(r[k]) + '%';
      hit.append(dot);
    });
    plot.append(hit);
  });
  root.append(plot);
  return root;
}
