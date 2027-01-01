import { X, Y, Z, pi, ta, sin, cos, add, mul, cross, unit, rng } from './math.js';

import { contrast } from '../../../js/core/theme.js';
const white = 'f4f8ff';
export function uniforms(clubs) {
  return clubs.map((c, i) => {
    if (c.arena)
      return {
        shirt: c.marker,
        ink: c.number,
        trim: [c.secondary, c.primary, c.number].find((v) => contrast(v, c.marker) > 1.6),
        team: c.alias,
      };
    const preferred =
      c.uniform?.type === 'alternate' || c.uniform === 'alternate' ? c.secondary : c.primary;
    const shirt = i
      ? '#f8fafc'
      : [preferred, c.secondary, c.marker || c.primary, '#1b263b'].find(
          (v) => contrast(v, '#ffffff') > 3
        );
    const ink = i
      ? [c.primary, c.secondary, '#141e30'].find((v) => contrast(v, shirt) > 4)
      : '#ffffff';
    const trim = [c.secondary, c.primary, ink].find((v) => contrast(v, shirt) > 1.6);
    return { shirt, ink, trim, team: c.club.toUpperCase() };
  });
}
export function numbers({ texture, level }, line, people, kits) {
  // The two halves of each jersey use separate, upright panels on the curved mesh.
  const n = [160, 256, 320, 384][level];
  texture(3, 'suits', 5 * n, 4 * n, (c) => {
    c.scale(n / 320, n / 320);
    line.forEach((id, i) => {
      const p = people.get(id),
        kit = kits[+(i >= 5)];
      for (let side = 0; side < 2; side++) {
        let j = i * 2 + side;
        c.save();
        c.translate((j % 5) * 320, Math.floor(j / 5) * 320);
        c.fillStyle = kit.shirt;
        c.fillRect(0, 0, 320, 320);
        for (let x of [0, 306]) {
          c.fillStyle = kit.trim;
          c.fillRect(x, 0, 14, 320);
          c.fillStyle = kit.ink;
          c.fillRect(x ? 301 : 17, 0, 3, 320);
        }
        c.fillStyle = kit.ink;
        c.textAlign = 'center';
        c.font = '900 39px Arial,sans-serif';
        c.fillText(
          side ? (p.last_name || p.full_name.split(' ').at(-1)).toUpperCase() : kit.team,
          160,
          95,
          212
        );
        c.font = '900 164px Arial,sans-serif';
        c.lineWidth = 8;
        c.strokeStyle = kit.trim;
        c.strokeText(p.jersey_number ?? '–', 160, 249, 165);
        c.fillText(p.jersey_number ?? '–', 160, 249, 165);
        c.restore();
      }
    });
  });
}
export function homeFloor({ texture, level }, home, logo, matchup) {
  const blue = home.primary,
    gold = home.secondary,
    name = matchup ? 'COURTSIDE ARENA' : (home.city + ' ' + home.club).trim().toUpperCase();
  const w = [1536, 2048, 3072, 4096][level];
  texture(0, 'floorTex', w, Math.floor((w * 62) / 108), (c, w, h) => {
    let r = rng(360);
    c.scale(w / 108, h / 62);
    c.translate(7, 31);
    const fill = (x, y, a, b, col) => {
      c.fillStyle = col;
      c.fillRect(x, y, a, b);
    };
    fill(-7, -31, 108, 62, blue);
    if (matchup) {
      fill(-7, -31, 54, 62, matchup[0].primary);
      fill(-7, -31, 108, 6, '#09142d');
      fill(-7, 25, 108, 6, '#09142d');
    }
    fill(0, -25, 94, 50, '#e8bd88');
    c.save();
    c.beginPath();
    c.rect(0, -25, 94, 50);
    c.clip();
    for (let j = 0; j < 100; j++) {
      let y = j * 0.5 - 25;
      for (let x = -9; x < 94;) {
        let l = r() * 8 + 4;
        fill(x, y, l, 0.5, 'rgba(119,56,12,' + r() * 0.23 + ')');
        fill(x, y, l, 0.018, '#68330959');
        fill(x, y, 0.035, 0.5, '#74411770');
        for (let q = 0; q < 13; q++)
          fill(
            x + r() * l * 0.3,
            y + r() * 0.5,
            l * r() * 0.73,
            0.015 + r() * 0.02,
            r() > 0.45 ? '#ffefbe45' : '#7736131c'
          );
        x += l;
      }
    }
    c.restore();
    const ln = (pts, col = '#15294a', lw = 0.146) => {
      c.beginPath();
      for (const [x, z] of pts) c.lineTo(x, z);
      c.strokeStyle = col;
      c.lineWidth = lw;
      c.stroke();
    };
    const arc = (x, z, r, s = 0, t = ta, col = '#15294a', lw = 0.15) => {
      c.strokeStyle = col;
      c.lineWidth = lw;
      c.beginPath();
      c.arc(x, z, r, s, t);
      c.stroke();
    };
    const txt = (str, x, y, size, col) => {
      c.fillStyle = col;
      c.font = '700 ' + size + 'px Arial,sans-serif';
      c.textAlign = 'center';
      c.fillText(str, x, y, 43);
    };
    for (let k = 0; k < 2; k++) {
      c.save();
      if (k) {
        c.translate(94, 0);
        c.rotate(pi);
      }
      const club = matchup?.[k],
        blue = club?.primary || home.primary,
        gold = club?.secondary || home.secondary;
      fill(0, -8, 19, 16, gold);
      fill(0, -6, 19, 12, blue);
      c.lineWidth = 0.16;
      c.strokeStyle = '#0c2142';
      c.strokeRect(0, -8, 19, 16);
      ln([
        [0, -22],
        [14.2, -22],
      ]);
      ln([
        [0, 22],
        [14.2, 22],
      ]);
      arc(5.25, 0, 23.75, -1.185, 1.185);
      arc(19, 0, 6, -pi / 2, pi / 2);
      c.setLineDash([0.75, 0.72]);
      arc(19, 0, 6, pi / 2, pi * 1.5, gold);
      c.setLineDash([]);
      arc(5.25, 0, 4, -pi / 2, pi / 2, gold, 0.19);
      for (let s of [-1, 1]) {
        ln(
          [
            [0, s * 6],
            [19, s * 6],
          ],
          gold
        );
        ln([
          [28, 25 * s],
          [28, 24 * s],
        ]);
        for (let x of [7, 8, 11, 14, 17])
          ln([
            [x, 8 * s],
            [x, 9 * s],
          ]);
      }
      txt('COURTSIDE IQ', 32, -18, 1.9, '#162440');
      c.rotate(-pi / 2);
      txt(
        club?.name.toUpperCase() || name,
        0,
        -2.1,
        3.85,
        contrast(blue, gold) > 2.5 ? gold : contrast(blue, '#fff') > 3 ? '#fff' : '#09142d'
      );
      c.restore();
    }
    c.strokeStyle = '#121c36';
    c.lineWidth = 0.21;
    c.strokeRect(0, -25, 94, 50);
    ln([
      [47, -25],
      [47, 25],
    ]);

    arc(47, 0, 8.15);
    c.fillStyle = blue;
    c.fill();
    arc(47, 0, 7.95, 0, ta, gold, 0.35);
    arc(47, 0, 7.45);
    c.fillStyle = '#faf7ec';
    c.fill();
    if (matchup) {
      arc(47, 0, 7.55, 0, ta, '#0b1730');
      c.fillStyle = '#0b1730';
      c.fill();
      for (const [k, club] of matchup.entries()) {
        const d = k ? 1 : -1;
        arc(47, 0, 7.85, (k - 0.5) * pi, (k + 0.5) * pi, matchup[1 - k].tone, 0.6);
        c.fillStyle = club.tone;
        c.font = '900 2px Arial,sans-serif';
        c.fillText(club.alias, 47 + 3.2 * d, 0.68, 4.8);
      }
      ln(
        [
          [47, -1.18],
          [47, 1.18],
        ],
        '#ffffff88',
        0.15
      );
      arc(47, -3.45, 1.28, 0, ta, '#e7eefb', 0.11);
      ln(
        [
          [45.72, -3.45],
          [48.28, -3.45],
        ],
        '#e7eefb',
        0.09
      );
      for (const d of [-1, 1])
        arc(47 + 1.58 * d, -3.45, 1.28, d > 0 ? 2.2 : -0.94, d > 0 ? 4.08 : 0.94, '#e7eefb', 0.1);
      txt('A R E N A', 47, 3.7, 1.45, '#fff');
    } else if (logo?.naturalWidth) c.drawImage(logo, 39.75, -7.25, 14.5, 14.5);
    else txt(home.alias, 47, 1.75, 5, blue);
    if (!matchup) arc(47, 0, 6, 0, ta, '#10244548', 0.12);
    txt(name, 47, 29.4, 3.5, !matchup && contrast(blue, gold) > 2.5 ? gold : '#fff');
    c.save();
    c.translate(47, -28);
    c.rotate(pi);
    txt('C O U R T S I D E   I Q', 0, 1.1, 3, '#fff');
    c.restore();
  });
}
export function venue(draw, home, opt, matchup) {
  const { box, ball, rod, ring, put, park, stands, stickers, glass, texture, level } = draw;
  const blue = home.primary,
    gold = home.secondary;
  const crowd =
    opt.crowd === 'Off' ? 0 : opt.crowd === 'Full' ? 3 : opt.crowd === 'Low' ? 1 : level + 1;
  texture(1, 'crowdTex', crowd > 1 ? 2048 : 1024, crowd > 1 ? 1024 : 512, (c, w, h) => {
    c.scale(w / 2048, h / 1024);
    w = 2048;
    h = 1024;
    let r = rng(47);
    c.fillStyle = '#070d1b';
    c.fillRect(0, 0, w, h);
    function oval(x, y, rx, ry, col) {
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0, 0, ta);
      c.fill();
    }
    for (let j = 0; j < (crowd ? 20 : 0); j++) {
      let y = 23 + j * 51;
      for (let i = -1; i < 68; i++) {
        let x = i * 31 + (j % 2) * 15,
          cy = y + r() * 10;
        if (i % 17 < 2) {
          c.fillStyle = '#26354b';
          c.fillRect(x, y, 31, 3);
          c.fillRect(x, y + 24, 31, 3);
          continue;
        }
        let shirt = ['#2d497d', gold, '#152d60', '#8492a1', '#172f4b', '#ce9431', blue, '#1c252f'][
          (r() * 8) | 0
        ];
        oval(x, y + 29, 15, 21, '#0c1b32');
        oval(x, cy + 18, 13, 20, shirt);
        if (crowd > 1) {
          oval(x, cy + 19, 10, 12, '#08132565');
          oval(x - 11, cy + 16, 3, 10, shirt);
          oval(x + 11, cy + 16, 3, 10, shirt);
        }
        oval(x, cy, 8, 10, ['#b68465', '#744d3f', '#d39e81'][(r() * 3) | 0]);
        oval(x, cy - 6, 9, 5, '#141521');
        if (crowd > 1) {
          oval(x - 3, cy, 1.3, 1, '#141521');
          oval(x + 3, cy, 1.3, 1, '#141521');
          oval(x, cy + 5, 2, 1, '#401e18');
        }
        if (r() < 0.12) {
          c.fillStyle = '#d6e6fa';
          c.fillRect(x - 4, cy + 12, 7, 3);
        }
      }
    }
    let g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#040915f5');
    g.addColorStop(0.72, '#060c1aa8');
    g.addColorStop(1, '#060c1a63');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  texture(2, 'bandTex', 2048, 88, (c, w, h) => {
    c.fillStyle = '#071321';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#4771b8';
    c.fillRect(0, 0, w, 3);
    c.fillRect(0, 85, w, 3);
    for (let j = 0; j < 6; j++) {
      c.fillStyle = j % 2 ? (contrast(blue, gold) > 2.5 ? gold : '#96cbff') : '#e8f0fc';
      c.font = 'italic bold 51px Barlow,sans-serif';
      c.textAlign = 'center';
      const club = matchup?.[j < 3 ? 0 : 1];
      if (matchup) c.fillStyle = j % 3 === 1 ? club.tone : '#f3f6ff';
      const label = matchup
        ? ['COURTSIDE IQ', club.name.toUpperCase(), 'COURTSIDE ARENA'][j % 3]
        : j % 2
          ? home.club.toUpperCase()
          : 'COURTSIDE IQ';
      c.fillText(label, 170 + j * 341, 61, 305);
    }
  });
  put(park, [47, 0, 0], mul(X, 108), Y, mul(Z, 62), white, 1);
  for (let k = 0; k < 4; k++) {
    let ang = (k * pi) / 2,
      v = [sin(ang), 0, cos(ang)],
      u = [cos(ang), 0, -sin(ang)],
      base = add([47, 0, 0], mul(v, k % 2 ? 57 : 34)),
      w = k % 2 ? 71 : 124;
    function stand(g, y, z, height, dep, m, width = w) {
      const d = add(mul(Y, -height), mul(v, -dep));
      put(g, add(add(base, mul(Y, y)), mul(v, z)), mul(u, -width), unit(cross(u, d)), d, white, m);
    }
    stand(stands, 14, 16, 28, 34, 2, w + 34);
    stand(stickers, 1.46, -1.7, 2.92, 0, 3);
    stand(stickers, 13.5, 13, 2.65, 0, 3, w + 30);
    stand(stands, 40, 47, 26, 30, 2, w + 92);
  }

  // Court-side seats and gantry lights. Geometry above the broadcast camera stays outside the tactical view.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 38; i++) {
      let x = 2 + i * 2.45,
        z = side * 30.55;
      if (x > 35 && x < 59) continue;
      box([x, 1.55, z], 2.15, 2.7, 0.5, '10192b');
      const bench = side < 0 && matchup && x >= 10 && x <= 84 ? matchup[Number(x > 47)] : null;
      if (bench || crowd >= 2) {
        const tone = ['7d543a', 'b17758', 'cf9881'][i % 3];
        ball([x, 2.55, z], 0.79, bench?.marker || (i % 3 === 1 ? blue : '253656'), 1, 0.58);
        if (bench) {
          for (const d of [-0.42, 0.42]) {
            box([x + d, 1.6, z + 0.65], 0.59, 0.67, 1.6, bench.marker);
            rod([x + d, 1.6, z + 1.25], [x + d, 0.3, z + 1.3], 0.25, tone);
            ball([x + d, 0.23, z + 1.54], 0.33, bench.number, 0.23, 0.52);
          }
        }
        ball([x, 3.88, z], 0.43, tone, 0.53, 0.45);
        ball([x, 4.15, z], 0.47, '151522', 0.3, 0.46);
      }
    }
    box([47, 1.25, side * 30], 24, 2.5, 2.5, '131925');
    for (let i = 0; i < 7; i++) box([37 + i * 3.3, 3.05, side * 30], 1.9, 1.15, 0.18, '24324c');
    for (let i = 0; i < 12; i++) box([i * 9, 29, side * 48], 6, 0.6, 1, 'eef6ff', X, Z, 5);
  }
  for (let d of [1, -1]) {
    let point = (x, y, z = 0) => [d > 0 ? x : 94 - x, y, z];
    put(glass, point(4, 11.25), mul(Z, 6), X, mul(Y, 3.5), white, 4);
    for (let z of [-3, 3]) box(point(4, 11.25, z), 0.17, 3.6, 0.13, white);
    for (let y of [9.5, 13]) box(point(4, y), 0.17, 0.13, 6.14, white);
    box(point(4, 9.48), 0.32, 0.26, 6.23, blue);
    box(point(4.05, 13.91), 0.36, 1.73, 2.77, '08101a');
    for (let z of [-1, 1]) box(point(4.08, 10.75, z), 0.08, 1.54, 0.085, white);
    for (let y of [10, 11.5]) box(point(4.08, y), 0.08, 0.085, 2.04, white);
    box(point(4.29, 9.95), 0.6, 0.14, 0.34, 'fb510a');
    ring(point(5.25, 10), 0.75, 0.064, 'ff5108', X, Z, 5);
  }
  draw.freeze();
  const idleNet = new Map();
  return function baskets(sc, eye, clockSec) {
    for (let d of [1, -1]) {
      let point = (x, y, z = 0) => [d > 0 ? x : 94 - x, y, z];
      if (d * (eye[0] - point(3)[0]) >= 0 || eye[1] > 24) {
        box(point(-4.5, 1.3), 4, 2.6, 4, '0c245a');
        box(point(-3.55, 5), 1.55, 8.5, 2.5, blue);
        box(point(-3.54, 7), 1.58, 0.32, 2.52, gold);
        rod(point(-3.5, 7), point(3.88, 10.9), 0.43, '264987');
        rod(point(-3.4, 9), point(3.84, 11.3), 0.22, white);
        box(point(0.18, 11.5), 7.48, 0.36, 0.72, white);
      }
      for (let dsign of [-1, 1]) {
        let clockDigit = dsign < 0 ? Math.floor(clockSec / 10) : clockSec % 10;
        let mask =
          clockSec == null ? 8 : [119, 36, 93, 109, 46, 107, 123, 37, 127, 111][clockDigit];
        for (let k = 0; k < 7; k++) {
          const horiz = k === 0 || k === 3 || k === 6;
          let dz = dsign * 0.54 + (horiz ? 0 : k === 1 || k === 4 ? -0.34 : 0.34);
          let dy = [0.64, 0.32, 0.32, 0, -0.32, -0.32, -0.64][k];
          box(
            point(4.246, 13.91 + dy, -dz * d),
            0.03,
            horiz ? 0.095 : 0.56,
            horiz ? 0.65 : 0.095,
            mask & (1 << k) ? 'ff4b2b' : '311917',
            X,
            Z,
            5
          );
        }
      }

      // A traveling deformation opens the mouth of the net, then decays into a swing.
      const t = sc.impact,
        hit = sc.side === d && t >= 0 && t < 1.45;
      const weight = hit ? (sc.good ? 1 : 0.18) * Math.exp(-t * 3.6) : 0;
      const nodes = level < 1 ? 2 : 5;
      function net() {
        function knot(i, j) {
          const v = j / nodes,
            a = ((i + j * 0.5) * ta) / 12;
          const wave = weight * Math.exp(-100 * (t - v * 0.134) ** 2);
          const radius = 0.75 - 0.34 * sin(v * 2) + wave * 0.28;
          return point(
            5.25 + radius * cos(a) + v * weight * 0.68 * sin(14 * t),
            9.98 - v * (1.38 + wave * 0.67 + weight * 0.28 * sin(18 * t)),
            radius * sin(a) + v * weight * 0.17 * sin(19 * t)
          );
        }
        for (let j = 0; j < nodes; j++)
          for (let i = 0; i < 12; i++) {
            let top = knot(i, j);
            for (const k of [i, i - 1]) rod(top, knot(k, j + 1), 0.018, white);
            if (j === nodes - 1) rod(knot(i, nodes), knot(i + 1, nodes), 0.019, white);
          }
      }
      if (hit) net();
      else {
        if (!idleNet.has(d)) idleNet.set(d, draw.cachedPoles(net));
        idleNet.get(d)();
      }
    }
  };
}
