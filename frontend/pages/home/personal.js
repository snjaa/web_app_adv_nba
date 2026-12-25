import { revealTheme, flushTheme } from '../../js/core/transition-manager.js';
import { loader } from '../../js/components/LoadingIndicator.js';
import { accountStore } from '../../js/core/account.js';
import { NBAIdentity } from '../../shell/nba-identity.js';
import {
  appearanceOf,
  applyTheme,
  chooseAppearance,
  chooseTheme,
  initialPreferences,
  preferences,
  selectedTeam,
  teams,
} from '../../js/core/theme.js';
import { preferenceWriter, rememberPending } from '../../js/core/preference-writer.js';
import { updateTeamHero } from '../../js/components/Hero.js';

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};
let account, signed, prefs, writer, savedText, interrupted;
let tab = 'players',
  browsing = false;
const modal = el('dialog', 'personal-dialog');
modal.setAttribute('aria-labelledby', 'personal-title');
modal.innerHTML = `
  <header><div><small>YOUR COURTSIDE</small><h2 id="personal-title">Make it yours.</h2></div>
    <button type="button" class="pillbtn" aria-label="Close customization">✕</button></header>
  <p class="personal-status" role="status"></p>
  <section class="theme-settings">
    <h3>Appearance</h3><div class="theme-options" role="group" aria-label="Appearance"></div>
    <div class="theme-heading"><h3>Color theme</h3><span></span></div>
    <input class="theme-search" type="search" aria-label="Search color themes" placeholder="Search NBA teams…">
    <div class="theme-grid" role="group" aria-label="Color theme"></div>
    <p class="theme-empty" hidden>No matching teams.</p>
  </section>
  <div class="follow-tabs"><button data-kind="players">Players</button><button data-kind="teams">Teams</button></div>
  <label class="follow-search">Search<input type="search" aria-label="Search favorites" placeholder="Player or team name…"></label>
  <p class="follow-count"></p><div class="follow-options"></div>
  <p>Press the check mark to unfollow. Follow up to 30 players and 30 teams.</p>`;
const status = modal.querySelector('.personal-status'),
  search = modal.querySelector('.theme-search');
const grid = modal.querySelector('.theme-grid'),
  followSearch = modal.querySelector('.follow-search input');
const error = el('p', 'personal-error');
error.setAttribute('role', 'alert');
error.hidden = true;
document.body.append(modal, error);
modal.querySelector('header button').onclick = () => modal.close();
modal.addEventListener('click', (e) => {
  if (e.target !== modal) return;
  const r = modal.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    modal.close();
});
modal.onclose = () => {
  browsing = false;
  writer.flush();
};

let saving = false;
async function persist(next, owner) {
  if (owner !== account) return;
  if (!signed) return localStorage.setItem('court-guest', JSON.stringify(next));
  if (next === interrupted) {
    // Only recheck after interrupted navigation. Ordinary loads need no extra read.
    await new Promise((resolve) => setTimeout(resolve, 1350));
    const current = await fetch('/api/account', {
      signal: AbortSignal.timeout(30000),
      cache: 'no-store',
    }).then((r) => r.json());
    if (owner !== account || !current.user || current.user.email !== owner.user.email)
      throw Error('Session changed');
    if (JSON.stringify(preferences(current.preferences)) === JSON.stringify(next)) return;
  }
  const response = await fetch('/api/preferences', {
    signal: AbortSignal.timeout(30000),
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(next),
  });
  if (!response.ok || !(await response.json()).ok) throw Error('Save failed');
}
let errorTimer;
function createWriter(owner) {
  return preferenceWriter(
    prefs,
    (next) => persist(next, owner),
    (next, state) => {
      if (owner !== account) return;
      saving = state === 'pending';
      const favoritesChanged = next.teams !== prefs.teams || next.players !== prefs.players;
      const themeChanged =
        next.theme !== prefs.theme ||
        next.themeTeam !== prefs.themeTeam ||
        next.appearance !== prefs.appearance;
      prefs = next;
      if (themeChanged || favoritesChanged) window.dispatchEvent(new Event('court-preferences'));
      status.textContent =
        state === 'error'
          ? 'Could not save your changes. Please try again.'
          : state === 'pending'
            ? ''
            : savedText;
      status.setAttribute('aria-busy', String(saving));
      if (saving)
        status.append(loader('Saving preferences…', { size: 'small', variant: 'inline' }));
      status.classList.toggle('ui-error', state === 'error');
      error.hidden = true;
      if (state === 'error' && !modal.open) {
        error.textContent = status.textContent;
        error.hidden = false;
        clearTimeout(errorTimer);
        errorTimer = setTimeout(() => (error.hidden = true), 5000);
      }
      if (themeChanged) {
        applyTheme(prefs);
        syncTheme();
      }
      if (favoritesChanged) {
        render();
        syncTeam();
        drawOptions();
        syncButtons();
      }
    }
  );
}

window.addEventListener('pagehide', () => {
  if (signed && saving) rememberPending(account.user, prefs);
  writer.flush();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) writer.flush();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme(prefs));

function syncTeam() {
  const team = selectedTeam(prefs);
  updateTeamHero(team);
  for (const card of document.querySelectorAll('[data-team-card]'))
    card.classList.toggle('is-my-team', card.dataset.teamCard === team?.alias);
}
function setAppearance({ mode, kit }) {
  // Resolve a preceding selection even if its view transition is still capturing.
  flushTheme();
  const next = mode ? chooseAppearance(prefs, mode) : chooseTheme(prefs, kit);
  const owner = account;
  const unchanged =
    next.theme === prefs.theme &&
    next.themeTeam === prefs.themeTeam &&
    appearanceOf(next) === appearanceOf(prefs);
  if (unchanged) return;
  revealTheme(() => {
    if (owner !== account) return;
    // Keep follows made during snapshot capture.
    writer.update(preferences({ ...next, teams: prefs.teams, players: prefs.players }), !signed);
  });
}
function syncTheme() {
  const team = selectedTeam(prefs);
  modal.querySelector('.theme-heading span').textContent = team?.name || 'Default Courtside';
  for (const b of modal.querySelectorAll('.theme-choice'))
    b.setAttribute('aria-pressed', String(appearanceOf(prefs) === b.dataset.theme));
  for (const tile of grid.children)
    tile.setAttribute('aria-pressed', String(tile.dataset.alias === (team?.alias || '')));
  syncTeam();
}

for (const [mode, label] of [
  ['light', '☀ Light'],
  ['dark', '☾ Dark'],
  ['system', '◐ System'],
]) {
  const b = el('button', 'theme-choice', label);
  b.dataset.theme = mode;
  b.onclick = () => setAppearance({ mode });
  modal.querySelector('.theme-options').append(b);
}
function buildTiles() {
  const original = {
    name: 'Default Courtside',
    alias: '',
    primary: '#5131ce',
    secondary: '#d8f563',
  };
  for (const t of [original, ...teams.values()]) {
    const b = el('button', 'theme-tile');
    b.dataset.alias = t.alias;
    b.style.setProperty('--tile-primary', t.primary);
    b.style.setProperty('--tile-secondary', t.secondary);
    b.setAttribute('aria-label', t.name + (t.alias ? ' · ' + t.alias : ''));
    const mark = el('span', 'theme-mark', t.alias || '◉');
    mark.setAttribute('aria-hidden', 'true');
    if (t.logo) {
      const img = el('img');
      img.alt = '';
      img.loading = 'lazy';
      img.onerror = () => img.remove();
      img.src = t.logo;
      mark.append(img);
    }
    const swatches = el('span', 'theme-swatches');
    swatches.append(el('i'), el('i'));
    const check = el('span', 'theme-check', '✓');
    check.setAttribute('aria-hidden', 'true');
    b.append(mark, el('strong', '', t.name), el('small', '', t.alias || 'IQ'), swatches, check);
    b.onclick = () => setAppearance({ kit: t.alias });
    grid.append(b);
  }
}
search.oninput = () => {
  const term = search.value.trim().toLowerCase();
  for (const tile of grid.children)
    tile.hidden = !tile.getAttribute('aria-label').toLowerCase().includes(term);
  modal.querySelector('.theme-empty').hidden = !!grid.querySelector(':not([hidden]).theme-tile');
  grid.scrollTop = 0;
};
function open() {
  if (!grid.childElementCount) buildTiles();
  search.value = '';
  search.oninput();
  syncTheme();
  drawOptions();
  modal.showModal();
  modal.scrollTop = 0;
  const selected = grid.querySelector('[aria-pressed=true]');
  grid.scrollTop = selected.offsetTop - 6;
  modal.querySelector('header button').focus({ preventScroll: true });
}
function browse() {
  if (browsing) return;
  browsing = true;
  window.CourtData?.ensureDirectory();
  drawOptions();
}
modal.querySelectorAll('.follow-tabs button').forEach(
  (b) =>
    (b.onclick = () => {
      tab = b.dataset.kind;
      browse();
      drawOptions();
    })
);
followSearch.onfocus = browse;
followSearch.oninput = drawOptions;
function name(p) {
  return (
    p.full_name ||
    [p.first_name, p.last_name].filter(Boolean).join(' ') ||
    [p.market, p.name].filter(Boolean).join(' ') ||
    p.name ||
    'Unknown'
  );
}
function record(p) {
  return {
    id: p.id,
    name: name(p),
    reference: String(p.reference || '')
      .replace(/\D/g, '')
      .slice(0, 12),
    alias: p.alias || '',
  };
}
function followButton(p, kind) {
  const b = el('button', 'follow-button');
  b.type = 'button';
  b.dataset.follow = p.id;
  b.dataset.kind = kind;
  b.dataset.followName = name(p);
  const on = prefs[kind].some((x) => x.id === p.id);
  b.textContent = on ? '✓ Following' : '+ Follow';
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', `${on ? 'Unfollow' : 'Follow'} ${name(p)}`);
  b.onclick = (e) => {
    e.stopPropagation();
    const exists = prefs[kind].some((x) => x.id === p.id);
    if (!exists && prefs[kind].length >= 30) {
      status.textContent = 'You can follow up to 30 per category.';
      drawOptions();
      return;
    }
    writer.update(
      {
        ...prefs,
        [kind]: exists ? prefs[kind].filter((x) => x.id !== p.id) : [...prefs[kind], record(p)],
      },
      true
    );
  };
  return b;
}
function syncButtons() {
  document.querySelectorAll('[data-follow]').forEach((b) => {
    const on = prefs[b.dataset.kind].some((x) => x.id === b.dataset.follow);
    b.textContent = on ? '✓ Following' : '+ Follow';
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', (on ? 'Unfollow ' : 'Follow ') + b.dataset.followName);
  });
}
function drawOptions() {
  const data = window.CourtData?.snapshot();
  modal
    .querySelectorAll('.follow-tabs button')
    .forEach((b) => b.setAttribute('aria-pressed', String(tab === b.dataset.kind)));
  const query = followSearch.value.toLowerCase(),
    items = new Map();
  for (const p of prefs[tab]) items.set(p.id, { ...p, full_name: p.name });
  for (const p of data?.[tab] || []) items.set(p.id, p);
  const rows = [...items.values()]
    .filter((p) => name(p).toLowerCase().includes(query) || p.alias?.toLowerCase().includes(query))
    .sort(
      (a, b) =>
        Number(prefs[tab].some((x) => x.id === b.id)) -
          Number(prefs[tab].some((x) => x.id === a.id)) || name(a).localeCompare(name(b))
    );
  const grid = modal.querySelector('.follow-options');
  grid.replaceChildren();
  for (const p of rows.slice(0, 100)) {
    const row = el('div', 'follow-option');
    row.append(
      NBAIdentity.avatar(p, tab === 'players' ? 'player' : 'team'),
      el('strong', '', name(p)),
      followButton(p, tab)
    );
    grid.append(row);
  }
  modal.querySelector('.follow-count').textContent =
    `${prefs[tab].length} following · ${rows.length} results${rows.length > 100 ? ' · Showing the first 100. Search by name for more.' : ''}`;
  const count = modal.querySelector('.follow-count');
  const fetching = browsing && signed && data?.directoryPending;
  count.setAttribute('aria-busy', String(!!fetching));
  if (fetching) count.append(loader('Loading directory…', { size: 'small', variant: 'inline' }));
  else if (!rows.length)
    grid.append(
      el(
        'p',
        '',
        !browsing && signed
          ? 'Search to load the season directory.'
          : 'No matches. Try another name or check that season data has loaded.'
      )
    );
}
const number = (v) => (Number.isFinite(v) ? v.toFixed(1) : '—');
function render() {
  const home = document.getElementById('dashboard');
  const hero = home?.querySelector('.editorial-hero');
  if (!hero) return;
  if (!prefs.players.length && !prefs.teams.length) {
    home.querySelector('.my-courtside')?.remove();
    return;
  }
  const section = home.querySelector('.my-courtside') || el('section', 'my-courtside');
  if (hero.nextElementSibling !== section) hero.after(section);
  section.replaceChildren();
  const data = window.CourtData?.snapshot();
  section.append(
    el(
      'p',
      'personal-sub',
      `${data?.season || 'NBA'} · Per-game averages · ${signed ? 'Saved to your account' : 'Saved in this browser'}`
    )
  );
  section.setAttribute('aria-busy', String(!!data?.favoritesPending));
  if (data?.favoritesPending)
    section.append(loader('Loading favorites…', { size: 'small', variant: 'inline' }));
  for (const kind of ['players', 'teams']) {
    if (!prefs[kind].length) continue;
    section.append(el('h3', '', kind === 'players' ? 'My players' : 'My teams'));
    const grid = el('div', 'favorite-grid');
    for (const saved of prefs[kind]) {
      const p = data?.[kind].find((x) => x.id === saved.id),
        item = el('article', 'favorite-card'),
        identity = p || { ...saved, full_name: saved.name };
      if (kind === 'teams') item.dataset.teamCard = identity.alias;
      item.append(NBAIdentity.avatar(identity, kind === 'players' ? 'player' : 'team', true));
      const link = el('button', 'favorite-name', saved.name);
      link.onclick = () =>
        kind === 'players' ? CourtData.showPlayer(saved.id) : CourtData.showTeam(saved.id);
      item.append(link, followButton(identity, kind));
      const stats = el('div', 'favorite-stats');
      if (kind === 'players') {
        for (const [key, label] of [
          ['points', 'PTS'],
          ['rebounds', 'REB'],
          ['assists', 'AST'],
          ['steals', 'STL'],
          ['blocks', 'BLK'],
          ['three_points_made', '3PM'],
        ]) {
          const cell = el('div');
          cell.append(el('strong', '', number(p?.average?.[key])), el('small', '', label));
          stats.append(cell);
        }
      } else {
        const d = data?.teamData.get(saved.id),
          r = data?.standings.find((t) => t.id === saved.id);
        for (const [label, value] of [
          ['W', r?.wins ?? '—'],
          ['L', r?.losses ?? '—'],
          ['PTS', number(d?.own_record?.average?.points)],
          ['OPP PTS', number(d?.opponents?.average?.points)],
        ]) {
          const cell = el('div');
          cell.append(el('strong', '', value), el('small', '', label));
          stats.append(cell);
        }
      }
      const items = [...stats.children].map((cell, i) => ({
        key: i,
        label: cell.querySelector('small').textContent,
        value: cell.querySelector('strong').textContent,
      }));
      item.append(CourtUI.element(CourtUI.StatGrid, { items, className: 'favorite-stats' }));
      if (!data?.favoritesPending && (!p || (kind === 'teams' && !data?.teamData.has(saved.id))))
        item.append(el('p', 'personal-sub', 'Season data unavailable.'));
      grid.append(item);
    }
    section.append(grid);
  }
}

window.CourtPersonal = {
  setAppearance,
  open,
  followButton,
  browsingPlayers: () => modal.open && browsing,
  favorites: () => prefs,
};
window.addEventListener('court-data', () => {
  render();
  syncTeam();
  if (modal.open) drawOptions();
});
window.addEventListener('court-schedule', () => updateTeamHero(selectedTeam(prefs)));
// Bind a new writer to each session so guest edits and delayed saves
// cannot replace the signed-in account's preferences.
function syncAccount() {
  account = accountStore.get();
  signed = !!account.user;
  prefs = initialPreferences(account);
  interrupted = account.pending && preferences(account.pending);
  writer = createWriter(account);
  saving = false;
  savedText = signed ? 'Saved to your account.' : 'Saved in this browser.';
  status.textContent = savedText;
  status.setAttribute('aria-busy', 'false');
  status.classList.remove('ui-error');
  error.hidden = true;
  if (interrupted) writer.update(interrupted, true);
  applyTheme(prefs);
  window.dispatchEvent(new Event('court-preferences'));
  syncTheme();
  render();
  syncButtons();
}
accountStore.subscribe(syncAccount);
syncAccount();
if (signed && (prefs.players.length || prefs.teams.length)) window.CourtData?.refreshFavorites();
