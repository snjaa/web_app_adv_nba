import { h } from '../core/runtime.js';
export function PlayerCard({ player, name, face, clubs = [], teamNames, format, onOpen }) {
  return h(
    'button',
    { className: 'api-player', type: 'button', onClick: () => onOpen(player.id) },
    face,
    h('h3', null, name),
    h(
      'p',
      null,
      `${teamNames} · ${player.primary_position || player.position || '—'} · #${player.jersey_number || '—'}`
    ),
    h('div', { className: 'api-mini' }, ...clubs),
    h(
      'div',
      { className: 'api-mini' },
      ...Object.entries({ points: 'Points', rebounds: 'Rebounds', assists: 'Assists' }).map(
        ([key, label]) => h('span', { key }, `${format(player.average?.[key])} ${label}`)
      )
    )
  );
}
