import { element, h } from '../../js/core/runtime.js';
import { featuredPlayers } from '../../js/core/featuredPlayers.js';
import { NBAIdentity } from '../../shell/nba-identity.js';
import { roles, searchKey } from './lineup-model.js';

const portraits = new Map(Object.values(featuredPlayers).map((p) => [p.id, p.heroImage]));

function portrait(player) {
  const avatar = NBAIdentity.avatar(player, 'player');
  const image = avatar.querySelector('img');
  const local = portraits.get(player.id);
  if (local && image) {
    const fallback = image.src;
    image.onerror = () => {
      image.onerror = () => image.remove();
      image.src = fallback;
    };
    image.src = local;
  }
  if (image) image.onload = () => avatar.classList.add('lc-loaded');
  return avatar;
}

function Candidate({ player, select }) {
  return h(
    'button',
    { type: 'button', className: 'lc-option', onClick: () => select(player.id) },
    portrait(player),
    h('span', null, h('strong', null, player.name), h('small', null, player.detail)),
    h(
      'span',
      null,
      h('strong', null, player.stats[0]),
      h('small', null, player.stats.slice(1).join(' · '))
    )
  );
}

export function createPicker(players, teams, replace) {
  const dialog = document.createElement('dialog');
  dialog.className = 'lc-picker';
  dialog.setAttribute('aria-labelledby', 'lc-title');
  dialog.innerHTML = `<div class="lc-inner">
    <header><div><b></b><h3 id="lc-title"></h3></div><button type="button" aria-label="Close player selection">×</button></header>
    <div class="lc-filters">
      <input type="search" autofocus autocomplete="off" placeholder="Search players…" aria-label="Search players">
      <select aria-label="Filter by team"><option value="">All teams</option></select>
    </div>
    <div class="lc-caption"><span role="status"></span><button type="button">Remove player</button></div>
    <div class="lc-results"></div>
  </div>`;
  const search = dialog.querySelector('input');
  const filter = dialog.querySelector('select');
  const results = dialog.querySelector('.lc-results');
  const remove = dialog.querySelector('.lc-caption button');
  for (const [id, name] of teams) filter.add(new Option(name, id));
  const ranked = [...players.values()].sort(
    (a, b) => (b.average.points ?? -1) - (a.average.points ?? -1)
  );
  let available, matches, side, slot;

  function select(id) {
    dialog.close();
    replace(side, slot, id);
  }
  function more() {
    const start = results.childElementCount;
    for (const player of matches.slice(start, start + 24))
      results.append(element(Candidate, { player, select }));
  }
  function draw() {
    const key = searchKey(search.value);
    matches = available.filter(
      (p) => (!filter.value || p.records.has(filter.value)) && p.key.includes(key)
    );
    dialog.querySelector('[role=status]').textContent = matches.length + ' available · Per game';
    results.replaceChildren();
    results.scrollTop = 0;
    if (!matches.length) results.textContent = 'No available players. Try another name or team.';
    else more();
  }
  results.onscroll = () => {
    if (
      results.scrollTop + results.clientHeight >= results.scrollHeight - 140 &&
      results.childElementCount < matches.length
    )
      more();
  };
  search.oninput = filter.onchange = draw;
  search.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter' && matches.length) select(matches[0].id);
    if (e.key === 'ArrowDown') results.firstElementChild?.focus();
  };
  dialog.querySelector('header button').onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
  remove.onclick = () => select(null);
  return {
    dialog,
    open(lineups, s, i) {
      side = s;
      slot = i;
      const selected = players.get(lineups[s][i]);
      const used = new Set(lineups.flat());
      available = ranked.filter((p) => !used.has(p.id));
      dialog.querySelector('header b').textContent = 'SIDE ' + 'AB'[s] + ' / ' + roles[i];
      dialog.querySelector('h3').textContent = selected
        ? 'Replace ' + selected.name
        : 'Choose a player';
      remove.hidden = !selected;
      search.value = filter.value = '';
      draw();
      dialog.showModal();
      search.focus();
    },
  };
}
