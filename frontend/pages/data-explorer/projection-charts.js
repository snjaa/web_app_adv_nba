import { NBAIdentity } from '../../shell/nba-identity.js';
import { mean, num, sum } from './projection-stats.js';
import { distribution } from './projection-engine.js';
import { fmt, count, chartStats, trendStats, delta } from './projection-ui.js';
const axis = (max) => {
  const rough = Math.max(0.001, max) / 4,
    power = 10 ** Math.floor(Math.log10(rough));
  return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => x * power >= rough) * power;
};
export function breakdown(host, model, period, key) {
  const values = model.quarters.map((r) => r[key]),
    base = model.reference.map((r) => r[key]);
  const reverse = ['to', 'pf'].includes(key);
  const best = values.every(num) ? (reverse ? Math.min : Math.max)(...values) : null;
  const step = axis(Math.max(...values.filter(num), ...base.filter(num), 0.01));
  const digits = step < 0.25 ? 2 : 1;
  const percent = (x) => (num(x) ? (100 * x) / (step * 4) : 0);
  if (!host.childElementCount) {
    host.innerHTML =
      Array.from(
        { length: 5 },
        (_, i) => '<div class="pj-gridline" style="bottom:' + 25 * i + '%"><span></span></div>'
      ).join('') +
      values
        .map(
          (v, i) =>
            '<button type="button" data-q="' +
            (i + 1) +
            '"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><rect x="24" y="0" width="24" height="100" rx="3"/><rect x="52" y="0" width="24" height="100" rx="3"/></svg><strong></strong><span>Q' +
            (i + 1) +
            '</span></button>'
        )
        .join('');
  }
  host
    .querySelectorAll('.pj-gridline span')
    .forEach((el, i) => (el.textContent = Number((step * i).toFixed(4))));
  host.querySelectorAll('button').forEach((b, i) => {
    const v = values[i],
      q = i + 1;
    b.setAttribute('aria-pressed', period === q);
    b.classList.toggle('peak', num(v) && v === best);
    b.classList.toggle('dim', !!period && period !== q);
    const tip =
      'Q' +
      q +
      ' · ' +
      chartStats[key] +
      '\nProjected  ' +
      fmt(v, 2) +
      '\n' +
      (model.log.length ? 'Sample' : 'Estimated season') +
      '  ' +
      fmt(base[i], 2);
    b.dataset.help = tip;
    b.setAttribute('aria-label', tip);
    const [left, right] = b.querySelectorAll('rect');
    left.style.transform = 'scaleY(' + percent(base[i]) / 100 + ')';
    right.style.transform = 'scaleY(' + percent(v) / 100 + ')';
    const label = b.querySelector('strong');
    label.style.bottom = percent(v) + '%';
    count(label, v, digits);
  });
  const leaders = values.flatMap((v, i) => (v === best ? ['Q' + (i + 1)] : [])),
    share = (100 * best) / sum(values);
  host.nextElementSibling.textContent = !num(best)
    ? 'Not enough data to project this statistic.'
    : values.every((v) => v === best)
      ? 'All four quarters have the same projection.'
      : leaders.join(' & ') +
        (leaders.length > 1 ? ' share the ' : ' has the ') +
        (reverse ? 'fewest' : 'most') +
        ' projected ' +
        chartStats[key].toLowerCase() +
        ' at ' +
        fmt(best, digits) +
        (share > 0
          ? ' · ' + fmt(share, 0, '%') + (leaders.length > 1 ? ' each.' : ' of the game total.')
          : '.');
}
export function gauge(host, model, row) {
  if (!host.children.length) {
    const wedges = Array.from(
      { length: 40 },
      (_, i) =>
        '<path d="M15 144 A129 129 0 0 1 273 144" pathLength="100" stroke-dasharray="2.1 100" stroke-dashoffset="-' +
        2.5 * i +
        '" stroke="' +
        (i < 16 ? '#13aa78' : i < 28 ? '#eda626' : '#e15353') +
        '"/>'
    ).join('');
    host.innerHTML =
      '<svg viewBox="0 0 288 161" fill="none" stroke-width="15" aria-hidden="true">' +
      wedges +
      '<g class="pj-pointer"><circle cx="15" cy="144" r="9" fill="var(--text)" stroke="var(--surface)" stroke-width="3"/></g></svg><div><strong></strong> / 100<b></b></div>';
  }
  const value = row.load;
  host.querySelector('.pj-pointer').style.transform = 'rotate(' + (value || 0) * 1.8 + 'deg)';
  count(host.querySelector('strong'), value, 0);
  const label = host.querySelector('b');
  label.textContent = !num(value)
    ? 'Unavailable'
    : value < 40
      ? 'Low load'
      : value < 70
        ? 'Moderate load'
        : 'High load';
  label.className = !num(value) ? '' : value < 40 ? 'positive' : value < 70 ? 'amber' : 'negative';
  const { work, settings } = model;
  const stats = [
    ['Accumulated minutes', fmt(row.elapsed) + ' min'],
    [
      'Rest days',
      fmt(settings.rest, 0) +
        (settings.rest === 0 ? ' · Back-to-back' : settings.rest > 0 ? ' · No back-to-back' : ''),
    ],
    ['Last 5 · avg minutes', fmt(work.recent)],
    [
      'Previous 7 days',
      num(work.week) ? work.week + ' games · ' + fmt(work.weekMin) + ' min' : '—',
    ],
    ['Pace · per 48', fmt(settings.pace)],
    ['Load · Q1 to Q4', model.quarters.map((q) => fmt(q.load, 0)).join(' / ')],
  ];
  host.nextElementSibling.innerHTML = stats
    .map(([key, v]) => '<div class="pj-row"><span>' + key + '</span><b>' + v + '</b></div>')
    .join('');
}
export function odds(host, row, q) {
  const bins = distribution(row.ta, num(row.threePct) ? row.threePct / 100 : null);
  if (!bins) {
    host.textContent = 'Shot volume unavailable.';
    return;
  }
  const best = bins.indexOf(Math.max(...bins)),
    peak = bins[best];
  if (host.children.length !== 2) {
    host.innerHTML =
      '<div class="pj-hist">' +
      bins
        .map((_, i) => '<button><i></i><span>' + i + (i === 6 ? '+' : '') + '</span></button>')
        .join('') +
      '</div><p></p>';
  }
  host.querySelectorAll('button').forEach((b, i) => {
    b.dataset.help = (i === 6 ? '6+' : i) + ' made · ' + fmt(bins[i] * 100, 2, '%');
    b.setAttribute('aria-label', b.dataset.help);
    b.classList.toggle('peak', best === i);
    b.firstChild.style.transform = 'scaleY(' + bins[i] / peak + ')';
  });
  host.lastChild.textContent =
    (q ? 'Q' + q : 'Full game') +
    ' · ' +
    fmt((1 - bins[0]) * 100, 1, '%') +
    ' for 1+ · ' +
    fmt(sum(bins.slice(3)) * 100, 1, '%') +
    ' for 3+ · Most likely ' +
    best +
    (best === 6 ? '+' : '') +
    ' · ' +
    fmt(row.ta) +
    ' attempts at ' +
    fmt(row.threePct, 1, '%');
}
export function trend(host, model, q, key, limit, row, ref) {
  const history = model.timeline.map((g) => ({ ...g, line: q ? g.quarters[q - 1] : g }));
  const start = Math.max(0, history.length - limit),
    sample = history.slice(start);
  const avg = ref[key],
    future = row[key],
    values = sample.map((g) => g.line[key]);
  const interval = key === 'pts' && !q ? model.interval : null;
  if (!values.some(num) || !num(future)) {
    host.innerHTML = '<div class="pj-empty"></div>';
    host.firstChild.textContent = model.history.busy
      ? 'Reading recorded plays…'
      : 'No recorded games for this selection. Season-based projections remain available.';
    return;
  }
  const step = axis(Math.max(...values.filter(num), avg || 0, future, interval?.[1] || 0, 0.1));
  const x = (i) => 4 + (92 * i) / sample.length,
    y = (v) => 100 - (v / (step * 4)) * 100;
  const path = (series) =>
    series
      .map((v, i) => (num(v) ? (num(series[i - 1]) ? 'L' : 'M') + x(i) + ' ' + y(v) : ''))
      .join('');
  const moving = sample.map((_, i) =>
    mean(history.slice(Math.max(0, start + i - 4), start + i + 1).map((g) => g.line[key]))
  );
  const grid = [0, 1, 2, 3, 4]
    .map(
      (i) =>
        '<div class="pj-gridline" style="bottom:' +
        i * 25 +
        '%"><span>' +
        Number((i * step).toFixed(4)) +
        '</span></div>'
    )
    .join('');
  const last = values.findLastIndex(num);
  host.innerHTML =
    grid +
    '<svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" stroke="var(--accent)" stroke-width="2.6">' +
    (interval
      ? '<rect fill="var(--accent)" stroke="none" opacity=".19" x="94" width="4" y="' +
        y(interval[1]) +
        '" height="' +
        (y(interval[0]) - y(interval[1])) +
        '"/>'
      : '') +
    (num(avg)
      ? '<path stroke="var(--text-muted)" stroke-dasharray="3 4" d="M0 ' + y(avg) + ' H100"/>'
      : '') +
    '<path d="' +
    path(moving) +
    '" stroke="var(--rolling)" stroke-width="2"/><path class="pj-draw" pathLength="1" d="' +
    path(values) +
    '"/><path stroke-dasharray="5 4" d="M' +
    x(last) +
    ' ' +
    y(values[last]) +
    ' L96 ' +
    y(future) +
    '"/></svg>';
  const unit = key === 'fgPct' ? '%' : '';
  [...values, future].forEach((v, i) => {
    if (!num(v)) return;
    const g = sample[i],
      b = document.createElement('button');
    b.style.left = x(i) + '%';
    b.style.top = y(v) + '%';
    if (g) {
      b.logo = NBAIdentity.avatar(g.opp, 'team');
      b.dataset.help =
        g.date +
        ' · ' +
        (g.home ? 'Home vs ' : 'Away at ') +
        g.opp.alias +
        '\n' +
        trendStats[key] +
        ' ' +
        fmt(v, 1, unit) +
        ' · ' +
        fmt(g.line.min) +
        ' min\nMoving avg ' +
        fmt(moving[i], 1, unit);
    } else {
      b.className = 'next';
      b.dataset.help = 'Projection · ' + fmt(v, 1, unit);
    }
    b.setAttribute('aria-label', b.dataset.help);
    host.append(b);
  });
  const recent = mean(values.slice(-5)),
    n = values.slice(-5).filter(num).length;
  const note = document.createElement('p');
  note.textContent =
    (sample.length === 1
      ? sample[0].date + ' · 1 game · '
      : sample[0].date +
        ' → ' +
        sample.at(-1).date +
        ' · ' +
        sample.length +
        ' games · Last ' +
        n +
        ' avg ') +
    fmt(recent, 1, unit) +
    (num(avg) ? ' (' + delta(recent, avg) + (unit ? ' pp' : '') + ' vs reference)' : '');
  host.append(note);
}
