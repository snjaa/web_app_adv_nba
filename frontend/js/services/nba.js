import { request } from './api.js';
// Shared, bounded request cache. Failed requests may be retried.
export function createNBAClient(seasonParameters, delay = 1050) {
  const cache = new Map();
  let queue = Promise.resolve();
  function api(type, extra = {}, seasonal = false) {
    const params = { type, ...extra, ...(seasonal ? seasonParameters() : {}) };
    const key = JSON.stringify(params),
      hit = cache.get(key);
    if (hit && hit.until > Date.now()) return hit.promise;
    const direct = ['profile', 'roster'].includes(type);
    const promise = (direct ? Promise.resolve() : queue).then(() =>
      request('/api/nba?' + new URLSearchParams(params))
    );
    if (!direct)
      queue = promise
        .catch(() => {})
        .then(() => new Promise((resolve) => setTimeout(resolve, delay)));
    while (cache.size >= 100) cache.delete(cache.keys().next().value);
    const entry = { promise, until: Infinity };
    cache.set(key, entry);
    promise.then(
      () => {
        entry.until = Date.now() + 60000;
      },
      () => {
        if (cache.get(key) === entry) cache.delete(key);
      }
    );
    return promise;
  }
  api.clear = () => cache.clear();
  return api;
}
