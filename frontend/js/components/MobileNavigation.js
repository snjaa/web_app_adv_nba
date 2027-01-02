import { dockScroll } from '../core/scroll-direction.js';
import { routeStore } from '../core/router.js';
import { reduced } from '../core/transition-manager.js';
import { icon } from './NavigationIcon.js';

export const mobile = matchMedia('(max-width: 950px)');
export function mountDock(nav, signal) {
  const scroll = dockScroll(),
    viewport = window.visualViewport;
  let frame,
    height,
    swipe,
    keyboard = false;
  const on = (node, event, fn) => node?.addEventListener(event, fn, { passive: true, signal });
  function update(show = false) {
    frame = 0;
    if (!mobile.matches) {
      nav.classList.remove('dock-away');
      return;
    }
    const root = document.documentElement;
    const current = root.scrollHeight;
    const changed = height !== current;
    height = current;
    const frozen =
      changed ||
      swipe?.horizontal ||
      document.body.classList.contains('rs-lock') ||
      document.querySelector('dialog[open],.iq-popup:not([hidden])');
    const force = show || nav.matches(':has(:focus-visible)');
    const away = scroll(
      scrollY,
      height - root.clientHeight,
      force ? 'show' : frozen ? 'pause' : 'scroll'
    );
    nav.classList.toggle('dock-away', keyboard || away);
  }
  function reveal() {
    cancelAnimationFrame(frame);
    update(true);
  }
  function schedule() {
    if (mobile.matches && !frame) frame = requestAnimationFrame(() => update());
  }
  function input() {
    const field = document.activeElement?.matches(
      'input:not([type=range],[type=checkbox],[type=radio]), textarea, [contenteditable=true]'
    );
    const next = !!(field && mobile.matches && viewport && viewport.height < innerHeight - 110);
    if (next !== keyboard) {
      keyboard = next;
      reveal();
    }
  }
  // Absorb layout shifts without losing the first deliberate scroll after loading.
  const layout = new ResizeObserver(schedule);
  layout.observe(document.body);
  on(window, 'scroll', schedule);
  on(window, 'touchstart', (e) => {
    const point = e.touches[0];
    swipe = mobile.matches && point ? { x: point.clientX, y: point.clientY } : null;
  });
  on(window, 'touchmove', (e) => {
    if (!swipe || swipe.horizontal !== undefined) return;
    const dx = Math.abs(e.touches[0].clientX - swipe.x),
      dy = Math.abs(e.touches[0].clientY - swipe.y);
    if (Math.max(dx, dy) > 6) swipe.horizontal = dx > dy;
  });
  const release = () => {
    swipe = null;
  };
  on(window, 'touchend', release);
  on(window, 'touchcancel', release);
  on(viewport, 'resize', input);
  on(document, 'focusin', input);
  on(document, 'focusout', () => queueMicrotask(input));
  on(nav, 'focusin', reveal);
  on(nav, 'click', reveal);
  on(mobile, 'change', () => {
    input();
    reveal();
  });
  on(window, 'pageshow', reveal);
  const off = routeStore.subscribe(reveal);
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    layout.disconnect();
    off();
  });
  reveal();
}

// Only the grab area owns this gesture. Tables and the scrollable body keep native panning.
export function swipeDown(handle, dismiss) {
  let start;
  handle.addEventListener('pointerdown', (e) => {
    if (!mobile.matches || e.pointerType === 'mouse' || !e.isPrimary || e.target.closest('button'))
      return;
    start = { x: e.clientX, y: e.clientY };
    handle.setPointerCapture(e.pointerId);
  });
  handle.addEventListener('pointercancel', () => {
    start = null;
  });
  handle.addEventListener('pointerup', (e) => {
    if (!start) return;
    const dy = e.clientY - start.y,
      dx = e.clientX - start.x;
    start = null;
    if (dy > 55 && dy > Math.abs(dx) * 1.5) dismiss();
  });
}

// Same-URL entries let Back unwind a roster profile before closing its team.
export function sheetHistory(back) {
  let depth = 0,
    url;
  function pop() {
    if (!depth) return;
    const to = location.href === url ? history.state?.sheetDepth || 0 : 0;
    while (depth > to) {
      depth--;
      back();
    }
    if (!depth) window.removeEventListener('popstate', pop);
  }
  return {
    push() {
      if (!depth && !mobile.matches) return;
      url = location.href;
      history.pushState({ sheetDepth: ++depth }, '', url);
      if (depth === 1) window.addEventListener('popstate', pop);
    },
    leave(all = true) {
      if (!depth) return;
      const count = all ? depth : 1;
      depth -= count;
      if (!depth) window.removeEventListener('popstate', pop);
      if (location.href === url && history.state?.sheetDepth) history.go(-count);
    },
    discard() {
      depth = 0;
      window.removeEventListener('popstate', pop);
    },
  };
}

export function sheet(title) {
  const dialog = document.createElement('dialog'),
    head = document.createElement('header');
  dialog.className = 'mobile-sheet';
  dialog.setAttribute('aria-label', title);
  const exit = document.createElement('button');
  exit.type = 'button';
  exit.setAttribute('aria-label', 'Close ' + title);
  exit.append(icon('close'));
  head.append(title, exit);
  dialog.append(head);
  const stack = sheetHistory(() => dismiss(false));
  let animation;
  function dismiss(unwind = true) {
    if (!dialog.open || animation) return;
    if (unwind) stack.leave();
    if (reduced.matches) return dialog.close();
    animation = dialog.animate([{ transform: 'none' }, { transform: 'translateY(100%)' }], {
      duration: 190,
      easing: 'ease-in',
    });
    animation.onfinish = () => {
      animation = null;
      dialog.close();
    };
  }
  exit.onclick = () => dismiss();
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      dismiss();
    }
  });
  dialog.oncancel = (e) => {
    e.preventDefault();
    dismiss();
  };
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) dismiss();
  });
  swipeDown(head, () => dismiss());
  return {
    dialog,
    open() {
      dialog.showModal();
      stack.push();
    },
    close(navigating = false) {
      animation?.cancel();
      animation = null;
      if (navigating) stack.discard();
      else stack.leave();
      dialog.close();
    },
  };
}
