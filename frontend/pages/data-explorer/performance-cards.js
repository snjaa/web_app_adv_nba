import { tiltCard } from '../../js/core/cardTilt.js';

const metrics = [
  ['PTS', 'Points', 25, 'shot'],
  ['REB', 'Rebounds', 10, 'rebound'],
  ['AST', 'Assists', 8, 'pass'],
  ['STL', 'Steals', 3, 'steal'],
  ['BLK', 'Blocks', 3, 'block'],
  ['3PM', 'Threes', 5, 'three'],
];
const dateFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' });
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

function playerCard(game, openProfile) {
  const card = el('article', 'performance-card');
  const p = game.player;
  if (!p) {
    card.append(
      el('strong', '', game.matchup),
      el('p', 'secinfo', 'Player box score unavailable.')
    );
    card.classList.add('is-unavailable');
    return card;
  }
  const portrait = el('div', 'performance-portrait');
  portrait.append(
    el(
      'span',
      'performance-initials',
      p.name
        .split(/\s+/)
        .slice(0, 2)
        .map((n) => n[0])
        .join('')
    )
  );
  if (p.photo) {
    const photo = el('img', 'performance-photo');
    photo.alt = '';
    photo.onload = () => (portrait.querySelector('.performance-initials').hidden = true);
    photo.onerror = () => photo.remove();
    photo.src = p.photo;
    portrait.append(photo);
  }
  const info = el('div', 'performance-info');
  const heading = el('h4', 'performance-name');
  // Preserve in-app profiles whenever the NBA directory has a matching identity.
  const profile = openProfile(p.name);
  const link = el(profile ? 'button' : 'a', '', p.name);
  if (profile) {
    link.type = 'button';
    link.onclick = profile;
  } else link.href = 'https://www.espn.com/nba/player/_/id/' + encodeURIComponent(p.id);
  heading.append(link);
  const team = el('div', 'performance-team');
  if (p.logo) {
    const logo = el('img', '');
    logo.alt = '';
    logo.src = p.logo;
    logo.onerror = () => logo.remove();
    team.append(logo);
  }
  team.append(
    el(
      'span',
      '',
      [p.team, p.position, p.jersey != null ? '#' + p.jersey : ''].filter(Boolean).join(' · ')
    )
  );
  const totals = el('div', 'performance-stats');
  for (const [key, label, threshold, motion] of metrics) {
    const value = p.stats[key];
    if (value == null || (!['PTS', 'REB', 'AST'].includes(key) && value < threshold)) continue;
    const stat = el('div', 'performance-stat');
    stat.append(el('strong', '', value), el('span', '', label));
    if (value >= threshold) {
      stat.classList.add('is-highlight');
      const scene = el('div', 'api-performance-motion is-' + motion);
      scene.setAttribute('aria-hidden', 'true');
      scene.append(el('span', 'api-performance-target'), el('span', 'api-performance-ball'));
      stat.prepend(scene);
    }
    totals.append(stat);
  }
  info.append(heading, team, totals);
  card.append(portrait, info);
  return tiltCard(card);
}

export function renderPerformances(spot, games, status, selection, openProfile) {
  spot.classList.add('performance-section');
  if (!games?.length) {
    spot.append(el('p', 'secinfo', status || 'No completed NBA games found.'));
    return;
  }
  spot.append(
    el('p', 'performance-intro', 'Standout performances from the latest completed NBA games.')
  );
  const layout = el('div', 'performance-layout');
  const panel = el('div', 'performance-panel');
  panel.setAttribute('aria-live', 'polite');
  const picker = el('div', 'performance-picker');
  picker.setAttribute('role', 'group');
  picker.setAttribute('aria-label', 'Choose a completed game');
  const choose = (game) => {
    selection.id = game.id;
    panel.replaceChildren(playerCard(game, openProfile));
    for (const control of picker.children)
      control.setAttribute('aria-pressed', String(control.dataset.id === game.id));
  };
  for (const game of games) {
    const control = el('button', 'performance-choice');
    control.type = 'button';
    control.dataset.id = game.id;
    control.append(
      el('small', '', dateFormat.format(new Date(game.date)) + ' · Final'),
      el('strong', '', game.matchup)
    );
    control.onclick = () => choose(game);
    picker.append(control);
  }
  choose(games.find((g) => g.id === selection.id) || games.find((g) => g.player) || games[0]);
  layout.append(panel, picker);
  spot.append(layout);
}
