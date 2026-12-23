// Small, batched WebGL mesh renderer. Distances are in feet; the same projection
// is used for labels, hit testing, and the depth-buffered scene.
const tau = Math.PI * 2;
const palette = new Map();
function rgb(hex) {
  if (!palette.has(hex))
    palette.set(
      hex,
      [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    );
  return palette.get(hex);
}
export function camera(mode, focus) {
  const top = mode === 'Tactical',
    low = mode === 'Courtside';
  const s = top ? 1 : low ? 0.41 : 0.69,
    c = Math.sqrt(1 - s * s);
  const zoom = top ? 1 : (low ? 1.22 : 1.04) + Math.abs(focus - 47) * (low ? 0.008 : 0.006);
  const x = top ? 47 : 47 + (focus - 47) * (low ? 0.64 : 0.49);
  return [x, zoom / (top ? 53 : 59), s, c, top ? 0 : low ? 0.009 : 0.006, top ? 0 : 0.09];
}
export function screen([cx, k, s, c, d, h], w, height) {
  return (x, y, z = 0) => {
    const f = (0.5 * w * k) / (1 - ((y - 25) * c + z * s) * d);
    return [w / 2 + f * (x - cx), height * (0.5 + h * 0.5) + f * ((y - 25) * s - z * c)];
  };
}
export function renderer(canvas, texture, colors) {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: true,
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;
  const program = gl.createProgram();
  function shader(type, code) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, code);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program, sh);
    gl.deleteShader(sh);
  }
  shader(
    gl.VERTEX_SHADER,
    `attribute vec3 pos;attribute vec3 tint;
 uniform vec4 camera;uniform vec3 perspective;
 varying vec3 col; varying vec3 world;
 void main(){
 float y=pos.y-25.;float z=pos.z;
 float depth=y*camera.w+z*camera.z;
 float w=1.-depth*perspective.x;
 gl_Position=vec4((pos.x-camera.x)*camera.y,(-y*camera.z+z*camera.w)*camera.y*perspective.z-perspective.y*w,-depth*.011,w);
 world=pos; col=tint;}`
  );
  shader(
    gl.FRAGMENT_SHADER,
    `precision mediump float; varying vec3 col; varying vec3 world;uniform sampler2D coat;uniform int floorPass;
 void main(){
   if(floorPass==1){gl_FragColor=texture2D(coat,col.xy);return;}
   // Soft shadows and subtle team-color reflections use the floor texture
   // beneath the contact point rather than opaque disks.
   if(world.z<.06 && world.z>.001){
     vec3 maple=texture2D(coat,(world.xy+vec2(9.,14.))/vec2(112.,74.)).rgb;
     gl_FragColor=vec4(mix(maple,col,world.z<.025?.09:.37),1.);
   } else gl_FragColor=vec4(col,1.);
 }`
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  const uniform = (k) => gl.getUniformLocation(program, k),
    cam = uniform('camera'),
    pers = uniform('perspective'),
    pass = uniform('floorPass');
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  for (const [key, offset] of [
    ['pos', 0],
    ['tint', 12],
  ]) {
    const a = gl.getAttribLocation(program, key);
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 24, offset);
  }
  const data = new Float32Array(600000);
  let n = 0;
  function vertex(x, y, z, r, g, b) {
    data[n++] = x;
    data[n++] = y;
    data[n++] = z;
    data[n++] = r;
    data[n++] = g;
    data[n++] = b;
  }
  function v(p, col, k = 1) {
    vertex(...p, col[0] * k, col[1] * k, col[2] * k);
  }
  function mesh(a, b, r, end, color, steps = 7) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2],
      L = Math.hypot(dx, dy, dz) || 1;
    const theta = Math.atan2(dy, dx),
      sin = Math.sin(theta),
      cos = Math.cos(theta),
      len = Math.hypot(dx, dy) / L;
    const col = rgb(color);
    let lastA, lastB;
    for (let i = 0; i <= steps; i++) {
      const u = (i * tau) / steps,
        tx = Math.cos(u),
        ty = Math.sin(u),
        x = (cos * tx * dz) / L - sin * ty,
        y = (sin * tx * dz) / L + cos * ty,
        z = -tx * len;
      const p = [a[0] + x * r, a[1] + y * r, a[2] + z * r],
        q = [b[0] + x * end, b[1] + y * end, b[2] + z * end];
      if (i) {
        const k = 0.84 - 0.15 * x + 0.18 * z + 0.1 * y;
        v(lastA, col, k);
        v(lastB, col, k);
        v(p, col, k);
        v(p, col, k);
        v(lastB, col, k);
        v(q, col, k);
        if (end) {
          v(lastB, col);
          v(q, col);
          v(b, col);
        }
        if (r) {
          v(lastA, col, 0.7);
          v(p, col, 0.7);
          v(a, col, 0.7);
        }
      }
      lastA = p;
      lastB = q;
    }
  }
  function orb(x, y, z, r, color) {
    for (let i = -2; i < 2; i++) {
      const u = (i * tau) / 8,
        t = ((i + 1) * tau) / 8;
      mesh(
        [x, y, z + r * Math.sin(u)],
        [x, y, z + r * Math.sin(t)],
        r * Math.cos(u),
        r * Math.cos(t),
        color,
        10
      );
    }
  }
  const white = '#f5f5ff',
    ink = '#141c35',
    orange = '#ff6522';
  function player(a, shadows) {
    const { x, y, z, team, arm, stride, slot, yaw } = a;
    const tone = ['#b7734d', '#8a5033', '#d8996d', '#794330', '#a76749'][(slot + team) % 5],
      kit = colors[team];
    const C = Math.cos(yaw),
      S = Math.sin(yaw);
    const point = (u, v, t) => [x + C * u - S * v, y + S * u + C * v, z + t];
    const hip = point(0, 0, 3.15),
      back = point(0.26, 0, 5.08);
    if (shadows) {
      const size = 1.05 + z * 0.09;
      mesh([x, y + 1.2, 0.013], [x, y + 1.2, 0.018], 1.05, 1.05, kit, 12);
      mesh([x, y, 0.03], [x, y, 0.04], size, size, ink, 14);
    }
    mesh(hip, back, 0.59, 0.85, kit, 10);
    mesh(point(0, 0, 3.2), point(0.04, 0, 3.34), 0.625, 0.62, white);
    orb(...point(0.32, 0, 5.66), 0.5, tone);
    mesh(point(0.3, 0, 5.85), point(0.26, 0, 6.23), 0.5, 0.34, ink);
    for (const side of [-1, 1]) {
      const lateral = a.action === 'Slide';
      const leg = stride * side * (lateral ? 0.4 : 1);
      const reach = lateral ? 0.56 + 0.24 * stride : 0.56;
      const knee = point(0.26 + 0.59 * leg, side * 0.45, 1.77 + Math.max(0, leg) * 0.44);
      const ankle = point(-0.18 + leg, side * reach, 0.31 + Math.max(0, -leg) * 0.6);
      mesh(point(0, side * 0.35, 3.23), knee, 0.46, 0.34, kit);
      mesh(knee, ankle, 0.29, 0.18, tone);
      mesh(ankle, [ankle[0] + C * 0.66, ankle[1] + S * 0.66, ankle[2] - 0.06], 0.26, 0.22, white);
      const spread = lateral ? 1.23 : 1;
      const elbow = point(0.1 - leg * 0.36, side * (arm + 0.7) * spread, 4 + arm * 1.75);
      const hand = point(1.12 - leg * 0.4, side * (arm > 0.8 ? 0.3 : 1.12), 3.2 + arm * arm * 4);
      if (a.hasBall && side === 1 && a.action === 'Dribble')
        hand[2] = Math.max(2.4, Math.min(4, liveBall[2] + 0.5));
      if (a.action === 'Pass' || a.action === 'Receive' || a.action === 'Steal') {
        hand[0] += C * 0.65;
        hand[1] += S * 0.65;
        hand[2] = 4.6;
      }
      mesh(point(0.2, side * 0.65, 4.93), elbow, 0.27, 0.2, tone);
      mesh(elbow, hand, 0.21, 0.16, tone);
    }
  }
  let liveBall;
  function goal(x, d, stretch) {
    const line = (a, b, r, col) => mesh(a, b, r, r, col, 5);
    line([x - d * 8, 25, 0], [x - d * 8, 25, 9], 0.5, ink);
    line([x - d * 8, 25, 9], [x - d, 25, 10], 0.27, ink);
    for (const w of [1.5, 3]) {
      const at = (y, z) => [x - d * 1.2, 25 + y, z];
      const low = w === 3 ? 9.5 : 10,
        high = w === 3 ? 13 : 11.7;
      for (const j of [-w, w]) line(at(j, low), at(j, high), 0.09, white);
      for (const z of [low, high]) line(at(-w, z), at(w, z), 0.09, white);
    }
    const rim = (i) => [
      x + 0.82 * Math.cos((i * tau) / 16),
      25 + 0.82 * Math.sin((i * tau) / 16),
      10,
    ];
    for (let i = 0; i < 16; i++) {
      line(rim(i), rim(i + 1), 0.09, orange);
      if (!(i % 2)) {
        const [u, v] = rim(i + 1);
        line(
          rim(i),
          [
            x + (u - x) * (0.54 + stretch * 0.34),
            25 + (v - 25) * (0.54 + stretch * 0.34),
            8.6 - stretch * 0.45,
          ],
          0.04,
          white
        );
      }
    }
  }
  const floor = (x, y, z) => vertex(x, y, z, (x + 9) / 112, (y + 14) / 74, 0);
  for (const [y, z, yy, zz] of [
    [-4.8, 0, 60, 0],
    [-14, 9, -4.8, 0],
  ]) {
    floor(-9, y, z);
    floor(103, y, z);
    floor(-9, yy, zz);
    floor(103, y, z);
    floor(-9, yy, zz);
    floor(103, yy, zz);
  }
  const floorCount = n / 6;

  for (let i = 0; i < 14; i++) {
    const x = i < 7 ? 13 + i * 2 : 69 + (i - 7) * 2;
    mesh([x, -2, 0], [x, -2, 2.1], 0.71, 0.71, colors[Number(i >= 7)]);
  }
  const fixed = n;
  return {
    draw(view, players, ball, shadows, net = 0) {
      n = fixed;
      liveBall = ball;
      goal(5.25, 1, ball[0] < 47 ? net : 0);
      goal(88.75, -1, ball[0] > 47 ? net : 0);
      for (const a of players) player(a, shadows);
      orb(...ball, 0.55, orange);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0.033, 0.043, 0.088, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n), gl.DYNAMIC_DRAW);
      gl.uniform4f(cam, ...view.slice(0, 4));
      gl.uniform3f(pers, view[4], view[5], canvas.width / canvas.height);
      gl.uniform1i(pass, 1);
      gl.drawArrays(gl.TRIANGLES, 0, floorCount);
      gl.uniform1i(pass, 0);
      gl.drawArrays(gl.TRIANGLES, floorCount, n / 6 - floorCount);
    },
    dispose() {
      gl.deleteBuffer(buf);
      gl.deleteTexture(tex);
      gl.deleteProgram(program);
    },
  };
}
