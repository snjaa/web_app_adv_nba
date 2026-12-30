import { featuredPlayers } from '../../js/core/featuredPlayers.js';
import { icon } from '../../js/components/NavigationIcon.js';
import { teams, teamLogoUrl, mix } from '../../js/core/theme.js';
import { skyline } from '../account/skyline.js';
import { sortRows } from './directory-model.js';
import { el } from './draft-table.js';
import {
  short,
  person,
  club,
  number,
  primary,
  shots,
  change,
  advanced,
  basic,
  shooting,
} from './detail-model.js';

export { icon, el };
const images = new Map(Object.values(featuredPlayers).map((p) => [p.id, p.heroImage]));
export function box(cls, ...items) {
  const node = el('div', cls);
  node.append(...items.filter((v) => v != null));
  return node;
}
export function button(label, fn, cls = 'dv-button') {
  const b = el('button', cls, label);
  b.type = 'button';
  b.onclick = fn;
  return b;
}
export function select(title, options, initial, fn) {
  const input = el('select', 'dv-control');
  input.setAttribute('aria-label', title);
  for (const [key, label] of options) input.add(new Option(label, key));
  input.value = initial;
  input.onchange = () => fn(input.value);
  return input;
}
export function tabs(title, items, fn, active = items[0][0]) {
  const group = box('dv-tabs');
  group.setAttribute('aria-label', title);
  const buttons = items.map(([key, label, glyph]) => {
    const b = button(
      label,
      () => {
        if (key === active) return;
        active = key;
        buttons.forEach((item) => item.setAttribute('aria-pressed', String(item === b)));
        fn(key);
      },
      ''
    );
    if (glyph) {
      b.setAttribute('aria-label', label);
      b.replaceChildren(
        icon(glyph),
        el('span', 'dv-wide', label),
        el('span', 'dv-compact', label.replace('Team ', '').replace('Recent ', ''))
      );
    }

    b.setAttribute('aria-pressed', String(active === key));
    group.append(b);
    return b;
  });
  return group;
}
export function heading(title, glyph, ...tools) {
  const h = el('h3', '', title);
  if (glyph) h.prepend(icon(glyph));
  return box('dv-heading', h, ...tools);
}
export const empty = (message) => el('p', 'dv-empty', message);
export function logo(t) {
  const img = el('img', 'dv-logo');
  img.alt = t.alias || '';
  const fallback = t.alias && teamLogoUrl(t.alias);
  img.onerror = () => {
    if (fallback && img.src !== fallback) img.src = fallback;
    else img.replaceWith(el('span', 'dv-monogram', t.alias || ''));
  };
  if (/^\d+$/.test(t.reference))
    img.src = 'https://cdn.nba.com/logos/nba/' + t.reference + '/primary/L/logo.svg';
  else if (fallback) img.src = fallback;
  else return el('span');
  return img;
}
export function portrait(p, large = false) {
  const wrap = box('dv-portrait');
  const fallback = () =>
    wrap.replaceChildren(
      el(
        'b',
        '',
        person(p)
          .split(' ')
          .slice(0, 2)
          .map((w) => w[0])
          .join('')
      )
    );
  const sources = [];
  if (images.has(p.id)) sources.push(images.get(p.id));
  if (/^\d+$/.test(p.reference))
    for (const size of large ? ['1040x760', '260x190'] : ['260x190'])
      sources.push('https://cdn.nba.com/headshots/nba/latest/' + size + '/' + p.reference + '.png');
  const img = el('img');
  img.alt = '';
  if (!large) img.loading = 'lazy';
  const next = () => {
    if (sources.length) img.src = sources.shift();
    else fallback();
  };
  img.onerror = next;
  wrap.append(img);
  next();
  return wrap;
}

export function identity(node, alias) {
  const brand = teams.get(alias);
  if (!brand) return;
  node.style.setProperty('--club', brand.primary);
  node.style.setProperty('--sky-gold', mix(brand.secondary, '#ffffff', 0.22));
  node.style.setProperty('--sky-ink', mix(brand.primary, '#000000', 0.66));
}
export function hero(team, player, tag, bio, facts) {
  const banner = box('dv-banner ' + (player ? 'dv-athlete' : 'dv-club'));
  identity(banner, team.alias);
  const art = skyline(team.alias);
  art.classList.add('dv-city');
  const court = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  court.setAttribute('viewBox', '0 0 490 260');
  court.setAttribute('aria-hidden', 'true');
  court.classList.add('dv-court');
  court.innerHTML =
    '<g fill="none" stroke="currentColor" stroke-width="2" transform="rotate(-18 245 130)"><path d="M20 -88H490V348H20Z M20 56H210V204H20Z M20 -65H95A204 204 0 0 1 95 325H20 M56 100V160"/><circle cx="210" cy="130" r="58"/><circle cx="68" cy="130" r="10"/><circle cx="490" cy="130" r="66"/></g>';
  const mark = box('dv-mark', logo(team));
  if (player) mark.append(portrait(player, true));
  const kicker = box('dv-kicker', player ? logo(team) : null, el('span', '', tag));
  const who = box(
    'dv-who',
    kicker,
    el('h2', '', player ? person(player) : club(team)),
    box('dv-bio', ...bio)
  );
  banner.append(
    art,
    court,
    mark,
    who,
    box(
      'dv-facts',
      ...facts.map(([label, value]) => box('', el('b', '', value ?? '—'), el('span', '', label)))
    )
  );
  if (window.CourtPersonal)
    banner.append(CourtPersonal.followButton(player || team, player ? 'players' : 'teams'));
  return banner;
}
export const names = {
  points: 'Points',
  rebounds: 'Rebounds',
  assists: 'Assists',
  steals: 'Steals',
  blocks: 'Blocks',
  turnovers: 'Turnovers',
  allowed: 'Opp. points',
  margin: 'Differential',
  three_points_made: 'Threes made',
};
export const glyphs = {
  points: 'target',
  rebounds: 'arena',
  assists: 'users',
  steals: 'live',
  blocks: 'shield',
  turnovers: 'replays',
  allowed: 'teams',
  margin: 'predict',
  three_points_made: 'arena',
};
export function counter(value, key) {
  const b = el('b', '', number(value, key));
  if (Number.isFinite(value) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const start = performance.now();
    function frame(now) {
      if (!b.isConnected) return;
      const ratio = Math.min(1, Math.max(0, (now - start) / 310));
      b.textContent = number(value * (1 - (1 - ratio) ** 3), key);
      if (ratio < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  return b;
}
export function strip(row, before, team = false) {
  const keys = team ? [...primary, 'allowed', 'margin'] : primary;
  const panel = box('dv-strip' + (team ? ' dv-eight' : ''));
  for (const key of keys) {
    const stat = box(
      '',
      box('dv-stat-label', icon(glyphs[key]), names[key]),
      counter(row[key], key)
    );
    if (!team) {
      const diff = change(row[key], before?.[key], key);
      const text = diff
        ? (diff.delta > 0 ? '↑ +' : diff.delta < 0 ? '↓ ' : '') + diff.delta.toFixed(1)
        : '—';
      stat.append(el('small', diff?.delta ? (diff.good ? 'dv-good' : 'dv-bad') : '', text));
    }
    panel.append(stat);
  }
  return panel;
}
export function mini(row, keys) {
  return box(
    'dv-mini',
    ...keys.map((k) => box('', el('span', '', short[k]), el('b', '', number(row[k], k))))
  );
}
export function rings(row) {
  const group = box('dv-rings');
  for (const key of shots) {
    const v = row[key + '_pct'],
      pct = number(v, key + '_pct');
    const circle = box('dv-dial');
    circle.innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/><circle cx="50" cy="50" r="44" pathLength="100"/></svg>';
    circle.style.setProperty(
      '--fill',
      Number.isFinite(v) ? Math.min(100, Math.max(0, v * 100)) : 0
    );
    circle.classList.toggle('dv-unfilled', !v);
    circle.append(el('b', '', pct));
    const count = number(row[key + '_made'], key) + ' / ' + number(row[key + '_att'], key);
    const item = box('', circle, el('strong', '', short[key + '_pct']), el('small', '', count));
    item.title = short[key + '_made'] + ' / ' + short[key + '_att'] + ' per game';
    item.setAttribute('role', 'img');
    item.setAttribute(
      'aria-label',
      short[key + '_pct'] + ' ' + pct + ' · ' + item.title + ' ' + count
    );
    group.append(item);
  }
  return group;
}

export function dataTable({
  title,
  sort,
  descending = true,
  onPick,
  selected,
  chevron = true,
  leadingCount = 0,
}) {
  const wrap = box('dv-scroll'),
    table = el('table', 'dv-table'),
    head = table.createTHead().insertRow(),
    body = table.createTBody();
  table.setAttribute('aria-label', title);
  wrap.append(table);
  let rows = [],
    columns = [];
  function draw() {
    for (const th of head.cells) {
      const active = th.dataset.key === sort;
      if (active) th.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
      else th.removeAttribute('aria-sort');
    }
    const left = wrap.scrollLeft,
      top = wrap.scrollTop;
    body.replaceChildren();
    for (const row of sortRows(rows, sort, descending)) {
      const tr = body.insertRow();
      if (selected?.(row)) tr.setAttribute('aria-current', 'true');
      const pick = () => onPick(row, tr);
      tr.onclick = pick;
      columns.forEach(([key, , render], i) => {
        const cell = tr.insertCell();
        const value = render ? render(row) : row[key];
        if (!i) {
          const action = button(
            '',
            (e) => {
              e.stopPropagation();
              pick();
            },
            'dv-open'
          );
          action.append(value ?? '—');
          cell.append(action);
        } else cell.append(value ?? '—');
        if (key === sort) cell.classList.add('dv-sorted');
      });
      if (chevron) tr.insertCell().append(icon('down'));
    }
    wrap.scrollTo(left, top);
  }
  function update(list, cols) {
    rows = list;
    if (cols && cols.map((c) => c[0]).join() !== columns.map((c) => c[0]).join()) {
      columns = cols;
      if (!cols.some((c) => c[0] === sort)) {
        sort = cols[leadingCount]?.[0] || cols[0][0];
        descending = true;
      }
      head.replaceChildren();
      for (const [key, label] of columns) {
        const th = el('th');
        th.scope = 'col';
        th.dataset.key = key;
        const b = button(
          label,
          () => {
            descending =
              sort === key
                ? !descending
                : typeof rows.find((r) => r[key] != null)?.[key] === 'number';
            sort = key;
            draw();
          },
          ''
        );
        const arrows = icon('down');
        arrows.innerHTML = '<path d="m5 9 7-7 7 7"/><path d="m5 15 7 7 7-7"/>';
        b.title =
          {
            ato: 'Assists per turnover',
            pra: 'Points + rebounds + assists',
            effective_fg_pct: 'Effective field goal percentage',
            true_shooting_pct: 'True shooting percentage',
            jersey: 'Jersey number',
          }[key] ||
          key.replaceAll('_', ' ').replace(' pct', ' percentage').replace(' att', ' attempted');
        b.append(arrows);
        th.append(b);
        head.append(th);
      }
      if (chevron) head.append(el('th', 'dv-arrow'));
      wrap.scrollLeft = 0;
    }
    draw();
  }
  return { wrap, update };
}
export function categoryTable({
  title,
  rows,
  leading,
  tools = [],
  filter = () => true,
  onPick,
  selected,
  sort,
  count = false,
}) {
  let category = 'Basic',
    all = rows;
  const table = dataTable({
    title,
    onPick,
    selected,
    sort,
    chevron: count,
    leadingCount: leading.length,
  });
  const badge = el('span', 'dv-count');
  const controls = tabs(
    title + ' statistics',
    ['Basic', 'Shooting', 'Advanced'].map((k) => [k, k]),
    (key) => {
      category = key;
      refresh();
    }
  );
  const message = empty('');
  const header = heading(
    title,
    null,
    ...(count ? [badge] : []),
    box('dv-tools', ...tools, controls)
  );
  const root = box('dv-panel dv-table-panel', header, table.wrap, message);
  function refresh(next = all) {
    all = next;
    const filtered = all.filter(filter);
    badge.textContent = filtered.length;
    const keys = {
      Basic: basic,
      Shooting: ['games_played', ...shooting],
      Advanced: advanced.filter((key) => all.some((r) => Number.isFinite(r[key]))),
    }[category];
    message.hidden = !!(filtered.length && keys.length);
    table.wrap.hidden = !message.hidden;
    message.textContent = !all.length
      ? 'No records available.'
      : !filtered.length
        ? 'No players match these filters.'
        : 'Advanced statistics unavailable.';
    table.update(filtered, [
      ...leading,
      ...keys.map((k) => [k, short[k], (row) => number(row[k], k)]),
    ]);
  }
  refresh();
  return { root, refresh };
}
