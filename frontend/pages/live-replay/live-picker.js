import { gameDate } from './game-picker.js';
import { brand, button, image, esc, icon, options } from './broadcast.js';
import { stateOf, active, ordered, choose, tip, clockOf, scores } from './live-model.js';

const dateText = (d) =>
  new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    weekday: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
const day = (g) => gameDate(g.scheduled);
const name = (g) => [g.away, g.home].map((t) => brand(t).alias).join(' @ ');
const teamKey = (t) => t.id || t.alias;
export function picker(root, year, load, onSelect) {
  root.innerHTML =
    '<div class="lg-head"><h2>Live Games</h2><div class="lg-day">' +
    button('prev', 'Previous game day') +
    '<label>' +
    icon('calendar') +
    '<strong></strong><select aria-label="Game day · ET"></select></label>' +
    button('next', 'Next game day') +
    '</div>' +
    '<small role="status"></small>' +
    button('games', 'All Games', icon('games') + 'All Games') +
    '</div><div class="lg-strip" aria-label="Matchups"></div><dialog class="lg-dialog" aria-label="All Games"><div><h3>All Games</h3>' +
    button('close', 'Close') +
    '</div><div class="lg-fields">' +
    '<label>Season<select>' +
    options(
      Array.from({ length: year - 2017 }, (_, i) => [
        year - i,
        year - i + '–' + String(year - i + 1).slice(-2),
      ])
    ) +
    '</select></label><label>Season phase<select>' +
    options([
      ['REG', 'Regular season'],
      ['PST', 'Playoffs'],
      ['PRE', 'Preseason'],
    ]) +
    '</select></label>' +
    '<div>Team<details><summary></summary><div></div></details></div><label>Game status<select></select></label><label>Game date · ET<select></select></label><label>Matchup<select></select></label></div><p role="status"></p>' +
    button('watch', 'Watch game', 'Watch game ' + icon('next')) +
    '</dialog>';
  const find = (s) => root.querySelector(s),
    act = (id) => find('[data-act=' + id + ']'),
    strip = find('.lg-strip'),
    dialog = find('dialog'),
    daySelect = find('.lg-day select'),
    team = find('details'),
    [season, phase, status, date, match] = dialog.querySelectorAll('select');
  let all = [],
    selected,
    teamId = '',
    dates = [],
    visible = [];
  const filter = () =>
    all.filter(
      (g) =>
        (!teamId || [g.home, g.away].some((t) => teamKey(t) === teamId)) &&
        (!status.value || stateOf(g) === status.value)
    );
  function days(prefer, id) {
    visible = filter();
    dates = [...new Set(visible.map(day))].sort();
    const dateOptions = options(dates.map((d) => [d, dateText(d)]));
    date.innerHTML = daySelect.innerHTML = dateOptions;
    const best = choose(visible, gameDate(Date.now()));
    date.value = dates.includes(prefer) ? prefer : best ? day(best) : '';
    daySelect.disabled = !dates.length;
    find('dialog p').textContent = dates.length ? '' : 'No games for these filters.';
    games(id);
  }
  function games(id) {
    daySelect.value = date.value;
    find('.lg-day strong').textContent = date.value
      ? dateText(date.value).replace(/, \d{4}$/, '') + ' · ET'
      : 'Game day';
    act('prev').disabled = date.selectedIndex <= 0;
    act('next').disabled = date.selectedIndex >= dates.length - 1;
    const group = visible.filter((g) => day(g) === date.value);
    match.innerHTML = options(group.map((g) => [g.id, name(g) + ' · ' + stateOf(g)]));
    selected = group.find((g) => g.id === id) || choose(group, date.value);
    match.value = selected?.id || '';
    act('watch').disabled = !selected;
    draw(group);
    if (!dialog.open) onSelect(selected);
  }
  function draw(group) {
    const nodes = new Map([...strip.querySelectorAll('button')].map((n) => [n.dataset.id, n]));
    for (const [i, g] of group.entries()) {
      let b = nodes.get(g.id);
      if (!b) {
        b = document.createElement('button');
        b.dataset.id = g.id;
        b.innerHTML =
          [g.away, g.home]
            .map((t) => {
              const c = brand(t);
              return '<span>' + image(c.logo) + esc(c.alias) + '<b></b></span>';
            })
            .join('') + '<span class="lg-status"><strong></strong><small></small></span>';
        b.onclick = () => {
          if (g.id !== selected?.id) games(g.id);
        };
      }
      nodes.delete(g.id);
      if (strip.children[i] !== b) strip.insertBefore(b, strip.children[i] || null);
      const state = stateOf(g);
      b.setAttribute('aria-pressed', g.id === selected?.id);
      b.dataset.state = state;
      const pair = scores(g);
      b.querySelectorAll('b').forEach((n, k) => {
        const score = String(state === 'Scheduled' ? '–' : pair[k]);
        if (n.textContent === score) return;
        if (n.textContent && !matchMedia('(prefers-reduced-motion:reduce)').matches)
          n.animate(
            [
              { opacity: 0.3, transform: 'translateY(-4px)' },
              { opacity: 1, transform: 'none' },
            ],
            { duration: 250 }
          );
        n.textContent = score;
      });
      b.querySelector('strong').textContent = state;
      b.querySelector('small').textContent =
        state === 'Scheduled'
          ? tip(g)
          : active(state)
            ? clockOf(g)
            : state === 'Final' && g.period > 4
              ? clockOf({ ...g, clock: null })
              : '';
    }
    nodes.forEach((n) => n.remove());
  }
  function install(list, id) {
    all = ordered(list);
    const teams = new Map(all.flatMap((g) => [g.away, g.home]).map((t) => [teamKey(t), brand(t)]));
    if (!teams.has(teamId)) teamId = '';
    const markup = (t) => (t ? image(t.logo) + esc(t.city + ' ' + t.club) : 'All teams');
    team.lastElementChild.innerHTML = [
      ['', null],
      ...[...teams].sort((a, b) => a[1].city.localeCompare(b[1].city)),
    ]
      .map(([key, t]) => '<button data-team="' + esc(key) + '">' + markup(t) + '</button>')
      .join('');
    team.firstElementChild.innerHTML = markup(teams.get(teamId));
    const old = status.value;
    status.innerHTML = options(
      [...new Set(all.map(stateOf))].map((v) => [v, v]),
      'All statuses'
    );
    status.value = old;
    if (status.selectedIndex === -1) status.selectedIndex = 0;
    const wanted = id && all.find((g) => g.id === id);
    days(wanted ? day(wanted) : '', id);
  }
  dialog.addEventListener('click', (e) => {
    if (!team.contains(e.target)) team.open = false;
  });
  team.onclick = (e) => {
    const b = e.target.closest('[data-team]');
    if (!b) return;
    teamId = b.dataset.team;
    team.open = false;
    team.firstElementChild.innerHTML = b.innerHTML;
    days(date.value, selected?.id);
  };
  season.onchange = phase.onchange = () => {
    teamId = status.value = '';
    load();
  };
  date.onchange = () => games();
  status.onchange = () => days(date.value, selected?.id);
  match.onchange = () => games(match.value);
  daySelect.onchange = () => {
    date.value = daySelect.value;
    games();
  };
  for (const [action, step] of [
    ['prev', -1],
    ['next', 1],
  ])
    act(action).onclick = () => {
      date.selectedIndex += step;
      games();
    };
  act('games').onclick = () => {
    dialog.showModal();
  };
  act('close').onclick = () => dialog.close();
  act('watch').onclick = () => dialog.close();
  dialog.onclose = () => {
    team.open = false;
    onSelect(selected);
  };
  return {
    install,
    season,
    phase,
    notice: find('.lg-head small'),
    get list() {
      return all;
    },
    pending(message) {
      install([]);
      find('dialog p').textContent = message;
    },
    update(changes) {
      const updates = new Map(changes.map((g) => [g.id, g]));
      all = ordered(all.map((g) => updates.get(g.id) || g));
      if (dialog.open) {
        const id = selected?.id;
        install(all, id);
        return;
      }
      selected = updates.get(selected?.id) || selected;
      visible = filter();
      if (selected && !visible.includes(selected)) {
        status.value = '';
        days(date.value, selected.id);
        return;
      }
      const group = visible.filter((g) => day(g) === date.value);
      draw(group);
      for (const opt of match.options) {
        const g = updates.get(opt.value);
        if (g) opt.textContent = name(g) + ' · ' + stateOf(g);
      }
      for (const g of changes)
        if (![...status.options].some((n) => n.value === stateOf(g)))
          status.add(new Option(stateOf(g), stateOf(g)));
    },
  };
}
