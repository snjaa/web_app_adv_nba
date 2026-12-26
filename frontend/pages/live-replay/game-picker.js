const eastern = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export const gameDate = (value) => eastern.format(new Date(value));
const teamKey = (t) => t.alias || t.id || t.name;
const inPlay = (g) => ['inprogress', 'halftime'].includes(g.status);
export function gameDays(games, team = '', live = false) {
  const days = new Map();
  for (const game of games) {
    if (!game.id || !game.home || !game.away || !Number.isFinite(Date.parse(game.scheduled)))
      continue;
    if (
      !['closed', 'complete', 'final', 'completed'].includes(game.status) &&
      !(live && inPlay(game))
    )
      continue;
    if (team && ![teamKey(game.home), teamKey(game.away)].includes(team)) continue;
    const date = gameDate(game.scheduled);
    if (!days.has(date)) days.set(date, []);
    days.get(date).push(game);
  }
  return new Map([...days].sort(([a], [b]) => b.localeCompare(a)));
}

const cache = new Map();
export async function seasonFeed(api, season, stage, signal) {
  const key = season + stage;
  let entry = cache.get(key);
  if (!entry || entry.signal?.aborted || entry.until < Date.now()) {
    const task = api({ type: 'season-schedule', season, stage }, signal).then(
      (r) => r.data.games || []
    );
    entry = { task, signal, until: Date.now() + 300000 };
    if (cache.size >= 6) cache.delete(cache.keys().next().value);
    cache.set(key, entry);
    task.then(
      () => {
        entry.signal = null;
      },
      () => {
        if (cache.get(key) === entry) cache.delete(key);
      }
    );
  }
  return entry.task;
}
