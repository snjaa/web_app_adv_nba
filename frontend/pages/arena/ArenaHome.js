import { soundDesk } from './sound.js';
import { createRoot } from '../../js/core/runtime.js';
import { loader } from '../../js/components/LoadingIndicator.js';
import { formats } from './model.js';
import {
  btn,
  div,
  h,
  muted,
  title,
  text,
  initials,
  matchupFaces,
  tag,
  record,
  badge,
  teamLabel,
  win,
} from './ui.js';
import { Friends, Play, Listing, Profile, friend, challenges, historyList } from './Friends.js';
import { MatchHistory } from './MatchHistory.js';
import { Lobby, Draft, MyTeam } from './Draft.js';
import { connect } from './MultiplayerClient.js';
const tabs = [
  'Arena Home',
  'Play',
  'Friends',
  'My Team',
  'Leaderboard',
  'Match History',
  'Watch Live',
];
const descriptions = [
  'Alternate picks in a snake draft.',
  'Build within a virtual budget.',
  'Bring a saved lineup.',
  'Get two balanced rosters.',
];
function Home({ c }) {
  const { me, people, place, recent, leaders, room } = c.home;
  const online = people.filter((u) => u.relation === 'friend' && u.activity !== 'Offline');
  return div(
    'a-stack',
    h(
      'header',
      { className: 'a-hero' },
      div('a-halo'),
      div('a-stands'),
      div('a-floor', h('i'), h('i'), h('i')),
      div(
        'a-hero-copy',
        tag('MULTIPLAYER   /   COACH MODE'),
        h('h1', null, 'COURTSIDE ', h('em', null, 'ARENA')),
        div(
          'a-line',
          initials(me),
          div('', h('strong', null, me.team.name), muted('@' + me.username + ' · ' + teamLabel(me)))
        ),
        div(
          'a-line',
          badge(me.rating),
          text('strong', '#' + place),
          text('span', record(me)),
          text('span', 'Win streak · ' + me.streak)
        ),
        div(
          'a-line',
          btn(
            room ? 'Rejoin game' : 'Play now',
            () => (room ? c.watch(room) : c.go('Play')),
            'bright'
          ),
          btn('Challenge friend', () => c.go('Friends'), 'glass')
        )
      )
    ),
    div(
      'a-modes',
      formats.map((x, i) =>
        btn([tag('0' + (i + 1) + '   ↗'), text('strong', x), muted(descriptions[i])], () => {
          c.format = x;
          c.go('Play');
        })
      )
    ),
    div(
      'a-cols',
      div(
        'a-stack',
        challenges(c),
        title('Online friends · ' + online.length),
        online.length
          ? online.slice(0, 4).map((u) => friend(u, c))
          : btn('Find a coach', () => c.go('Friends')),
        title('Recent games'),
        historyList(recent, c)
      ),
      div(
        'a-stack',
        title('Starting five'),
        div(
          'a-preview',
          me.team.presets[me.team.active]
            .slice(0, 5)
            .map((id, i) =>
              btn(
                [muted(['PG', 'SG', 'SF', 'PF', 'C'][i]), h('strong', null, me.starters[i] || '+')],
                () => c.go('My Team')
              )
            )
        ),
        title('Top coaches'),
        leaders.map((u, i) =>
          div(
            'a-line',
            tag('#' + (i + 1)),
            initials(u),
            btn(u.username, () => c.profile(u.id), 'link'),
            badge(u.rating),
            muted(win(u) + ' wins')
          )
        ),
        btn('Full leaderboard', () => c.board('Global'))
      )
    )
  );
}
function Page({ c }) {
  if (!c.home)
    return c.status === 'Connected'
      ? loader('Syncing Arena…', { size: 'xl' })
      : div(
          'a-section',
          title('Courtside Arena'),
          muted(c.status),
          btn('Reconnect', () => location.reload())
        );
  const notices = c.home.people.filter((u) => u.relation === 'incoming').length;
  const invites = c.home.challenges.filter((m) => m.incoming);
  const tab = c.tab;
  const show = () => {
    if (c.replaying || tab === 'Room') {
      if (!c.room) return loader('Entering the game…');
      if (['lobby', 'countdown'].includes(c.room.phase)) return h(Lobby, { c, r: c.room });
      if (c.room.phase === 'draft') return h(Draft, { c, r: c.room });
      return c.Match ? h(c.Match, { c, r: c.room, key: c.room.id }) : loader('Lighting the court…');
    }
    if (tab === 'Watch Live')
      return div(
        'a-section',
        title(tab),
        !c.home.live.length && muted('No open broadcasts at the moment.'),
        c.home.live.map((m) =>
          div(
            'a-line',
            matchupFaces(m),
            h('strong', null, m.names.join(' vs ')),
            tag(m.format),
            btn('Spectate', () => c.watch(m.id), 'solid')
          )
        )
      );
    const Component = {
      'Arena Home': Home,
      Play,
      Friends,
      'My Team': MyTeam,
      Leaderboard: Listing,
      'Match History': MatchHistory,
      Profile,
    }[tab];
    return h(Component, { key: tab, c });
  };
  return div(
    'a-wrap',
    div(
      'a-nav',
      div(
        'a-sections',
        tabs.map((t) =>
          btn(
            [
              t,
              t === 'Friends' && notices > 0 && tag(notices),
              t === 'Play' && invites.length > 0 && tag(invites.length),
            ],
            () => c.go(t),
            tab === t ? 'chosen' : ''
          )
        )
      ),
      c.home.room && tab !== 'Room' && btn('Game room', () => c.watch(c.home.room), 'solid'),
      text('small', c.status, 'a-status')
    ),
    invites.length > 0 &&
      !['Friends', 'Play', 'Arena Home', 'Room'].includes(tab) &&
      btn(invites[0].user.username + ' challenged you · Review', () => c.go('Play')),
    c.notice &&
      h(
        'button',
        { role: 'status', className: 'a-note', onClick: () => c.error('') },
        c.notice + '   ×'
      ),
    h('div', { className: 'a-page', key: tab }, show())
  );
}
export function mount(container) {
  container.replaceChildren();
  const root = createRoot(container);
  let alive = true,
    hub,
    match,
    channel,
    delay,
    requested = false,
    offset = 0,
    loaded = false,
    resumeQueue,
    recovering = false;
  const draw = () => {
    // Room state can predate a rename. Use the latest public identities for
    // the same matchup, keeping seats, scores and the simulation untouched.
    if (c.room && c.home) {
      const matchup = [c.home.matchup, ...c.home.live, ...c.home.recent].find(
        (item) => item?.id === c.room.id
      );
      if (matchup?.avatars)
        c.room.teams.forEach(({ user }, i) => {
          user.username = matchup.names[i];
          user.avatar = matchup.avatars[i];
        });
    }
    if (alive) root.render(h(Page, { c }));
  };
  const sound = soundDesk();
  const cue = () => sound.cue('button');
  container.addEventListener('click', cue);
  const c = {
    sound,
    redraw: draw,
    tab: 'Arena Home',
    status: 'Connecting…',
    pool: [],
    request: (...args) => hub.request(...args),
    list: { rows: [] },
    get now() {
      return Date.now() + offset;
    },
    error(msg) {
      clearTimeout(delay);
      c.notice = msg;
      draw();
      delay = setTimeout(() => {
        c.notice = '';
        draw();
      }, 4500);
    },
    send(action, payload) {
      if (!hub?.send(action, payload)) c.error('Waiting for connection.');
    },
    command(action, payload) {
      if (!match?.send(action, payload)) c.error('Waiting for the room.');
    },
    profile(to) {
      c.detail = null;
      c.go('Profile');
      c.send('profile', { to });
    },
    board(scope, page = 0) {
      c.scope = scope;
      c.go('Leaderboard', true);
      c.send('board', { scope, page });
    },
    history(to = c.home.me.id) {
      if (!c.fromHistory || !c.replaying)
        c.historyView = { to, filter: 'all', query: '', page: 0, unavailable: new Set() };
      c.go('Match History', true);
    },
    challenge(to) {
      c.to = to;
      c.go('Play');
    },
    async replay(id) {
      if (c.pendingReplay) return;
      const request = new AbortController();
      c.pendingReplay = request;
      c.loadingReplay = id;
      draw();
      try {
        const m = await c.request('replay', { id }, request.signal);
        if (request.signal.aborted) return;
        if (m.room?.id !== id) throw Error('Replay unavailable.');
        const fromHistory = c.tab === 'Match History';
        c.go('Room');
        c.fromHistory = fromHistory;
        c.replaying = true;
        c.room = m.room;
        c.side = m.side;
      } catch (error) {
        if (request.signal.aborted) return;
        if (c.tab === 'Match History' && error.message === 'Replay unavailable.')
          c.historyView.unavailable.add(id);
        c.error(error.message);
      } finally {
        if (c.pendingReplay === request) {
          c.pendingReplay = null;
          c.loadingReplay = null;
        }
        draw();
      }
    },
    go(tab, listing = false) {
      if (tab === 'Leaderboard' && !listing) return c.board('Global');
      if (tab === 'Match History' && !listing) return c.history();
      if (channel && c.side === -1) c.send('watching');
      match?.close();
      match = null;
      channel = null;
      recovering = false;
      c.pendingReplay?.abort();
      c.pendingReplay = null;
      c.loadingReplay = null;
      c.fromHistory = false;
      c.replaying = false;
      c.room = null;
      c.tab = tab;
      c.list = { rows: [] };
      c.notice = '';
      if (tab !== 'Play') {
        c.to = '';
        c.format = '';
      }
      if (tab === 'My Team' || tab === 'Room') pool();
      if (tab === 'Room' && !loaded) {
        loaded = true;
        import('./LiveMatch.js')
          .then((m) => {
            c.Match = m.LiveMatch;
            draw();
          })
          .catch(() => {
            ((loaded = false), resumeQueue);
            c.error('Could not load court. Reopen the room.');
          });
      }
      window.scrollTo(0, 0);
      draw();
    },
    watch(id) {
      c.go('Room');
      channel = id;
      match = connect(id, receive, (s) => {
        if (s === 'Access denied') {
          c.go('Arena Home');
          return c.error('Room closed or unavailable.');
        }
        c.status = s;
        if (s === 'Reconnecting…') {
          recovering = true;
          if (hub) hub.send('refresh');
        }
        draw();
      });
    },
  };
  function pool() {
    if (!requested && !c.pool.length) {
      requested = true;
      c.send('pool');
    }
  }
  function receive(m) {
    if (!alive) return;
    if (m.type === 'sync' || m.type === 'frame') {
      const seq = m.frame?.seq ?? m.update.seq;
      if (!channel || c.room?.id !== channel || seq < c.room.seq || (m.frame && seq === c.room.seq))
        return;
      // A missed possession cannot be inferred from a score-only update.
      // Rejoin for the room's complete frame list, keeping the viewer mounted.
      if (
        seq > c.room.seq + 1 ||
        (m.type === 'sync' && m.update.frame?.seq > (c.room.frame?.seq ?? 0))
      )
        return match?.resync();
    }
    if (m.time && (!channel || ['sync', 'frame', 'state'].includes(m.type)))
      offset = m.time - Date.now();
    switch (m.type) {
      case 'home': {
        const previous = c.home?.room;
        c.home = m;
        if (m.profileChange) {
          c.identityVersion = (c.identityVersion || 0) + 1;
          if (c.tab === 'Leaderboard') c.send('board', { scope: c.scope, page: c.list.page || 0 });
          if (c.tab === 'Profile' && c.detail) c.send('profile', { to: c.detail.user.id });
        }
        if (resumeQueue) {
          if (!m.room && !m.queue) c.send('queue', { settings: { format: resumeQueue } });
          resumeQueue = null;
        }
        if (channel && recovering && channel !== m.room && !m.live.some((x) => x.id === channel)) {
          c.go('Arena Home');
          return c.error('Game closed while offline. Check Match History.');
        }
        if (c.to && m.people.every((x) => x.id !== c.to || x.relation !== 'friend')) c.to = '';
        if (m.room && m.room !== previous && channel !== m.room) return c.watch(m.room);
        break;
      }
      case 'error':
        requested = false;
        return c.error(m.message);
      case 'notice':
        if (m.reset && c.tab === 'Profile') c.go('Friends');
        return c.error(m.message);
      case 'profile':
        c.detail = m;
        break;
      case 'list':
        c.list = m;
        break;
      case 'pool':
        c.pool = m.players;
        break;
      case 'state':
        if (m.room.id !== channel) return;
        recovering = false;
        c.side = m.side;
        if (c.room && m.room.seq < c.room.seq) return;
        if (c.room?.phase === 'draft' && c.room.pick !== m.room.pick) sound.cue('draft');
        if (!c.room && m.side === -1) c.send('watching', { id: m.room.id });
        c.room = m.room;
        if (m.room.phase === 'cancelled') {
          c.go('Arena Home');
          return c.error('Room closed.');
        }
        if (m.room.phase === 'finished') {
          if (m.side < 0) c.send('watching');
          match?.close();
          match = null;
        }
        break;
      case 'sync':
        if (c.room && c.room.id === m.update.id && m.update.seq >= c.room.seq)
          c.room = { ...c.room, ...m.update };
        break;
      case 'frame':
        if (c.room && m.frame.seq > c.room.seq) {
          c.room = { ...c.room, ...m.update, seq: m.frame.seq, frame: m.frame };
          c.room.frames.push(m.frame);
          c.room.teams = c.room.teams.map((t, i) => ({
            ...t,
            ...m.update.rotation[i],
            pending: null,
          }));
        }
        break;
    }
    draw();
  }
  draw();
  hub = connect('', receive, (s) => {
    if (s === 'Reconnecting…' && c.home?.queue) resumeQueue = c.home.queue;
    c.status = s;
    if (s === 'Access denied') window.navigate('login');
    if (s === 'Connected' && requested && !c.pool.length) c.send('pool');
    draw();
  });
  const timer = setInterval(() => {
    if (c.home?.challenges.some((x) => x.expires <= c.now)) {
      c.home.challenges = c.home.challenges.filter((x) => x.expires > c.now);
      draw();
    }
    if (c.home?.challenges.length || ['draft', 'intro', 'countdown'].includes(c.room?.phase))
      draw();
  }, 500);
  return () => {
    alive = false;
    c.pendingReplay?.abort();
    container.removeEventListener('click', cue);
    sound.close();
    clearTimeout(delay);
    clearInterval(timer);
    match?.close();
    hub.close();
    root.unmount();
  };
}
