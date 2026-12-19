const seasonLabel = (year) => year + '–' + String(year + 1).slice(-2);
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const finite = Number.isFinite;

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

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

export function careerChart(seasons, initialPhase, statLabel) {
  const panel = element('section');
  panel.className = 'career-chart';
  const title = element('h3', 'Career statistics');
  const controls = element('div');
  controls.className = 'career-controls';
  function select(label, options) {
    const field = element('label', label),
      input = element('select');
    for (const [key, text] of options) input.add(new Option(text, key));
    field.append(input);
    controls.append(field);
    return input;
  }
  const phases = [...new Set(seasons.map((s) => s.type))];
  const phase = select(
    'Competition',
    phases.map((k) => [k, { REG: 'Regular season', PST: 'Playoffs', PRE: 'Preseason' }[k] || k])
  );
  if (phases.includes(initialPhase)) phase.value = initialPhase;
  const group = select('Measure', [
    ['average', 'Per-game averages'],
    ['total', 'Season totals and rates'],
  ]);
  const metric = select('Statistic', []);
  const plot = element('div'),
    readout = element('output');
  readout.className = 'career-readout';
  panel.append(title, controls, readout, plot);
  const rows = () =>
    seasons
      .filter((s) => s.type === phase.value)
      .slice()
      .sort((a, b) => a.year - b.year);
  function draw() {
    const data = rows().map((s) => ({
      year: Number(s.year),
      value: seasonValue(s.teams || [], group.value, metric.value),
    }));
    const valid = data.filter((d) => finite(d.value));
    plot.replaceChildren();
    if (!valid.length) {
      readout.textContent = 'No season data for this selection.';
      return;
    }
    const values = valid.map((d) => d.value);
    const low = Math.min(0, ...values),
      high = Math.max(low + 1, ...values);
    const start = data[0].year,
      end = data.at(-1).year;
    const x = (year) => (start === end ? 330 : 55 + (555 * (year - start)) / (end - start));
    const y = (value) => 172 - (143 * (value - low)) / (high - low);
    const display = (v) => number.format(v) + (metric.value.endsWith('_pct') ? '%' : '');
    const show = (d) => {
      readout.textContent =
        seasonLabel(d.year) + '   ·   ' + metric.selectedOptions[0].text + '   ' + display(d.value);
    };
    show(valid.at(-1));
    const chart = svg('svg', {
      viewBox: '0 0 645 210',
      role: 'group',
      'aria-label': metric.selectedOptions[0].text,
    });
    for (let i = 0; i <= 4; i++) {
      const v = low + ((high - low) * i) / 4;
      chart.append(
        svg('line', { x1: 55, x2: 610, y1: y(v), y2: y(v), class: 'career-grid' }),
        svg('text', { x: 47, y: y(v) + 4, 'text-anchor': 'end' }, number.format(v))
      );
    }
    let previous;
    for (const d of data) {
      if (!finite(d.value)) {
        previous = null;
        continue;
      }
      if (previous && previous.year + 1 === d.year)
        chart.append(
          svg('line', {
            x1: x(previous.year),
            y1: y(previous.value),
            x2: x(d.year),
            y2: y(d.value),
            class: 'career-line',
          })
        );
      previous = d;
    }
    for (const d of valid) {
      const point = svg('g', {
        tabindex: 0,
        'aria-label': seasonLabel(d.year) + ' · ' + display(d.value),
        class: 'career-point',
      });
      point.append(
        svg('circle', { cx: x(d.year), cy: y(d.value), r: 11, fill: 'transparent' }),
        svg('circle', { cx: x(d.year), cy: y(d.value), r: 4, class: 'career-dot' })
      );
      for (const event of ['pointerenter', 'focus', 'click'])
        point.addEventListener(event, () => show(d));
      chart.append(point);
    }
    const step = Math.max(1, Math.ceil((end - start) / 5));
    for (const d of data)
      if (d.year === end || ((d.year - start) % step === 0 && end - d.year >= step)) {
        chart.append(
          svg('text', { x: x(d.year), y: 198, 'text-anchor': 'middle' }, seasonLabel(d.year))
        );
      }
    plot.append(chart);
  }
  function refresh() {
    const previous = metric.value;
    const keys = new Set(
      rows().flatMap((s) =>
        (s.teams || []).flatMap((t) =>
          Object.keys(t[group.value] || {}).filter((k) => finite(t[group.value][k]))
        )
      )
    );
    metric.replaceChildren();
    for (const k of keys)
      metric.add(new Option(statLabel(k) === k ? k.replaceAll('_', ' ') : statLabel(k), k));
    metric.value = keys.has(previous)
      ? previous
      : keys.has('points')
        ? 'points'
        : metric.options[0]?.value || '';
    draw();
  }
  phase.onchange = group.onchange = refresh;
  metric.onchange = draw;
  refresh();
  return panel;
}
