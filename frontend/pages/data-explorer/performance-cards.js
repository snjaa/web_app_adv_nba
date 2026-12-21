import { tiltCard } from '../../js/core/cardTilt.js';
import { teams, teamLogoUrl } from '../../js/core/theme.js';
import { loader } from '../../js/components/LoadingIndicator.js';

const metrics = [
  ['PTS', 25, 'shot'],
  ['REB', 10, 'rebound'],
  ['AST', 8, 'pass'],
  ['STL', 3, 'steal'],
  ['BLK', 3, 'block'],
  ['3PM', 5, 'three'],
];
const dateFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' });
const clubs = [...teams.values()];
function el(tag, cls, text) {
  const node = document.createElement(tag);
  node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}
function picture(parent, cls, src) {
  if (!src) return;
  const image = el('img', cls);
  image.alt = '';
  image.onerror = () => image.remove();
  image.src = src;
  parent.append(image);
}
function portrait(p) {
  const stage = el('span', 'performance-portrait');
  stage.setAttribute('aria-hidden', 'true');
  const team = clubs.find((t) => t.name === p.team || t.alias === p.alias || t.logo === p.logo);
  if (team) {
    stage.style.setProperty('--club', team.primary);
    stage.style.setProperty('--club2', team.secondary);
  }
  const logo = p.logo || team?.logo;
  picture(stage, 'watermark', logo);
  if (p.jersey != null) stage.append(el('span', 'jersey', p.jersey));
  const initials = p.name
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join('');
  stage.append(el('span', 'performance-initials', initials));
  if (p.photo) {
    const photo = el('img', 'performance-photo');
    photo.alt = '';
    photo.onload = () => (stage.querySelector('.performance-initials').hidden = true);
    photo.onerror = () => photo.remove();
    photo.src = p.photo;
    stage.append(photo);
  }
  picture(stage, 'teamtag', logo);
  return stage;
}
function score(game) {
  const row = el('span', 'performance-game');
  const line = el('span', 'finalscore');
  // Older cached responses only have the formatted away/home line.
  const sides =
    game.sides ||
    game.matchup?.split(' · ').map((part) => {
      const [alias, score] = part.split(' ');
      return { alias, score };
    });
  if (
    sides?.length === 2 &&
    sides.every((s) => /^[A-Z]{2,4}$/.test(s.alias) && /^\d+$/.test(s.score))
  ) {
    const [a, b] = sides;
    picture(line, '', a.logo || teamLogoUrl(a.alias));
    line.append(a.alias, el('b', '', a.score), '–', el('b', '', b.score), b.alias);
    picture(line, '', b.logo || teamLogoUrl(b.alias));
  } else line.textContent = game.matchup || 'Score unavailable';
  row.append(line, el('span', 'stamp', dateFormat.format(new Date(game.date)) + ' · Final'));
  return row;
}
function stats(values, extra = false) {
  const group = el('span', 'performance-stats');
  const list = extra
    ? metrics.slice(3).filter(([key]) => values[key] != null)
    : metrics.slice(0, 3);
  const strongest = Math.max(0, ...list.map(([key, n]) => (values[key] ?? 0) / n));
  const hot = list.find(([key, n]) => strongest > 0 && values[key] / n === strongest);
  for (const metric of list) {
    const [key, threshold, type] = metric;
    const block = el('span', 'performance-stat');
    block.append(el('b', '', values[key] ?? '—'), el('small', '', key));
    if (extra ? values[key] >= threshold : metric === hot) {
      block.classList.add('is-highlight');
      const motion = el('span', 'api-performance-motion is-' + type);
      motion.setAttribute('aria-hidden', 'true');
      motion.append(el('span', 'api-performance-target'), el('span', 'api-performance-ball'));
      block.append(motion);
    }
    group.append(block);
  }
  return group;
}
export function gameStats(game) {
  const box = el('div', 'performance-box');
  const values = game.player.stats || {};
  box.append(score(game), stats(values), stats(values, true));
  const other = Object.entries(values).filter(([key]) => !metrics.some((m) => m[0] === key));
  if (other.length)
    box.append(el('p', 'secinfo', other.map(([key, v]) => key + ' ' + v).join(' · ')));
  return box;
}
function playerCard(game, openProfile) {
  const p = game.player;
  if (!p) {
    const missing = el('article', 'performance-card is-unavailable');
    missing.append(score(game), el('p', 'secinfo', 'Player box score unavailable.'));
    return missing;
  }
  const card = el('button', 'performance-card');
  card.type = 'button';
  card.onclick = () => openProfile(game);
  const info = el('span', 'performance-info');
  const line = el('span', 'playerline');
  const arrow = el('span', 'viewarrow', '→');
  arrow.setAttribute('aria-hidden', 'true');
  line.append(el('b', 'performance-name', p.name), arrow);
  const team = [p.team, p.position, p.jersey != null ? '#' + p.jersey : null]
    .filter(Boolean)
    .join(' · ');
  info.append(line, el('span', 'performance-team', team), stats(p.stats || {}), score(game));
  card.append(portrait(p), info);
  const track = tiltCard(card);
  track.onclick = (e) => {
    if (e.target === track) card.click();
  };
  return track;
}

// One observer for the persistent Home section. Reuse cards across season and theme updates.
export function createPerformances(openProfile) {
  const section = el('section', 'performance-section');
  section.id = 'dashboard-performances';
  const grid = el('div', 'performance-panel');
  section.append(el('h2', '', "Today's Top Performers"), grid);
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const node = entry.target;
      node.classList.toggle('in-view', entry.isIntersecting);
      if (entry.isIntersecting) node.classList.add('has-played');
    }
  });
  document.addEventListener('visibilitychange', () =>
    grid.classList.toggle('is-paused', document.hidden)
  );
  function replay(event) {
    const track = event.target.closest('.tilt-track');
    if (!track || track.contains(event.relatedTarget) || !track.classList.contains('in-view'))
      return;
    for (const a of track.getAnimations({ subtree: true })) {
      if (a.animationName?.startsWith('performance-') && a.playState === 'finished') a.play();
    }
  }
  grid.addEventListener('pointerover', replay);
  grid.addEventListener('focusin', replay);
  let previous;
  function update(games, status) {
    const key = JSON.stringify([games, status]);
    if (previous === key) return;
    previous = key;
    observer.disconnect();
    grid.replaceChildren();
    section.setAttribute('aria-busy', String(status === null));
    if (status === null) {
      for (let i = 0; i < 3; i++) {
        const placeholder = el('div', 'performance-placeholder');
        if (i === 0) placeholder.append(loader('Loading recent performances…'));
        grid.append(placeholder);
      }
    } else if (!games.length)
      grid.append(el('p', 'secinfo', status || 'No completed NBA games found.'));
    else
      for (const game of games.slice(0, 3)) {
        const track = playerCard(game, openProfile);
        grid.append(track);
        observer.observe(track);
      }
  }
  return { section, update };
}
