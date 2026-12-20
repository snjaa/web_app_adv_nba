import { createStore, useStore } from './store.js';
const currentRoute = () => location.hash.slice(1) || 'dashboard';
export const routeStore = createStore(currentRoute());
export const useRoute = () => useStore(routeStore);
/** Wrap the site's existing navigation so components can subscribe to route changes. */
export function connectRouter() {
  const previous = window.navigate;
  window.navigate = (id) => {
    // The legacy router replaces hashes. Keep Home in history on explicit
    // auth entry, without adding entries when handling back/forward.
    if (
      currentRoute() === 'dashboard' &&
      routeStore.get() === 'dashboard' &&
      (id === 'login' || id === 'signup')
    )
      history.pushState(null, '', '#' + id);
    previous(id);
    routeStore.set(currentRoute());
  };
  const update = () => routeStore.set(currentRoute());
  window.addEventListener('hashchange', update);
  update();
  return () => {
    window.removeEventListener('hashchange', update);
    window.navigate = previous;
  };
}
export function navigate(id) {
  window.navigate(id);
}
