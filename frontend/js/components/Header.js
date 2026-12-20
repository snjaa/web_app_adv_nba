import { h } from '../core/runtime.js';
const primary = [
  ['dashboard', 'Home'],
  ['replays', 'Replay'],
  ['players', 'Players'],
  ['teams', 'Teams'],
  ['draft', 'Draft'],
];
const extra = [
  ['live', 'Live games'],
  ['standings', 'Standings'],
  ['duel', '1 × 1 comparison'],
  ['compare', '5 × 5 lineups'],
  ['predict', 'Predictions'],
  ['membership', 'Free + Pro'],
];
export function Header() {
  const nav = ([id, label]) => h('button', { key: id, 'data-nav': id }, label);
  return h(
    'div',
    { className: 'masthead-top' },
    h(
      'a',
      { className: 'brand', href: '#dashboard' },
      h('span', { className: 'brand-symbol' }, '◉'),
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
      { className: 'main-nav', 'aria-label': 'Main navigation' },
      ...primary.map(nav),
      h(
        'details',
        { className: 'nav-more' },
        h('summary', null, 'Explore'),
        h(
          'div',
          null,
          ...extra.map(nav),
          h('button', { type: 'button', className: 'guide-open' }, 'Glossary')
        )
      )
    ),
    h(
      'div',
      { className: 'member-nav' },
      h('button', { 'data-nav': 'membership', className: 'club-link' }, 'Free + Pro'),
      h('button', { 'data-nav': 'login', className: 'login-link' }, 'Log in'),
      h('button', { 'data-nav': 'signup', className: 'join-link' }, 'Sign up')
    ),
    h(
      'button',
      { className: 'menu-toggle', 'aria-label': 'Open menu', 'aria-expanded': false },
      '☰'
    )
  );
}
