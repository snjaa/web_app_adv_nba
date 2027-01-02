import { mountAnimatedTabs } from './components/AnimatedTabs.js';
import { mountNavigation } from './components/Navigation.js';
import { loader, busyButton } from './components/LoadingIndicator.js';
import { h, createRoot, element } from './core/runtime.js';
import { PlayerCard } from './components/PlayerCard.js';
import { Hero } from './components/Hero.js';
import { Header } from './components/Header.js';
import { AuthPage } from '../pages/auth/AuthPage.js';
import { mountAuthStage } from '../pages/auth/AuthStage.js';
import * as UI from './components/ui.js';
import { auth, request } from './services/api.js';
import { accountStore } from './core/account.js';
import { takePending } from './core/preference-writer.js';
import { initialPreferences, applyTheme, preferences } from './core/theme.js';
import { connectRouter, routeStore } from './core/router.js';

// Static components shared with the event-driven NBA visualization engines.
window.CourtUI = { ...UI, PlayerCard, Hero, element, h };
createRoot(document.querySelector('.masthead')).render(h(Header));

try {
  const cached = localStorage.getItem('court-appearance') || localStorage.getItem('court-guest');
  if (cached) applyTheme(preferences(JSON.parse(cached)));
} catch {
  /* Account settings remain authoritative. */
}
const startup = loader('Loading Courtside IQ…', { size: 'xl', className: 'dribble-start' });
document.body.append(startup);
document.querySelector('.app')?.setAttribute('aria-busy', 'true');

// Initialize account state before route guards and page engines.
try {
  const account = await request('/api/account').catch(() => ({ user: null }));
  const pending = takePending(account.user);
  accountStore.set({ ...account, pending });
  applyTheme(pending ? preferences(pending) : initialPreferences(account));
  for (const file of [
    'shell/nba-identity.js',
    'shell/studio.js',
    'pages/live-replay/nba-center.js',
    'pages/data-explorer/nba-platform.js',
    'pages/membership/club.js',
    'pages/home/personal.js',
  ])
    await import(`../${file}`);
  connectRouter();
  mountNavigation();
  mountAnimatedTabs();
  const arena = document.getElementById('arena');
  // Keep the mounted room and both connections across tab navigation.
  let leaveArena,
    owner,
    loadingArena = false;
  async function visitArena() {
    const user = accountStore.get().user;
    const key = user?.id || user?.email;
    if (owner !== key) {
      leaveArena?.();
      leaveArena = null;
      arena.replaceChildren();
      owner = key;
    }
    if (routeStore.get() !== 'arena' || !user || leaveArena || loadingArena) return;
    loadingArena = true;
    arena.replaceChildren();
    arena.append(loader('Opening Arena…', { size: 'xl' }));
    try {
      if (!document.getElementById('arena-style')) {
        const style = document.createElement('link');
        style.rel = 'stylesheet';
        style.id = 'arena-style';
        style.href = 'pages/arena/arena.css';
        document.head.append(style);
      }
      const { mount } = await import('../pages/arena/ArenaHome.js');
      if (owner === key) leaveArena = mount(arena);
    } catch {
      if (owner === key) arena.textContent = 'Arena could not load. Refresh to try again.';
    } finally {
      loadingArena = false;
      if (owner !== key) visitArena();
    }
  }
  accountStore.subscribe(visitArena);
  routeStore.subscribe(visitArena);
  visitArena();
  window.navigate(location.hash.slice(1) || 'dashboard');
  const stage = mountAuthStage();
  const forms = ['login', 'signup'].map((mode) => ({
    mode,
    root: createRoot(document.querySelector('#' + mode + ' .auth-mount')),
  }));
  let revision = 0;
  function renderForms() {
    for (const { mode, root } of forms)
      root.render(h(AuthPage, { mode, key: revision, onAuthenticated }));
  }
  async function onAuthenticated(mode, current) {
    accountStore.set({ ...current, pending: takePending(current.user) });
    if (location.hash === '#' + mode) window.navigate('dashboard');
    await stage.whenIdle();
    // Dispose both forms, including any credentials and verification timers.
    revision++;
    renderForms();
  }
  renderForms();
  document.addEventListener('click', async (event) => {
    const button = event.target.closest('.sign-out');
    if (!button) return;
    event.preventDefault();
    if (button.disabled) return;
    const finish = busyButton(button, 'Signing out…');
    try {
      await window.CourtPersonal?.flush();
      await auth.signOut();
      accountStore.set({ user: null });
      history.replaceState(null, '', '/#dashboard');
      location.reload();
    } catch (error) {
      alert(error.message);
    } finally {
      finish();
    }
  });
} catch (error) {
  const p = document.createElement('p');
  p.setAttribute('role', 'alert');
  p.textContent = error.message + ' — Check the server and reload.';
  document.body.prepend(p);
  console.error(error);
} finally {
  startup.remove();
  document.querySelector('.app')?.setAttribute('aria-busy', 'false');
  document.documentElement.removeAttribute('data-starting');
}
