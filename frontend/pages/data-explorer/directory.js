import { request } from '../../js/services/api.js';
import { sortCareer, columns, value } from './directory-model.js';
import { teamLogoUrl } from '../../js/core/theme.js';
import { loader } from '../../js/components/LoadingIndicator.js';

const node = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};
export function crest(t) {
  const badge = node('span', 'directory-crest', t.alias);
  badge.setAttribute('aria-hidden', 'true');
  const image = node('img');
  image.alt = '';
  image.loading = 'lazy';
  image.onerror = () => image.remove();
  if (/^\d+$/.test(t.reference)) {
    image.src = 'https://cdn.nba.com/logos/nba/' + t.reference + '/primary/L/logo.svg';
    image.onerror = () => {
      image.onerror = () => image.remove();
      image.src = teamLogoUrl(t.alias);
    };
  } else image.src = teamLogoUrl(t.alias);
  badge.append(image);
  return badge;
}

function filterMenu(title, onChange) {
  const wrapper = node('div', 'directory-field'),
    menu = node('details', 'directory-menu');
  const summary = node('summary'),
    list = node('div', 'directory-options');
  summary.setAttribute('aria-label', title);
  menu.append(summary, list);
  wrapper.append(node('span', 'directory-label', title), menu);
  function dismiss() {
    menu.open = false;
    summary.focus({ preventScroll: true });
  }
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      dismiss();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const options = [...list.children];
    const index = options.indexOf(document.activeElement);
    menu.open = true;
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? options.length - 1
          : index < 0
            ? Math.max(
                0,
                options.findIndex((b) => b.getAttribute('aria-pressed') === 'true')
              )
            : (index + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    options[next]?.focus();
  });
  menu.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !menu.contains(e.relatedTarget)) menu.open = false;
  });
  const outside = (e) => {
    if (!menu.contains(e.target)) menu.open = false;
  };
  menu.addEventListener('toggle', () => {
    if (menu.open) document.addEventListener('pointerdown', outside);
    else document.removeEventListener('pointerdown', outside);
  });
  function set(items, value) {
    list.replaceChildren();
    for (const [id, label, icon] of items) {
      const b = node('button');
      b.type = 'button';
      if (icon) b.append(icon());
      b.append(node('span', '', label));
      const select = () => {
        summary.replaceChildren();
        if (icon) summary.append(icon());
        summary.append(node('span', '', label));
        summary.setAttribute('aria-label', title + ', ' + label);
        for (const option of list.children)
          option.setAttribute('aria-pressed', String(option === b));
      };
      list.append(b);
      b.setAttribute('aria-pressed', 'false');
      if (id === value) select();
      b.onclick = () => {
        select();
        dismiss();
        onChange(id);
      };
    }
  }
  return { wrapper, set };
}

export function playerDirectory({ root, filters, playerCard, season, stage, setClubs, clearPage }) {
  const tools = node('div', 'directory-tools'),
    field = node('label', 'directory-field');
  const input = node('input', 'formcontrol');
  input.type = 'search';
  input.value = filters.query;
  input.placeholder = 'Search by name';
  input.setAttribute('aria-label', 'Search player name');
  field.append(node('span', 'directory-label', 'Player'), input);
  input.maxLength = 100;
  let page = 1,
    hasNext = false,
    ready = false,
    busy = false,
    clubs,
    controller,
    timer;
  function filter(key, value) {
    filters[key] = value;
    page = 1;
    hasNext = false;
    load(1, key === 'query' ? 270 : 0);
  }
  input.oninput = () => filter('query', input.value);
  const team = filterMenu('Team', (v) => filter('team', v));
  const position = filterMenu('Position', (v) => filter('position', v));
  const positions = [
    ['all', 'All positions'],
    ['G', 'Guard'],
    ['F', 'Forward'],
    ['C', 'Center'],
  ];
  position.set(
    positions.map(([key, title]) => [
      key,
      title,
      () => node('span', 'position-mark', key === 'all' ? '✦' : key),
    ]),
    filters.position
  );
  tools.append(field, team.wrapper, position.wrapper);
  const grid = node('div', 'api-player-grid');
  const status = node('div', 'directory-message');
  status.setAttribute('role', 'status');
  function pager(bottom) {
    const nav = node('nav', 'player-pages');
    nav.setAttribute('aria-label', bottom ? 'Player pages below results' : 'Player pages');
    const label = node('span');
    if (!bottom) label.setAttribute('aria-live', 'polite');
    function arrow(direction) {
      const b = node('button', 'page-arrow', direction < 0 ? '←' : '→');
      b.type = 'button';
      b.setAttribute('aria-label', direction < 0 ? 'Previous page' : 'Next page');
      b.onclick = () => {
        if (busy) return;
        load(page + direction);
        if (bottom) {
          top.nav.scrollIntoView({ block: 'start' });
          top.nav.tabIndex = -1;
          top.nav.focus({ preventScroll: true });
        }
      };
      return b;
    }
    const prev = arrow(-1),
      next = arrow(1);
    nav.append(prev, label, next);
    return { nav, prev, next, label };
  }
  const top = pager(false),
    bottom = pager(true);
  tools.append(top.nav);
  root.append(tools, status, grid, bottom.nav);

  function controls() {
    root.setAttribute('aria-busy', String(busy));
    for (const p of [top, bottom]) {
      p.label.textContent = 'Page ' + page;
      p.prev.disabled = busy || page === 1;
      p.next.disabled = busy || !hasNext;
      p.nav.hidden = page === 1 && !hasNext;
    }
  }
  function fillTeams(list) {
    clubs = list;
    setClubs(list);
    team.set(
      [
        ['all', 'All teams'],
        ...list.map((t) => [t.id, [t.market, t.name].filter(Boolean).join(' '), () => crest(t)]),
      ],
      filters.team
    );
  }
  function cancel() {
    clearTimeout(timer);
    controller?.abort();
    busy = false;
    root.setAttribute('aria-busy', 'false');
  }
  function load(target, delay = 0) {
    cancel();
    controller = new AbortController();
    const { signal } = controller;
    ready = false;
    busy = true;
    controls();
    clearPage();
    grid.replaceChildren();
    status.hidden = false;
    status.replaceChildren(loader('Loading players…'));
    const params = new URLSearchParams({
      type: 'players',
      season,
      stage,
      page: target,
      team: filters.team,
      position: filters.position,
      query: filters.query.trim(),
    });
    if (!clubs) params.set('clubs', '1');
    async function fetchPage(attempt = 0) {
      try {
        const result = await request('/api/nba?' + params, undefined, { signal });
        if (signal.aborted) return;
        if (result.pending) {
          if (attempt >= 8) throw Error('Season data is still loading. Please retry.');
          timer = setTimeout(() => fetchPage(attempt + 1), 1100);
          return;
        }
        const data = result.data;
        if (data.clubs) fillTeams(data.clubs);
        if (!data.players.length && target > 1) {
          load(1);
          return;
        }
        const cards = data.players.map(playerCard);
        page = data.page;
        hasNext = data.hasNext;
        grid.replaceChildren(...cards);
        status.hidden = cards.length > 0;
        status.textContent = cards.length ? '' : 'No players match these filters.';
        ready = true;
      } catch (error) {
        if (signal.aborted) return;
        const retry = node('button', 'pillbtn', 'Retry');
        retry.type = 'button';
        retry.onclick = () => load(target);
        status.replaceChildren(
          node('p', '', error.name === 'TimeoutError' ? 'Request timed out.' : error.message),
          retry
        );
      }
      busy = false;
      controls();
    }
    if (delay) timer = setTimeout(fetchPage, delay);
    else fetchPage();
  }
  team.set([['all', 'All teams']], 'all');
  return {
    show() {
      if (!ready && !busy) load(page);
    },
    cancel,
  };
}

export function careerTable(rows, teamLabel) {
  const wrap = node('div', 'api-table-scroll career-scroll');
  const table = node('table', 'standtable career-table');
  const head = table.createTHead().insertRow(),
    body = table.createTBody();
  let key = 'year',
    desc = true;
  const headers = [];
  for (const [title, id] of columns) {
    const th = node('th'),
      b = node('button', 'career-sort', title),
      icon = node('span');
    th.scope = 'col';
    icon.setAttribute('aria-hidden', 'true');
    b.type = 'button';
    b.append(icon);
    b.onclick = () => {
      desc = key === id ? !desc : true;
      key = id;
      draw();
    };
    th.append(b);
    head.append(th);
    headers.push({ th, b, icon, id, title });
    if (id === 'year') head.append(node('th', '', 'Teams'));
  }
  function draw() {
    for (const { th, b, icon, id, title } of headers) {
      if (id === key) th.setAttribute('aria-sort', desc ? 'descending' : 'ascending');
      else th.removeAttribute('aria-sort');
      b.setAttribute(
        'aria-label',
        'Sort ' + title + (id === key && desc ? ' low to high' : ' high to low')
      );
      icon.textContent = id === key ? (desc ? '↓' : '↑') : '↕';
    }
    body.replaceChildren();
    for (const s of sortCareer(rows, key, desc)) {
      const row = body.insertRow();
      row.insertCell().textContent = s.year + '–' + String(Number(s.year) + 1).slice(-2);
      const teams = node('span', 'nba-match-identities');
      for (const t of s.teams || []) teams.append(teamLabel(t, t.alias || t.name));
      row.insertCell().append(teams);
      for (const col of columns.slice(1)) {
        const v = value(s, col);
        row.insertCell().textContent = !Number.isFinite(v)
          ? '—'
          : col[0] === 'GP'
            ? String(v)
            : col[0].endsWith('%')
              ? (v * 100).toFixed(1) + '%'
              : v.toFixed(1);
      }
    }
  }
  draw();
  wrap.append(table);
  return wrap;
}
