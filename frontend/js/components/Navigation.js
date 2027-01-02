import { mobile, sheet, mountDock } from './MobileNavigation.js';
import { slideMarker } from './indicator.js';
import { routeStore } from '../core/router.js';
import { explore, reduced, settle, watchTransitions } from '../core/transition-manager.js';
import { setupThemes } from './ThemePopover.js';

function indicator(nav) {
  const marker = nav.querySelector('.iq-indicator');
  let active, travel;
  return (animate = false) => {
    const id = routeStore.get();
    const target = explore.includes(id)
      ? nav.querySelector('#iq-explore')
      : Array.from(nav.children).find((b) => b.dataset.nav === id);
    if (!target || !nav.offsetWidth) {
      travel?.cancel();
      marker.hidden = true;
      active = null;
      return;
    }
    const r = target.getBoundingClientRect(),
      bounds = nav.getBoundingClientRect();
    const x = r.left - bounds.left + nav.scrollLeft;
    const prior = active && marker.getBoundingClientRect();
    const moved = active !== target;
    active = target;
    travel?.cancel();
    marker.hidden = false;
    travel = slideMarker(marker, nav, bounds, r, x, prior, animate && moved);
    if (r.left < bounds.left || r.right > bounds.right)
      nav.scrollTo({
        left: x + (r.width - bounds.width) / 2,
        behavior: animate && !reduced.matches ? 'smooth' : 'instant',
      });
  };
}
export function mountNavigation() {
  const header = document.querySelector('.iq-header'),
    nav = header.querySelector('.iq-tabs');
  const move = indicator(nav),
    button = header.querySelector('#iq-customize'),
    user = header.querySelector('#iq-user'),
    more = header.querySelector('#iq-explore');
  const panelOf = (b) => document.getElementById(b.getAttribute('aria-controls'));
  const theme = panelOf(button),
    menu = panelOf(more);
  const controller = new AbortController(),
    { signal } = controller;
  const on = (el, type, fn) => el.addEventListener(type, fn, { signal });
  watchTransitions(signal);
  mountDock(nav, signal);
  const exploreSheet = sheet('Explore');
  header.append(exploreSheet.dialog);
  const restoreMenu = () => {
    menu.hidden = true;
    if (menu.parentNode === exploreSheet.dialog) header.append(menu);
    more.setAttribute('aria-expanded', 'false');
  };
  on(exploreSheet.dialog, 'close', () => {
    if (!exploreSheet.dialog.open) restoreMenu();
  });
  on(mobile, 'change', () => {
    if (exploreSheet.dialog.open) exploreSheet.close();
    else close(false);
  });
  let trigger, closing, drag;
  function position() {
    if (!trigger) return;
    const panel = panelOf(trigger),
      r = trigger.getBoundingClientRect(),
      cx = (r.left + r.right) / 2;
    const width = panel.offsetWidth,
      top = r.bottom + 10;
    const left = Math.max(8, Math.min(innerWidth - width - 12, cx - width * 0.78));
    panel.style.setProperty('--x', left + 'px');
    panel.style.setProperty('--y', top + 'px');
    panel.style.setProperty('--origin', Math.max(0, Math.min(width, cx - left)) + 'px');
  }
  function close(restore = true, soft = false) {
    if (!trigger) return;
    const b = trigger,
      panel = panelOf(b);
    if (panel === theme && document.documentElement.hasAttribute('data-theme-reveal')) settle();
    trigger = null;
    drag = null;
    b.setAttribute('aria-expanded', 'false');
    if (restore) b.focus({ preventScroll: true });
    if (soft && !reduced.matches && panel.animate) {
      panel.inert = true;
      const sheet = panel === theme && matchMedia('(max-width:600px)').matches;
      const anim = (closing = panel.animate(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: sheet ? 'translateY(100%)' : 'translateY(-6px) scale(.98)' },
        ],
        { duration: 155, easing: 'ease-in' }
      ));
      const finish = () => {
        if (closing === anim) {
          closing = null;
          panel.hidden = true;
          panel.inert = false;
        }
      };
      return anim.finished.then(finish, finish);
    }
    panel.hidden = true;
  }
  const prepare = setupThemes(theme, close, signal);
  function open(b, focusLast = false) {
    close(false);
    if (closing) {
      closing.cancel();
      closing = null;
      theme.hidden = true;
      theme.inert = false;
    }
    if (b === more && mobile.matches) {
      exploreSheet.dialog.append(menu);
      menu.hidden = false;
      more.setAttribute('aria-expanded', 'true');
      exploreSheet.open();
      return;
    }
    trigger = b;
    const panel = panelOf(b);
    panel.hidden = false;
    b.setAttribute('aria-expanded', 'true');
    if (b === button) prepare();
    position();
    const target =
      b !== button
        ? Array.from(panel.querySelectorAll('button')).at(focusLast ? -1 : 0)
        : panel.querySelector('.iq-dismiss');
    target.focus({ preventScroll: true });
  }
  for (const b of [button, more, user]) {
    on(b, 'click', () => (trigger === b ? close() : open(b)));
    on(b, 'keydown', (e) => {
      if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        open(b, e.key === 'ArrowUp');
      }
    });
  }
  on(document, 'pointerdown', (e) => {
    // During a root capture, clicks on the popover can target the document instead.
    if (
      trigger === button &&
      e.target === document.documentElement &&
      e.target.hasAttribute('data-theme-reveal')
    ) {
      const r = theme.getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom)
        return;
    }
    if (trigger && !panelOf(trigger).contains(e.target) && !trigger.contains(e.target))
      close(false);
  });
  on(document, 'focusin', (e) => {
    if (trigger && !panelOf(trigger).contains(e.target) && !trigger.contains(e.target))
      close(false);
  });
  on(document, 'keydown', (e) => {
    if (!trigger) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (trigger === button) return;
    const items = Array.from(panelOf(trigger).querySelectorAll('button')),
      i = items.indexOf(document.activeElement);
    const n = {
      ArrowDown: (i + 1) % items.length,
      ArrowUp: (i + items.length - 1) % items.length,
      Home: 0,
      End: items.length - 1,
    }[e.key];
    if (Number.isInteger(n)) {
      e.preventDefault();
      items[n].focus();
    }
  });
  on(panelOf(user), 'click', (event) => {
    if (trigger === user && event.target.closest('button')) close(false);
  });
  on(menu, 'click', (e) => {
    const target = e.target.closest('button');
    if (!target) return;
    // A different route has already closed the sheet in the route subscription.
    if (exploreSheet.dialog.open) exploreSheet.close();
    else close();
  });
  on(theme, 'touchstart', (e) => {
    drag = e.target.closest('.iq-pop-head') ? e.touches[0].clientY : null;
  });
  on(theme, 'touchend', (e) => {
    if (drag != null && e.changedTouches[0].clientY - drag > 55) close(true, true);
    drag = null;
  });
  on(nav, 'scroll', position);
  const sync = (animate) => {
    const current = explore.includes(routeStore.get());
    if (current) more.setAttribute('aria-current', 'page');
    else more.removeAttribute('aria-current');
    move(animate);
  };
  const resize = () => {
    move();
    position();
  };
  const observer = new ResizeObserver(resize);
  for (const el of [nav, ...nav.querySelectorAll('button'), header]) observer.observe(el);
  on(window, 'resize', resize);
  on(document, 'visibilitychange', resize);
  on(reduced, 'change', resize);
  document.fonts.ready.then(() => {
    if (!signal.aborted) resize();
  });
  const unsubscribe = routeStore.subscribe(() => {
    if (exploreSheet.dialog.open) exploreSheet.close(true);
    close(false);
    sync(true);
  });
  sync(false);
  return () => {
    if (exploreSheet.dialog.open) exploreSheet.close();
    restoreMenu();
    exploreSheet.dialog.remove();
    controller.abort();
    observer.disconnect();
    unsubscribe();
    closing?.cancel();
  };
}
