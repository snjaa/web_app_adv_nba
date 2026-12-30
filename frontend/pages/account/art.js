const icons = {
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 5 0 0 1 16 0v2',
  save: 'M4 3h12l5 5v13H3V3ZM8 3v6h7V3M7 21v-8h10v8',
  crown: 'M3 6l5 5 4-7 4 7 5-5-3 11H6ZM6 21h12',
  alert: 'M12 7v6m0 3v1M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z',

  camera:
    'M4 7h3l2-3h6l2 3h3a2 2 0 012 2v9a2 2 0 01-2 2H4a2 2 0 01-2-2V9a2 2 0 012-2M16 13a4 4 0 11-8 0 4 4 0 118 0',
  photo:
    'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M3 17l5-5 4 4 4-5 5 5M11 8a2 2 0 11-4 0 2 2 0 114 0',
  palette:
    'M12 2a10 10 0 100 20c2 0 3-1 2-3s-1-4 2-4h2c7 0 4-13-6-13M6.5 12v.5M9 7.5V8m5-1v.5m3.5 3v.5',
  moon: 'M21 14A9.5 9.5 0 0110 3a9.5 9.5 0 1011 11Z',
  sun: 'M17 12a5 5 0 11-10 0 5 5 0 1110 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  down: 'm6 9 6 6 6-6',
  next: 'm9 6 6 6-6 6',
  check: 'm5 12 4 4L19 6',
  x: 'M6 6l12 12M18 6 6 18',
  monitor: 'M4 4h16q2 0 2 2v10q0 1-2 1H4q-2 0-2-2V6q0-2 2-2M9 21h6m-3-4v4',
  upload: 'M12 16V3M6 9l6-6 6 6M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  crop: 'M6 2v14q0 2 2 2h14M2 6h14q2 0 2 2v14',
  minus: 'M5 12h14',
  plus: 'M12 5v14M5 12h14',
  rotate: 'M20 3v6h-6M20 9a9 9 0 10.5 5',
  reset: 'M4 3v6h6M4 9a9 9 0 11-.5 5',
  cancel: 'M6 6l12 12M6 18 18 6',
  exit: 'M10 3H4v18h6M9 12h12m-5-5 5 5-5 5',
  edit: 'm15 5 4 4M4 20l4-1 12-12a2.8 2.8 0 0 0-4-4L4 15z',
  email: 'M2 5h20v14H2zM2 6l10 7L22 6',
  phone: 'M7 2h10q1 0 1 1v18q0 1-1 1H7q-1 0-1-1V3q0-1 1-1ZM11 18h2',
  team: 'm8 3-5 2 1 5 2-1v12h12V9l2 1 1-5-5-2a4 4 0 0 1-8 0ZM11 12h2v4',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  tune: 'M3 7h5m4 0h9M3 17h9m4 0h5M8 4v6h4V4zM12 14v6h4v-6z',
};
function iconMarkup(name) {
  return (
    '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    icons[name] +
    '"/></svg>'
  );
}

const ball = `<svg class="fan-ball" viewBox="0 0 240 240" aria-hidden="true">
  <defs>
    <pattern id="fan-dots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".8" fill="currentColor" opacity=".35"/></pattern>
    <clipPath id="fan-round"><circle cx="120" cy="120" r="104"/></clipPath>
  </defs>
  <circle cx="119" cy="127" r="106" fill="currentColor"/>
  <circle cx="120" cy="120" r="105" fill="var(--team-secondary, var(--fan-secondary))" stroke="currentColor" stroke-width="5"/>
  <g clip-path="url(#fan-round)">
    <path d="M10 178Q150 227 207 40L260 198 83 265Z" fill="url(#fan-dots)"/>
    <g fill="none" stroke="currentColor" stroke-width="5" transform="rotate(28 120 120)">
      <path d="M120 10V230 M10 120H230 M35 40C95 77 95 163 35 200 M205 40C145 77 145 163 205 200"/>
    </g>
  </g>
</svg>`;

// Only static, project-owned SVG paths enter this template.
export function artwork(name) {
  const template = document.createElement('template');
  template.innerHTML = name === 'ball' ? ball : iconMarkup(name);
  return template.content.firstElementChild;
}
