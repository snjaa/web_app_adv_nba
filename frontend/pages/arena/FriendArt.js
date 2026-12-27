import { h, useMemo, useEffect } from '../../js/core/runtime.js';
import { icon } from '../../js/components/NavigationIcon.js';
import { teams, rgb, contrast, readable, generateTheme } from '../../js/core/theme.js';

export const glyph = (name) => h(Icon, { name });
function Icon({ name }) {
  return useMemo(() => icon(name), [name]);
}

// Keep semantic actions distinct from warm red kits. A bright alternate color
// can also lift a dark-on-dark team mark, for example purple and gold.
export function friendColors(team, dark) {
  if (!team) return {};
  const [r, g, b] = rgb(team.primary);
  const tokens = generateTheme(team, dark);
  const vars = { '--fr-seam': readable(team.secondary, tokens.button, 4.5) };
  if (r > g + 45 && r > b + 35) vars['--fr-accept'] = '#087443';
  if (
    dark &&
    contrast(team.primary, tokens.surface) < 2 &&
    contrast(team.secondary, tokens.surface) > 5 &&
    Math.max(...rgb(team.secondary)) - Math.min(...rgb(team.secondary)) > 70
  )
    vars['--fr-accent'] = readable(team.secondary, tokens['surface-hover'], 5);
  return vars;
}
export function usePalette(card) {
  useEffect(() => {
    const el = card.current,
      root = document.documentElement;
    function update() {
      const vars = friendColors(teams.get(root.dataset.club), root.dataset.theme === 'dark');
      for (const k of ['--fr-accept', '--fr-accent', '--fr-seam'])
        el.style.setProperty(k, vars[k] || '');
    }
    update();
    const change = new MutationObserver(update);
    change.observe(root, { attributes: true, attributeFilter: ['data-club', 'data-theme'] });
    return () => change.disconnect();
  }, []);
}

function svg(viewBox, content) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', viewBox);
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = content;
  return el;
}

export function HeaderArt() {
  return useMemo(
    () =>
      svg(
        '0 0 300 138',
        `
    <g fill="none" transform="rotate(-19 241 23)">
      <circle cx="241" cy="23" r="94" fill="var(--fr-tint)"/>
      <path stroke="var(--fr-edge)" stroke-width="2.5" d="M149 23H334M241-70V116M175-44Q270 19 175 90M307-44Q210 19 307 90"/>
      <circle cx="241" cy="23" r="93" stroke="var(--fr-edge)" stroke-width="2" fill="none"/>
    </g>
    <g stroke="currentColor" stroke-linecap="round" fill="none">
      <path d="M4 88Q70 5 148 42" stroke-width="2.6" stroke-dasharray="4 9" opacity=".48"/>
      <path d="M120 63Q137 69 152 64M104 51L139 54" stroke-width="3"/>
    </g>
    <g transform="translate(178 60) rotate(-28)">
      <circle r="32" fill="var(--action)"/>
      <path d="M-30 0H30M0-31V31M-22-22Q10 0-22 22M22-22Q-10 0 22 22" stroke="var(--fr-seam)" stroke-width="2.6" fill="none"/>
      <circle r="31" stroke="var(--action)" fill="none" stroke-width="2"/>
    </g>`
      ),
    []
  );
}

function jersey(id) {
  const art = svg(
    '0 0 60 60',
    `
    <circle r="30" cx="30" cy="30" fill="var(--fr-jersey-bg)"/>
    <g transform="rotate(-7 30 30)">
      <path d="M24 10q6 3 12 0v13H24" fill="#152b32"/>
      <path d="M24 10Q30 23 36 10L43 13Q41 23 47 25L45 48Q30 52 15 48L13 25Q19 23 17 13Z" fill="var(--fr-shirt)"/>
      <path d="M22 11Q30 27 38 11M19 13Q20 24 13 27M41 13Q40 24 47 27M15 45Q30 49 45 45" fill="none" stroke="var(--fr-trim)" stroke-width="1.6"/>
      <path d="M14 27l4 2 1 19-4-1ZM46 27l-4 2-1 19 4-1Z" fill="#0d2138" opacity=".17"/>
      <text x="30" y="41" text-anchor="middle" font-size="22" font-weight="900" fill="var(--fr-trim)"></text>
    </g>`
  );
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.codePointAt(0)) % 997;
  art.querySelector('text').textContent = hash % 100;
  art.dataset.jersey = hash % 4;
  return art;
}
export function Avatar({ u }) {
  const fallback = useMemo(() => jersey(u.id), [u.id]);
  const photo = /^\/avatars\/[\w-]+\.(?:webp|png|jpe?g|avif)$/i.test(u.avatar);
  const online = u.activity && u.activity !== 'Offline';
  return h(
    'span',
    { className: 'fr-avatar' },
    fallback,
    photo &&
      h('img', {
        key: u.avatar,
        alt: '',
        src: u.avatar,
        loading: 'lazy',
        onError: (e) => (e.target.hidden = true),
      }),
    online && h('i', { title: u.activity, 'aria-label': u.activity, role: 'img' })
  );
}
