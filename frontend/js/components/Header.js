import { h } from '../core/runtime.js';
import { icon } from './NavigationIcon.js';
import { ThemePopover } from './ThemePopover.js';
import { primary } from '../core/transition-manager.js';

const extra = [
  ['live', 'Live games'],
  ['standings', 'Standings'],
  ['duel', '1 × 1 comparison'],
  ['compare', '5 × 5 lineups'],
  ['predict', 'Predictions'],
  ['membership', 'Free + Pro'],
];
function nav([id, label], className) {
  return h(
    'button',
    { type: 'button', 'data-nav': id, className },
    icon(id),
    className ? h('span', null, label) : label
  );
}
function trigger(id, label, ...children) {
  return h(
    'button',
    {
      type: 'button',
      id,
      'aria-label': label,
      title: label,
      'aria-expanded': false,
      'aria-controls': id + '-panel',
    },
    ...children
  );
}
export function Header() {
  return h(
    'div',
    { className: 'iq-header' },
    h(
      'a',
      { className: 'brand', href: '#dashboard', 'aria-label': 'Courtside IQ home' },
      h('span', { className: 'brand-symbol', 'aria-hidden': true }, '◉'),
      h(
        'span',
        null,
        'COURTSIDE',
        h('span', { className: 'brand-iq' }, 'IQ'),
        h('small', null, 'FOR THE LOVE OF THE GAME')
      )
    ),
    h(
      'nav',
      { className: 'iq-tabs', 'aria-label': 'Main navigation' },
      h('i', { className: 'iq-indicator', 'aria-hidden': true }),
      ...primary.map((item) => nav(item)),
      trigger('iq-explore', 'Explore', icon('explore'), 'Explore', icon('down'))
    ),
    h(
      'div',
      { className: 'iq-actions' },
      nav(['membership', 'Free + Pro'], 'club-link'),
      trigger('iq-customize', 'Customize appearance', icon('customize')),
      nav(['login', 'Log in'], 'login-link'),
      nav(['signup', 'Sign up'], 'join-link'),
      h('button', {
        id: 'iq-user',
        type: 'button',
        'aria-label': 'Account menu',
        'aria-controls': 'iq-user-panel',
        'aria-expanded': false,
        hidden: true,
      })
    ),
    h(
      'div',
      {
        id: 'iq-explore-panel',
        className: 'iq-popup',
        'aria-label': 'Explore destinations',
        role: 'group',
        hidden: true,
      },
      ...extra.map((item) => nav(item)),
      h('button', { className: 'guide-open' }, icon('glossary'), 'Glossary')
    ),
    h('div', {
      id: 'iq-user-panel',
      role: 'group',
      'aria-label': 'Account',
      className: 'iq-popup',
      hidden: true,
    }),
    h(ThemePopover)
  );
}
