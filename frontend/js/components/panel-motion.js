import { reduced } from '../core/transition-manager.js';
import { ease } from './indicator.js';

// A short-lived, inert visual layer lets the real panel update synchronously.
// Never re-dispatch clicks, mount a component twice or copy a live media tree.
function snapshot(node) {
  const rect = node.getBoundingClientRect(),
    host = node.parentElement;
  if (
    !rect.width ||
    rect.bottom < 0 ||
    rect.top > innerHeight ||
    node.querySelector('video,iframe,script,object,form,canvas,[data-tabs]') ||
    node.getElementsByTagName('*').length > 600
  )
    return;
  const parent = host.getBoundingClientRect();
  const old = node.cloneNode(true);
  if (node instanceof HTMLCanvasElement) {
    if (!node.width || !node.height) return;
    old.getContext('2d')?.drawImage(node, 0, 0);
  }
  old.inert = true;
  old.dataset.tabExit = '';
  old.setAttribute('aria-hidden', 'true');
  old.removeAttribute('id');
  old.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  const { scrollTop, scrollLeft } = node;
  return () => {
    if (!host.isConnected) return;
    Object.assign(old.style, {
      position: 'absolute',
      zIndex: 2,
      pointerEvents: 'none',
      margin: '0',
      left: rect.left - parent.left + host.scrollLeft - host.clientLeft + 'px',
      top: rect.top - parent.top + host.scrollTop - host.clientTop + 'px',
      width: rect.width + 'px',
      height: Math.min(rect.height, innerHeight - rect.top) + 'px',
      overflow: 'hidden',
    });
    host.append(old);
    old.scrollTo(scrollLeft, scrollTop);
    return old;
  };
}

export function panelMotion(panels) {
  let pending = [],
    expiry;
  const running = new Set();
  const layers = new Set();
  function cancel() {
    clearTimeout(expiry);
    pending = [];
    for (const animation of running) animation.cancel();
    running.clear();
    for (const layer of layers) layer.remove();
    layers.clear();
  }
  function move(node, dx, exit, fromHeight) {
    const frames = [
      { opacity: 0, translate: dx + 'px 0' },
      { opacity: 1, translate: '0 0' },
    ];
    if (
      fromHeight &&
      node.matches('.lc-rows,[role=tabpanel],.rs-games') &&
      Math.abs(fromHeight - node.offsetHeight) > 1
    ) {
      frames[0].height = fromHeight + 'px';
      frames[1].height = node.offsetHeight + 'px';
      frames[0].overflow = frames[1].overflow = 'clip';
    }
    const animation = node.animate(exit ? frames.reverse() : frames, {
      duration: exit ? 185 : 305,
      easing: ease,
    });
    running.add(animation);
    animation.oncancel = animation.onfinish = () => {
      running.delete(animation);
      if (exit) {
        node.remove();
        layers.delete(node);
      }
    };
  }
  return {
    cancel,
    capture() {
      cancel();
      if (!panels || reduced.matches || !Element.prototype.animate) return;
      pending = Array.from(panels() || [])
        .slice(0, 6)
        .map((node) => ({ height: node.offsetHeight, show: snapshot(node) }));
      expiry = setTimeout(() => {
        pending = [];
      }, 350);
    },
    enter(direction) {
      if (!panels || reduced.matches || !Element.prototype.animate) {
        cancel();
        return;
      }
      const saved = pending;
      cancel();
      const targets = Array.from(panels() || []).filter((node) => !node.closest('[data-tab-exit]'));
      for (const { show } of saved) {
        const old = show?.();
        if (old) {
          layers.add(old);
          move(old, -16 * direction, true);
        }
      }
      for (const [i, node] of targets.entries())
        if (node.offsetWidth) move(node, 16 * direction, false, saved[i]?.height);
    },
  };
}
