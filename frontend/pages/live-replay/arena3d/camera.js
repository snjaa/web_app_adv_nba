import { Y, pi, sin, cos, add, sub, mul, dot, cross, len, unit, lerp, mix, clamp } from './math.js';

function rotation(yaw, pitch) {
  const a = yaw / 2,
    b = -pitch / 2;
  return [cos(a) * sin(b), sin(a) * cos(b), -sin(a) * sin(b), cos(a) * cos(b)];
}
function slerp(a, b, u) {
  let d = a.reduce((q, x, i) => q + x * b[i], 0),
    sign = d < 0 ? -1 : 1;
  const theta = Math.acos(clamp(Math.abs(d))),
    den = sin(theta);
  const x = den < 1e-5 ? 1 - u : sin((1 - u) * theta) / den,
    y = den < 1e-5 ? u : sin(u * theta) / den;
  return a.map((v, i) => v * x + b[i] * sign * y);
}
export function rig() {
  let cam,
    prev,
    lastT,
    mode,
    turn = 0,
    lift = 0,
    zoom = 1;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function reset() {
    turn = lift = 0;
    zoom = 1;
  }
  function update(sc, W, H, i, focus, now) {
    if (mode !== i) reset();
    const gap = (now - prev) * 0.001,
      dt = clamp(gap, 0.001, 0.12);
    const { players, dir, ball } = sc;
    let avg = [0, 0, 0];
    for (const p of players) avg = add(avg, mul(p.p, 0.1));
    const aspect = W / H,
      adjust = Math.max(1, 1.63 / aspect);
    const pos = players[focus >= 0 ? focus : sc.handler],
      spread = len(sub(flat(ball), pos.p));
    const center = lerp(avg, ball, 0.28);
    if (sc.shooting) center[0] = mix(center[0], sc.hoop[0], 0.17);
    const air = clamp((ball[1] - 6) / 8);
    const run = pos.pace * pos.forward[0] * 2;
    const followAngle = Math.atan2(-pos.forward[0], -pos.forward[2]);
    const deflect = Math.atan2(sin(followAngle + dir * 1.38), cos(followAngle + dir * 1.38));
    const [target, a, b, dist, fov] = [
      [
        [clamp(center[0] + run, 17.5, 76.5), 4.6 + air * 1.9, center[2] * 0.51],
        0.176,
        0.443,
        (61 + pos.pace * 5 + air * 2) * adjust,
        0.63,
      ],
      [
        [clamp(center[0], 13, 81), 4.7 + air * 1.85, avg[2] * 0.38],
        dir * 0.945,
        0.353,
        (41 + air * 6) * adjust,
        0.73,
      ],
      [[47, 0, 0], 0, pi / 2, Math.max(98, 152 / aspect), 0.69],
      [
        [mix(pos.p[0], ball[0], 0.33), 4.36 + 2.52 * air, mix(pos.p[2], ball[2], 0.33)],
        -dir * 1.38 + 0.37 * clamp(deflect, -1, 1),
        0.29,
        (21 + spread * 0.66 + air * 5) * adjust,
        0.736,
      ],
    ][i];
    const next = {
      target,
      q: rotation(a + turn, clamp(b + lift, 0.106, pi / 2)),
      dist: clamp(dist * zoom, 11, 215),
      fov,
    };
    const snap = !cam || reduced.matches || (mode === i && Math.abs(sc.time - lastT) > 2.2);
    mode = i;
    lastT = sc.time;
    prev = now;
    if (snap) cam = next;
    else {
      const k = 1 - Math.exp(-dt * 7.7);
      cam = {
        target: lerp(cam.target, target, k),
        q: slerp(cam.q, next.q, k),
        dist: mix(cam.dist, next.dist, k),
        fov: mix(cam.fov, fov, k),
      };
    }
    const [x, y, z, w] = cam.q;
    const V = [2 * (x * z + y * w), Math.max(0.02, 2 * (y * z - x * w)), 1 - 2 * (x * x + y * y)];
    const R = len(cross(Y, V)) < 0.0001 ? [cos(turn), 0, -sin(turn)] : unit(cross(Y, V));
    const U = unit(cross(V, R)),
      eye = add(cam.target, mul(V, cam.dist));
    // Keep the sight line clear while orbiting close to a player.
    for (const p of players) if (len(sub(flat(eye), p.p)) < 2.6) eye[1] = Math.max(eye[1], 8.5);
    const l = 1 / Math.tan(cam.fov / 2);
    const moving =
      Math.abs(cam.dist - next.dist) +
        len(sub(target, cam.target)) +
        Math.abs(cam.fov - fov) +
        100 * (1 - Math.abs(cam.q.reduce((s, v, j) => s + v * next.q[j], 0))) >
      0.005;
    function screen(p) {
      const d = sub(p, eye),
        depth = -dot(V, d),
        scale = (H * 0.5 * l) / Math.max(0.001, depth);
      return [W * 0.5 + scale * dot(d, R), H * 0.5 - scale * dot(d, U), depth, scale];
    }
    return { eye, R, U, V, aspect, l, screen, moving };
  }
  function flat(p) {
    return [p[0], 0, p[2]];
  }
  return {
    update,
    reset,
    orbit(x, y) {
      turn -= x;
      lift = clamp(lift + y, -1.45, 1.4);
    },
    scale(n) {
      zoom = clamp(zoom * n, 0.41, 1.8);
    },
  };
}
