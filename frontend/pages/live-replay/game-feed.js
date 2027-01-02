export const cache = new Map();
// Pace uncached game reads for trial accounts, including quick changes of matchup.
let nextRead = 0;
export async function pace(signal) {
  signal.throwIfAborted();
  while (nextRead > Date.now()) {
    await new Promise((resolve) => setTimeout(resolve, nextRead - Date.now()));
    signal.throwIfAborted();
  }
  nextRead = Date.now() + 1050;
}
export async function detail(api, type, id, signal) {
  const key = type + id;
  if (cache.has(key)) return cache.get(key);
  await pace(signal);
  if (cache.has(key)) return cache.get(key);
  const { data } = await api({ type, game: id }, signal);
  if (
    !data ||
    (data.id && data.id !== id) ||
    (type === 'pbp' && !data.periods?.some((p) => p.events?.length))
  )
    throw Error('No recorded plays are available for this matchup.');
  if (!['complete', 'closed', 'completed', 'final'].includes(data.status)) return data;
  if (cache.size >= 32) cache.delete(cache.keys().next().value);
  cache.set(key, data);
  return data;
}

// The replay library is lazy loaded on first navigation.
let queued;
export function queueReplay(game, year, stage) {
  queued = { game, year, stage };
}
export function takeReplay() {
  const next = queued;
  queued = null;
  return next;
}

let liveTarget;
export function queueLive(game, year, stage) {
  liveTarget = { game, year, stage };
}
export function takeLive() {
  const target = liveTarget;
  liveTarget = null;
  return target;
}
