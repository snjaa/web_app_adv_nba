import { h, useEffect, useMemo, useRef, useState } from '../core/runtime.js';
import { routeStore } from '../core/router.js';

const duration = 3000;

// A click (including a synthetic keyboard click) never invokes the action.
// Only an uninterrupted sequence of animation frames can complete the hold.
export function HoldToDelete({ icon, onComplete, disabled }) {
  const button = useRef();
  const overlayIcon = useMemo(() => icon.cloneNode(true), [icon]);
  const [label, setLabel] = useState('Hold to delete');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const node = button.current;
    if (disabled || busy) return;
    const controller = new AbortController();
    const listen = (target, type, fn) =>
      target.addEventListener(type, fn, { signal: controller.signal });
    let hold, frame;
    function cancel() {
      if (!hold) return;
      hold = null;
      cancelAnimationFrame(frame);
      node.classList.remove('holding');
      node.style.removeProperty('--progress');
      setLabel('Hold to delete');
    }
    function tick() {
      if (!hold) return;
      if (document.hidden || !node.isConnected || !node.getClientRects().length) return cancel();
      const elapsed = performance.now() - hold.start;
      node.style.setProperty('--progress', Math.min(100, (elapsed / duration) * 100) + '%');
      if (elapsed < duration) {
        setLabel('Hold for ' + Math.ceil((duration - elapsed) / 1000) + 's');
        frame = requestAnimationFrame(tick);
        return;
      }
      hold = null;
      node.classList.remove('holding');
      node.disabled = true;
      setBusy(true);
      setLabel('Deleting...');
      onComplete().catch((err) => {
        node.style.removeProperty('--progress');
        setLabel('Hold to delete');
        setBusy(false);
        setError(err.message || 'Could not delete your account. Please try again.');
      });
    }
    function start(source) {
      if (node.disabled || hold || document.hidden) return;
      setError('');
      hold = { ...source, start: performance.now() };
      node.classList.add('holding');
      tick();
    }
    listen(node, 'pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      start({ pointer: event.pointerId });
    });
    // Touch devices implicitly capture the pointer, suppressing pointerleave.
    listen(node, 'pointermove', (event) => {
      if (hold?.pointer !== event.pointerId) return;
      const rect = node.getBoundingClientRect();
      if (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      )
        cancel();
    });
    for (const type of ['pointercancel', 'lostpointercapture', 'pointerleave']) {
      listen(node, type, (event) => {
        if (hold?.pointer === event.pointerId) cancel();
      });
    }
    listen(node, 'contextmenu', (event) => event.preventDefault());
    listen(node, 'keydown', (event) => {
      if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (!event.repeat) start({ key: event.key });
    });
    listen(window, 'keyup', (event) => {
      if (event.key === hold?.key) cancel();
    });
    listen(node, 'blur', cancel);
    listen(window, 'pointerup', (event) => {
      if (event.pointerId === hold?.pointer) cancel();
    });
    for (const type of ['blur', 'pagehide', 'hashchange', 'popstate']) listen(window, type, cancel);
    listen(document, 'visibilitychange', cancel);
    const unsubscribe = routeStore.subscribe(cancel);
    return () => {
      cancel();
      unsubscribe();
      controller.abort();
    };
  }, [disabled, busy, onComplete]);

  return h(
    'div',
    { className: 'fan-remove' },
    h(
      'button',
      {
        type: 'button',
        ref: button,
        className: 'fan-btn',
        'data-delete': '',
        'aria-label': 'Hold to delete account for 3 seconds',
        'aria-busy': busy,
        disabled: busy || disabled,
      },
      h('span', null, icon, label),
      h('span', { className: 'fan-fill-progress', 'aria-hidden': 'true' }, overlayIcon, label)
    ),
    h('span', { className: 'fan-feedback fan-error', role: 'alert' }, error)
  );
}
