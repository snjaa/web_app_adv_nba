import { lerp, clamp, sub, len, mix } from './math.js';
// Feet, seconds, y up. End constraints come from the play rather than the simulated collision.
export const gravity = 32.174,
  radius = 0.393;
export const hoop = (e) => [e.right ? 88.75 : 5.25, 10, 0];
export function impact(e) {
  const p = hoop(e);
  if (!e.shot.made) {
    p[0] += (e.right ? -1 : 1) * 0.69;
    p[2] = e.i % 2 ? 0.24 : -0.24;
  }
  return p;
}
export function flightTime(e, from) {
  if (!e.shot) return 0;
  const range = len(sub(hoop(e), from));
  if (e.tags.includes('dunk')) return 0.155;
  if (e.tags.includes('layup')) return 0.53;
  if (e.shot.type === 'freethrow') return 0.87;
  return clamp(0.5 + range / 34, e.shot.three_point_shot ? 1.12 : 0.65, 1.82);
}
export function arc(from, to, duration, t) {
  if (t >= duration) return to.slice();
  const u = clamp(t / duration),
    p = lerp(from, to, u);
  p[1] += 0.5 * gravity * duration * duration * u * (1 - u);
  return p;
}
export function shotPath(e, start, duration, t) {
  const end = impact(e);
  if (
    e.shot.made &&
    (/bank|off glass/.test(e.tags) || (e.segment && e.shot.shot_type === 'Layup')) &&
    duration > 0.42
  ) {
    const glass = [e.right ? 89.55 : 4.45, 11.06, 0.38],
      hit = duration - 0.17;
    return t <= hit ? arc(start, glass, hit, t) : arc(glass, end, 0.17, t - hit);
  }
  return arc(start, end, duration, t);
}
export function passPath(from, to, duration, t, type) {
  const u = clamp(t / duration);
  if (type === 'bounce') {
    const hit = lerp(from, to, 0.53);
    hit[1] = radius;
    return u < 0.53
      ? arc(from, hit, duration * 0.53, t)
      : arc(hit, to, duration * 0.47, t - duration * 0.53);
  }
  return arc(from, to, duration, t);
}
export function carom(e, to, duration, t) {
  const a = impact(e);
  if (!e.shot.made) return arc(a, to, duration, t);
  const floor = [a[0] + (e.right ? -1 : 1) * 1.5, radius, 0.32];
  const contact = Math.min(0.62, duration * 0.64);
  if (t < contact) {
    const u = t / contact;
    return [mix(a[0], floor[0], u * u), mix(10, radius, u * (0.51 + 0.49 * u)), floor[2] * u];
  }
  return arc(floor, to, duration - contact, t - contact);
}
export function bounce(t) {
  const u = t - Math.floor(t);
  return mix(radius, 3.24, 4 * u * (1 - u));
}
