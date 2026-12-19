import {
  buildLineups,
  eligiblePlayers,
  lineupAverages,
  matchupPalette,
  searchKey,
} from './lineup-model.js';
import { createCourt } from './lineup-court.js';
import { createPicker } from './lineup-picker.js';
import { createComparison } from './lineup-comparison.js';

function applyPalette(root) {
  const css = getComputedStyle(root);
  const token = (key) =>
    css
      .getPropertyValue('--' + key)
      .trim()
      .replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3');
  const palette = matchupPalette(
    token('team-primary') || token('fan-primary'),
    token('team-secondary') || token('fan-secondary'),
    token('surface')
  );
  for (const [name, color] of Object.entries(palette))
    root.style.setProperty('--lc-' + name, color);
}

function describe(player, name, teams) {
  const average = lineupAverages(player);
  const clubs = [...player.records.keys()].map((id) => teams.get(id)).filter(Boolean);
  const position = (player.primary_position !== 'NA' && player.primary_position) || player.position;
  const number = player.jersey_number;
  const detail = [...new Set(clubs), position, number != null && number !== '' && '#' + number]
    .filter(Boolean)
    .join(' · ');
  const stats = ['points', 'rebounds', 'assists'].map((key, i) => {
    const value = average[key];
    return (Number.isFinite(value) ? value.toFixed(1) : '—') + ' ' + ['PTS', 'REB', 'AST'][i];
  });
  return {
    ...player,
    average,
    name,
    key: searchKey(name),
    surname: player.last_name || name.split(' ').at(-1),
    number: number ?? '',
    detail,
    stats,
  };
}

export function mountLineup(root, state, pool, teamItems, playerName) {
  const teams = new Map(teamItems);
  const players = new Map(
    eligiblePlayers(pool).map((p) => [p.id, describe(p, playerName(p), teams)])
  );
  if (!state.lineups) state.lineups = buildLineups([...players.values()]);
  else {
    const seen = new Set();
    state.lineups = state.lineups.map((side) =>
      side.map((id) => {
        if (!players.has(id) || seen.has(id)) return null;
        seen.add(id);
        return id;
      })
    );
  }
  const actions = document.createElement('div');
  actions.className = 'lc-actions';
  actions.innerHTML = `<button type="button" class="pillbtn"><svg viewBox="0 0 22 22" aria-hidden="true"><path d="M2 7H20L16 3M20 15H2l4 4"/></svg>Swap sides</button>
    <button type="button" class="primary"><svg viewBox="0 0 22 22" aria-hidden="true"><path d="M2 5h3c5 0 7 12 12 12h3l-3-3M17 20l3-3M2 17h3c2 0 3-2 4-3M13 8c1-2 2-3 4-3h3l-3-3M17 8l3-3"/></svg>Shuffle lineups</button>`;
  root.querySelector('.sectionhead').append(actions);
  const [swap, shuffle] = actions.children;
  const comparison = createComparison(players, state);
  const picker = createPicker(players, teamItems, (side, index, id) => {
    if (id && (!players.has(id) || state.lineups.flat().includes(id))) return;
    state.lineups[side][index] = id;
    update();
  });
  const court = createCourt(players, (s, i) => picker.open(state.lineups, s, i));
  root.append(court.court, comparison.section, picker.dialog);
  swap.onclick = () => {
    state.lineups.reverse();
    update();
  };
  shuffle.disabled = players.size < 10;
  shuffle.onclick = () => {
    state.lineups = buildLineups([...players.values()], true);
    update();
  };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function update(animate = true) {
    court.update(state.lineups, animate && !reduce.matches);
    comparison.update(animate && !reduce.matches);
  }
  const themes = new MutationObserver(() => applyPalette(root));
  themes.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'data-club'],
  });
  applyPalette(root);
  update(false);
  window.addEventListener('scroll', court.refreshTip, { passive: true });
  window.addEventListener('resize', court.refreshTip);
  return () => {
    themes.disconnect();
    window.removeEventListener('scroll', court.refreshTip);
    window.removeEventListener('resize', court.refreshTip);
    court.hideTip();
    picker.dialog.close();
    comparison.stop();
  };
}
