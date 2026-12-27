import { X, Y, Z, pi, ta, sin, cos, add, mul, dot, mix, clamp } from './math.js';

export function renderer(gl, level) {
  const resources = [],
    textures = [];
  function keep(type, obj) {
    resources.push([type, obj]);
    return obj;
  }
  function dispose() {
    for (const [type, obj] of resources) gl['delete' + type](obj);
    resources.length = 0;
  }
  const vert = `#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 st;
layout(location=3) in vec3 A;
layout(location=4) in vec3 B;
layout(location=5) in vec3 C;
layout(location=6) in vec3 center;
layout(location=7) in vec4 tint;
uniform vec3 eye,R,U,V;
uniform vec2 lens;
uniform float flip;
out vec3 P,N;
flat out vec4 color;
out vec2 uv;
void main(){
 mat3 m=mat3(A,B,C);
 P=m*pos+center; P.y*=flip;
 N=normalize(m*(normal/vec3(dot(A,A),dot(B,B),dot(C,C))));
 uv=st;color=tint;
 vec3 d=P-eye;float z=-dot(d,V);
 gl_Position=vec4(dot(d,R)*lens.x,dot(d,U)*lens.y,z*1.0016-.5004,z);
}`;
  const frag = `#version 300 es
precision highp float;
in vec3 P,N;
flat in vec4 color;
in vec2 uv;
uniform sampler2D floorTex,crowdTex,bandTex,suits;
uniform vec3 eye,shadow[31],features;
uniform float flip;
out vec4 pixel;
void main(){
 vec3 n=normalize(N),v=normalize(eye-P),c=color.rgb;
 float m=color.a;
 // Cull near-side furniture and lights when the camera is outside the seating bowl.
 if(m!=1.&&m!=2.&&m!=3.&&abs(P.z)>28.3&&P.z*eye.z>0.&&abs(eye.z)>25.)discard;
 if(m==1.){
  vec3 floorColor=texture(floorTex,uv).rgb;
  float shade=0.;
  for(int j=0;j<int(features.x);j++){
   vec2 d=P.xz-shadow[j].xz;
   float dist=dot(d,d);
   float a=j==10?.65:1.;
   if(dist>44.)continue;if(j>10){shade+=.51*exp(-dist*8.)/(1.+shadow[j].y*7.);continue;} shade+=a*(.32*exp(-dist*1.1)+.15*exp(-dist*.116)+.12*exp(-dot(d-vec2(.95,.64),d-vec2(.95,.64))*.42))/(1.+shadow[j].y*.42);
  }
  float spec=0.;
  for(int j=0;j<6;j++){
   vec3 l=normalize(vec3(14.+float(j%3)*33.,34.,float(j/3)*42.-21.)-P);
   spec+=pow(max(0.,dot(l,reflect(-v,n))),32.);
  }
  vec2 q=(P.xz-vec2(47.,0.))/vec2(56.,34.);
  c=floorColor*(1.04-.115*dot(q,q))*(1.-min(.63,shade))+(.074+.01*features.y)*spec;
  pixel=vec4(c,1.-features.y*.1);return;
 }
 if(m==2.||m==3.){
  if(dot(N,eye-P)<0.)discard;
  vec3 tex=m==2.?texture(crowdTex,uv+vec2(0.,features.z*.009*sin(uv.x*87.))).rgb*(1.+features.z*.32):texture(bandTex,uv).rgb;
  pixel=vec4(tex,1.);return;
 }
 if(m==4.){pixel=vec4(.69,.87,1.,.16);return;}
 if(m==5.){pixel=vec4(c,1.);return;}
 if(m==6.){
 vec3 a=vec3(sin(uv.x*6.283),sin((uv.y-.5)*3.14159),cos(uv.x*6.283));a.xz*=cos((uv.y-.5)*3.14159);
 float seam=min(min(abs(a.x),abs(a.y)),abs(abs(a.z)-.47-.31*a.x*a.x));
 float grain=fract(sin(dot(floor(uv*vec2(130.,65.)),vec2(127.1,311.7)))*43758.54);
 c=mix(vec3(.108,.047,.02),c*(.93+.14*grain),smoothstep(.021,.059,seam));
 }
 if(m>=10.){
  vec2 tuv=vec2(fract(uv.x*2.),1.-uv.y);
  float tile=2.*(m-10.)+step(.5,uv.x);vec2 id=vec2(mod(tile,5.),floor(tile/5.));
  c=texture(suits,(id+clamp(tuv,.005,.995))/vec2(5.,4.)).rgb;
 }
 vec3 L=normalize(vec3(-.38,.86,.32)),L2=normalize(vec3(.6,.65,-.54));
 float key=max(0.,dot(n,L));
 float fill=max(0.,dot(n,L2));
 float rim=pow(1.-max(0.,dot(v,n)),3.);
 vec3 light=vec3(.54,.56,.62)+key*vec3(.51,.49,.45)+fill*.29+n.y*.08;
 vec3 endColor=c*light*clamp(.69+abs(P.y)*.21,.66,1.)+vec3(.16,.18,.23)*rim+.09*pow(max(0.,dot(n,normalize(v+L))),22.);
 if(flip<0.)endColor*=.62;
 pixel=vec4(endColor,1.);
}`;
  const prog = keep('Program', gl.createProgram());
  for (const [k, src] of [
    [gl.VERTEX_SHADER, vert],
    [gl.FRAGMENT_SHADER, frag],
  ]) {
    const sh = gl.createShader(k);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(prog, sh);
    gl.deleteShader(sh);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const loc = (k) => gl.getUniformLocation(prog, k);
  const uniforms = Object.fromEntries(
    ['R', 'V', 'U', 'eye', 'lens', 'flip', 'shadow[0]', 'features'].map((k) => [k, loc(k)])
  );
  let meshes = [];
  function geometry(nx, ny, surface) {
    let verts = [],
      inds = [];
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const u = i / nx,
          v = j / ny,
          k = j * (nx + 1) + i;
        verts.push(...surface(u, v), u, v);
        if (i < nx && j < ny) inds.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1);
      }
    let vao = keep('VertexArray', gl.createVertexArray());
    gl.bindVertexArray(vao);
    const buf = (type, d) => {
      let b = keep('Buffer', gl.createBuffer());
      gl.bindBuffer(type, b);
      gl.bufferData(type, d, gl.STATIC_DRAW);
      return b;
    };
    buf(gl.ARRAY_BUFFER, new Float32Array(verts));
    buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(inds));
    function attr(i, n, size, start, div = 0) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, size * 4, start * 4);
      gl.vertexAttribDivisor(i, div);
    }
    attr(0, 3, 8, 0);
    attr(1, 3, 8, 3);
    attr(2, 2, 8, 6);
    let stream = keep('Buffer', gl.createBuffer());
    gl.bindBuffer(gl.ARRAY_BUFFER, stream);
    for (let i = 3; i <= 7; i++) attr(i, i === 7 ? 4 : 3, 16, (i - 3) * 3, 1);
    let ob = { vao, stream, count: inds.length, data: new Float32Array(16 * 2048), n: 0 };
    gl.bufferData(gl.ARRAY_BUFFER, ob.data.byteLength, gl.DYNAMIC_DRAW);
    meshes.push(ob);
    return ob;
  }
  const sphere = geometry(10 + level * 2, 7 + level, (u, v) => {
    let p = (v - 0.5) * pi,
      b = u * ta,
      f = [sin(b) * cos(p), sin(p), cos(b) * cos(p)];
    return [...f, ...f];
  });
  const tube = (a, b, n = 7 + level) =>
    geometry(n, 3, (u, v) => {
      let k = u * ta - pi / 2,
        h = v < 0.5 ? -0.5 : 0.5,
        r = v === 0 || v === 1 ? 0 : v < 0.5 ? a : b;
      return [r * sin(k), h, r * cos(k), sin(k), a - b, cos(k)];
    });
  const pole = tube(1, 1);
  // Contoured muscle and fabric profiles taper independently toward the joints.
  function profile(radii) {
    return geometry(8 + level * 2, radii.length - 1, (u, v) => {
      const j = Math.round(v * (radii.length - 1)),
        a = u * ta,
        r = radii[j];
      const slope = ((radii[j - 1] ?? r) - (radii[j + 1] ?? r)) * (radii.length - 1) * 0.5;
      return [r * sin(a), v - 0.5, r * cos(a), sin(a), slope, cos(a)];
    });
  }
  const leg = profile([0.83, 1, 1.035, 0.94, 0.79, 0.72, 0.72]);
  const shorts = profile([0.94, 1, 1, 0.97, 0.92, 0.9]);
  const block = geometry(4, 3, (u, v) => {
    const a = (u + 0.125) * ta,
      h = v < 0.5 ? -0.5 : 0.5,
      r = v === 0 || v === 1 ? 0 : 0.707107;
    return [
      r * sin(a),
      h,
      r * cos(a),
      0.24 * sin(a),
      v === 0 || v === 1 ? Math.sign(h) : 0,
      0.24 * cos(a),
    ];
  });
  const plane = () => geometry(1, 1, (u, v) => [u - 0.5, 0, v - 0.5, 0, 1, 0]);
  const park = plane(),
    stands = plane(),
    glass = plane(),
    stickers = plane(),
    solidMeshes = [sphere, pole, leg, shorts, block];
  const colors = Object.create(null);
  function rgb(c) {
    if (c[0] === '#') c = c.slice(1);
    if (c.length === 3) c = c.replace(/./g, (v) => v + v);
    return (colors[c] ??= [
      parseInt(c.slice(0, 2), 16) / 255,
      parseInt(c.slice(2, 4), 16) / 255,
      parseInt(c.slice(4), 16) / 255,
    ]);
  }
  function put(g, p, a, b, c, col, m = 0) {
    let i = 16 * g.n++,
      d = g.data;
    d.set(a, i);
    d.set(b, i + 3);
    d.set(c, i + 6);
    d.set(p, i + 9);
    d.set(rgb(col), i + 12);
    d[i + 15] = m;
  }
  function ball(p, x, c, y = x, z = x, r = X, f = Z, m = 0) {
    put(sphere, p, mul(r, x), mul(Y, y), mul(f, z), c, m);
  }
  function box(p, x, y, z, c, r = X, f = Z, m = 0) {
    put(block, p, mul(r, x), mul(Y, y), mul(f, z), c, m);
  }
  // Scratch basis for hundreds of limb and net transforms. put copies into the pooled instance buffer.
  const axis = new Float32Array(3),
    along = new Float32Array(3),
    binormal = new Float32Array(3),
    origin = new Float32Array(3);
  function rod(a, b, w, c, g = pole, thick = w, side = null, m = 0) {
    for (let k = 0; k < 3; k++) {
      along[k] = b[k] - a[k];
      origin[k] = (a[k] + b[k]) * 0.5;
    }
    const size = Math.hypot(...along);
    if (size < 0.0001) return;
    const r = side || (Math.abs(along[0]) > 0.95 * size ? Z : X);
    perpendicular(binormal, r, along);
    const d = Math.hypot(...binormal);
    if (!d) return;
    perpendicular(axis, along, binormal);
    for (let i = 0; i < 3; i++) {
      axis[i] *= w / (d * size);
      binormal[i] *= thick / d;
    }
    put(g, origin, axis, along, binormal, c, m);
  }
  function perpendicular(v, a, b) {
    v[0] = a[1] * b[2] - a[2] * b[1];
    v[1] = a[2] * b[0] - a[0] * b[2];
    v[2] = a[0] * b[1] - a[1] * b[0];
  }
  function ring(p, r, w, c, a = X, b = Z, m = 0, parts = 28) {
    let u = add(p, mul(a, r));
    for (let j = 1; j <= parts; j++) {
      let t = (j * ta) / parts,
        q = add(p, add(mul(a, r * cos(t)), mul(b, r * sin(t))));
      rod(u, q, w, c, pole, w, null, m);
      u = q;
    }
  }
  function send(g) {
    const first = g.base || 0;
    if (g.n <= first) return;
    gl.bindVertexArray(g.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, g.stream);
    gl.bufferSubData(gl.ARRAY_BUFFER, first * 64, g.data, first * 16, (g.n - first) * 16);
  }
  function paint(g) {
    if (g.n) {
      gl.bindVertexArray(g.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, g.count, gl.UNSIGNED_SHORT, 0, g.n);
    }
  }
  function texture(n, name, w, h, fn) {
    let el = document.createElement('canvas');
    el.width = w;
    el.height = h;
    const c = el.getContext('2d');
    fn(c, w, h);
    gl.activeTexture(gl.TEXTURE0 + n);
    gl.bindTexture(gl.TEXTURE_2D, (textures[n] ??= keep('Texture', gl.createTexture())));
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(loc(name), n);
  }

  const jersey = geometry(16 + 4 * level, 8, (u, v) => {
    const k = u * ta - pi / 2,
      j = Math.round(v * 8),
      radius = [0.79, 0.87, 0.84, 0.82, 0.86, 0.92, 1, 1.02, 0.94][j];
    return [radius * sin(k), v - 0.5, radius * cos(k), sin(k), -0.12, cos(k)];
  });
  solidMeshes.push(jersey);
  const orb = geometry(24, 16, (u, v) => {
    const p = (v - 0.5) * pi,
      b = u * ta,
      n = [sin(b) * cos(p), sin(p), cos(b) * cos(p)];
    return [...n, ...n];
  });
  solidMeshes.push(orb);
  function cachedPoles(build) {
    const first = pole.n;
    build();
    const snapshot = pole.data.slice(first * 16, pole.n * 16);
    pole.n = first;
    return () => {
      pole.data.set(snapshot, pole.n * 16);
      pole.n += snapshot.length / 16;
    };
  }
  const shadows = new Float32Array(31 * 3);
  function begin() {
    for (const g of meshes) g.n = g.base || 0;
    shadows.fill(1e3);
  }
  function freeze() {
    for (const g of meshes) {
      send(g);
      g.base = g.n;
    }
  }
  function paintFrame(cam, opt, cheer) {
    const { R, U, V, eye, l, aspect } = cam;
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0.023, 0.04, 0.08, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const [key, val] of Object.entries({ R, U, V, eye })) gl.uniform3fv(uniforms[key], val);
    gl.uniform2f(uniforms.lens, l / aspect, l);
    gl.uniform3fv(uniforms['shadow[0]'], shadows);
    gl.uniform3f(
      uniforms.features,
      opt.shadows ? (level > 1 ? 31 : 11) : 0,
      opt.reflections && level > 0 ? 1 : 0,
      cheer
    );
    for (const g of meshes) send(g);
    gl.uniform1f(uniforms.flip, 1);
    paint(stands);
    paint(stickers);
    if (opt.reflections && level > 0) {
      gl.uniform1f(uniforms.flip, -1);
      for (const g of solidMeshes) paint(g);
    }
    gl.uniform1f(uniforms.flip, 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    paint(park);
    gl.disable(gl.BLEND);
    for (const g of solidMeshes) paint(g);
    gl.enable(gl.BLEND);
    paint(glass);
    gl.disable(gl.BLEND);
  }
  return {
    begin,
    cachedPoles,
    freeze,
    paintFrame,
    dispose,
    texture,
    shadows,
    box,
    rod,
    ball,
    put,
    ring,
    park,
    stands,
    glass,
    stickers,
    orb,
    pole,
    leg,
    shorts,
    jersey,
    level,
  };
}
