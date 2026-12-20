import { loader } from '../../js/components/LoadingIndicator.js';
import { crest } from './directory.js';

function el(tag, cls, text) {
  const item = document.createElement(tag);
  if (cls) item.className = cls;
  if (text != null) item.textContent = text;
  return item;
}
const normal = (name) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
const oldClubs = new Set(['SEA', 'WSB', 'VAN', 'NJN', 'NOH', 'NOK', 'CHA-B']);

export function createDraft(root, openProfile, readRoster) {
  let data,
    loading,
    teams = [],
    active = false,
    running = false,
    live = false;
  const rosters = new Map(),
    people = new Map();
  const intro = el('div', 'sectionhead'),
    heading = el('div');
  const year = el('select', 'formcontrol'),
    round = el('select', 'formcontrol'),
    search = el('input', 'formcontrol');
  search.type = 'search';
  search.placeholder = 'Player or team';
  round.append(
    new Option('Both rounds', ''),
    new Option('First round', '1'),
    new Option('Second round', '2')
  );
  const controls = el('div', 'directory-tools draft-tools');
  for (const [title, input] of [
    ['Draft year', year],
    ['Round', round],
    ['Search', search],
  ]) {
    const label = el('label', 'directory-field');
    label.append(el('span', 'directory-label', title), input);
    controls.append(label);
  }
  const source = el('a', 'draft-source', 'Draft records ↗');
  source.target = '_blank';
  source.rel = 'noopener noreferrer';
  heading.append(el('span', 'rp-kicker', 'NBA HISTORY'), el('h2', 'pagetitle', 'NBA Draft'));
  intro.append(heading, source);
  const area = el('div', 'api-table-scroll draft-scroll'),
    table = el('table', 'standtable draft-table');
  const head = table.createTHead().insertRow(),
    body = table.createTBody();
  for (const title of ['Pick', 'Player', 'Pos', 'Drafted by', 'Current team']) {
    const th = el('th', '', title);
    th.scope = 'col';
    head.append(th);
  }
  area.append(table);
  const notice = el('p', 'draft-note'),
    empty = el('div', 'directory-message');
  empty.append(loader('Loading draft classes…'));
  empty.setAttribute('role', 'status');
  root.append(intro, controls, notice, empty, area);
  function club(alias) {
    const cell = el('span', 'draft-club');
    const team = teams.find((t) => t.alias === alias);
    if (!oldClubs.has(alias)) cell.append(crest(team || { alias }));
    cell.append(
      el(
        'span',
        '',
        data.clubs[alias] || [team?.market, team?.name].filter(Boolean).join(' ') || alias
      )
    );
    return cell;
  }
  function draw() {
    if (!data || !active) return;
    const focused = body.contains(document.activeElement)
      ? document.activeElement.dataset.player
      : null;
    const query = normal(search.value);
    const done =
      live && teams.length && rosters.size === teams.length && [...rosters.values()].every(Boolean);
    source.href = data.source.replace('{year}', year.value);
    body.replaceChildren();
    let fallback = false;
    // Data columns: round, overall pick, player, position, drafting club,
    // optional season club, Sportradar player ID and NBA headshot ID.
    for (const [r, pick, name, pos, original, snapshot, id, ref] of data.years[year.value]) {
      if (round.value && +round.value !== r) continue;
      const person = people.get(id) || people.get(year.value + ':' + pick);
      const alias = person?.alias || (!done ? snapshot : null);
      if (
        query &&
        ![name, original, data.clubs[original], alias, data.clubs[alias]].some(
          (v) => v && normal(v).includes(query)
        )
      )
        continue;
      const row = body.insertRow(),
        rank = row.insertCell();
      rank.append(el('b', '', String(pick).padStart(2, '0')), el('small', '', 'R' + r));
      const profile = person?.player.id || id;
      const link = el(profile ? 'button' : 'span', 'draft-name');
      if (profile) {
        link.dataset.player = profile;
        link.type = 'button';
        link.onclick = () => openProfile(profile);
      }
      const portrait = el(
        'span',
        'draft-portrait',
        name
          .split(' ')
          .slice(0, 2)
          .map((part) => part[0])
          .join('')
      );
      portrait.setAttribute('aria-hidden', 'true');
      const nbaId = person?.player.reference || ref;
      if (/^\d+$/.test(nbaId)) {
        const image = el('img');
        image.loading = 'lazy';
        image.alt = '';
        image.onerror = () => image.remove();
        image.src = 'https://cdn.nba.com/headshots/nba/latest/260x190/' + nbaId + '.png';
        portrait.append(image);
      }
      link.append(portrait, el('span', '', name));
      row.insertCell().append(link);
      row.insertCell().append(el('span', 'draft-position', pos));
      row.insertCell().append(club(original));
      const current = row.insertCell();
      if (alias) {
        current.append(club(alias));
        if (!person) {
          fallback = true;
          current.append(el('small', 'snapshot', 'Season record'));
        }
      } else current.textContent = done ? 'No roster listing' : '—';
    }
    if (focused)
      body
        .querySelector('[data-player="' + CSS.escape(focused) + '"]')
        ?.focus({ preventScroll: true });
    empty.hidden = !!body.rows.length;
    empty.textContent = 'No selections match this search.';
    area.hidden = !empty.hidden;
    notice.textContent = fallback
      ? 'Season records show the ' +
        data.season +
        ' team as of ' +
        data.asOf +
        ' when a current roster is unavailable.'
      : done
        ? 'Current teams come from NBA rosters.'
        : 'A dash means the current team is unconfirmed.';
  }
  year.onchange = () => {
    search.value = '';
    draw();
  };
  round.onchange = search.oninput = draw;
  async function refresh() {
    if (!live || running || !active || !data || !teams.length) return;
    running = true;
    try {
      for (const team of teams) {
        if (!active || document.hidden) break;
        if (rosters.has(team.id)) continue;
        try {
          const result = await readRoster(team.id);
          if (
            result.source === 'Project NBA archive' ||
            result.data?.id !== team.id ||
            !Array.isArray(result.data?.players)
          )
            throw Error();
          for (const player of result.data.players) {
            const entry = { player, alias: team.alias };
            people.set(player.id, entry);
            const d = player.draft;
            if (d?.year && d.pick) {
              const match = data.years[d.year]?.find((r) => r[1] === +d.pick);
              if (match && normal(match[2]) === normal(player.full_name || ''))
                people.set(d.year + ':' + d.pick, entry);
            }
          }
          rosters.set(team.id, true);
        } catch {
          rosters.set(team.id, false);
        }
        if (rosters.size % 5 === 0) draw();
      }
    } finally {
      running = false;
      draw();
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  return function update(visible, list, canRead) {
    active = visible;
    teams = list;
    live = canRead;
    if (!active) return;
    if (data) {
      draw();
      refresh();
      return;
    }
    if (loading) return;
    loading = true;
    fetch(new URL('./draft-classes.json', import.meta.url))
      .then((res) => {
        if (!res.ok) throw Error();
        return res.json();
      })
      .then((json) => {
        data = json;
        for (const y of Object.keys(data.years).reverse()) year.append(new Option(y, y));
        draw();
        refresh();
      })
      .catch(() => {
        empty.textContent = 'Draft records are unavailable. Reopen Draft to retry.';
      })
      .finally(() => {
        loading = false;
      });
  };
}
