import { draftIndex, normalize } from './draft-index.js';
import { draftTable, clubLabel, el, showWhenLoaded } from './draft-table.js';

const pageSize = 25;
function action(text, cls, fn) {
  const button = el('button', cls, text);
  button.type = 'button';
  button.onclick = fn;
  return button;
}
function portrait(name, ref) {
  const badge = el(
    'span',
    'draft-portrait',
    name
      .split(' ')
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
  );
  badge.setAttribute('aria-hidden', 'true');
  if (/^\d+$/.test(ref)) {
    const image = el('img');
    image.loading = 'lazy';
    image.alt = '';
    image.onerror = () => image.remove();
    image.src = 'https://cdn.nba.com/headshots/nba/latest/260x190/' + ref + '.png';
    showWhenLoaded(image);
    badge.append(image);
  }
  return badge;
}
export function createDraft(root, openProfile, readRoster, openDetail) {
  let data,
    index,
    request,
    debounce,
    page = 0,
    teams = [],
    active = false,
    running = false,
    pausedUntil = 0,
    live = false;
  const rosters = new Map(),
    people = new Map();
  const intro = el('div', 'sectionhead'),
    heading = el('div');
  const source = el('a', 'draft-source', 'Draft records ↗');
  source.target = '_blank';
  source.rel = 'noopener noreferrer';
  heading.append(el('span', 'rp-kicker', 'NBA HISTORY'), el('h2', 'pagetitle', 'NBA Draft'));
  intro.append(heading, source);
  const year = el('select', 'formcontrol'),
    round = el('select', 'formcontrol'),
    search = el('input', 'formcontrol');
  search.type = 'search';
  search.placeholder = 'Search players or teams across all draft years...';
  round.append(
    new Option('Both rounds', ''),
    new Option('First round', '1'),
    new Option('Second round', '2')
  );
  const tools = el('div', 'directory-tools draft-tools');
  const clear = action('×', 'draft-clear', () => reset());
  clear.setAttribute('aria-label', 'Clear search');
  const allYears = el('span', 'draft-scope', 'All years');
  for (const [label, input] of [
    ['Draft year', year],
    ['Round', round],
    ['Search', search],
  ]) {
    const field = el('div', 'directory-field'),
      caption = el('label', 'directory-label', label);
    input.id = caption.htmlFor = 'draft-' + label.toLowerCase().replace('draft ', '');
    const wrap = el('div', 'draft-control');
    wrap.append(input);
    if (input === search) wrap.append(clear);
    if (input === year) caption.append(allYears);
    field.append(caption, wrap);
    tools.append(field);
  }
  const { area, head, body } = draftTable('NBA Draft', [
    'Year',
    'Pick',
    'Player',
    'Pos',
    'Drafted by',
    'Current team',
  ]);
  const notice = el('p', 'draft-note'),
    empty = el('div', 'directory-message');
  empty.setAttribute('role', 'status');
  const pages = el('nav', 'player-pages'),
    position = el('span');
  pages.setAttribute('aria-label', 'Draft results');
  const prev = action('‹', 'page-arrow', () => turn(-1)),
    next = action('›', 'page-arrow', () => turn(1));
  prev.setAttribute('aria-label', 'Previous page');
  next.setAttribute('aria-label', 'Next page');
  position.setAttribute('aria-live', 'polite');
  pages.append(prev, position, next);
  root.append(intro, tools, notice, area, empty, pages);
  function scope() {
    const global = !!search.value.trim();
    year.disabled = global || !index;
    head.cells[0].hidden = allYears.hidden = !global;
    clear.hidden = !search.value;
    source.hidden = global || !data;
    if (data) source.href = data.source.replace('{year}', year.value);
    return global;
  }
  function pending() {
    const global = scope();
    area.hidden = false;
    pages.hidden = empty.hidden = true;
    area.setAttribute('aria-busy', 'true');
    body.replaceChildren();
    for (let i = 0; i < 6; i++) {
      const row = body.insertRow();
      row.setAttribute('aria-hidden', 'true');
      for (const cls of [
        ...(global ? ['draft-year'] : []),
        'draft-pick',
        'draft-person',
        'draft-pos',
        'draft-original',
        'draft-current',
      ]) {
        const cell = row.insertCell();
        cell.className = cls;
        cell.append(el('span', 'draft-skeleton'));
      }
    }
  }
  function club(alias) {
    const team = teams.find((t) => t.alias === alias);
    return clubLabel(
      team || { alias },
      data.clubs[alias] || [team?.market, team?.name].filter(Boolean).join(' ') || alias
    );
  }
  function person(r) {
    return people.get(r.id) || people.get(r.key);
  }
  function current(r) {
    return person(r)?.alias || (rosters.get(r.snapshot) ? null : r.snapshot);
  }
  function renderRow(r, global) {
    const row = body.insertRow();
    function cell(cls, ...children) {
      const td = row.insertCell();
      td.className = cls;
      td.append(...children);
      return td;
    }
    if (global) {
      const link = action(r.year, 'draft-year-link', () => reset(r.year));
      link.setAttribute('aria-label', 'View ' + r.year + ' draft class');
      cell('draft-year', link);
    }
    cell(
      'draft-pick',
      el('b', '', String(r.pick).padStart(2, '0')),
      el('small', '', 'R' + r.round)
    );
    const player = person(r)?.player,
      profile = player?.id || r.id,
      ref = player?.reference || r.ref;
    const link = action('', 'draft-name', () => {
      if (profile) return openProfile(profile);
      // Historical picks without a provider ID still have a real draft record.
      const detail = openDetail(r.name, 'api-profile');
      detail.append(
        portrait(r.name, ref),
        el('p', '', r.year + ' NBA Draft · Round ' + r.round + ' · Pick ' + r.pick + ' · ' + r.pos),
        el('h3', '', 'Drafted by'),
        club(r.original)
      );
      if (/^\d+$/.test(ref)) {
        const more = el('a', 'draft-source', 'NBA player profile ↗');
        more.href = 'https://www.nba.com/player/' + ref;
        more.target = '_blank';
        more.rel = 'noopener noreferrer';
        detail.append(more);
      }
    });
    link.append(portrait(r.name, ref), el('span', '', r.name));
    cell('draft-person', link);
    cell('draft-pos', el('span', 'draft-position', r.pos));
    cell('draft-original', club(r.original));
    const alias = current(r);
    const team = cell('draft-current', alias ? club(alias) : '—');
    if (alias && !player) team.append(el('small', 'snapshot', 'Season record'));
    row.dataset.record = r.key;
  }
  function draw() {
    if (!active || !index || debounce) return;
    const global = scope();
    const matches = index.find(search.value, year.value, round.value, current);
    const count = global ? Math.ceil(matches.length / pageSize) : 1;
    page = Math.min(page, Math.max(0, count - 1));
    pages.hidden = count <= 1;
    position.textContent = page + 1 + ' / ' + count;
    prev.disabled = !page;
    next.disabled = page + 1 >= count;
    const records = global ? matches.slice(page * pageSize, (page + 1) * pageSize) : matches;
    const focus = document.activeElement;
    const key = body.contains(focus) && focus.closest('tr')?.dataset.record;
    body.replaceChildren();
    for (const r of records) renderRow(r, global);
    if (key)
      body
        .querySelector('tr[data-record="' + key + '"] .' + focus.className)
        ?.focus({ preventScroll: true });
    area.removeAttribute('aria-busy');
    area.hidden = !matches.length;
    empty.hidden = !area.hidden;
    if (area.hidden) {
      empty.replaceChildren(
        el('span', 'draft-magnifier'),
        el('p', '', 'No matching draft records found.'),
        action('Clear Search', 'draft-retry', () => reset())
      );
    }
    notice.textContent = global
      ? index.years.at(-1) +
        '–' +
        index.years[0] +
        ' · ' +
        matches.length +
        ' ' +
        (matches.length === 1 ? 'record' : 'records')
      : '';
    if (records.some((r) => current(r) && !person(r))) {
      notice.append((global ? ' · ' : '') + 'Season records show teams as of ' + data.asOf + '.');
    }
    if (index.incomplete)
      notice.append(
        el('strong', '', ' Some draft classes are incomplete. '),
        action('Retry', 'draft-retry', () => load(true))
      );
  }
  function turn(step) {
    page += step;
    draw();
    area.scrollIntoView({ block: 'start' });
    area.tabIndex = -1;
    area.focus({ preventScroll: true });
  }
  function reset(selected) {
    if (selected) {
      year.value = selected;
      round.value = '';
    }
    search.value = '';
    change();
    (selected ? year : search).focus();
  }
  function change() {
    clearTimeout(debounce);
    debounce = null;
    page = 0;
    scope();
    if (search.value.trim() && index) {
      notice.textContent = '';
      pending();
      debounce = setTimeout(() => {
        debounce = null;
        draw();
      }, 300);
    } else draw();
  }
  year.onchange = round.onchange = search.oninput = change;

  // One serial pass through the shared rate-limited roster cache, independent
  // of search terms. A confirmed roster supersedes the dated season record.
  async function refresh() {
    if (!live || running || !active || !index || !teams.length || Date.now() < pausedUntil) return;
    running = true;
    let changed = false;
    try {
      for (const team of teams) {
        if (!active || !live || document.hidden) break;
        if (rosters.has(team.alias)) continue;
        try {
          const result = await readRoster(team.id);
          if (
            result.source === 'Project NBA archive' ||
            result.data?.id !== team.id ||
            !Array.isArray(result.data?.players)
          )
            throw Error();
          for (const player of result.data.players) {
            if (player.status && !['ACT', 'TWO-WAY'].includes(player.status)) continue;
            const entry = { player, alias: team.alias };
            if (player.id) people.set(player.id, entry);
            const d = player.draft;
            const record = d && index.byPick.get(d.year + ':' + d.pick);
            if (record && record.full === normalize(player.full_name || ''))
              people.set(record.key, entry);
          }
          rosters.set(team.alias, true);
          changed = true;
        } catch (error) {
          if (/request limit|rate limit|quota|429|authorize/i.test(error.message)) {
            pausedUntil = Date.now() + 60000;
            break;
          }
          rosters.set(team.alias, false);
        }
        if (changed && rosters.size % 5 === 0) {
          draw();
          changed = false;
        }
      }
    } finally {
      running = false;
      if (changed) draw();
    }
  }
  async function load(retry = false) {
    request?.abort();
    clearTimeout(debounce);
    debounce = null;
    const controller = (request = new AbortController());
    pending();
    notice.textContent = '';
    try {
      const res = await fetch(new URL('./draft-classes.json', import.meta.url), {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
        cache: retry ? 'reload' : 'default',
      });
      if (!res.ok) throw Error();
      const json = await res.json();
      if (controller.signal.aborted) return;
      const saved = year.value;
      index = draftIndex(json);
      data = json;
      year.replaceChildren(...index.years.map((y) => new Option(y, y)));
      if (index.years.includes(saved)) year.value = saved;
      draw();
      refresh();
    } catch {
      if (controller.signal.aborted) return;
      area.removeAttribute('aria-busy');
      if (index) draw();
      else {
        area.hidden = true;
        empty.hidden = false;
        empty.replaceChildren(
          el('p', '', 'Draft records are unavailable.'),
          action('Retry', 'draft-retry', () => load(true))
        );
      }
    } finally {
      if (request === controller) request = null;
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  return function update(visible, list, canRead) {
    active = visible;
    teams = list;
    live = canRead;
    if (!active) {
      clearTimeout(debounce);
      debounce = null;
      request?.abort();
      request = null;
    } else if (index) {
      draw();
      refresh();
    } else if (!request) load();
  };
}
