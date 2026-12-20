import { h, useEffect, useMemo, useRef, useState } from '../core/runtime.js';

const normalize = (text) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');

function PlayerResult({ player, active, optionId, onChoose }) {
  const photo = useMemo(player.avatar, [player.id]);
  return h(
    'li',
    {
      id: optionId,
      role: 'option',
      'aria-selected': active,
      onMouseDown: (e) => e.preventDefault(),
      onClick: () => onChoose(player.id),
    },
    photo,
    h('div', null, h('strong', null, player.name), h('small', null, player.detail))
  );
}

export function PlayerSearch({ side, other, options, index, onSelect, triggerLabel }) {
  const dialog = useRef();
  const input = useRef();
  const list = useRef();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(20);
  const [cursor, setCursor] = useState(0);
  const id = 'duel-search-' + index;
  const terms = normalize(query);
  const results = useMemo(
    () =>
      open
        ? options.filter((player) => player.id !== other && normalize(player.name).includes(terms))
        : [],
    [open, options, other, terms]
  );
  const active = Math.min(cursor, results.length - 1);
  useEffect(() => {
    if (!open) return;
    dialog.current.showModal();
    input.current.focus();
  }, [open]);
  useEffect(() => {
    if (open && active >= 0) list.current.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [open, active, terms]);
  function choose(playerId) {
    dialog.current.close();
    if (playerId !== side.id) onSelect(index, playerId);
  }
  function keydown(e) {
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      dialog.current.close();
      return;
    }
    if (!results.length) return;
    if (e.key === 'Enter') choose(results[active].id);
    else if (e.key === 'ArrowDown') setCursor((active + 1) % results.length);
    else if (e.key === 'ArrowUp') setCursor((active + results.length - 1) % results.length);
    else return;
    e.preventDefault();
  }
  return h(
    'div',
    { className: 'duel-picker' },
    h(
      'button',
      {
        type: 'button',
        className: triggerLabel ? 'menu duel-trigger' : 'duel-trigger',
        'aria-haspopup': 'dialog',
        'aria-label': 'Search players to replace ' + side.name,
        onClick: () => {
          setQuery('');
          setLimit(20);
          setCursor(0);
          setOpen(true);
        },
      },
      h('span', null, triggerLabel || side.name),
      h('i', { className: triggerLabel ? 'down' : 'duel-lens', 'aria-hidden': true })
    ),
    h(
      'dialog',
      {
        ref: dialog,
        className: 'duel-dialog',
        'aria-labelledby': id + '-title',
        onClose: () => setOpen(false),
        onClick: (e) => {
          if (e.target === dialog.current) dialog.current.close();
        },
      },
      h(
        'div',
        { className: 'duel-content' },
        h(
          'div',
          { className: 'duel-heading' },
          h('h3', { id: id + '-title' }, 'Choose a player'),
          h(
            'button',
            { type: 'button', 'aria-label': 'Close search', onClick: () => dialog.current.close() },
            '×'
          )
        ),
        h(
          'label',
          { className: 'duel-field' },
          h('i', { className: 'duel-lens', 'aria-hidden': true }),
          h('input', {
            ref: input,
            type: 'search',
            role: 'combobox',
            value: query,
            placeholder: 'Search by player name',
            'aria-label': 'Search by player name',
            'aria-autocomplete': 'list',
            'aria-expanded': open,
            'aria-controls': id,
            'aria-activedescendant': active >= 0 ? id + '-' + active : null,
            autoComplete: 'off',
            onKeyDown: keydown,
            onInput: (e) => {
              setQuery(e.target.value);
              setLimit(20);
              setCursor(0);
            },
          })
        ),
        h(
          'ul',
          {
            ref: list,
            id,
            role: 'listbox',
            'aria-label': 'Players',
            onScroll: (e) => {
              const node = e.currentTarget;
              if (
                limit < results.length &&
                node.scrollTop + node.clientHeight >= node.scrollHeight - 120
              )
                setLimit(limit + 20);
            },
          },
          results
            .slice(0, Math.max(limit, active + 1))
            .map((player, i) =>
              h(PlayerResult, {
                key: player.id,
                player,
                active: i === active,
                optionId: id + '-' + i,
                onChoose: choose,
              })
            )
        ),
        open &&
          !results.length &&
          h('p', { role: 'status' }, 'No matching players. Try another name.')
      )
    )
  );
}
