import { crest } from './directory.js';

export function el(tag, cls, text) {
  const item = document.createElement(tag);
  if (cls) item.className = cls;
  if (text != null) item.textContent = text;
  return item;
}
export function draftTable(label, columns) {
  const area = el('div', 'api-table-scroll draft-scroll'),
    table = el('table', 'standtable draft-table');
  table.setAttribute('aria-label', label);
  const head = table.createTHead().insertRow(),
    body = table.createTBody();
  for (const title of columns) {
    const th = el('th', '', title);
    th.scope = 'col';
    head.append(th);
  }
  area.append(table);
  return { area, head, body };
}
// Keep relocated and renamed franchises distinct from their successors.
const historicalLogos = new Map([
  ['SEA', 'SEA-2007'],
  ['WSB', 'WSB-1996'],
  ['VAN', 'VAN-2000'],
  ['NJN', 'NJN-2011'],
  ['NOH', 'NOH-2012'],
  ['NOK', 'NOK-2006'],
  ['CHA-B', 'CHA-2013'],
]);
export function clubLabel(team, name, onClick) {
  const label = el(onClick ? 'button' : 'span', 'draft-club');
  if (onClick) {
    label.type = 'button';
    label.onclick = onClick;
    label.title = name;
    label.setAttribute('aria-label', name);
  }
  const historic = historicalLogos.get(team.alias);
  const logo =
    historic || !team.alias
      ? el('span', 'directory-crest', team.alias?.split('-')[0] || 'NBA')
      : crest(team);
  if (historic) {
    const img = el('img');
    img.alt = '';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => img.remove();
    img.src = 'https://cdn.ssref.net/req/202106291/tlogo/bbr/' + historic + '.png';
    logo.append(img);
  }
  const image = logo.querySelector('img');
  if (image) showWhenLoaded(image);
  logo.setAttribute('aria-hidden', 'true');
  label.append(logo, el('span', '', name));
  if (onClick) label.append(el('span', 'club-short', team.name));
  return label;
}

export function showWhenLoaded(image) {
  if (image.complete && image.naturalWidth) return;
  image.style.opacity = '0';
  image.onload = () => image.style.removeProperty('opacity');
}
