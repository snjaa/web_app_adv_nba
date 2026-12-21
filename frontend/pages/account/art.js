const icons = {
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
