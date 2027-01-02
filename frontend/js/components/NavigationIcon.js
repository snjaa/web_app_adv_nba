// Only static path data is inserted in the SVG namespace.
const shapes = {
  tack: '<path d="M14 3l7 7-3 1-4 4-1 5-9-9 5-1 4-4zM8 16l-6 6"/>',
  bell: '<path d="M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0M12 2v1"/>',
  tune: '<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
  grip: '<path stroke-width="3" d="M9 5h.1M15 5h.1M9 12h.1M15 12h.1M9 19h.1M15 19h.1"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  next: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  inbox: '<path d="m3 13 3-9h12l3 9v7H3zM3 13h5l2 3h4l2-3h5"/>',
  userMinus: '<circle cx="9" cy="8" r="4"/><path d="M2 21q0-6 7-6 4 0 6 3m1-7h6"/>',
  userCheck: '<circle cx="9" cy="8" r="4"/><path d="M2 21q0-6 7-6 4 0 6 3m0-7 2 2 5-5"/>',
  userX: '<circle cx="9" cy="8" r="4"/><path d="M2 21q0-6 7-6 4 0 6 3m2-10 5 5m0-5-5 5"/>',
  play: '<path d="M6 4v16l13-8z" fill="currentColor"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
  trophy: '<path d="M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2v2q0 5 5 5m11-7h4v2q0 5-5 5M12 15v6m-5 0h10"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3v.2"/>',
  grid: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
  target:
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  shield: '<path d="M12 2 3 5v6q0 6 9 11 9-5 9-11V5Z"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M10 10v10"/>',
  video: '<rect x="2" y="5" width="13" height="14" rx="2"/><path d="m15 10 7-4v12l-7-4"/>',
  list: '<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"/>',
  users:
    '<circle cx="9" cy="8" r="4"/><path d="M2 21v-1a7 6 0 0 1 14 0v1M16 4a4 4 0 0 1 0 8m2 3q4 1 4 6"/>',
  dashboard: '<path d="m2.5 11 9.5-8 9.5 8M5 9v11h5v-6h4v6h5V9"/>',
  arena:
    '<g transform="rotate(-27 12 12)"><circle cx="12" cy="12" r="9.6"/><path d="M2.4 12h19.2M12 2.4v19.2M5.1 5.4a9 9 0 0 1 0 13.2M18.9 5.4a9 9 0 0 0 0 13.2"/></g>',
  replays:
    '<path d="M3 5v5h5M3 10a9 9 0 1 1 1.6 7"/><path fill="currentColor" d="m10.8 9 4.6 3-4.6 3z"/>',
  players:
    '<path d="m8 3-4 1.5q1 5-1.5 6.5L4 21h16l1.5-10Q19 9.5 20 4.5L16 3c-1 4.8-7 4.8-8 0Z"/><path d="m10.5 12 2-1v6"/>',
  teams:
    '<path d="m12 2 8.5 3v6c0 5-4 8.5-8.5 11-4.5-2.5-8.5-6-8.5-11V5zM4 12h16M12 7v14M4 8q5 2 3 9M20 8q-5 2-3 9"/>',
  draft:
    '<path class="iq-back-card" d="M5 17 2 5l12-3 .5 2"/><rect x="7.5" y="6.5" width="13" height="15" rx="2"/><path d="m12.5 12 2-1v6m-2 0h4"/>',
  explore: '<circle cx="12" cy="12" r="9.5"/><path d="m7.3 16.7 3-6.4 6.4-3-3 6.4z"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  membership: '<path d="m3 6 5 4 4-7 4 7 5-4-2 11H5zM6 20h12"/>',
  customize:
    '<path d="M12 2a10 10 0 1 0 0 20c1.9 0 2.5-1.4 1.6-3.1-1-2 .1-3.6 2.5-3.6h1.1C24 15.3 24 2 12 2Z"/><g fill="currentColor" stroke="none"><circle cx="6.7" cy="12.5" r="1.45"/><circle cx="9" cy="7.8" r="1.45"/><circle cx="14.2" cy="7" r="1.45"/><circle class="iq-paint" cx="18" cy="11" r="2.1"/></g>',
  account: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a8 6 0 0 1 16 0v1"/>',
  login: '<path d="M14 3h6v18h-6M3 12h12m-5-5 5 5-5 5"/>',
  signup: '<circle cx="9" cy="8" r="4"/><path d="M2 21q0-6 7-6 4 0 6 3m4-10v6m-3-3h6"/>',
  live: '<path d="M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>',
  standings: '<path d="M3 20h18M5 16v-6m7 6V4m7 12v-4" stroke-width="2.4"/>',
  duel: '<path d="m3 3 5 2 12 14m-4 0 4-4M21 3l-5 2-2.5 3M4 19l5-6m-5 2 4 4"/>',
  compare:
    '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M12 5v4.5m0 5V19M2 10h3v4H2m20-4h-3v4h3"/>',
  predict: '<path d="m3 17 6-6 4 4 8-10m-6 0h6v6M3 21h18"/>',
  glossary: '<path d="M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15"/>',
  light:
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  dark: '<path d="M20.8 14.7A9 9 0 0 1 9.3 3.2a9 9 0 1 0 11.5 11.5Z"/>',
  system: '<rect x="2" y="4" width="20" height="14" rx="2"/><path d="M12 18v3m-5 0h10"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  check: '<path d="m4 12 5 5 11-11"/>',
};
export function icon(name) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [key, value] of Object.entries({
    viewBox: '0 0 24 24',
    width: 20,
    height: 20,
    stroke: 'currentColor',
    fill: 'none',
    'stroke-width': 1.8,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': true,
    class: 'iq-icon iq-' + name,
  }))
    el.setAttribute(key, value);
  el.innerHTML = shapes[name];
  return el;
}
