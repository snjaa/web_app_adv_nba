import { Y, pi, ta, sin, cos, add, sub, mul, dot, cross, len, unit, lerp, clamp } from './math.js';

const white = 'f4f8ff',
  black = '141827';
const skins = [
  'a15b3a',
  '6d3826',
  'c58052',
  '6e422e',
  '995532',
  'a76a40',
  '663425',
  'c48964',
  '75432f',
  '8f4c31',
];

// Two equal-length links with a preferred bend direction. Hands and feet are end effectors.
function joint(a, b, bend, length) {
  const axis = unit(sub(b, a)),
    pole = unit(sub(bend, mul(axis, dot(bend, axis))));
  const reach = Math.min(length, len(sub(b, a)) * 0.5);
  return add(lerp(a, b, 0.5), mul(pole, Math.sqrt(length ** 2 - reach ** 2)));
}
export function athlete(draw, sc, slot, kit, detail) {
  const { ball, rod, leg, shorts, pole, jersey: body } = draw;
  const {
    p,
    forward: f,
    pace,
    step,
    air,
    def,
    reach,
    height: h,
    dip,
    pass,
    receive,
    wrist,
    feet,
    steal,
  } = sc.players[slot];
  const i = sc.players[slot].appearance ?? slot,
    r = cross(Y, f),
    skin = skins[i],
    jersey = kit.shirt,
    trim = kit.trim,
    navy = kit.ink,
    gold = kit.trim,
    sole = i % 4 === 0 ? 'ff6941' : i % 4 === 1 ? gold : i % 4 === 2 ? 'c5ebff' : 'eaf4ff',
    t = sc.time;
  const build = 0.865 + (i % 4) * 0.031 + (h - 1) * 0.62;
  const local = (x, y, z) => add(p, mul(add(add(mul(r, x * build), mul(Y, y)), mul(f, z)), h));
  const walk = sin(step) * pace,
    bent = (def ? 0.32 : 0.12) + dip,
    bob = 0.081 * Math.abs(walk) + 0.021 * sin(i * 3 + t * 3);
  const y = 3.28 - bent + bob + air / h;
  const hip = local(0, y, 0),
    neck = local(0, y + 1.96, 0.18 + pace * 0.22),
    chest = local(0, y + 1.67, 0.16 + pace * 0.2);
  ball(hip, 0.58 * build, jersey, 0.385, 0.41, r, f);
  rod(hip, chest, 0.79 * build * h, jersey, body, 0.44 * h, r, 10 + slot);
  rod(hip, local(0, y + 0.098, 0), 0.66 * build * h, trim, pole, 0.422 * h, r);
  ball(chest, 0.77 * build * h, jersey, 0.178, 0.4 * h, r, f);
  rod(chest, neck, 0.26, skin);
  ball(lerp(chest, neck, 0.42), 0.364, trim, 0.064, 0.337, r, f);
  const head = local(0, y + 2.405, 0.3 + pace * 0.16);
  ball(head, 0.438, skin, 0.555, 0.465, r, f);
  const face = (x, y, z) => add(head, add(mul(Y, y), add(mul(f, z), mul(r, x))));
  const hair = i === 7 ? '493328' : '18161d';
  ball(face(0, 0.325, -0.055), 0.477, hair, 0.285 + (i % 4) * 0.048, 0.51, r, f);
  if (detail && i % 3 === 0)
    for (let k = 0; k < 8; k++)
      ball(face(0.33 * cos((k * ta) / 8), 0.41, 0.34 * sin((k * ta) / 8)), 0.18, hair, 0.22, 0.18);
  if (i === 5 || i === 2 || i === 8)
    rod(face(0, 0.154, 0), face(0, 0.277, 0), 0.473, i === 5 ? gold : white);
  if (i === 4 || i === 7 || i === 1) ball(face(0, -0.31, 0.093), 0.388, hair, 0.285, 0.36, r, f);
  if (detail) ball(face(0, -0.06, 0.447), 0.079, skin, 0.098, 0.09, r, f);
  for (let sign of [-1, 1]) {
    const s = sign,
      phase = step + (s < 0 ? pi : 0),
      swing = sin(phase) * pace,
      footup = Math.max(0, cos(phase)) * pace;
    if (detail) ball(face(s * 0.42, -0.04, 0), 0.084, skin, 0.124, 0.083);

    if (detail) {
      ball(face(s * 0.171, 0.04, 0.422), 0.048, '1b1519', 0.036, 0.032);
      ball(face(s * 0.174, 0.122, 0.419), 0.086, hair, 0.018, 0.026, r, f);
      ball(face(0, -0.2, 0.434), 0.105, '46291e', 0.018, 0.021, r, f);
    }
    const pelvis = local(s * 0.31, y, 0),
      ankle = add(
        local(
          s * (0.53 + (def ? 0.38 : 0.05) - 0.25 * pace),
          0.295 / h + footup * 0.78 + air / h,
          0.16 * s - 0.16 * air
        ),
        feet[s > 0 ? 1 : 0]
      );
    const knee = joint(pelvis, ankle, add(f, mul(r, s * 0.24)), 1.51 * h);
    draw.shadows.set(
      [ankle[0], Math.max(0, ankle[1] - 0.295), ankle[2]],
      (11 + slot * 2 + (s === 1 ? 1 : 0)) * 3
    );
    const end = lerp(pelvis, knee, 0.79);
    rod(pelvis, knee, 0.292, skin, leg);
    rod(pelvis, end, 0.41, jersey, shorts, 0.42, r);
    rod(lerp(pelvis, knee, 0.66), lerp(pelvis, knee, 0.74), 0.352, trim, pole, 0.36, r);
    if (detail) rod(add(pelvis, mul(r, s * 0.368)), add(end, mul(r, s * 0.394)), 0.045, trim);
    ball(knee, 0.236, i % 3 === 1 ? black : skin, 0.25, 0.24);
    rod(knee, ankle, 0.205, i % 3 === 1 ? black : skin, leg);
    rod(lerp(knee, ankle, 0.52), ankle, 0.187, white);
    rod(lerp(knee, ankle, 0.56), lerp(knee, ankle, 0.63), 0.191, trim);
    const boot = add(ankle, add(mul(f, 0.205), mul(Y, -0.082)));
    ball(boot, 0.23, i % 3 === 1 ? navy : white, 0.195, 0.52, r, f);
    ball(add(boot, mul(Y, -0.115)), 0.245, sole, 0.095, 0.54, r, f);
    ball(add(boot, mul(f, 0.15)), 0.24, trim, 0.13, 0.145, r, f);
    const shoulder = local(s * 0.752, y + 1.61, 0.205 + pace * 0.2);

    let hand = local(
      s * (def ? 2.05 : 1.05),
      y + 0.18 + (def ? 0.82 : 0) + 0.58 * pace,
      0.83 - 0.82 * swing + 0.19 * pace
    );
    const stretch = Math.max(pass, receive, steal);
    if (stretch) hand = lerp(hand, local(s * 0.48, y + 1.14, 2.35), stretch);
    if (reach) hand = lerp(hand, local(s * (def ? 0.96 : 0.36), y + 3.72, 1.13), reach);
    if (slot === sc.held || stretch > 0.1) {
      const relative = sub(sc.ball, p),
        side = dot(relative, r) * s;
      const strength =
        slot === sc.held
          ? clamp((side + 0.45) * 1.55)
          : stretch * clamp((3 - len(sub(sc.ball, hand))) / 1.2);
      if (strength) {
        const target = add(sc.ball, add(mul(r, s * 0.27), mul(f, -0.19)));
        target[1] = Math.max(
          2.36,
          target[1] + (sc.type === 'dribble' && relative[1] < 3.45 ? 0.36 : -0.18)
        );
        hand = lerp(hand, target, strength);
      }
    }
    const length = 1.23 * h,
      delta = sub(hand, shoulder);
    if (len(delta) > length * 2) hand = add(shoulder, mul(unit(delta), length * 2));
    const bend = add(mul(r, 0.55 * s), add(mul(f, -0.95 + 0.9 * reach), mul(Y, -0.68)));
    const elbow = joint(shoulder, hand, bend, length);
    ball(shoulder, 0.292, skin, 0.29, 0.288);
    rod(shoulder, elbow, 0.242, skin, leg);
    ball(elbow, 0.18, skin);
    rod(elbow, hand, 0.183, skin, leg);
    if ((s < 0 && i % 2 === 1) || i === 4) {
      const armBand = i === 5 ? white : jersey;
      rod(lerp(shoulder, elbow, 0.43), elbow, 0.227, armBand, leg);
      ball(elbow, 0.19, armBand);
      rod(elbow, lerp(elbow, hand, 0.82), 0.201, armBand, leg);
    }
    rod(lerp(elbow, hand, 0.78), lerp(elbow, hand, 0.9), 0.153, trim);
    ball(hand, 0.167, skin, 0.223, 0.18, r, f);

    if (detail) {
      ball(add(boot, mul(f, -0.18)), 0.24, trim, 0.19, 0.24, r, f);
      for (let j = 0; j < 3; j++)
        rod(
          add(boot, add(mul(r, -0.12), add(mul(Y, 0.18), mul(f, 0.02 + j * 0.065)))),
          add(boot, add(mul(r, 0.12), add(mul(Y, 0.18), mul(f, 0.02 + j * 0.065)))),
          0.019,
          white
        );
      const fingers = add(hand, add(mul(f, 0.156), mul(Y, 0.09 - 0.29 * wrist)));
      ball(fingers, 0.14, skin, 0.139, 0.124, r, f);
      rod(lerp(shoulder, chest, 0.26), lerp(shoulder, chest, 0.36), 0.278, trim, pole, 0.298, f);
      rod(
        add(boot, mul(r, 0.195 * s)),
        add(boot, add(mul(r, 0.182 * s), mul(f, 0.28))),
        0.04,
        kit.ink
      );
    }
  }
  return head;
}
