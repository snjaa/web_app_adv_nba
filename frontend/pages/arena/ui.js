import { Avatar } from '../../js/components/Avatar.js';
import { h } from '../../js/core/runtime.js';
import { contrast, teams } from '../../js/core/theme.js';
import { tier, ranks } from './model.js';
export { h, teams };
export const div = (className, ...kids) => h('div', { className }, ...kids);
export const btn = (label, onClick, className = '', disabled = false) =>
  h('button', { type: 'button', className, onClick, disabled }, label);
export const text = (tag, value, className = '') => h(tag, { className }, value);
export const muted = (v) => text('small', v);
export const title = (v) => text('h2', v);
export const tag = (v) => text('b', v, 'a-tag');
export const field = (name, value, onChange, options) =>
  h(
    'label',
    null,
    name,
    h(
      'select',
      {
        value,
        onChange: (e) =>
          onChange(typeof value === 'number' ? Number(e.target.value) : e.target.value),
      },
      options.map((o) =>
        h('option', { value: Array.isArray(o) ? o[0] : o }, Array.isArray(o) ? o[1] : o)
      )
    )
  );
export const input = (name, value, change, type = 'text', maxLength = 30) =>
  h(
    'label',
    null,
    name,
    h('input', { type, value, maxLength, onInput: (e) => change(e.target.value) })
  );
export const initials = (u) => h(Avatar, { u, className: 'a-face' });
export const matchupFaces = (m) =>
  h(
    'span',
    { className: 'match-faces' },
    m.names.map((username, i) => initials({ username, avatar: m.avatars?.[i] }))
  );
export function badge(r) {
  const t = tier(r),
    el = document.createElement('span');
  el.className = 'a-badge';
  el.innerHTML = `<svg viewBox="0 0 32 36" width="22" height="26" aria-hidden="true"><path fill="${['#647594', '#a35b30', '#65748e', '#bc7b00', '#188676', '#3073c7', '#7141c3', '#bb2346'][t]}" stroke="#fff8" d="M16 1 31 7 28 26 16 35 4 26 1 7Z"/><path fill="none" stroke="white" stroke-width="2" d="M7 10 16 6 25 10 ${Array.from({ length: 1 + (t % 4) }, (_, i) => 'M8 ' + (12 + i * 4) + 'l8 4 8-4').join(' ')}"/></svg>`;
  el.append(ranks[t] + ' · ' + r);
  return el;
}
export const win = (u) => Math.round((100 * u.wins) / Math.max(1, u.wins + u.losses)) + '%';
export const record = (u) => u.wins + ' W · ' + u.losses + ' L';
export const clock = (n) =>
  Math.floor(Math.max(0, n) / 60) + ':' + String(Math.max(0, Math.floor(n % 60))).padStart(2, '0');
export const when = (t) =>
  new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export const left = (deadline, now) => Math.max(0, Math.ceil((deadline - now) / 1000));
export function description(s) {
  return [
    s.format,
    s.ranked ? 'Ranked' : 'Friendly',
    s.minutes + ' min quarters',
    s.speed + '×',
    s.bench + ' bench',
    s.watch + ' viewing',
    s.overtime + ' min OT',
    s.timer + 's picks',
    s.format === 'Salary Cap' ? '$' + s.cap + 'M cap' : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
export const teamLabel = (u) => teams.get(u.favorite)?.name || 'Independent';
export function rivals(a, b) {
  const c = a.jersey,
    d = b.jersey;
  const rgb = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const diff = (x, y) => Math.hypot(...rgb(x).map((v, i) => v - rgb(y)[i]));
  return [
    c,
    diff(c, d) > 115 && contrast(c, d) > 2.3
      ? d
      : [b.secondary, '#f5f8ff', '#101735'].sort((x, y) => contrast(c, y) - contrast(c, x))[0],
  ];
}

export const crest = (kit) =>
  ({ Bolt: 'ϟ', Star: '★', Crown: '♛', Shield: '⬟' })[kit.emblem] + ' ' + kit.abbr;
