import { useEffect, useState, useMemo } from '../../js/core/runtime.js';
import { mobile } from '../../js/components/MobileNavigation.js';
import { routeStore } from '../../js/core/router.js';
import { gameDate } from '../live-replay/game-picker.js';
import { stateOf, active, mergeGame } from '../live-replay/live-model.js';
import { indexGame } from '../live-replay/history.js';
import { fields, derived } from '../data-explorer/projection-stats.js';
import { schedule, personalized, opponent } from './following-model.js';

function gameRows(data) {
  if (data.periods?.some((p) => p.events?.length)) {
    const index = indexGame(data);
    const rows = index.at(index.total).rows;
    return new Map(
      [...rows]
        .filter(([, r]) => r.min > 0 || r.fga || r.fta)
        .map(([id, r]) => [id, { ...r, min: r.min / 60, two: r.fg - r.three, twoA: r.fga - r.ta }])
    );
  }
  const lines = new Map();
  for (const side of [data.away, data.home])
    for (const p of side?.players || []) {
      const s = p.statistics;
      if (!s || p.played === false) continue;
      const minutes = String(s.minutes ?? '').match(/^(\d+):(\d+)$/);
      const values = Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, s[f] ?? null]));
      if (minutes) values.min = +minutes[1] + minutes[2] / 60;
      if (values.min === 0 && !s.points && !s.field_goals_att) continue;
      lines.set(p.id, { ...derived(values), pts: s.points, reb: s.rebounds });
    }
  return lines;
}

// One copy of each game's box score serves every followed participant.
const finals = new Map();
export function useFollowing(data, prefs, signed, tab) {
  const [visible, setVisible] = useState(
    () => !document.hidden && routeStore.get() === 'dashboard'
  );
  useEffect(() => {
    const sync = () => setVisible(!document.hidden && routeStore.get() === 'dashboard');
    const off = routeStore.subscribe(sync);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      off();
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);
  const [compact, setCompact] = useState(mobile.matches);
  useEffect(() => {
    const sync = () => setCompact(mobile.matches);
    mobile.addEventListener('change', sync);
    return () => mobile.removeEventListener('change', sync);
  }, []);
  const scoreboard = compact && visible && data.ready;
  useEffect(() => {
    if (scoreboard) CourtData.scoreboard();
  }, [scoreboard, data.version]);
  const [updates, update] = useState({}),
    [logs, setLogs] = useState({}),
    [attempt, retry] = useState(0);
  const enabled = visible && signed && data.ready && !!(prefs.players.length || prefs.teams.length);
  const current = updates.version === data.version ? updates : null;
  const recent = current?.games;
  const games = useMemo(
    () => schedule(data.games, recent),
    [data.games, recent, data.schedulePending]
  );
  const rows = personalized(prefs, data, games, logs.lines || finals);
  const related = rows.watch.filter((x) => active(x.state) || x.state === 'Scheduled');
  const live = related
    .filter((x) => active(x.state))
    .map((x) => x.g.id)
    .sort()
    .join(',');
  const soon = (scoreboard ? games : related.map((x) => x.g))
    .filter((g) => stateOf(g) === 'Scheduled')
    .map((g) => Date.parse(g.scheduled));
  const tip = Math.min(...soon);

  const clock = new Date();
  const currentYear = clock.getUTCFullYear() - Number(clock.getUTCMonth() < 8);
  const scoreboardLive = scoreboard && games.some((g) => active(stateOf(g)));
  const poll = (enabled || scoreboard) && !data.usesArchive && +data.year === currentYear;
  useEffect(() => {
    if (!poll) return;
    let cancel = false,
      timer;
    async function daily() {
      const today = gameDate(Date.now());
      let retrySoon = false;
      try {
        const { data: day } = await CourtData.followingFeed('schedule', { date: today });
        if (cancel) return;
        const games = day.games.filter((g) => (g.season?.type || data.stage) === data.stage);
        update((old) => {
          const byId = new Map(
            (old.version === data.version ? old.games || [] : []).map((g) => [g.id, g])
          );
          for (const g of games) byId.set(g.id, byId.has(g.id) ? mergeGame(byId.get(g.id), g) : g);
          return { games: [...byId.values()], version: data.version };
        });
      } catch {
        if (cancel) return;
        retrySoon = true;
        update((old) => ({
          ...(old.version === data.version ? old : {}),
          version: data.version,
          error: true,
        }));
      }
      const wait =
        retrySoon || live || scoreboardLive || tip < Date.now()
          ? 60000
          : Math.max(60000, Math.min(tip - Date.now(), 3600000));
      timer = setTimeout(daily, wait);
    }
    daily();
    return () => {
      cancel = true;
      clearTimeout(timer);
    };
  }, [poll, data.version, live, scoreboardLive, tip, attempt]);
  const focus = tab === 0 ? rows.players.slice(0, 3) : tab === 2 ? [] : rows.players;
  const requested = [
    ...new Map(
      [
        ...related.filter((r) => active(r.state)).map((r) => r.g),
        ...focus.flatMap((p) => p.finals.slice(0, 5)),
      ].map((g) => [g.id, g])
    ).values(),
  ].sort((a, b) => Date.parse(b.scheduled) - Date.parse(a.scheduled));
  const ids = requested.map((g) => g.id + stateOf(g)).join(',');
  useEffect(() => {
    if (!enabled || !ids) return;
    let cancel = false,
      timer;
    const lines = new Map();
    async function read() {
      const missing = [];
      for (const g of requested) {
        if (finals.has(g.id)) lines.set(g.id, finals.get(g.id));
        else missing.push(g);
      }
      let error = false;
      const publish = (busy) => setLogs({ ids, lines: new Map(lines), busy, error });
      publish(!!missing.length);
      for (const [i, g] of missing.entries()) {
        if (cancel) return;
        try {
          const { data: box } = await CourtData.followingFeed(
            data.usesArchive ? 'pbp' : 'summary',
            { game: g.id }
          );
          if (cancel) return;
          if (box.id !== g.id) throw Error('Game mismatch');
          const scores = gameRows(box);
          if (!scores.size && !active(stateOf(g))) throw Error('Missing box score');
          lines.set(g.id, scores);
          if (stateOf(box) === 'Final') {
            if (finals.size >= 160) finals.delete(finals.keys().next().value);
            finals.set(g.id, scores);
          }
          if (active(stateOf(g)))
            update((old) => {
              const previous = old.version === data.version ? old.games || [] : [];
              const base = previous.find((x) => x.id === g.id) || g;
              const fresh = mergeGame(base, {
                id: g.id,
                status: box.status ?? base.status,
                quarter: box.quarter ?? base.quarter,
                period: box.period ?? box.quarter ?? base.period,
                clock: box.clock ?? base.clock,
                away_points: box.away_points ?? box.away?.points ?? base.away_points,
                home_points: box.home_points ?? box.home?.points ?? base.home_points,
              });
              return {
                ...old,
                version: data.version,
                games: [...previous.filter((x) => x.id !== g.id), fresh],
              };
            });
        } catch {
          error = true;
        }
        if (cancel) return;
        if (i < missing.length - 1 && (i % 3 === 0 || i < 3)) publish(true);
      }
      publish(false);
      if (live) timer = setTimeout(read, 61000);
    }
    read();
    return () => {
      cancel = true;
      clearTimeout(timer);
    };
  }, [enabled, ids, data.version, attempt, live]);
  const opponents = focus.flatMap((p) =>
    p.next ? [opponent(p.club, p.next)?.id, p.club?.id] : []
  );
  useEffect(() => {
    if (enabled) for (const id of new Set(opponents)) CourtData.opponent(id);
  }, [enabled, opponents.join(','), data.version, attempt]);
  return {
    ...rows,
    scoreboard: compact ? games : null,
    loading:
      signed &&
      (!data.ready || data.favoritesPending || data.schedulePending || (poll && !current)),
    logsPending: !!ids && (logs.ids !== ids || logs.busy),
    failed:
      data.scheduleFailed ||
      data.hierarchyFailed ||
      !!data.failed ||
      data.profileFailed ||
      current?.error ||
      !!(ids && logs.error),
    retry: () => {
      retry((n) => n + 1);
      CourtData.retryFollowing();
    },
  };
}
