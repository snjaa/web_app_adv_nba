import { useEffect, useState } from './runtime.js';
export function createStore(initial) {
  let state = initial;
  const listeners = new Set();
  return {
    get: () => state,
    set(next) {
      const value = typeof next === 'function' ? next(state) : next;
      if (Object.is(value, state)) return;
      state = value;
      listeners.forEach((fn) => fn());
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
export function useStore(store) {
  const [value, set] = useState(store.get);
  useEffect(() => {
    const update = () => set(store.get());
    const unsubscribe = store.subscribe(update);
    update();
    return unsubscribe;
  }, [store]);
  return value;
}
