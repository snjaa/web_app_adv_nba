import { h, useMemo } from '../core/runtime.js';
export const choices = {
  player: 'Player',
  jersey: 'Jersey',
  basketball: 'Basketball',
  guard: 'Point guard',
  bolt: 'Lightning',
  initials: 'Initials',
};
export const presetPath = (id) => (id === 'initials' ? null : '/avatars/default/' + id + '.svg');
// The prototype's five illustrations use CSS tokens, independent of uploaded photos.
const c = 'var(--fan-primary)',
  d = 'var(--team-navigation,#19234c)',
  y = 'var(--fan-secondary)';
const art = [
  '<rect fill="#ffcb45" width="200" height="200"/><path fill="#ffac20" d="M0 163L200 40v160H0Z"/><path fill="#121e38" d="M41 93Q26 56 54 39 52 26 73 28 84 9 99 25 129 13 143 40 172 44 158 91Z"/><path d="M70 129v30L20 184v25h160v-25l-50-25v-30" fill="#ec9c6e"/><path d="M70 133l46 42 14-29v-17" fill="#ad5435"/><path d="M25 200Q23 172 69 158Q100 195 131 158Q175 170 177 200" fill="#1956b0"/><path d="M68 159Q100 203 132 159M55 168L46 204m99-36 9 36" stroke="white" stroke-width="6" fill="none"/><g fill="#e79564"><ellipse cx="49" cy="102" rx="13" ry="17"/><ellipse cx="151" cy="102" rx="13" ry="17"/></g><path d="M51 67Q100 38 149 67L145 116Q143 135 110 149Q100 154 90 149Q57 135 55 116Z" fill="#ffbd85"/><path fill="#f39a65" d="M56 89q48-22 89 0l-3-20H56M101 92l-6 18 12 1Z"/><path fill="#121e38" d="M44 72l8 31 10-28h76l9 29 7-37Z"/><path fill="#2154ad" d="M42 58Q100 39 158 58v23Q100 64 42 81Z"/><path d="M43 65Q100 46 157 65" stroke="white" stroke-width="4" fill="none"/><path stroke="#20233a" stroke-width="5" stroke-linecap="round" d="M68 88l13-2m38 0 13 2" fill="none"/><g fill="#172137"><ellipse cx="77" cy="99" rx="4" ry="6"/><ellipse cx="123" cy="99" rx="4" ry="6"/></g><path d="M84 121Q100 126 116 121Q101 145 84 121" fill="#fff"/><path d="M78 34q-12 2-15 11M99 34q6-5 13-2" stroke="#35415d" fill="none" stroke-width="5" stroke-linecap="round"/>',
  '<rect width="200" height="200" fill="' +
    d +
    '"/><path fill="' +
    y +
    '" d="M0 170L200 32v168H0Z"/><path fill="' +
    c +
    '" stroke="white" stroke-width="6" d="M73 27Q100 73 127 27L154 36Q148 80 172 93l-7 110H35L28 93Q52 80 46 36Z"/><path d="M64 30Q100 94 136 30M55 35Q61 79 34 101m111-66q-6 44 21 66" stroke="' +
    y +
    '" fill="none" stroke-width="6"/><text x="100" y="153" fill="white" font-family="Impact,Arial,sans-serif" font-size="84" font-weight="900" text-anchor="middle">30</text>',
  '<rect width="200" height="200" fill="#ff8732"/><path d="M0 148Q130 199 200 35V200H0" fill="#ed5d1f"/><g transform="rotate(32 100 100)" stroke="#37223b" fill="none" stroke-width="9"><path d="M0 100H200M100 0V200M22 10Q122 100 22 190M178 10Q78 100 178 190"/></g>',
  '<rect width="200" height="200" fill="#c8bcfd"/><path fill="#8564df" d="M0 124L200 30V200H0"/><path d="M25 138Q16 37 82 51Q143 13 170 112L183 185H20Z" fill="#261f40"/><circle cx="117" cy="29" r="24" fill="#261f40"/><path d="M80 122v34L30 182v26H170v-26l-50-26v-34Z" fill="#c77855"/><path d="M10 203Q12 171 78 154q22 31 44 0 63 15 68 49" fill="#50269b"/><path d="M74 157q26 38 52 0" stroke="white" fill="none" stroke-width="5"/><path d="M54 89Q107 78 115 55Q124 80 146 90V110Q142 140 100 151Q58 140 54 110Z" fill="#eb9966"/><g stroke="#261f40" stroke-width="5" stroke-linecap="round"><path d="M72 91l10-1m36 0 10 1M74 101l3 2m46 0 3-2"/></g><g fill="#ffcc55"><circle cx="51" cy="119" r="6"/><circle cx="149" cy="119" r="6"/></g><path d="M87 122q13 21 26 0" fill="white"/>',
  '<rect width="200" height="200" fill="#113e3c"/><path fill="#1d7162" d="M0 130L200 30V200H0Z"/><path d="M80 27h53l-18 53h46L75 178l12-63H40Z" fill="#111f37" transform="translate(5 8)"/><path d="M80 27h53l-18 53h46L75 178l12-63H40Z" fill="#d6fc6b"/>',
];
function drawing(index) {
  const template = document.createElement('template');
  template.innerHTML = '<svg viewBox="0 0 200 200" aria-hidden="true">' + art[index] + '</svg>';
  return template.content.firstElementChild;
}
export function Avatar({ u, className = '', frame = false }) {
  const path = u.avatar || '';
  const idx = Object.keys(choices)
    .slice(0, -1)
    .findIndex((id) => presetPath(id) === path);
  const image = useMemo(() => (idx >= 0 ? drawing(idx) : null), [idx]);
  const initials = Array.from(u.username || 'IQ')
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const photo = /^\/avatars\/(?:[\w-]+\/)?[\w-]+\.(?:webp|png|jpg|jpeg|avif)$/.test(path);
  return h(
    'span',
    { className: 'iq-avatar ' + className + (frame ? ' framed' : ''), 'aria-hidden': true },
    image || h('b', null, initials),
    photo &&
      h('img', {
        key: path,
        src: path,
        alt: '',
        decoding: 'async',
        onLoad: (e) => e.target.classList.add('ready'),
        onError: (e) => {
          e.target.hidden = true;
        },
      })
  );
}
