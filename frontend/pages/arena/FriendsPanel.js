import { h, useState, useRef, useEffect } from '../../js/core/runtime.js';
import { animatedTabs } from '../../js/components/AnimatedTabs.js';
import { div, description, left, teamLabel, win } from './ui.js';
import { Avatar, HeaderArt, glyph, usePalette } from './FriendArt.js';
import { useFriendSearch, highlighted } from './FriendSearch.js';

const tabs = [
  ['All Friends', 'users'],
  ['Online', 'live'],
  ['Requests', 'inbox'],
  ['Add Friend', 'signup'],
];
const messages = {
  add: 'Friend request sent.',
  accept: 'Friend request accepted.',
  decline: 'Friend request declined.',
  cancel: 'Friend request canceled.',
  unblock: 'Coach unblocked.',
  reject: 'Invitation closed.',
  join: 'Invitation accepted.',
};
const online = (u) => u.activity && u.activity !== 'Offline';
const button = (text, icon, kind, fn, disabled = false, who = '') =>
  h(
    'button',
    {
      type: 'button',
      className: 'fr-' + kind,
      onClick: fn,
      disabled,
      'aria-label': who ? text + ' @' + who : null,
    },
    glyph(icon),
    text
  );
function group(title, count, extra) {
  return div('fr-group', h('strong', null, title), count != null && h('span', null, count), extra);
}
function elapsed(at, now) {
  if (!at) return 'Pending';
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes + 'm ago';
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago';
  return new Date(at).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
function useActions(c) {
  const [pending, set] = useState({}),
    [toast, notify] = useState(null);
  const locks = useRef(new Set());
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => notify(null), 3100);
    return () => clearTimeout(timer);
  }, [toast]);
  async function perform(op, user, index, invite) {
    const key = invite?.id || user.id;
    if (locks.current.has(key)) return;
    locks.current.add(key);
    const info = { op, user, index, invite };
    set((s) => ({ ...s, [key]: info }));
    const data = invite ? { id: key } : { to: key };
    if (['cancel', 'accept', 'decline'].includes(op)) data.requestedAt = user.requestedAt ?? null;
    try {
      await c.request(op, data);
      notify({ message: messages[op], key: Date.now() });
      if (
        ['accept', 'decline', 'cancel', 'unblock', 'reject'].includes(op) &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches
      )
        await new Promise((done) => setTimeout(done, 250));
    } catch (error) {
      notify({ message: error.message, error: true, key: Date.now() });
      if (c.status === 'Connected') c.send('refresh');
    } finally {
      locks.current.delete(key);
      set((s) => {
        const copy = { ...s };
        delete copy[key];
        return copy;
      });
    }
  }
  // Retain just the disappearing row while counts and the rest of the
  // authoritative snapshot update immediately, including on other devices.
  function leaving(rows, relation) {
    const out = rows.map((u) => ({ item: u }));
    for (const p of Object.values(pending)) {
      const item = relation ? p.user : p.invite;
      if (!item || (relation && (p.invite || item.relation !== relation))) continue;
      if (!rows.some((r) => r.id === item.id)) out.splice(p.index, 0, { item, exit: p.op });
    }
    return out;
  }
  return { pending, perform, leaving, toast };
}

function row(u, ctx, index, exit, invite) {
  const { c, actions, search } = ctx;
  const key = invite?.id || u.id;
  const busy = !!actions.pending[key];
  const act = (op, label, icon, style) =>
    button(label, icon, style, () => actions.perform(op, u, index, invite), busy, u.username);
  const accept = () => [
    act(invite ? 'join' : 'accept', 'Accept', 'check', 'accept'),
    act(invite ? 'reject' : 'decline', 'Decline', 'close', 'decline'),
  ];
  function controls() {
    if (invite) return invite.incoming ? accept() : act('reject', 'Cancel', 'userMinus', 'cancel');
    if (u.relation === 'incoming') return accept();
    if (u.relation === 'outgoing')
      return [
        search && div('fr-sent', glyph('clock'), 'Request Sent'),
        act('cancel', 'Cancel Request', 'userMinus', 'cancel'),
      ];
    if (u.relation === 'blocked') return act('unblock', 'Unblock', 'userMinus', 'cancel');
    if (u.relation === 'friend') {
      if (search) return div('fr-friends', glyph('userCheck'), 'Friends');
      return [
        u.watch && button('Watch', 'video', 'soft', () => c.watch(u.watch)),
        button(
          'Challenge',
          'trophy',
          'soft',
          () => c.challenge(u.id),
          !online(u) || !!c.home.room,
          u.username
        ),
      ];
    }
    return act('add', 'Add Friend', 'signup', 'soft');
  }
  const selected = search?.index === index;
  const pending = ['incoming', 'outgoing'].includes(u.relation);
  const name = u.displayName || teamLabel(u);
  const details = invite
    ? description(invite.settings) + ' · ' + left(invite.expires, c.now) + 's'
    : [
        name,
        !search && u.relation === 'friend' && u.rating + ' rating · ' + win(u) + ' wins',
        !search && !pending && u.activity,
      ]
        .filter(Boolean)
        .join(' · ');
  const attrs = search
    ? { id: 'fr-option-' + index, role: 'option', 'aria-selected': selected, tabIndex: -1 }
    : {};
  return h(
    'div',
    {
      className: 'fr-row' + (selected ? ' fr-point' : '') + (exit ? ' fr-exit fr-out-' + exit : ''),
      key,
      'aria-busy': busy,
      'data-relation': u.relation,
    },
    h(
      'button',
      {
        type: 'button',
        className: 'fr-person',
        ...attrs,
        onClick: () => (search ? search.pick(u) : c.profile(u.id)),
      },
      h(Avatar, { u }),
      h(
        'span',
        { className: 'fr-details' },
        h('strong', { title: '@' + u.username }, '@', highlighted(u.username, search?.term)),
        h(
          'small',
          null,
          details,
          pending &&
            !search &&
            h(
              'time',
              { title: u.requestedAt ? new Date(u.requestedAt).toLocaleString('en-US') : null },
              ' · ' + elapsed(u.requestedAt, c.now)
            )
        )
      )
    ),
    div('fr-actions', controls())
  );
}

export function Friends({ c }) {
  const [tab, choose] = useState(0);
  const card = useRef(),
    nav = useRef();
  usePalette(card);
  const actions = useActions(c);
  const search = useFriendSearch(c, tab === 3);
  const ctx = { c, actions };
  useEffect(() => {
    const instance = animatedTabs(nav.current, {
      label: 'Friends',
      duration: 250,
      icons: null,
      panels: () => card.current.querySelectorAll('.fr-body:not([data-tab-exit])'),
    });
    return () => instance.destroy();
  }, []);
  const { people, challenges } = c.home;
  const byId = new Map(people.map((u) => [u.id, u]));
  const users = (relation) => people.filter((u) => u.relation === relation);
  const newest = (a, b) => (b.requestedAt || 0) - (a.requestedAt || 0);
  const received = users('incoming').sort(newest),
    sent = users('outgoing').sort(newest),
    blocked = users('blocked');
  const count = received.length;
  useEffect(() => {
    if (tab !== 2) return;
    const timer = setInterval(c.redraw, 60000);
    return () => clearInterval(timer);
  }, [tab]);
  const list = users('friend').filter((u) => tab !== 1 || online(u));
  const invites = actions.leaving(challenges.filter((m) => m.expires > c.now));
  function requests(rows, relation, title, placeholder) {
    const items = actions.leaving(rows, relation);
    if (!items.length && !placeholder) return null;
    return h(
      'section',
      { className: 'fr-requests' },
      group(title, rows.length),
      items.length
        ? items.map(({ item, exit }, i) => row(item, ctx, i, exit))
        : h('p', { className: 'fr-hint' }, placeholder)
    );
  }
  function body() {
    if (tab === 2)
      return [
        requests(received, 'incoming', 'Received Requests', 'No incoming requests.'),
        requests(sent, 'outgoing', 'Sent Requests', 'No pending sent requests.'),
        requests(blocked, 'blocked', 'Blocked coaches'),
      ];
    if (tab === 3)
      return [
        search.form,
        search.idle &&
          div(
            'fr-feedback fr-empty fr-prompt',
            glyph('search'),
            h('strong', null, 'Find a coach'),
            h('p', null, 'Start typing to see matching usernames.')
          ),
        h(
          'div',
          { 'aria-live': 'polite', className: 'fr-results', key: search.term + search.title },
          search.message,
          !!search.rows.length &&
            group(
              search.title,
              null,
              search.rows.length > 1 &&
                div(
                  'fr-keys',
                  h('kbd', null, '↑'),
                  h('kbd', null, '↓'),
                  'Navigate',
                  h('kbd', null, 'Enter'),
                  'Select'
                )
            ),
          h(
            'div',
            { id: 'fr-matches', role: 'listbox', 'aria-label': 'Usernames' },
            search.rows.map((result, i) => {
              const u = byId.get(result.id) || { ...result, relation: 'none' };
              return row(u, { ...ctx, search }, i);
            })
          )
        ),
      ];
    if (!list.length)
      return div(
        'fr-feedback fr-empty',
        glyph(tabs[tab][1]),
        h('strong', null, tab ? 'No friends online' : 'No friends yet'),
        h(
          'p',
          null,
          tab
            ? 'Friends appear here when they open Arena.'
            : 'Find a coach by username to start your first matchup.'
        ),
        button(tab ? 'All Friends' : 'Add Friend', tab ? 'users' : 'signup', 'soft', () =>
          choose(tab ? 0 : 3)
        )
      );
    return [
      group(tab ? 'Online now' : 'Your friends', list.length),
      list.map((u, i) => row(u, ctx, i)),
    ];
  }
  const { toast } = actions;
  return h(
    'section',
    { className: 'fr-card', ref: card, 'aria-label': 'Friends' },
    h('header', { className: 'fr-title' }, h('h1', null, 'Friends'), h(HeaderArt)),
    h(
      'div',
      { ref: nav, className: 'fr-tabs', role: 'tablist', 'aria-label': 'Friends menu' },
      tabs.map(([label, icon], i) =>
        h(
          'button',
          {
            type: 'button',
            role: 'tab',
            id: 'fr-tab-' + i,
            'aria-controls': 'fr-panel',
            'aria-selected': i === tab,
            className: i === tab ? 'chosen' : '',
            onClick: () => choose(i),
          },
          glyph(icon),
          label,
          i === 2 && !!count && h('span', { className: 'fr-count', key: count }, count)
        )
      )
    ),
    h(
      'div',
      {
        className: 'fr-body',
        id: 'fr-panel',
        role: 'tabpanel',
        'aria-labelledby': 'fr-tab-' + tab,
      },
      body()
    ),
    h(
      'section',
      { className: 'fr-challenges' },
      div(
        'fr-heading',
        div('fr-medal', glyph('trophy')),
        div(
          '',
          h('h2', null, 'Challenges'),
          !invites.length && h('p', null, 'No open invitations.')
        )
      ),
      invites.map(({ item: m, exit }, i) => row(m.user, ctx, i, exit, m))
    ),
    toast &&
      h(
        'div',
        {
          key: toast.key,
          role: toast.error ? 'alert' : 'status',
          className: 'fr-toast' + (toast.error ? ' fr-error' : ''),
        },
        glyph(toast.error ? 'alert' : 'check'),
        toast.message
      )
  );
}
