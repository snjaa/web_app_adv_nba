import { crest } from './ui.js';
// Procedurally painted texture, shared by the GPU court and overhead fallback.
export function hardwood(teams, colors) {
  const texture = document.createElement('canvas');
  texture.width = 2240;
  texture.height = 1480;
  const g = texture.getContext('2d');
  g.scale(20, 20);
  g.translate(9, 14);
  let seed = 19;
  const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#10162b';
  g.fillRect(-9, -14, 112, 74);
  for (let j = 0; j < 9; j++) {
    g.fillStyle = '#232b47';
    g.fillRect(-9, -14 + j * 1.1, 112, 0.8);
    for (let i = 0; i < 105; i++) {
      const x = i * 1.1 - 9 + noise() * 0.3,
        y = -14 + j * 1.1;
      g.fillStyle = [colors[i > 52 ? 1 : 0], '#39446a', '#596078', '#1b2237'][
        Math.floor(noise() * 4)
      ];
      g.fillRect(x, y, 0.84, 0.94);
      g.fillStyle = ['#a97856', '#daaa83', '#503c3d'][Math.floor(noise() * 3)];
      g.beginPath();
      g.arc(x + 0.42, y, 0.29, 0, Math.PI * 2);
      g.fill();
    }
  }
  const dim = g.createLinearGradient(0, -14, 0, -4.8);
  dim.addColorStop(0, '#03071bea');
  dim.addColorStop(1, '#0a112c55');
  g.fillStyle = dim;
  g.fillRect(-9, -14, 112, 9.2);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 1.1px sans-serif';
  for (let i = 0; i < 6; i++) {
    const x = i * 19 - 9;
    g.fillStyle = i % 2 ? '#ddfc6e' : '#3730aa';
    g.fillRect(x, -4.8, 19, 2.3);
    g.fillStyle = i % 2 ? '#0b0e24' : 'white';
    g.fillText('COURTSIDE  /  IQ', x + 9.5, -3.61);
  }
  for (let y = 0; y < 50; y += 0.5) {
    for (let x = -10 + noise() * 10; x < 94; x += 10) {
      g.fillStyle = 'hsl(' + (33 + noise() * 4) + ' 65% ' + (66 + noise() * 13) + '%)';
      const start = Math.max(0, x),
        len = Math.min(94, x + 9.99) - start;
      if (len <= 0) continue;
      g.fillRect(start, y, len, 0.499);
      g.fillStyle = '#81421a25';
      for (let i = 0; i < 7; i++) g.fillRect(start, y + 0.49 * noise(), len * noise(), 0.026);
    }
  }
  const lights = g.createLinearGradient(0, 0, 0, 50);
  lights.addColorStop(0, '#38150a40');
  lights.addColorStop(0.45, '#fff4cc3d');
  lights.addColorStop(1, '#77441f30');
  g.fillStyle = lights;
  g.fillRect(0, 0, 94, 50);
  g.lineWidth = 0.16;
  g.strokeStyle = '#442e2a';
  const circle = (x, y, r, start = 0, end = 2 * Math.PI) => {
    g.beginPath();
    g.arc(x, y, r, start, end);
    g.stroke();
  };
  for (let side = 0; side < 2; side++) {
    g.save();
    if (side) {
      g.translate(94, 0);
      g.scale(-1, 1);
    }
    g.fillStyle = colors[side];
    g.globalAlpha = 0.86;
    g.fillRect(0, 17, 19, 16);
    g.globalAlpha = 1;
    g.strokeRect(0, 17, 19, 16);
    circle(19, 25, 6, -Math.PI / 2, Math.PI / 2);
    const edge = 5.25 + Math.sqrt(23.75 ** 2 - 22 ** 2);
    g.beginPath();
    g.moveTo(0, 3);
    g.lineTo(edge, 3);
    g.arc(5.25, 25, 23.75, -Math.asin(22 / 23.75), Math.asin(22 / 23.75));
    g.lineTo(0, 47);
    g.stroke();
    g.fillStyle = '#ffffff26';
    g.fillRect(0, 19, 19, 12);
    g.strokeStyle = colors[side] === '#f5f8ff' ? '#2f3452' : '#fff';
    g.strokeRect(0, 17, 19, 16);
    circle(5.25, 25, 4, -Math.PI / 2, Math.PI / 2);
    g.setLineDash([0.7, 0.45]);
    circle(19, 25, 6, Math.PI / 2, (3 * Math.PI) / 2);
    g.translate(-2, 25);
    g.rotate(-Math.PI / 2);
    g.fillStyle = 'white';
    g.font = '900 1.65px sans-serif';
    g.fillText(teams[side].kit.name.toUpperCase(), 0, 0, 36);
    g.restore();
  }
  for (let i = 0; i < 8; i++) {
    const x = 5 + i * 12;
    const glow = g.createRadialGradient(x, 17, 0, x, 17, 12);
    glow.addColorStop(0, '#fffde952');
    glow.addColorStop(1, '#fff8df00');
    g.fillStyle = glow;
    g.fillRect(x - 12, 5, 24, 24);
  }
  g.strokeRect(0, 0, 94, 50);
  g.fillStyle = '#483329';
  g.fillRect(46.93, 0, 0.14, 50);
  circle(47, 25, 6);
  g.fillStyle = '#151932';
  g.fill();
  g.strokeStyle = '#f4dcbd';
  circle(47, 25, 5.55);
  g.fillStyle = '#fff';
  g.font = 'italic 900 3.25px sans-serif';
  g.fillText(crest(teams[0].kit) + ' / ' + crest(teams[1].kit), 47, 25, 9);
  g.font = 'bold 1.4px sans-serif';
  g.fillText('C O U R T S I D E    A R E N A', 47, 52);
  return texture;
}
export function overhead(g, texture, colors, players, ball, project) {
  const [x, y] = project(-9, -14, 0),
    [x1, y1] = project(103, 60, 0);
  g.drawImage(texture, x, y, x1 - x, y1 - y);
  const dot = (x, y, r, c) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = c;
    g.fill();
    g.lineWidth = 1.4;
    g.strokeStyle = '#11152f';
    g.stroke();
  };
  const scale = (x1 - x) / 112;
  for (const x of [5.25, 88.75]) dot(...project(x, 25, 0), 0.8 * scale, '#ff6c31');
  for (const a of players) dot(...project(a.x, a.y, 0), scale * 1.7, colors[a.team]);
  dot(...project(...ball), scale * 0.67, '#ff791d');
}
