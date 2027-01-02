import { h, useState, useRef, useMemo, useEffect } from '../../js/core/runtime.js';
import { useRoute } from '../../js/core/router.js';
import { useStore } from '../../js/core/store.js';
import { orderedFollows, directory, matches } from '../home/following-model.js';
import {
  manager,
  tabs,
  glyph,
  button,
  div,
  identity,
  flag,
  follow,
  empty,
  fmt,
} from '../home/following-ui.js';

function Row({ x, kind, list, adding, drag }) {
  const player = kind === 'players',
    a = x.stats;
  const group = list.filter((y) => !!y.pinned === !!x.pinned),
    i = group.indexOf(x);
  const move = (by) =>
    button(
      glyph(by < 0 ? 'up' : 'down'),
      (e) => {
        const target = e.currentTarget;
        CourtPersonal.move(kind, x.id, group[i + by].id);
        queueMicrotask(() => {
          (target.disabled ? target.parentElement.querySelector('button:enabled') : target)?.focus({
            preventScroll: true,
          });
        });
      },
      'fy-icon',
      { 'aria-label': 'Move ' + x.name + (by < 0 ? ' up' : ' down'), disabled: !group[i + by] }
    );
  return h(
    'div',
    {
      className: 'fy-row',
      'data-id': x.id,
      'data-pinned': !!x.pinned,
      draggable: String(!adding),
      onDragStart: (e) => {
        drag.current = x;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', x.id);
      },
      onDragOver: (e) => {
        if (drag.current && !!drag.current.pinned === !!x.pinned) {
          e.preventDefault();
          e.currentTarget.classList.add('fy-over');
        }
      },
      onDragLeave: (e) => e.currentTarget.classList.remove('fy-over'),
      onDragEnd: () => {
        drag.current = null;
      },
      onDrop: (e) => {
        e.preventDefault();
        e.currentTarget.classList.remove('fy-over');
        if (drag.current) CourtPersonal.move(kind, drag.current.id, x.id);
        drag.current = null;
      },
    },
    !adding && glyph('grip'),
    identity(x, player),
    h(
      'small',
      { className: 'fy-brief' },
      player
        ? [
            ['pts', 'PTS'],
            ['reb', 'REB'],
            ['ast', 'AST'],
          ]
            .filter(([k]) => Number.isFinite(a[k]))
            .map(([k, l]) => fmt(a[k]) + ' ' + l)
            .join(' · ')
        : [a.formats.streak, Number.isFinite(a.points) ? fmt(a.points) + ' PPG' : null]
            .filter(Boolean)
            .join(' · ')
    ),
    div(
      'fy-actions',
      !adding && [flag(x, kind, 'pinned'), flag(x, kind, 'priority')],
      follow(x, kind, !adding || list.some((v) => v.id === x.id)),
      !adding && div('fy-arrows', move(-1), move(1))
    )
  );
}

export function Following({ prefs }) {
  const active = useRoute() === 'account',
    intent = useStore(manager),
    host = useRef(),
    input = useRef(),
    drag = useRef();
  const [kind, setKind] = useState('players'),
    [adding, add] = useState(false),
    [query, search] = useState(''),
    [tick, refresh] = useState(0);
  const [limit, show] = useState(30);
  useEffect(() => {
    if (!active) return;
    const update = () => refresh((i) => i + 1);
    window.addEventListener('court-data', update);
    window.CourtData?.followingDirectory();
    return () => window.removeEventListener('court-data', update);
  }, [active]);
  function switchList(k, mode = false) {
    setKind(k);
    add(mode);
    search('');
    show(30);
    if (mode) requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  }
  useEffect(() => {
    if (!active || !intent) return;
    switchList(intent.kind, intent.add);
    const frame = requestAnimationFrame(() => {
      host.current?.scrollIntoView({ block: 'start' });
      if (intent.add) input.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [active, intent]);
  const data = useMemo(() => (active ? window.CourtData?.snapshot() : null), [active, tick]);
  const index = useMemo(() => data && directory(data), [data]);
  const choices = useMemo(
    () =>
      index && adding
        ? [...(kind === 'players' ? index.persons : index.clubs).values()]
            .map((x) => index.resolve(x, kind))
            .sort((a, b) => a.name.localeCompare(b.name))
        : null,
    [index, adding, kind]
  );
  if (!index) return h('div', { hidden: true });
  const player = kind === 'players',
    label = player ? 'player' : 'team',
    category = player ? 'Players' : 'Teams';
  const list = orderedFollows(prefs[kind]).map((x) => index.resolve(x, kind));
  const all = choices || list;
  const filtered = all.filter((x) => matches(x, query));
  const busy = !data.ready || data.directoryPending;
  return h(
    'section',
    { className: 'fy fy-manager', ref: host, id: 'manage-following' },
    div(
      'fy-between',
      h('h2', null, 'Manage following'),
      h('small', null, list.length + ' / 30 ' + kind)
    ),
    tabs(
      [
        ['Players · ' + prefs.players.length, 'players'],
        ['Teams · ' + prefs.teams.length, 'teams'],
      ],
      +!player,
      (i) => switchList(i ? 'teams' : 'players', adding),
      'Following category'
    ),
    div(
      'fy-tools',
      h(
        'label',
        null,
        glyph('search'),
        h('input', {
          type: 'search',
          ref: input,
          value: query,
          'aria-label': adding ? 'Search ' + kind : 'Search your follows',
          placeholder: adding ? 'Find a ' + label + '…' : 'Search your follows…',
          onInput: (e) => {
            search(e.target.value);
            show(30);
          },
        })
      ),
      button(
        [glyph(adding ? 'check' : 'plus'), adding ? 'Done' : 'Add ' + label],
        () => switchList(kind, !adding),
        'fy-cta'
      )
    ),
    list.length >= 30 &&
      h(
        'p',
        { role: 'status' },
        'Following limit reached. Unfollow a ' + label + ' to make space.'
      ),
    !adding &&
      list.length > 0 &&
      h(
        'p',
        null,
        'Drag or use the arrows to reorder within each group. Pins appear first on Home. The bell prioritizes games in your watchlist.'
      ),
    adding &&
      h(
        'p',
        { role: 'status' },
        category + ' directory · ' + filtered.length + ' matches' + (busy ? ' · Loading…' : '')
      ),
    filtered.length
      ? div(
          'fy-panel fy-list',
          filtered
            .slice(0, limit)
            .map((x) => h(Row, { key: kind + x.id, x, list, kind, adding, drag }))
        )
      : adding && busy
        ? div('fy-skeleton', 'Loading directory…')
        : query
          ? empty('No matches', 'Try a different spelling or team abbreviation.')
          : empty(
              adding ? 'Directory unavailable' : 'No ' + kind + ' yet',
              adding
                ? 'Check back when season data is available.'
                : 'Add a ' + label + ' to personalize Home.'
            ),
    filtered.length > limit && button('Show more', () => show(limit + 30)),
    (data.hierarchyFailed || data.failed > 0) &&
      div(
        'fy-between',
        'Some season data is unavailable.',
        button('Retry', () => CourtData.retryFollowing())
      )
  );
}
