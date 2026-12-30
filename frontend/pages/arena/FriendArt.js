import { Avatar as Portrait } from '../../js/components/Avatar.js';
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

export function Avatar({ u }) {
  return h(
    'span',
    { className: 'fr-avatar' },
    h(Portrait, { u }),
    u.activity &&
      u.activity !== 'Offline' &&
      h('i', { title: u.activity, 'aria-label': u.activity, role: 'img' })
  );
}
