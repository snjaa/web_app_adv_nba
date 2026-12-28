import { num, sum, ratio, clamp } from './projection-stats.js';
import { fmt } from './projection-ui.js';
// 10 SVG units per foot. Rim 5.25 ft from baseline, arc 23.75 ft,
// corner distance 22 ft. The restricted area is drawn over the paint.
const zones = [
  ['Restricted area', 'M210 40H290V52.5A40 40 0 0 1 210 52.5Z', 250, 74],
  ['Paint', 'M170 0H330V190H170Z', 250, 137],
  ['Left mid-range', 'M30 0H170V276.13A237.5 237.5 0 0 1 30 141.98Z', 102, 122],
  ['Right mid-range', 'M330 0H470V141.98A237.5 237.5 0 0 1 330 276.13Z', 398, 122],
  ['Center mid-range', 'M170 190H330V276.13A237.5 237.5 0 0 1 170 276.13Z', 250, 236],
  ['Left corner three', 'M0 0H30V141.98H0Z', 15, 75],
  ['Right corner three', 'M470 0H500V141.98H470Z', 485, 75],
  ['Left wing three', 'M0 141.98H30A237.5 237.5 0 0 0 170 276.13L150 335H0Z', 64, 278],
  [
    'Right wing three',
    'M470 141.98H500V335H350L330 276.13A237.5 237.5 0 0 0 470 141.98Z',
    436,
    278,
  ],
  ['Above-the-break three', 'M170 276.13A237.5 237.5 0 0 0 330 276.13L350 335H150Z', 250, 312],
];
export function locations(model, row, q) {
  const shots = model.log.flatMap((g) =>
    (q ? [g.quarters[q - 1]] : g.quarters).flatMap((r) => r.zones)
  );
  const parts = [];
  for (const [lo, hi, m, a] of [
    [0, 5, 'two', 'twoA'],
    [5, 10, 'three', 'ta'],
  ]) {
    const sample = shots.filter(([i]) => i >= lo && i < hi);
    const add = (title, ids, n, made) => parts.push({ title, ids, n, made, points: lo ? 3 : 2 });
    if (sample.length >= 10) {
      for (let idx = lo; idx < hi; idx++) {
        const local = sample.filter(([i]) => i === idx);
        add(zones[idx][0], [idx], local.length, sum(local.map((s) => s[1])));
      }
    } else {
      const b = model.base;
      if (
        !lo &&
        num(b.paintA) &&
        num(b.paint) &&
        b.paintA <= b.twoA &&
        b.paint <= 2 * b.two &&
        b.twoA - b.paintA >= b.two - b.paint / 2
      ) {
        add('Paint incl. rim', [0, 1], b.paintA, b.paint / 2);
        add('Outside paint', [2, 3, 4], b.twoA - b.paintA, b.two - b.paint / 2);
      } else
        add(
          lo ? 'Three-point range' : 'Two-point range',
          lo ? [5, 6, 7, 8, 9] : [0, 1, 2, 3, 4],
          b[a],
          b[m]
        );
    }
    const group = parts.filter((p) => p.ids[0] >= lo && p.ids[0] < hi);
    const total = sum(group.map((p) => p.n)),
      makes = sum(group.map((p) => p.made));
    for (const p of group) {
      const share = ratio(p.n, total);
      p.historical = ratio(p.made, p.n, 100);
      if (sample.length >= 10) p.sample = p.n;
      if (!num(share) || !num(row[m]) || !num(row[a])) continue;
      // Allocate makes and misses independently with a four-attempt prior
      // proportional to observed shot mix. Both totals reconcile with the box.
      p.hits = (row[m] * (p.made + 4 * share)) / (makes + 4);
      p.attempts = p.hits + ((row[a] - row[m]) * (p.n - p.made + 4 * share)) / (total - makes + 4);
      p.pct = ratio(p.hits, p.attempts, 100);
      p.expected = p.hits * p.points;
    }
  }
  return parts;
}
export function court(host, model, row, q, mode) {
  const parts = locations(model, row, q);
  if (!host.firstChild) {
    host.innerHTML =
      '<svg viewBox="0 0 500 335" aria-label="Estimated shot distribution">' +
      [1, 0, 2, 3, 4, 5, 6, 7, 8, 9]
        .map((i) => '<path tabindex="0" role="img" data-zone="' + i + '" d="' + zones[i][1] + '"/>')
        .join('') +
      '<g stroke="currentColor" fill="none" stroke-width="2" opacity=".75" pointer-events="none"><path d="M220 40H280M250 40V45M170 0V190H330V0M30 0V141.98A237.5 237.5 0 0 0 470 141.98V0M190 190A60 60 0 0 0 310 190M210 40V52.5A40 40 0 0 0 290 52.5V40"/><circle cx="250" cy="52.5" r="7.5"/><path stroke-dasharray="6 5" d="M190 190A60 60 0 0 1 310 190"/></g>' +
      zones
        .map(
          ([, d, x, y], i) =>
            '<text x="' +
            x +
            '" y="' +
            y +
            '" ' +
            ([5, 6].includes(i) ? 'transform="rotate(-90 ' + x + ' ' + y + ')"' : '') +
            '></text>'
        )
        .join('') +
      '</svg><div class="pj-zones"></div><p></p>';
  }
  const max = Math.max(0.01, ...parts.map((p) => p[mode] || 0));
  host.querySelectorAll('text').forEach((t) => (t.textContent = ''));
  const list = host.querySelector('.pj-zones');
  list.replaceChildren();
  for (const p of parts) {
    const v = p[mode],
      value = fmt(v, mode === 'pct' ? 0 : 1, mode === 'pct' ? '%' : '');
    const tip =
      p.title +
      '\n' +
      fmt(p.hits, 2) +
      ' made / ' +
      fmt(p.attempts, 2) +
      ' attempts · ' +
      fmt(p.pct, 1, '%') +
      '\nExpected points ' +
      fmt(p.expected, 2) +
      '\nHistorical ' +
      fmt(p.historical, 1, '%') +
      (num(p.sample) ? ' · ' + p.sample + ' shots' : '');
    const shade = clamp((v || 0) / max, 0, 1);
    const color = 'color-mix(in srgb,var(--accent) ' + (6 + shade * 70) + '%,var(--surface))';
    for (const i of p.ids) {
      const path = host.querySelector('[data-zone="' + i + '"]');
      path.style.fill = color;
      path.dataset.help = tip;
      path.setAttribute('aria-label', tip);
      path.setAttribute('tabindex', i === p.ids[0] ? 0 : -1);
    }
    const label = host.querySelectorAll('text')[p.ids.length === 1 ? p.ids[0] : p.ids.at(-1)];
    label.textContent = value;
    label.style.fill = 'var(--text)';
    const b = document.createElement('button');
    b.dataset.help = tip;
    b.innerHTML =
      '<i style="background:' + color + '"></i><span>' + p.title + '</span><b>' + value + '</b>';
    list.append(b);
  }
  host.lastChild.textContent = parts.some((p) => num(p.sample))
    ? 'Estimated from recorded locations. Sparse samples use broader season zones.'
    : 'Estimated from season shot mix. Precise locations unavailable.';
}
