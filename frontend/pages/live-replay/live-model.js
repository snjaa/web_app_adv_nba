import { gameDate } from './game-picker.js';
import { stamp } from './history.js';
const states = {
  inprogress: 'Live',
  live: 'Live',
  halftime: 'Halftime',
  scheduled: 'Scheduled',
  created: 'Scheduled',
  time_tbd: 'Scheduled',
  closed: 'Final',
  complete: 'Final',
  completed: 'Final',
  final: 'Final',
  postponed: 'Postponed',
  delayed: 'Delayed',
  suspended: 'Suspended',
  cancelled: 'Cancelled',
  canceled: 'Cancelled',
  unnecessary: 'Cancelled',
};
export const stateOf = (g) =>
  Object.hasOwn(states, String(g.status).toLowerCase())
    ? states[String(g.status).toLowerCase()]
    : 'Unavailable';
export const active = (state) => state === 'Live' || state === 'Halftime';
export const playable = (state) => active(state) || state === 'Final';
export const tip = (g) =>
  g.status === 'time_tbd'
    ? 'Time TBD'
    : new Date(g.scheduled).toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        timeZoneName: 'short',
      });
export const quarter = (q) => (q > 4 ? (q === 5 ? 'OT' : q - 4 + 'OT') : q ? 'Q' + q : '');
export function clockOf(g) {
  const q = +g.period || +g.quarter || g.periods?.at(-1)?.sequence || g.home?.scoring?.length;
  return [quarter(q), g.clock].filter(Boolean).join(' · ');
}
const order = [
  'Live',
  'Halftime',
  'Scheduled',
  'Final',
  'Delayed',
  'Suspended',
  'Postponed',
  'Cancelled',
  'Unavailable',
];
export function ordered(games) {
  return games
    .filter((g) => g.id && g.away && g.home && Number.isFinite(Date.parse(g.scheduled)))
    .sort(
      (a, b) =>
        order.indexOf(stateOf(a)) - order.indexOf(stateOf(b)) ||
        Date.parse(a.scheduled) - Date.parse(b.scheduled)
    );
}
export function choose(games, today) {
  const list = ordered(games);
  return (
    list.find((g) => active(stateOf(g))) ||
    list.find((g) => stateOf(g) === 'Scheduled' && gameDate(g.scheduled) === today) ||
    list.findLast((g) => stateOf(g) === 'Final') ||
    list.find((g) => stateOf(g) === 'Scheduled') ||
    list[0]
  );
}
export const scores = (g) => ['away', 'home'].map((k) => g[k + '_points'] ?? g[k]?.points ?? '–');
// Daily schedules can lag behind play-by-play. Never reopen a finished game.
export function mergeGame(game, update) {
  if (
    game.id !== update.id ||
    (stateOf(game) === 'Final' && stateOf(update) !== 'Final') ||
    (active(stateOf(game)) && stateOf(update) === 'Scheduled')
  )
    return game;
  return {
    ...game,
    ...update,
    away: { ...game.away, ...update.away },
    home: { ...game.home, ...update.home },
  };
}
// The proxy supplies complete snapshots, including corrections and deletions.
// Anchor reviews to the same play even if stopped-clock events were edited.
export function restoreTime(snapshot, next) {
  const { e, time } = snapshot;
  const anchor = e.i >= 0 && e.id && next.events.find((x) => x.id === e.id);
  return Math.min(
    next.total,
    anchor ? Math.min(anchor.t + (time - e.t), next.events[anchor.i + 1]?.t ?? next.total) : time
  );
}
export function broadcastGame(game, pbp, index) {
  const e = index.events.at(-1);
  const status = stateOf(game) === 'Final' ? game.status : pbp.status || game.status;
  const final = stateOf({ status }) === 'Final';
  const pair = scores(game);
  return {
    ...game,
    status,
    period: e.q,
    clock: pbp.clock || e.clock || stamp(e.left),
    shot_clock: pbp.shot_clock ?? pbp.shotclock,
    ...Object.fromEntries(
      ['away', 'home'].map((key, k) => [
        key + '_points',
        final
          ? (pbp[key]?.points ??
            (stateOf(game) === 'Final' && pair[k] !== '–' ? pair[k] : e.score[k]))
          : e.score[k],
      ])
    ),
  };
}
