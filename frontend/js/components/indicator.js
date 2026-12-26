import { reduced } from '../core/transition-manager.js';
export const ease = 'cubic-bezier(.22,1,.36,1)';

// Start at the current visual bounds, even when interrupted mid-flight.
export function slideMarker(
  marker,
  nav,
  bounds,
  r,
  x,
  prior,
  animate,
  duration = 385,
  easing = ease
) {
  marker.style.width = r.width + 'px';
  const translate = (x, k = 1) => 'translate3d(' + x + 'px,0,0) scaleX(' + k + ')';
  marker.style.transform = translate(x);
  if (animate && prior?.width && !reduced.matches && marker.animate) {
    const start = prior.left - bounds.left + nav.scrollLeft;
    const keys = [{ transform: translate(start, prior.width / r.width) }];
    if (Math.abs(start - x) > 180) {
      const w = (prior.width + r.width) * 0.54;
      keys.push({
        offset: 0.5,
        transform: translate((start + x + prior.width / 2 - w) / 2, w / r.width),
      });
    }
    keys.push({ transform: translate(x) });
    return marker.animate(keys, { duration, easing });
  }
}
