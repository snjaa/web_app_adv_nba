import {
  div,
  h,
  initials,
  tag,
  text,
  title,
  btn,
  badge,
  field,
  input,
  muted,
  teamLabel,
  win,
  record,
  description,
  left,
  when,
} from './ui.js';
import { useState } from '../../js/core/runtime.js';
import { defaults, settings, tier, ranks, clamp } from './model.js';
export function friend(u, c) {
  const act = (op) => () => c.send(op, { to: u.id }),
    online = u.activity !== 'Offline';
  return div(
    'a-line',
    initials(u),
    div(
      'a-grow',
      btn(u.username, () => c.profile(u.id), 'link'),
      muted(teamLabel(u) + ' · ' + u.rating + ' · ' + win(u)),
      text('small', '● ' + u.activity, online ? 'active' : '')
    ),
    u.relation === 'friend'
      ? [
          u.watch && btn('Watch', () => c.watch(u.watch)),
          btn('Challenge', () => c.challenge(u.id), 'solid', !online || !!c.home.room),
        ]
      : u.relation === 'incoming'
        ? [btn('Accept', act('accept'), 'solid'), btn('Decline', act('decline'))]
        : u.relation === 'outgoing'
          ? btn('Cancel', act('cancel'))
          : u.relation === 'blocked'
            ? btn('Unblock', act('unblock'))
            : u.id !== c.home.me.id && btn('Add friend', act('add'))
  );
}
export function Friends({ c }) {
  const [tab, set] = useState('All Friends'),
    [query, change] = useState('');
  const rows =
    tab === 'Add Friend'
      ? c.search
      : c.home.people.filter((u) =>
          tab === 'Requests'
            ? u.relation !== 'friend'
            : u.relation === 'friend' && (tab !== 'Online' || u.activity !== 'Offline')
        );
  return div(
    'a-section',
    title('Friends'),
    div(
      'a-tabs a-options',
      ['All Friends', 'Online', 'Requests', 'Add Friend'].map((x) =>
        btn(x, () => set(x), tab === x ? 'chosen' : '')
      )
    ),
    tab === 'Add Friend' &&
      h(
        'form',
        {
          className: 'a-line',
          onSubmit: (e) => {
            e.preventDefault();
            c.send('search', { query });
          },
        },
        input('Search by username', query, change, 'search', 60),
        h('button', { className: 'solid' }, 'Search')
      ),
    rows.length
      ? rows.map((u) => friend(u, c))
      : muted(tab === 'Add Friend' ? 'Enter a username to find a coach.' : 'Nothing here yet.'),
    challenges(c)
  );
}
export function challenges(c) {
  const rows = c.home.challenges.filter((m) => m.expires > c.now);
  return div(
    'a-stack',
    title('Challenges'),
    !rows.length && muted('No open invitations.'),
    rows.map((m) =>
      div(
        'a-line',
        initials(m.user),
        div(
          'a-grow',
          h('strong', null, m.user.username + ' · ' + m.user.rating),
          muted(description(m.settings)),
          tag(left(m.expires, c.now) + 's')
        ),
        m.incoming && btn('Accept', () => c.send('join', { id: m.id }), 'solid'),
        btn(m.incoming ? 'Decline' : 'Cancel', () => c.send('reject', { id: m.id }))
      )
    )
  );
}
export function Play({ c }) {
  const [s, set] = useState({ ...defaults, format: c.format || defaults.format });
  const [to, choose] = useState(c.to || '');
  const available = c.home.people.filter(
    (u) => u.relation === 'friend' && u.activity !== 'Offline'
  );
  const fields = [
    'Selection',
    'Quarter minutes',
    'Game speed',
    'Game salary cap · $M',
    'Pick seconds',
    'Bench size',
    'Spectators',
    'Overtime minutes',
  ];
  return div(
    'a-section',
    title('Play'),
    div(
      'a-tabs a-options',
      btn('Friendly', () => choose(''), to !== 'ranked' ? 'chosen' : ''),
      btn(
        'Ranked',
        () => {
          choose('ranked');
          set({ ...defaults, format: s.format });
        },
        to === 'ranked' ? 'chosen' : ''
      )
    ),
    to !== 'ranked' &&
      field('Online opponent', to, choose, [
        ['', 'Select a friend'],
        ...available.map((u) => [u.id, u.username]),
      ]),
    div(
      'a-fields',
      Object.entries(settings).map(([key, options], i) => {
        if (
          (to === 'ranked' && key !== 'format') ||
          (key === 'cap' && s.format !== 'Salary Cap') ||
          (key === 'timer' && !['Live Draft', 'Salary Cap'].includes(s.format))
        )
          return null;
        return field(fields[i], s[key], (x) => set({ ...s, [key]: x }), options);
      })
    ),
    muted(
      description({ ...s, ranked: to === 'ranked' }) +
        ' · About ' +
        Math.round(((s.minutes * 4) / s.speed) * 10) / 10 +
        ' minutes of play'
    ),
    s.format === 'My Team' &&
      muted('Both coaches need an active preset with exactly ' + (5 + s.bench) + ' players.'),
    c.home.room
      ? btn('Return to room', () => c.watch(c.home.room), 'solid')
      : c.home.queue
        ? btn('Leave ranked queue · ' + c.home.queue, () => c.send('unqueue'))
        : btn(
            to === 'ranked' ? 'Find ranked match' : 'Send challenge',
            () => c.send(to === 'ranked' ? 'queue' : 'challenge', { to, settings: s }),
            'solid',
            !to
          ),
    !available.length && to !== 'ranked' && btn('Find friends', () => c.go('Friends')),
    challenges(c)
  );
}
export function historyList(rows, c) {
  return rows.length
    ? rows.map((m) =>
        div(
          'a-line',
          div(
            'a-grow',
            h('strong', null, m.names.join('  vs  ')),
            muted(when(m.finished) + ' · ' + m.format + (m.ranked ? ' · Ranked' : ''))
          ),
          tag(m.score.join(' – ')),
          m.replay && btn('Replay', () => c.replay(m.id))
        )
      )
    : muted('No completed games yet.');
}
export function Profile({ c }) {
  const p = c.detail;
  if (!p) return muted('Loading coach…');
  const { user: u } = p;
  return div(
    'a-section',
    title('Coach profile'),
    friend(u, c),
    div('a-line', badge(u.rating), tag('#' + p.place), record(u), muted('Win rate ' + win(u))),
    h('progress', {
      max: 150,
      value: tier(u.rating) === 7 ? 150 : clamp(u.rating - 900 - 150 * tier(u.rating), 0, 150),
    }),
    muted(
      ranks[tier(u.rating) + 1]
        ? 'Next · ' + ranks[tier(u.rating) + 1] + ' at ' + (1050 + tier(u.rating) * 150)
        : 'Top tier'
    ),
    div(
      'a-metrics',
      Object.entries({
        Games: u.wins + u.losses,
        Streak: u.streak,
        'Best streak': u.best,
        'Scored / game': p.ppg,
        'Allowed / game': p.allowed,
        Offense: p.offense,
        Defense: p.defense,
        'Head to head': p.h2h,
        Season: p.season,
      }).map(([key, val]) => div('', muted(key), h('strong', null, val ?? '—')))
    ),
    title('Achievements'),
    p.awards.length ? p.awards.map(tag) : muted('No achievements yet.'),
    title('Rating history'),
    muted(p.ratings.join(' → ') || 'No ranked games.'),
    title('Mutual friends'),
    muted(p.mutual.join(', ') || 'None'),
    title('Recent matches'),
    historyList(p.recent, c),
    div(
      'a-line',
      btn('View match history', () => c.history(u.id)),
      u.id !== c.home.me.id && [
        u.relation === 'friend' && btn('Remove friend', () => c.send('remove', { to: u.id })),
        btn('Block', () => c.send('block', { to: u.id }), 'danger'),
      ]
    )
  );
}
export function Listing({ c }) {
  const board = c.tab === 'Leaderboard',
    page = c.list.page || 0,
    load = (page) => (board ? c.board(c.scope, page) : c.history(c.owner, page));
  return div(
    'a-section',
    title(c.tab),
    board &&
      div(
        'a-tabs a-options',
        ['Global', 'Friends', 'Weekly', 'Season'].map((x) =>
          btn(x, () => c.board(x), x === c.scope ? 'chosen' : '')
        )
      ),
    board &&
      muted(
        'Your global position · #' + c.home.place + ' · Period boards sort by net rating change.'
      ),
    board
      ? c.list.rows.map((u, i) =>
          div(
            'a-line ' + (u.id === c.home.me.id ? 'mine' : ''),
            text('strong', '#' + (page * 20 + i + 1), page === 0 && i < 3 ? 'podium' : ''),
            initials(u),
            div(
              'a-grow',
              btn(u.username, () => c.profile(u.id), 'link'),
              muted(
                teamLabel(u) + ' · ' + record(u) + ' · ' + win(u) + ' · ' + u.streak + ' streak'
              )
            ),
            badge(u.rating),
            u.delta != null && tag((u.delta > 0 ? '+' : '') + u.delta)
          )
        )
      : historyList(c.list.rows, c),
    div(
      'a-line',
      btn('Previous', () => load(page - 1), '', !page),
      muted('Page ' + (page + 1)),
      btn('Next', () => load(page + 1), '', !c.list.more)
    )
  );
}
