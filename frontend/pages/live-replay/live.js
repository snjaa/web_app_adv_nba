import { picker } from './live-picker.js';
import { gameDate, seasonFeed } from './game-picker.js';
import { pace, detail, takeLive } from './game-feed.js';
import { active, playable, tip, scores, stateOf, mergeGame, broadcastGame } from './live-model.js';
import { esc, decorate } from './broadcast.js';
import { floor } from './floor.js';
import { indexGame } from './history.js';
import { mount, scoreboard } from './studio.js';
import { formatTipOff } from '../../js/core/game-time.js';
import { loader } from '../../js/components/LoadingIndicator.js';

function preview(root, game, message, retry) {
  const state = stateOf(game),
    g = { clubs: [game.away, game.home] };
  decorate(g);
  const pair = scores(game);
  const when = state === 'Scheduled' ? tip(game) : game.clock || '';
  root.innerHTML =
    '<div class="rs-viewer lg-preview">' +
    scoreboard(g) +
    '<div class="rs-stage"><div><b>' +
    esc(message || state) +
    '</b>' +
    (retry ? '<button>Retry</button>' : '') +
    '</div></div></div>';
  const clock = root.querySelector('.rs-clock');
  clock.firstElementChild.textContent = state.toUpperCase();
  clock.firstElementChild.dataset.state = state;
  clock.children[1].textContent = when;
  root
    .querySelectorAll('.rs-club b')
    .forEach((n, k) => (n.textContent = state === 'Scheduled' ? '–' : pair[k]));
  if (retry) root.querySelector('button').onclick = retry;
  const stage = root.querySelector('.rs-stage'),
    logo = new Image();
  stage.prepend(floor(g.clubs[1], 0, logo));
  logo.onload = () => {
    if (stage.isConnected) stage.firstElementChild.replaceWith(floor(g.clubs[1], 0, logo));
  };
  logo.src = g.clubs[1].logo;
}

function session(root, api) {
  const life = new AbortController(),
    { signal } = life;
  root.innerHTML = '<div class="lg-picker"></div><div class="rs-studio"></div>';
  const studio = root.lastElementChild;
  const today = gameDate(Date.now()),
    year = +today.slice(0, 4) - (+today.slice(5, 7) < 9 ? 1 : 0);
  const menu = picker(root.firstElementChild, year, load, select);
  let target = takeLive();
  let generation = 0,
    request,
    game,
    viewer,
    archive = false,
    snapshot,
    summary,
    dayTimer,
    playTimer,
    dayRead,
    reading = false;
  const daysRead = new Map();
  let scheduleRequest;
  async function scheduleFor(date, abort) {
    const previous = daysRead.get(date);
    if (previous?.until > Date.now()) return previous.games;
    await pace(abort);
    const { data } = await api({ type: 'schedule', date }, abort);
    abort.throwIfAborted();
    if (!Array.isArray(data.games)) throw Error('Schedule unavailable');
    daysRead.set(date, { until: Date.now() + 60000, games: data.games });
    return data.games;
  }
  const blocked = () => signal.aborted || document.hidden;
  const issues = new Set();
  function report(key, error) {
    if (error) issues.add(key);
    else issues.delete(key);
    menu.notice.textContent = issues.size ? 'Reconnecting…' : '';
  }
  function stop() {
    request?.abort();
    dayRead?.abort();
    clearTimeout(dayTimer);
    clearTimeout(playTimer);
    viewer?.destroy();
    viewer = game = snapshot = summary = null;
    reading = false;
    issues.clear();
    report('game', false);
  }
  function empty(message) {
    studio.innerHTML =
      '<div class="lg-empty"><span>' + esc(message) + '</span><button>Retry</button></div>';
    studio.querySelector('button').onclick = () => load();
  }
  async function load(first = false) {
    const current = ++generation;
    scheduleRequest?.abort();
    scheduleRequest = new AbortController();
    const abort = scheduleRequest.signal;
    stop();
    menu.pending('Loading games…');
    studio.replaceChildren(loader('Loading games…'));
    try {
      if (first) {
        const info = await api({ type: 'availability' }, signal).catch(() => null);
        if (current !== generation || signal.aborted) return;
        archive = info?.live === false;
        if (archive && info.archiveSeason) menu.season.value = info.archiveSeason;
      }
      if (first && target) {
        menu.season.value = target.year;
        menu.phase.value = target.stage;
      }
      const phase = menu.phase.value;
      const history = seasonFeed(
        (params, signal) => pace(signal).then(() => api(params, signal)),
        menu.season.value,
        phase,
        abort
      );
      const todayGames = !archive && +menu.season.value === year ? scheduleFor(today, abort) : [];
      const [seasonResult, dayResult] = await Promise.allSettled([history, todayGames]);
      if (current !== generation || signal.aborted) return;
      const latest = dayResult.value || [];
      const running = first && !target && latest.find((g) => active(stateOf(g)));
      if (
        running &&
        ['REG', 'PST', 'PRE'].includes(running.season?.type) &&
        running.season.type !== phase
      ) {
        menu.phase.value = running.season.type;
        return load();
      }
      const list = new Map((seasonResult.value || []).map((g) => [g.id, g]));
      for (const g of latest) {
        if (list.has(g.id)) list.set(g.id, mergeGame(list.get(g.id), g));
        else if ((g.season?.type || 'REG') === phase) list.set(g.id, g);
      }
      if (!list.size && !(first && target) && seasonResult.status === 'rejected')
        throw seasonResult.reason;
      if (first && target && !list.has(target.game.id)) list.set(target.game.id, target.game);
      menu.install([...list.values()], first ? target?.game.id : undefined);
      target = null;
      if (!list.size) empty('No games for this season or phase.');
    } catch {
      if (current === generation && !signal.aborted) {
        menu.pending('Schedule unavailable. Try another season or phase.');
        empty('Schedule unavailable. Try another season or phase.');
      }
    }
  }
  function select(next) {
    if (next && game?.id === next.id) return;
    stop();
    if (!next) {
      empty('No games for these filters.');
      return;
    }
    request = new AbortController();
    game = next;
    if (playable(stateOf(game))) {
      preview(studio, game, 'Loading court…');
      read();
    } else
      preview(
        studio,
        game,
        stateOf(game) === 'Scheduled'
          ? 'Tip-off · ' + (game.status === 'time_tbd' ? 'Time TBD' : formatTipOff(game.scheduled))
          : ''
      );
    schedule(true);
  }
  // One daily feed updates the entire strip. No polling for an all-final date.
  function schedule(initial = false) {
    clearTimeout(dayTimer);
    if (archive || !game || blocked()) return;
    const pending = menu.list.filter(
      (g) =>
        gameDate(g.scheduled) === gameDate(game.scheduled) &&
        ['Scheduled', 'Delayed', 'Suspended', 'Live', 'Halftime'].includes(stateOf(g))
    );
    if (!pending.length) {
      report('day', false);
      return;
    }
    const wait = Math.min(
      ...pending.map((g) =>
        stateOf(g) === 'Scheduled' ? Math.max(0, Date.parse(g.scheduled) - Date.now()) : 0
      )
    );
    const until = daysRead.get(gameDate(game.scheduled))?.until || 0;
    dayTimer = setTimeout(
      daily,
      Math.min(2147483647, Math.max(wait, until - Date.now(), initial ? 0 : 60000))
    );
  }
  async function daily() {
    if (blocked() || !game || (dayRead && !dayRead.signal.aborted)) return;
    dayRead = new AbortController();
    const { signal: abort } = dayRead;
    try {
      const date = gameDate(game.scheduled);
      const games = await scheduleFor(date, abort);
      if (abort.aborted) return;
      const byId = new Map(games.map((g) => [g.id, g]));
      const updates = menu.list
        .filter((g) => byId.has(g.id))
        .map((g) => {
          const fresh = byId.get(g.id);
          if (viewer && g.id === game.id && active(stateOf(fresh))) {
            if (
              stateOf(game) === 'Final' ||
              stateOf(game) === stateOf(fresh) ||
              (game.period >= 3 && stateOf(fresh) === 'Halftime')
            )
              return game;
            if (stateOf(game) === 'Halftime' && !(+fresh.quarter > 2 || +fresh.period > 2))
              return game;
          }
          return mergeGame(g, fresh);
        });
      const next = updates.find((g) => g.id === game.id);
      if (next) {
        const previous = stateOf(game),
          state = stateOf(next);
        game = next;
        if (state !== previous) {
          if (!playable(state)) {
            request.abort();
            clearTimeout(playTimer);
            request = new AbortController();
            reading = false;
            viewer?.destroy();
            viewer = snapshot = summary = null;
            preview(studio, game, '');
          } else {
            viewer?.update(null, game);
            if (!reading && (!playable(previous) || state === 'Final')) read();
          }
        }
      }
      menu.update(updates);
      report('day', false);
    } catch {
      if (!abort.aborted) report('day', true);
    } finally {
      if (!abort.aborted) {
        dayRead = null;
        schedule();
      }
    }
  }
  async function read() {
    if (!game || blocked() || reading || !playable(stateOf(game))) return;
    clearTimeout(playTimer);
    const { signal: abort } = request;
    reading = true;
    let delay = 30000;
    try {
      const pbp = await detail(api, 'pbp', game.id, abort);
      if (abort.aborted) return;
      // A completed schedule can precede the last play-by-play snapshot.
      const final = stateOf(pbp) === 'Final';
      if (stateOf(game) === 'Final' && !final && pbp.status) {
        viewer?.update(null, game);
        if (!viewer) preview(studio, game, 'Final plays pending', read);
        return;
      }
      if (pbp.status && !playable(stateOf(pbp))) {
        game = { ...game, status: pbp.status };
        menu.update([game]);
        viewer?.destroy();
        viewer = snapshot = summary = null;
        preview(studio, game, '');
        return;
      }
      const signature = JSON.stringify([
        pbp.periods,
        pbp.deleted_events,
        pbp.status,
        pbp.clock,
        pbp.shot_clock ?? pbp.shotclock,
        pbp.home?.points,
        pbp.away?.points,
      ]);
      if (signature !== snapshot) {
        const apply = () => {
          const next = indexGame(pbp, summary || {}, game);
          game = broadcastGame(game, pbp, next);
          if (viewer) viewer.update(next, game);
          else viewer = mount(studio, next, false, () => {}, game);
          menu.update([game]);
        };
        apply();
        snapshot = signature;
        if (!summary || (final && stateOf(summary) !== 'Final')) {
          const extra = await detail(api, 'summary', game.id, abort).catch(() => null);
          if (abort.aborted) return;
          if (extra) {
            summary = extra;
            apply();
          }
        }
      }
      report('game', false);
    } catch (error) {
      if (abort.aborted) return;
      if (active(stateOf(game))) report('game', true);
      if (!viewer)
        preview(
          studio,
          game,
          active(stateOf(game)) ? 'Waiting for play-by-play' : 'Play-by-play unavailable',
          read
        );
      if (error.status === 429) delay = 60000;
    } finally {
      if (!abort.aborted) {
        reading = false;
        if (!blocked() && !archive && active(stateOf(game))) playTimer = setTimeout(read, delay);
        if (stateOf(game) === 'Final') {
          report('game', false);
          schedule();
        }
      }
    }
  }
  document.addEventListener(
    'visibilitychange',
    () => {
      clearTimeout(playTimer);
      clearTimeout(dayTimer);
      if (!blocked() && game) {
        if (playable(stateOf(game)) && (!viewer || active(stateOf(game)))) read();
        schedule(true);
      }
    },
    { signal }
  );
  load(true);
  return () => {
    life.abort();
    scheduleRequest?.abort();
    stop();
    root.replaceChildren();
  };
}
export function live(root, api) {
  let teardown;
  function sync() {
    if (root.classList.contains('active')) teardown ??= session(root, api);
    else {
      teardown?.();
      teardown = null;
    }
  }
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
  sync();
}
