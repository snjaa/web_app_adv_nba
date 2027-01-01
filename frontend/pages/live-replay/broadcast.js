import { featuredPlayers } from '../../js/core/featuredPlayers.js';
import { teams, matchupColors, contrast, readable } from '../../js/core/theme.js';
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (ch) => '&#' + ch.charCodeAt(0) + ';');
export const image = (url, cls = '') =>
  '<img class="' +
  cls +
  '" alt="" src="' +
  esc(url) +
  '" referrerpolicy="no-referrer" loading="' +
  (cls === 'rs-face' ? 'eager' : 'lazy') +
  '" >';
export function portrait(p) {
  const local = Object.values(featuredPlayers).find((entry) => entry.id === (p?.nbaId ?? p?.id));
  if (local) return image(local.heroImage, 'rs-face');
  return /^\d+$/.test(p?.reference)
    ? image('https://cdn.nba.com/headshots/nba/latest/1040x760/' + p.reference + '.png', 'rs-face')
    : '';
}
export function brand(c, k) {
  const alias =
    { GS: 'GSW', NY: 'NYK', NO: 'NOP', SA: 'SAS', UTAH: 'UTA', WSH: 'WAS' }[c.alias] || c.alias;
  return {
    ...c,
    ...teams.get(alias),
    alias: alias || 'NBA',
    city: teams.get(alias)?.city || c.market || '',
    club: teams.get(alias)?.club || c.name || alias,
    primary: teams.get(alias)?.primary || (k ? '#833650' : '#28539a'),
    secondary: teams.get(alias)?.secondary || '#dddddd',
    logo:
      teams.get(alias)?.logo ||
      (/^\d+$/.test(c.reference)
        ? 'https://cdn.nba.com/logos/nba/' + c.reference + '/primary/L/logo.svg'
        : ''),
  };
}
export function decorate(g) {
  if (g.arena) return;
  g.clubs = g.clubs.map(brand);
  const pair = g.clubs.map((c) => ({ ...c, color: c.primary }));
  if (pair.every((c) => c.id)) matchupColors(pair);
  g.clubs.forEach((c, k) => {
    c.marker = pair[k].color;
    c.tone = readable(c.marker, '#151d2e', 5);
    c.number = contrast('#ffffff', c.marker) > 4.5 ? 'white' : '#080e19';
  });
}
export const options = (values, first) =>
  (first ? '<option value="">' + esc(first) + '</option>' : '') +
  values
    .map(
      (v, i) =>
        '<option value="' +
        esc(Array.isArray(v) ? v[0] : i) +
        '">' +
        esc(Array.isArray(v) ? v[1] : v) +
        '</option>'
    )
    .join('');
const shapes = {
  highlight: 'M13 2 4 14h7l-1 8 10-13h-8Z',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  baseline: 'M3 4h18v12H3ZM9 15V9h6v6m-9 1h12m-10 0 2 5h4l2-5',
  follow: 'M3 8V3h5m8 0h5v5m0 8v5h-5M8 21H3v-5M12 7a3 3 0 1 0 .1 0M7 18q1-4 5-4t5 4',
  shot: 'M4 4v6h6M4 10a8 8 0 1 1 0 5M11 9l4 3-4 3Z',
  back: 'M20 12H4m7-7-7 7 7 7',
  prev: 'm15 5-7 7 7 7',
  next: 'm9 5 7 7-7 7',
  calendar: 'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18',
  play: 'M6 4v16l13-8Z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  restart: 'M3 4v6h6M3 10a9 9 0 1 1 1 8',
  before: 'M5 5v14m14-14L8 12l11 7Z',
  after: 'M19 5v14M5 5l11 7-11 7Z',
  full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  panel: 'M3 4h18v16H3ZM15 4v16',
  settings: 'M3 6h5m4 0h9M3 18h9m4 0h5M8 3v6h4V3ZM12 15v6h4v-6Z',
  keys: 'M2 5h20v14H2ZM6 10h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M8 15h8',
  games: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  camera: 'M3 5h12v14H3zM15 10l6-4v12l-6-4',
  tactics: 'M3 5h18v14H3ZM12 5v14M3 10h4v4H3m18-4h-4v4h4',
  map: 'M12 3a9 9 0 1 0 .01 0M12 8a4 4 0 1 0 .01 0M12 1v4m0 14v4',
  close: 'M5 5l14 14M19 5 5 19',
  clock: 'M12 3a9 9 0 1 0 .01 0M12 7v6l4 2',
};
export const icon = (id) =>
  '<svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true" fill="' +
  (['play', 'pause'].includes(id) ? 'currentColor' : 'none') +
  '" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="' +
  shapes[id] +
  '"/></svg>';
export const button = (id, title, label = icon(id)) =>
  '<button data-act="' +
  id +
  '" title="' +
  title +
  '" aria-label="' +
  title +
  '">' +
  label +
  '</button>';
