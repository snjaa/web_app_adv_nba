import { h } from '../core/runtime.js';
import { icon } from './NavigationIcon.js';
import { teams, appearanceOf, chooseTheme, chooseAppearance } from '../core/theme.js';

const modes = { light: 'Light', dark: 'Dark', system: 'System', team: 'Team' };
const colors = (t) => ({ '--kit-a': t.primary, '--kit-b': t.secondary });
function logo(t) {
  return h('img', {
    src: t.logo,
    width: 26,
    height: 26,
    alt: '',
    loading: 'lazy',
    onError: (e) => (e.currentTarget.hidden = true),
  });
}
export function ThemePopover() {
  return h(
    'section',
    {
      id: 'iq-customize-panel',
      className: 'iq-popup',
      role: 'dialog',
      'aria-labelledby': 'iq-appearance-title',
      hidden: true,
    },
    h(
      'div',
      { className: 'iq-pop-head' },
      h('strong', { id: 'iq-appearance-title' }, 'Customize appearance'),
      h('button', { 'aria-label': 'Close appearance', className: 'iq-dismiss' }, icon('close'))
    ),
    h(
      'div',
      { className: 'iq-scroll' },
      h('div', { className: 'iq-preview' }),
      h('div', { className: 'iq-label' }, 'Appearance'),
      h(
        'div',
        { className: 'iq-modes', role: 'group', 'aria-label': 'Appearance' },
        Object.entries(modes).map(([id, label]) =>
          h(
            'button',
            { 'data-mode': id },
            h('span', null, icon(id === 'team' ? 'teams' : id)),
            label,
            icon('check')
          )
        )
      ),
      h('div', { className: 'iq-label' }, 'Team theme'),
      h('input', {
        type: 'search',
        placeholder: 'Search NBA teams',
        'aria-label': 'Search NBA teams',
      }),
      h(
        'div',
        { className: 'iq-clubs', role: 'group', 'aria-label': 'Team theme' },
        Array.from(teams.values(), (t) =>
          h(
            'button',
            { 'data-kit': t.alias, style: colors(t), title: t.name, 'aria-label': t.name },
            logo(t),
            t.alias,
            icon('check')
          )
        )
      ),
      h('p', { className: 'iq-empty', hidden: true, role: 'status' }, 'No matching teams.')
    ),
    h('button', { className: 'iq-favorites' }, icon('players'), 'Manage favorites')
  );
}

export function setupThemes(panel, close, signal) {
  const store = window.CourtPersonal,
    preview = panel.querySelector('.iq-preview'),
    search = panel.querySelector('input');
  const kits = panel.querySelectorAll('[data-kit]');
  function filter() {
    let found = false;
    for (const b of kits) {
      b.hidden = !(b.title + ' ' + b.dataset.kit)
        .toLowerCase()
        .includes(search.value.toLowerCase().trim());
      if (!b.hidden) found = true;
    }
    panel.querySelector('.iq-empty').hidden = found;
  }
  search.oninput = filter;
  function sync() {
    const p = store.favorites(),
      team = teams.get(p.themeTeam),
      on = p.theme === 'team';
    const mode = modes[appearanceOf(p)];
    for (const b of panel.querySelectorAll('[data-mode]'))
      b.setAttribute('aria-pressed', b.dataset.mode === p.theme);
    for (const b of kits) b.setAttribute('aria-pressed', on && b.dataset.kit === team.alias);
    for (const [key, value] of Object.entries(colors(team))) panel.style.setProperty(key, value);
    const name = document.createElement('strong'),
      caption = document.createElement('small'),
      badge = document.createElement('span');
    name.textContent = on ? team.name : 'Courtside IQ';
    caption.textContent = on ? 'Team colors · ' + mode : mode + ' mode';
    if (on) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = team.logo;
      img.onerror = () => (img.hidden = true);
      badge.append(img);
    } else badge.append(icon(p.theme));
    preview.replaceChildren(badge, name, caption);
    preview.classList.toggle('with-kit', on);
  }
  window.addEventListener(
    'court-preferences',
    () => {
      if (!panel.hidden && !panel.inert) sync();
    },
    { signal }
  );
  panel.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.matches('.iq-favorites')) {
      close();
      store.open();
      return;
    }
    if (b.matches('.iq-dismiss')) {
      close();
      return;
    }
    const { kit, mode } = b.dataset;
    if (!kit && !mode) return;
    const p = store.favorites();
    const next =
      kit || mode === 'team'
        ? chooseTheme(p, kit || p.themeTeam)
        : chooseAppearance(chooseTheme(p, null), mode);
    for (const el of panel.querySelectorAll('[data-mode],[data-kit]'))
      el.setAttribute(
        'aria-pressed',
        el.dataset.mode === next.theme ||
          (next.theme === 'team' && el.dataset.kit === next.themeTeam)
      );
    const closing = close(true, true);
    store.setAppearance(next, closing);
  };
  return () => {
    search.value = '';
    filter();
    sync();
    panel.querySelector('.iq-scroll').scrollTop = 0;
  };
}
