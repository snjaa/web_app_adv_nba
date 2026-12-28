import { num } from './projection-stats.js';
export const fmt = (x, d = 1, unit = '') => (num(x) ? x.toFixed(d) + unit : '—');
export function delta(x, y, d = 1) {
  if (!num(x) || !num(y)) return '—';
  const v = +(x - y).toFixed(d);
  return (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), d);
}
export function tone(x, y, reverse = false, d = 1) {
  if (!num(x) || !num(y)) return '';
  const diff = +(x - y).toFixed(d) * (reverse ? -1 : 1);
  return diff > 0 ? 'positive' : diff < 0 ? 'negative' : '';
}
const frames = new WeakMap();
export function count(el, value, d = 1, unit = '') {
  const old = Number(el.dataset.count);
  cancelAnimationFrame(frames.get(el));
  function write(n) {
    el.textContent = fmt(n, d, unit);
    el.dataset.count = num(n) ? n : 'NaN';
  }
  if (
    !num(value) ||
    !num(old) ||
    old === value ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    write(value);
    return;
  }
  const start = performance.now();
  function tick(t) {
    if (!el.isConnected) return;
    const k = Math.min(1, Math.max(0, (t - start) / 400));
    write(k === 1 ? value : value + (old - value) * (1 - k) ** 3);
    if (k < 1) frames.set(el, requestAnimationFrame(tick));
  }
  frames.set(el, requestAnimationFrame(tick));
}
export const chartStats = {
  pts: 'Points',
  three: '3PT made',
  ta: '3PT attempts',
  two: '2PT made',
  fg: 'Field goals made',
  fga: 'Field goal attempts',
  ft: 'Free throws made',
  fta: 'Free throw attempts',
  reb: 'Rebounds',
  ast: 'Assists',
  stl: 'Steals',
  blk: 'Blocks',
  to: 'Turnovers',
  pf: 'Fouls',
  min: 'Minutes',
};
export const trendStats = {
  pts: 'Points',
  reb: 'Rebounds',
  ast: 'Assists',
  three: '3PT made',
  fgPct: 'Shooting · FG%',
  min: 'Minutes',
  to: 'Turnovers',
  load: 'Workload index',
};
export const pct = new Set([
  'threePct',
  'twoPct',
  'ftPct',
  'fgPct',
  'efg',
  'ts',
  'tpar',
  'ftr',
  'usage',
  'dd',
  'td',
]);
export const groups = {
  Shooting: {
    pts: 'Points',
    fg: 'Field goals made',
    fga: 'Field goal attempts',
    fgPct: 'FG%',
    three: '3PT made',
    ta: '3PT attempts',
    threePct: '3PT%',
    two: '2PT made',
    twoA: '2PT attempts',
    twoPct: '2PT%',
    ft: 'Free throws made',
    fta: 'Free throw attempts',
    ftPct: 'FT%',
    paint: 'Points in the paint',
    mid: 'Mid-range points',
    second: 'Second-chance points',
  },
  Playmaking: {
    ast: 'Assists',
    to: 'Turnovers',
    atr: 'Assist / turnover',
    potential: 'Potential assists',
    created: 'Points from assists',
    usage: 'Usage rate',
    min: 'Minutes',
  },
  Defense: {
    reb: 'Total rebounds',
    oreb: 'Offensive rebounds',
    dreb: 'Defensive rebounds',
    stl: 'Steals',
    blk: 'Blocks',
    pf: 'Personal fouls',
    drtg: 'Defensive rating',
    contested: 'Contested shots',
  },
  Advanced: {
    efg: 'Effective FG%',
    ts: 'True shooting',
    tpar: '3PT attempt rate',
    ftr: 'Free throw rate',
    per36: 'Points per 36',
    ppp: 'Points per possession',
    ortg: 'Offensive rating',
    efficiency: 'Player efficiency',
    pr: 'Points + rebounds',
    pa: 'Points + assists',
    ra: 'Rebounds + assists',
    pra: 'PTS + REB + AST',
    stocks: 'Steals + blocks',
    dd: 'Double-double chance',
    td: 'Triple-double chance',
  },
};
const meanings = {
  atr: 'Assists for every turnover.',
  usage: 'Estimated share of team plays finished by this player on the floor.',
  drtg: 'Points allowed per 100 possessions with this player on the floor.',
  efg: 'Field goal percentage with extra credit for made threes.',
  ts: 'Scoring efficiency across twos, threes and free throws.',
  tpar: 'Share of field goal attempts taken from three.',
  ftr: 'Free throw attempts per 100 field goal attempts.',
  per36: 'Scoring at this pace over 36 minutes.',
  ppp: 'Scoring per individual possession used.',
  ortg: 'Points produced per 100 possessions.',
  efficiency:
    'NBA box score efficiency adds points, boards, assists, steals and blocks, then subtracts missed shots and turnovers.',
  pr: 'Combined points and rebounds.',
  pa: 'Combined points and assists.',
  ra: 'Combined rebounds and assists.',
  pra: 'Combined points, rebounds and assists.',
  stocks: 'Combined steals and blocks.',
  dd: 'Double figures in at least two major categories. Season shows observed frequency.',
  td: 'Double figures in at least three major categories. Season shows observed frequency.',
};
export function box(table, group, line, ref) {
  const tbody = table.tBodies[0];
  const missing =
    'Insufficient tracking data, attempts or joint outcome history for this estimate.';
  if (tbody.dataset.group !== group) {
    tbody.replaceChildren();
    tbody.dataset.group = group;
    for (const [key, label] of Object.entries(groups[group])) {
      const tr = tbody.insertRow();
      tr.dataset.key = key;
      tr.insertCell().textContent = label;
      for (let i = 0; i < 3; i++) tr.insertCell();
    }
  }
  for (const tr of tbody.rows) {
    const k = tr.dataset.key,
      x = line[k],
      y = ref[k],
      d = k === 'atr' || (num(x) && x > 0 && x < 1) ? 2 : 1;
    const [name, season, projection, diff] = tr.cells;
    const unit = pct.has(k) ? '%' : '';
    count(season, y, d, unit);
    count(projection, x, d, unit);
    diff.textContent = delta(x, y, d) + (unit && num(x) && num(y) ? ' pp' : '');
    diff.className = tone(x, y, ['to', 'pf', 'drtg'].includes(k), d);
    const tip = [meanings[k], (!num(x) || !num(y)) && missing].filter(Boolean).join(' ');
    let b = name.querySelector('button');
    if (tip) {
      if (!b) {
        b = document.createElement('button');
        b.className = 'pj-info';
        b.textContent = 'i';
        name.append(b);
      }
      b.dataset.help = tip;
      b.setAttribute('aria-label', tip);
    } else b?.remove();
  }
}
export function keyStats(metrics, row, period) {
  const options = [
    ['three', fmt(row.ta) + ' att · ' + fmt(row.threePct, 1, '%')],
    ['reb', fmt(row.oreb) + ' O · ' + fmt(row.dreb) + ' D'],
    ['ast', fmt(row.atr, 2) + ' AST/TO'],
    ['fgPct', fmt(row.fg) + ' / ' + fmt(row.fga) + ' FG'],
    ['min', fmt(num(row.min) ? (row.min / (period ? 12 : 48)) * 100 : null, 0, '%') + ' of time'],
    ['to', fmt(row.to36) + ' per 36'],
  ];
  options.forEach(([k, sub], i) => {
    const el = metrics.children[i];
    count(el.querySelector('strong'), row[k], 1, k === 'fgPct' ? '%' : '');
    el.querySelector('small').textContent = sub;
  });
}
// A single anchored tooltip also works for focus and touch, including SVG zones.
export function tooltips(root) {
  const tip = document.createElement('div');
  tip.className = 'pj-tip';
  tip.hidden = true;
  tip.setAttribute('role', 'tooltip');
  root.append(tip);
  function hide() {
    tip.hidden = true;
  }
  function show(e) {
    const t = e.target.closest('[data-help]');
    if (!t) return hide();
    const r = t.getBoundingClientRect();
    tip.replaceChildren();
    if (t.logo) tip.append(t.logo);
    tip.append(t.dataset.help);
    tip.hidden = false;
    tip.style.left =
      Math.max(
        6,
        Math.min(innerWidth - tip.offsetWidth - 6, r.left + (r.width - tip.offsetWidth) / 2)
      ) + 'px';
    tip.style.top =
      (r.top > tip.offsetHeight + 12 ? r.top - tip.offsetHeight - 8 : r.bottom + 8) + 'px';
  }
  for (const event of ['pointerover', 'focusin', 'click']) root.addEventListener(event, show);
  root.addEventListener('pointerleave', hide);
  root.addEventListener('focusout', hide);
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide();
  });
  document.addEventListener('scroll', hide, { passive: true, capture: true });
  document.addEventListener('pointerdown', (e) => {
    if (!root.contains(e.target)) hide();
  });
  return hide;
}
