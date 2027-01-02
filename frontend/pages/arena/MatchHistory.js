import { useState, useMemo, useEffect, useRef } from '../../js/core/runtime.js';
import { icon } from '../../js/components/NavigationIcon.js';
import { LoadingIndicator } from '../../js/components/LoadingIndicator.js';
import { btn, div, h, initials, muted, text, title } from './ui.js';

const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const filters = { all: 'Previous games', wins: 'Wins', losses: 'Losses' };
function SymbolIcon({ name }) {
  return useMemo(() => icon(name), [name]);
}
const glyph = (name) => h(SymbolIcon, { name });

// The replay always keeps its original seats. Only reorder the presentation.
export function historyResult(m, viewer, owner = viewer) {
  if (
    m.phase !== 'finished' ||
    !m.finished ||
    !m.ids.includes(owner) ||
    !m.ids.includes(m.winnerId) ||
    m.score?.length !== 2 ||
    !m.score.every(Number.isInteger)
  )
    return null;
  const left = m.ids.indexOf(m.ids.includes(viewer) ? viewer : owner);
  const players = [left, 1 - left].map((i) => ({
    id: m.ids[i],
    username: m.names[i],
    avatar: m.avatars?.[i],
    score: m.score[i],
    won: m.winnerId === m.ids[i],
    self: m.ids[i] === viewer,
  }));
  const winner = players.find((p) => p.won);
  const margin = Math.abs(players[0].score - players[1].score);
  const ot = m.overtime;
  return {
    ...m,
    players,
    won: owner === m.winnerId,
    summary:
      (winner.self ? 'You' : winner.username) +
      ' won by ' +
      margin +
      (margin === 1 ? ' point' : ' points'),
    final: 'FINAL' + (ot ? ' / ' + (ot === 1 ? '' : ot) + 'OT' : ''),
    date: date.format(m.finished),
    mode: m.format + (m.ranked ? ' · Ranked' : ''),
  };
}

function Replay({ c, game }) {
  const available = game.replay && !c.historyView.unavailable.has(game.id);
  const label = !available
    ? 'Replay unavailable'
    : c.loadingReplay === game.id
      ? 'Loading…'
      : 'Replay';
  return h(
    'button',
    {
      type: 'button',
      className: 'mh-replay',
      disabled: !available || !!c.loadingReplay,
      'aria-label':
        label + ' · ' + game.players.map((p) => p.username).join(' vs ') + ' · ' + game.date,
      onClick: () => c.replay(game.id),
    },
    available && glyph('play'),
    label
  );
}

function Participant({ player, featured }) {
  const { username, won, self } = player;
  return div(
    'mh-side' + (won ? ' mh-winner' : ''),
    initials(player),
    div(
      'mh-identity',
      div('mh-name', !featured && won && glyph('trophy'), h('span', { title: username }, username)),
      featured &&
        (won
          ? div('mh-ribbon', glyph('trophy'), 'WINNER')
          : text('span', self ? 'You' : 'Opponent', 'mh-role'))
    )
  );
}

function Score({ game, featured }) {
  const [a, b] = game.players;
  const line = useRef();
  useEffect(() => {
    if (!featured || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const numbers = line.current.querySelectorAll('b');
    const start = performance.now();
    let frame;
    function step(now) {
      const t = 1 - Math.pow(1 - Math.min(1, Math.max(0, now - start) / 320), 3);
      numbers.forEach((el, i) => {
        el.firstChild.nodeValue = String(Math.round(game.players[i].score * t));
      });
      if (t < 1) frame = requestAnimationFrame(step);
    }
    step(start);
    return () => cancelAnimationFrame(frame);
  }, [game.id]);
  const points = (p) => h('b', { className: p.won ? 'mh-hot' : '' }, p.score);
  return div(
    'mh-match',
    h(Participant, { player: a, featured }),
    div(
      'mh-score',
      (featured || !!game.overtime) && div('mh-final', game.final),
      h(
        'div',
        {
          className: 'mh-numbers' + (Math.max(a.score, b.score) < 100 ? ' mh-short' : ''),
          ref: line,
          'aria-hidden': true,
        },
        points(a),
        h('i'),
        points(b)
      ),
      h('span', { className: 'mh-access' }, a.score + ' to ' + b.score)
    ),
    h(Participant, { player: b, featured })
  );
}

function Featured({ c, game }) {
  return h(
    'article',
    {
      className: 'mh-hero' + (game.players[1].won ? ' mh-away' : ''),
      'aria-label': 'Latest match',
    },
    div(
      'mh-top',
      div('mh-caption', glyph('clock'), 'Latest match'),
      text('span', game.date + ' · ' + game.mode)
    ),
    h(Score, { game, featured: true }),
    div(
      'mh-bar',
      div('mh-margin', glyph('trophy'), h('strong', null, game.summary)),
      h(Replay, { c, game })
    )
  );
}

function Previous({ game, c }) {
  return h(
    'article',
    { className: 'mh-game' },
    div(
      'mh-meta',
      text('b', game.won ? 'WIN' : 'LOSS', 'mh-chip' + (game.won ? '' : ' mh-loss')),
      div('mh-date', text('strong', game.date), text('span', game.mode))
    ),
    h(Score, { game }),
    h(Replay, { game, c })
  );
}

function Empty({ c }) {
  return div(
    'mh-empty',
    div('mh-ball', glyph('arena')),
    h('h3', null, 'No matches yet'),
    c.historyView.to === c.home.me.id &&
      muted('Challenge a friend and start building your match history.'),
    btn('Play a match', () => c.go('Play'), 'solid')
  );
}

function Pagination({ data, change }) {
  const button = (label, delta, disabled) =>
    h(
      'button',
      {
        type: 'button',
        disabled,
        'aria-label': label,
        onClick: (e) => {
          const tools = e.currentTarget.closest('.mh-history').querySelector('.mh-tools');
          change({ page: data.page + delta });
          tools.scrollIntoView({ block: 'start' });
        },
      },
      glyph('next')
    );
  return div(
    'mh-pages',
    button('Previous page', -1, !data.page),
    text('span', 'Page ' + (data.page + 1) + ' of ' + data.pages),
    button('Next page', 1, data.page + 1 >= data.pages)
  );
}

function Games({ c, data, busy, change }) {
  const { filter, query, to } = c.historyView;
  return div(
    'mh-previous',
    div(
      'mh-tools',
      div(
        'mh-tabs',
        Object.entries(filters).map(([key, label]) =>
          btn(
            [label, h('span', null, data.counts[key])],
            () => {
              if (filter !== key) change({ filter: key });
            },
            filter === key ? 'chosen' : ''
          )
        )
      ),
      h(
        'label',
        { className: 'mh-search' },
        glyph('search'),
        h('input', {
          type: 'search',
          maxLength: 80,
          'aria-label': 'Search opponent',
          placeholder: 'Search opponent',
          value: query,
          onInput: (e) => change({ query: e.target.value }),
        })
      )
    ),
    h(
      'div',
      { className: 'mh-list', 'aria-busy': busy },
      !busy &&
        !data.rows.length &&
        div(
          'mh-empty',
          h('p', { role: 'status' }, 'No matching games found.'),
          btn('Clear filters', () => change({ query: '', filter: 'all' }), 'link')
        ),
      data.rows.map((m) => {
        const game = historyResult(m, c.home.me.id, to);
        return game && h(Previous, { key: m.id, c, game });
      }),
      data.pages > 1 && h(Pagination, { data, change })
    )
  );
}

export function MatchHistory({ c }) {
  const view = c.historyView;
  const { to, filter, query, page } = view,
    viewer = c.home.me.id;
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(true);
  const [version, retry] = useState(0);
  const lastQuery = useRef(query);
  function change(values) {
    Object.assign(view, { page: 0 }, values);
    c.redraw();
  }
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError('');
    const delay = lastQuery.current !== query && query ? 200 : 0;
    lastQuery.current = query;
    const timer = setTimeout(async () => {
      try {
        const result = await c.request('history', { to, page, filter, query }, controller.signal);
        if (!controller.signal.aborted) setData(result);
      } catch (e) {
        if (!controller.signal.aborted) setError(e.message);
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [to, filter, query, page, version, c.identityVersion, c.status, c.home.recent[0]?.id]);
  const latest = data?.latest && historyResult(data.latest, viewer, to);
  const owner = latest?.players.find((p) => p.id === to)?.username || c.detail?.user.username;
  return h(
    'section',
    { className: 'mh-history', 'aria-label': 'Match History' },
    div(
      'mh-heading',
      div('mh-caption', glyph('arena'), 'Arena'),
      title('Match History'),
      to !== viewer && muted('Results for @' + owner)
    ),
    error
      ? div(
          'mh-empty',
          h('p', { role: 'alert' }, error),
          btn('Try again', () => retry(version + 1))
        )
      : !data
        ? h(LoadingIndicator, { message: 'Loading match history…' })
        : !latest
          ? h(Empty, { c })
          : [
              h(Featured, { c, game: latest, key: latest.id }),
              data.counts.all > 0 && h(Games, { c, data, busy, change }),
            ]
  );
}
