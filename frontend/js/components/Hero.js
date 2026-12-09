import { h } from '../core/runtime.js';
export function Hero({ onNavigate }) {
  return h(
    'section',
    { className: 'editorial-hero' },
    h(
      'div',
      { className: 'cover-copy' },
      h('span', { className: 'cover-kicker' }, 'THE GAME. THE NUMBERS. YOUR TAKE.'),
      h('h1', null, 'DON’T JUST', h('br'), 'WATCH.', h('br'), h('em', null, 'FEEL IT.')),
      h(
        'p',
        null,
        'Great games are more than numbers.',
        h('br'),
        'See every moment. Make your own call.'
      ),
      h(
        'div',
        { className: 'cover-actions' },
        h(
          'button',
          { className: 'cover-button', onClick: () => onNavigate('replays') },
          'Watch replay'
        ),
        h('button', { className: 'cover-text', onClick: () => onNavigate('live') }, 'Live games')
      ),
      h('span', { className: 'cover-foot' }, 'NBA • 30 TEAMS • EVERY NUMBER TELLS A STORY')
    ),
    h(
      'div',
      { className: 'cover-portrait' },
      h('span', { className: 'cover-word', 'aria-hidden': true }, 'HOOPS'),
      h('div', { className: 'cover-circle', 'aria-hidden': true }),
      h('img', {
        src: 'assets/anthony-edwards.png',
        width: 1040,
        height: 760,
        alt: 'Anthony Edwards, Minnesota Timberwolves',
        fetchpriority: 'high',
      }),
      h(
        'div',
        { className: 'portrait-caption' },
        h('span', null, 'THE FACES OF THE GAME'),
        h('b', null, 'ANTHONY', h('br'), 'EDWARDS'),
        h('button', { onClick: () => onNavigate('players') }, 'Explore players')
      ),
      h('span', { className: 'portrait-stamp' }, 'ALL', h('br'), 'GAME.')
    )
  );
}
