// NBA dimensions in feet. Project 3-D vertices once into a cached 1200 × 600 arena.
export function project([x, y, z = 0], flat) {
  if (flat) return [600 + (x - 47) * 10, 323 + (y - 25) * 10];
  const d = 1 / (1 - (y - 25) * 0.0056);
  return [600 + (x - 47) * 10 * d, 296 + ((y - 25) * 7.8 - z * 7.3) * d];
}
export function dot(c, x, y, r, color, h = r) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, r, h, 0, 0, Math.PI * 2);
  c.fill();
}
export function text(c, s, x, y, size, color = 'white') {
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '800 ' + size + 'px "Roboto Condensed",sans-serif';
  c.fillText(s, x, y);
}
export function floor(home, mode, logo, matchup) {
  const canvas = document.createElement('canvas'),
    c = canvas.getContext('2d');
  canvas.width = 2400;
  canvas.height = 1200;
  c.scale(2, 2);
  const flat = mode !== 0,
    map = mode === 2,
    main = map ? '#202c40' : home.primary,
    trim = map ? '#354155' : home.secondary;
  const ink = map ? '#8293a9' : '#302537';
  let seed = 91;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const pos = (p) => project(p, flat);
  function path(points, fill, stroke, width = 2) {
    c.beginPath();
    for (const p of points) c.lineTo(...pos(p));
    if (fill) {
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    }
  }
  function rect(x, y, w, h, f, s, width) {
    path(
      [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
      f,
      s,
      width
    );
  }
  function arc(x, y, r, start = -Math.PI, end = Math.PI) {
    return Array.from({ length: 91 }, (_, i) => {
      const a = start + ((end - start) * i) / 90;
      return [x + r * Math.cos(a), y + r * Math.sin(a)];
    });
  }
  c.fillStyle = '#090e18';
  c.fillRect(0, 0, 1200, 600);
  if (!flat) {
    for (let j = 0; j < 36; j++)
      for (let i = 0; i < 81; i++) {
        const x = i * 15 + random() * 5,
          y = j * 18 + random() * 5;
        if (i % 18 === 0 || (y > 100 && y < 551 && x > 150 && x < 1050)) continue;
        dot(
          c,
          x,
          y + 7,
          8,
          ['#253552', main, trim, '#364760', '#4d4d62'][Math.floor(random() * 5)],
          10
        );
        dot(c, x, y, 5, random() > 0.5 ? '#a27654' : '#583830');
        dot(c, x, y - 3, 5, '#1b1721', 3);
      }
    const shade = c.createLinearGradient(0, 0, 0, 600);
    shade.addColorStop(0, '#060817d9');
    shade.addColorStop(0.15, '#06081766');
    shade.addColorStop(1, '#060817cc');
    c.fillStyle = shade;
    c.fillRect(0, 0, 1200, 600);
    c.fillStyle = '#0c1829';
    c.fillRect(0, 81, 1200, 30);
    for (let i = 0; i < 6; i++)
      text(
        c,
        i % 2 ? 'COURTSIDE  IQ' : home.city.toUpperCase(),
        100 + 200 * i,
        95,
        16,
        i % 2 ? '#d6ff79' : 'white'
      );
  }
  rect(-4, -3, 102, 56, matchup && !map ? '#0a1529' : main, '#ffffff52');
  const wood = c.createLinearGradient(0, 95, 0, 540);
  for (const [k, v] of [
    [0, '#ba8149'],
    [0.42, '#f6d197'],
    [1, '#cd904d'],
  ])
    wood.addColorStop(k, v);
  rect(0, 0, 94, 50, map ? '#172233' : wood);
  if (!map) {
    c.save();
    c.clip();
    const parquet = home.alias === 'BOS';
    for (let y = 0; y < 50; y += parquet ? 4 : 0.8) {
      for (let x = parquet ? 0 : -random() * 13; x < 94;) {
        const w = parquet ? 4 : 6 + random() * 14;
        rect(
          x,
          y,
          w,
          parquet ? 4 : 0.8,
          random() > 0.49 ? '#fff3c92e' : '#76380824',
          '#6d401439',
          0.85
        );
        const vertical = parquet && (x + y) % 8;
        for (let a = 0.19; a < (parquet ? 4 : 0.8); a += 0.48)
          path(
            vertical
              ? [
                  [x + a, y],
                  [x + a, y + 4],
                ]
              : [
                  [x, y + a],
                  [x + w * 0.4, y + a + 0.12],
                  [x + w, y + a],
                ],
            null,
            '#6c381426',
            0.7
          );
        x += w;
      }
    }
    for (let i = 0; i < 5; i++) {
      const x = i * 260 + 110,
        g = c.createRadialGradient(x, 248, 0, x, 248, 155);
      g.addColorStop(0, '#fffde635');
      g.addColorStop(1, '#fff0');
      c.fillStyle = g;
      c.fillRect(x - 155, 80, 310, 465);
    }
    c.restore();
  }
  path(
    [
      [47, 0],
      [47, 50],
    ],
    null,
    ink
  );
  path(arc(47, 25, 6), map ? null : '#ffffff50', ink);
  for (const mirror of [false, true]) {
    const X = (x) => (mirror ? 94 - x : x);
    const line = (a, s = ink, width = 2) =>
      path(
        a.map(([x, ...p]) => [X(x), ...p]),
        null,
        s,
        width
      );
    const angle = Math.asin(22 / 23.75);
    line([[0, 3], ...arc(5.25, 25, 23.75, -angle, angle), [0, 47]]);
    const club = !map && matchup?.[Number(mirror)];
    rect(X(0), 17, mirror ? -19 : 19, 16, club?.primary || main, ink);
    rect(X(0), 19, mirror ? -19 : 19, 12, club?.secondary || trim, ink);
    line(arc(19, 25, 6, -Math.PI / 2, Math.PI / 2));
    c.setLineDash([6, 5]);
    line(arc(19, 25, 6, Math.PI / 2, 1.5 * Math.PI), '#ffffffad');
    c.setLineDash([]);
    line(arc(5.25, 25, 4, -Math.PI / 2, Math.PI / 2), 'white');
    for (const x of [7, 8, 11, 14, 17])
      for (const y of [17, 33])
        line([
          [x, y],
          [x, y + (y === 17 ? -1 : 1)],
        ]);
    if (!map) {
      c.save();
      c.translate(...pos([X(-2), 25]));
      c.rotate((mirror ? 1 : -1) * (flat ? 1.57 : 1.31));
      text(c, (club?.name || (mirror ? home.club : home.city)).toUpperCase(), 0, 0, 22);
      c.restore();
    }
    const [cx, cy] = pos([X(5.25), 25, flat ? 0 : 10]);
    if (!flat) {
      const brace = [
        [-2, 25],
        [-2, 25, 10],
        [4, 25, 10],
      ];
      line(brace, '#10172b', 13);
      line(brace, '#c7d1e1', 5);
      for (const [h, z, top] of [
        [3, 9, 13],
        [1.3, 10, 11.6],
      ])
        path(
          [
            [X(4), 25 - h, z],
            [X(4), 25 + h, z],
            [X(4), 25 + h, top],
            [X(4), 25 - h, top],
          ],
          '#ffffff73',
          '#283647',
          2
        );
      c.strokeStyle = 'white';
      c.lineWidth = 1.5;
      for (let j = -2; j <= 2; j++) {
        c.beginPath();
        c.moveTo(cx + j * 5, cy);
        c.lineTo(cx + j * 3, cy + 17);
        c.lineTo(cx - j * 3, cy);
        c.stroke();
      }
    } else
      line(
        [
          [4, 22],
          [4, 28],
        ],
        'white',
        4
      );
    dot(c, cx, cy, 10, '#ff5719', flat ? 10 : 5);
    dot(c, cx, cy, 7, '#3e231f', flat ? 7 : 2);
  }
  rect(0, 0, 94, 50, null, ink, 2.5);
  if (!map) {
    const [x, y] = pos([47, 25]);
    if (matchup) {
      dot(c, x, y, 78, '#0a1529', flat ? 78 : 60);
      matchup.forEach((team, k) => text(c, team.alias, x + (k ? 35 : -35), y - 5, 20, team.tone));
      text(c, 'ARENA', x, y + 21, 14);
    } else if (logo.naturalWidth)
      c.drawImage(logo, x - 79, y - (flat ? 79 : 61), 158, flat ? 158 : 122);
    else text(c, home.alias, x, y, 34, main);
    for (const a of [
      [29, 44],
      [65, 6],
    ])
      text(c, 'COURTSIDE IQ', ...pos(a), 15, main);
    if (!flat) text(c, home.name.toUpperCase().split('').join(' '), ...pos([47, 51.65]), 20);
  }
  return canvas;
}
