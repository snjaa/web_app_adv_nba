import { createStore } from './store.js';
export const accountStore = createStore({ user: null });
export const publicRoutes = new Set(['dashboard', 'replays', 'login', 'signup', 'membership']);
export function allowedRoute(id, account = accountStore.get()) {
  return account.user || publicRoutes.has(id) ? id : 'login';
}
