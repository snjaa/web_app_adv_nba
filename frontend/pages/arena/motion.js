// World coordinates in feet. A single clock drives the ball, score and every camera.
import { clamp } from './model.js';
export const unit = (x) => clamp(x, 0, 1);
export function timeline(f, ms) {
  const length = f.duration - 900 * f.ft.length;
  const u = unit(ms / length),
    free = Math.max(0, ms - length) / 900;
  const ft = Math.min(f.ft.length, Math.floor(free + 0.13));
  const points = (u >= 0.87 ? f.points || 0 : 0) + f.ft.slice(0, ft).filter(Boolean).length;
  return {
    u,
    free,
    points,
    score: f.before.map((n, i) => n + (i === f.a ? points : 0)),
    clock: Math.ceil(f.start - u * f.elapsed),
    shot: Math.ceil(f.shot - u * f.elapsed),
  };
}
