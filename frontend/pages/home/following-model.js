import { person, club, teamLine, teamGames, statusOf } from '../data-explorer/detail-model.js';
import { active, stateOf, mergeGame } from '../live-replay/live-model.js';
import {
  seasonLine,
  leagueProfile,
  mean,
  keys,
  derived,
} from '../data-explorer/projection-stats.js';
import { prepare, predict } from '../data-explorer/projection-engine.js';
import { day } from '../data-explorer/projection-history.js';
import { teams } from '../../js/core/theme.js';

export const normalize = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ø/g, 'o')
    .replace(/ł/g, 'l')
    .replace(/[’'.-]/g, '')
    .trim();
export const orderedFollows = (list) =>
  [...list].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
export function moveFollow(list, id, to) {
  const group = list.filter((x) => !!x.pinned === !!list.find((x) => x.id === id)?.pinned);
  const start = group.findIndex((x) => x.id === id),
    end = group.findIndex((x) => x.id === to);
  if (start < 0 || end < 0 || start === end) return list;
  group.splice(end, 0, ...group.splice(start, 1));
  let i = 0;
  return list.map((x) => (!!x.pinned === !!group[0].pinned ? group[i++] : x));
}
export function restoreFollow(list, item, index) {
  if (list.length >= 30 || list.some((x) => x.id === item.id)) return list;
  const next = list.slice();
  next.splice(index, 0, item);
  return next;
}

export const isMatch = (club, t) =>
  !!club && !!t && ((club.id === t.id && !!t.id) || (!!club.alias && club.alias === t.alias));
export const belongs = (t, g) => isMatch(t, g.home) || isMatch(t, g.away);
export const opponent = (t, g) => (isMatch(t, g.home) ? g.away : g.home);
export const alias = (t) => t?.alias || t?.name || 'NBA';
export function schedule(games, updates = [], now = Date.now()) {
  const byId = new Map();
  for (const g of [...games, ...updates]) {
    if (!g.id || !g.home || !g.away || !Number.isFinite(Date.parse(g.scheduled))) continue;
    byId.set(g.id, byId.has(g.id) ? mergeGame(byId.get(g.id), g) : g);
  }
  return [...byId.values()]
    .filter((g) => {
      const state = stateOf(g);
      return (
        active(state) ||
        state === 'Final' ||
        (state === 'Scheduled' && (g.status === 'time_tbd' || Date.parse(g.scheduled) >= now))
      );
    })
    .sort((a, b) => Date.parse(a.scheduled) - Date.parse(b.scheduled));
}
export function watchlist(games, players, clubs) {
  const rows = [];
  for (const g of games) {
    const related = [...players, ...clubs].filter((item) => belongs(item.club, g));
    if (!related.length) continue;
    const state = stateOf(g),
      priority = related.some((x) => x.priority);
    rows.push({
      g,
      state,
      priority,
      related,
      order: active(state) ? 0 : state === 'Scheduled' ? 1 : 2,
    });
  }
  return rows.sort(
    (a, b) =>
      Number(b.priority) - Number(a.priority) ||
      a.order - b.order ||
      (a.order === 2 ? -1 : 1) * (Date.parse(a.g.scheduled) - Date.parse(b.g.scheduled))
  );
}
export function directory(data) {
  const clubs = new Map(data.teams.map((t) => [t.id, t]));
  const records = new Map(data.standings.map((t) => [t.id, t]));
  const persons = new Map(data.players.map((p) => [p.id, p]));
  function resolve(saved, kind) {
    if (kind === 'teams') {
      const t = clubs.get(saved.id) || { ...saved, market: '' };
      const record = records.get(t.id);
      return {
        ...saved,
        club: t,
        name: club(t),
        record,
        stats: teamLine(data.teamData.get(t.id), record),
      };
    }
    const p = persons.get(saved.id) || saved;
    const profile = data.profiles?.get(saved.id);
    const stints = profile?.seasons?.find(
      (s) => String(s.year) === data.year && s.type === data.stage
    )?.teams;
    const lines = stints?.length ? new Map(stints.map((t) => [t.id, t])) : p.records || new Map();
    const entity = stints?.length ? profile : p;
    // A directory can contain several stints. Do not attach a traded player
    // to every former club or infer trade chronology from alphabetical order.
    const current = profile?.team || p.team;
    const currentId = current?.id || current;
    const id = lines.has(currentId)
      ? currentId
      : lines.size === 1
        ? [...lines.keys()][0]
        : !lines.size
          ? currentId
          : undefined;
    const t =
      clubs.get(id) ||
      (id && current?.id === id ? current : null) ||
      (id && lines.get(id)?.id ? lines.get(id) : null);
    const line = lines.get(id);
    const source = { ...entity, records: lines };
    const injury = data.injuries.find((i) => i.id === p.id);
    return {
      ...saved,
      source,
      club: t,
      name: person(p),
      reference: p.reference || saved.reference,
      jersey: line?.jersey ?? p.jersey_number,
      position: line?.position || p.primary_position || p.position,
      status: statusOf(profile || p, injury),
      stats: lines.size && entity.total?.games_played !== 0 ? seasonLine(source) : {},
    };
  }
  return { resolve, clubs, persons };
}
export function matches(x, query) {
  return normalize(
    [x.name, x.club?.alias, teams.get(x.club?.alias)?.name, x.position].join(' ')
  ).includes(normalize(query));
}
export function personalized(prefs, data, games, lines) {
  const { resolve } = directory(data);
  const lookup = (kind) =>
    orderedFollows(prefs[kind]).map((item) => {
      const row = resolve(item, kind);
      const matches = games.filter((g) => belongs(row.club, g));
      row.upcoming = matches.filter((g) => stateOf(g) === 'Scheduled');
      row.next = row.upcoming[0];
      row.live = matches.find((g) => active(stateOf(g)));
      row.finals = matches.filter((g) => stateOf(g) === 'Final').reverse();
      if (kind === 'teams') row.results = teamGames(row.finals, item.id);
      else {
        row.box = lines.get(row.live?.id)?.get(row.id);
        row.recent = row.finals
          .flatMap((g) => {
            const stats = lines.get(g.id)?.get(row.id);
            return stats && Number.isFinite(stats.pts) ? [{ ...stats, g }] : [];
          })
          .slice(0, 5)
          .reverse();
        row.avg = mean(row.recent.map((x) => x.pts));
      }
      return row;
    });
  const players = lookup('players'),
    clubs = lookup('teams');
  return { players, clubs, watch: watchlist(games, players, clubs) };
}
export function projections(players, data) {
  if (!players.some((x) => x.next)) return [];
  const league = leagueProfile({
    teams: data.teams,
    feeds: data.teamData,
    standings: data.standings,
  });
  return players.flatMap((row) => {
    if (
      !row.next ||
      !(row.stats.min > 0) ||
      !Number.isFinite(row.stats.pts) ||
      !row.club ||
      ['Out', 'Suspended', 'Inactive'].includes(row.status)
    )
      return [];
    const opp = opponent(row.club, row.next);
    const nextDay = day(Date.parse(row.next.scheduled)),
      last = row.finals[0];
    const gap = last ? nextDay - day(Date.parse(last.scheduled)) : null;
    const rest = gap != null && gap >= 0 && gap <= 10 ? Math.max(0, gap - 1) : null;
    // Box scores include overtime and no quarter splits. Blend only reported
    // fields into the season prior, then use the shared regulation model.
    const raw = { ...row.stats };
    const weight = 0.35 * Math.min(1, row.recent.length / 5);
    for (const key of keys) {
      const sample = row.recent.map((s) => s[key]);
      if (weight && Number.isFinite(raw[key]) && sample.every(Number.isFinite))
        raw[key] += weight * (mean(sample) - raw[key]);
    }
    const player = {
      ...row.source,
      records: new Map([[row.club.id, row.source.records.get(row.club.id)]]),
    };
    const prepared = prepare(player, { log: [], rest, nextDay }, derived(raw));
    if (row.recent.length === 5) prepared.work.recent = mean(row.recent.map((s) => s.min));
    const model = predict(prepared, league, opp.id);
    return Number.isFinite(model.full.pts) ? [{ ...row, model, opp, weight }] : [];
  });
}
// Allocate tenths by largest remainder so the displayed quarters add up.
export function roundedPeriods(model, key) {
  const values = model.quarters.map((q) => q[key] * 10);
  if (!Number.isFinite(model.full[key]) || !values.every(Number.isFinite)) return [];
  const base = values.map(Math.floor);
  const count = Math.round(model.full[key] * 10) - base.reduce((a, b) => a + b, 0);
  const ranked = values.map((v, i) => [i, v - base[i]]).sort((a, b) => b[1] - a[1]);
  for (const [i] of ranked.slice(0, count)) base[i]++;
  return base.map((n) => n / 10);
}
