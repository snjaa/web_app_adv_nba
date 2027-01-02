// The API stores a complete snapshot. Never send two competing replacements.
// Coalesce clicks while a write is pending, including changes to favorites.
export function preferenceWriter(initial, persist, notify, delay = 160) {
  let saved = initial,
    latest = initial,
    timer,
    writing = false;
  const waiters = new Set();
  function done() {
    for (const resolve of waiters) resolve();
    waiters.clear();
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  async function flush() {
    clearTimeout(timer);
    if (writing) return;
    if (same(latest, saved)) {
      notify(saved, 'saved');
      return;
    }
    writing = true;
    const submitted = latest;
    try {
      await persist(submitted);
      saved = submitted;
    } catch (error) {
      if (error?.current || error?.expired) {
        latest = saved = error.current || saved;
        notify(saved, 'error', error);
        return;
      }
      if (same(latest, submitted)) {
        latest = saved;
        notify(saved, 'error');
        return;
      }
      // A later snapshot still includes the unsaved edits. Try it once.
    } finally {
      writing = false;
      if (same(latest, saved)) done();
    }
    if (same(latest, saved)) notify(saved, 'saved');
    else flush();
  }
  function update(next, immediate = false) {
    if (same(next, latest)) return;
    latest = next;
    notify(next, 'pending');
    clearTimeout(timer);
    if (immediate || same(next, saved)) flush();
    else timer = setTimeout(flush, delay);
  }
  return {
    update,
    flush,
    async drain() {
      flush();
      if (writing) await new Promise((resolve) => waiters.add(resolve));
    },
  };
}

// A reload may read the account before its final keepalive POST reaches D1.
// Carry only unfinished work across that navigation, scoped to this tab and user.
const pendingKey = 'court-pending-write';
export function rememberPending(user, value) {
  const owner = user?.email || user?.id;
  if (!owner) return;
  try {
    sessionStorage.setItem(
      pendingKey,
      JSON.stringify({ owner, value, expires: Date.now() + 30000 })
    );
  } catch {
    /* Storage may be disabled. The keepalive request still runs. */
  }
}
export function takePending(user) {
  try {
    const pending = JSON.parse(sessionStorage.getItem(pendingKey));
    sessionStorage.removeItem(pendingKey);
    if (
      pending?.owner &&
      pending.owner === (user?.email || user?.id) &&
      pending.expires > Date.now()
    )
      return pending.value;
  } catch {
    /* Private storage may be unavailable. */
  }
}
