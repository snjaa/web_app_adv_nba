import { createStore, useStore } from './store.js';
import { allowedRoute } from './account.js';
import { changePage } from './transition-manager.js';
const currentRoute = () => location.hash.slice(1) || 'dashboard';
export const routeStore = createStore(currentRoute());
export const useRoute = () => useStore(routeStore);

export function connectRouter() {
  const previous = window.navigate;
  function visit(id, historyEntry = false) {
    const next = allowedRoute(
      document.getElementById(id)?.classList.contains('view') ? id : 'dashboard'
    );
    const from = document.body.dataset.page;
    if (from === next) {
      if (currentRoute() !== next) history.replaceState(null, '', '#' + next);
      routeStore.set(next);
      return;
    }
    changePage(from, next, () => {
      if (!historyEntry && currentRoute() !== next) {
        if (history.state?.sheetDepth) history.replaceState(null, '', '#' + next);
        else history.pushState(null, '', '#' + next);
      }
      previous(next);
      routeStore.set(next);
    });
    if (!['login', 'signup'].includes(next)) {
      const page = document.getElementById(next);
      page.tabIndex = -1;
      page.focus({ preventScroll: true });
    }
  }
  window.navigate = (id) => visit(id);
  const update = () => {
    if (currentRoute() !== 'main-content') visit(currentRoute(), true);
  };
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
