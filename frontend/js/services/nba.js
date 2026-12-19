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
    const direct = ['availability', 'upcoming', 'recent-performances'].includes(type);
    let pace = false;
    const promise = (direct ? Promise.resolve() : queue).then(() =>
      request('/api/nba?' + new URLSearchParams(params), undefined, {
        onResponse: (r) => {
          pace = !r.ok || r.headers.get('X-NBA-Cache') === 'provider';
        },
      })
    );
    if (!direct)
      queue = promise
        .catch(() => {})
        .then(() => (pace ? new Promise((resolve) => setTimeout(resolve, delay)) : undefined));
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
  api.clearCache = () => cache.clear();
  return api;
}
