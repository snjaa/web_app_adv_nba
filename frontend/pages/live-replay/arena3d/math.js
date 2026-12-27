export const pi = Math.PI,
  ta = pi * 2,
  cos = Math.cos,
  sin = Math.sin,
  add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  len = (a) => Math.hypot(...a),
  unit = (a) => mul(a, 1 / (len(a) || 1)),
  lerp = (a, b, x) => add(a, mul(sub(b, a), x)),
  X = [1, 0, 0],
  Y = [0, 1, 0],
  Z = [0, 0, 1];

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  mix = (a, b, t) => a + (b - a) * t;
export function ease(t) {
  t = clamp(t);
  return t * t * (3 - 2 * t);
}
export function rng(n) {
  return () => ((n = Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}
