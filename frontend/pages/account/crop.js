// Work in the preview's fixed coordinate space. Only the inscribed square
// is encoded. Both axes are clamped after every gesture, including rotation.
export function cropEditor(dialog, source) {
  const $ = (id) => dialog.querySelector('[data-control="' + id + '"]');
  const cv = dialog.querySelector('.crop-stage canvas'),
    ctx = cv.getContext('2d'),
    mini = dialog.querySelector('.crop-preview canvas');
  let turn = 0,
    z = 1,
    x = 0,
    y = 0,
    points = new Map(),
    initial = null;
  const limit = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  function draw() {
    if (!source) return;
    const w = source.naturalWidth,
      h = source.naturalHeight,
      scale = (528 / Math.min(w, h)) * z;
    const edgeX = ((turn % 2 ? h : w) * scale - 528) / 2,
      edgeY = ((turn % 2 ? w : h) * scale - 528) / 2;
    x = limit(x, -edgeX, edgeX);
    y = limit(y, -edgeY, edgeY);
    ctx.save();
    ctx.fillStyle = '#e3ebf5';
    ctx.fillRect(0, 0, 600, 600);
    ctx.translate(300 + x, 300 + y);
    ctx.rotate((turn * Math.PI) / 2);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, (-w * scale) / 2, (-h * scale) / 2, w * scale, h * scale);
    ctx.restore();
    $('zoom').value = z;
    const small = mini.getContext('2d');
    small.imageSmoothingQuality = 'high';
    small.drawImage(cv, 36, 36, 528, 528, 0, 0, 96, 96);
  }
  function reset() {
    turn = 0;
    z = 1;
    x = 0;
    y = 0;
    points.clear();
    draw();
  }
  function zoom(n) {
    n = limit(n, 1, 4);
    x *= n / z;
    y *= n / z;
    z = n;
    draw();
  }
  $('zoom').oninput = (e) => zoom(+e.target.value);
  $('less').onclick = () => zoom(z - 0.16);
  $('more').onclick = () => zoom(z + 0.16);
  $('reset').onclick = reset;
  $('rotate').onclick = () => {
    turn = (turn + 1) % 4;
    [x, y] = [-y, x];
    draw();
  };
  cv.onwheel = (e) => {
    e.preventDefault();
    zoom(z * Math.exp(-e.deltaY * 0.0015));
  };
  cv.onkeydown = (e) => {
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      e.key
    ];
    if (!dir) return;
    e.preventDefault();
    x += dir[0] * 8;
    y += dir[1] * 8;
    draw();
  };
  function gesture() {
    const [a, b] = [...points.values()];
    if (!a) return null;
    return {
      x: b ? (a.x + b.x) / 2 : a.x,
      y: b ? (a.y + b.y) / 2 : a.y,
      d: b ? Math.hypot(b.x - a.x, b.y - a.y) : 0,
    };
  }
  cv.onpointerdown = (e) => {
    if (points.size >= 2) return;
    cv.setPointerCapture(e.pointerId);
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    initial = gesture();
  };
  cv.onpointermove = (e) => {
    if (!points.has(e.pointerId) || !initial) return;
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const now = gesture(),
      r = cv.getBoundingClientRect(),
      k = 600 / r.width;
    const newZ = initial.d > 0 ? limit((z * now.d) / initial.d, 1, 4) : z;
    x += (now.x - initial.x) * k + (1 - newZ / z) * ((initial.x - r.left) * k - 300 - x);
    y += (now.y - initial.y) * k + (1 - newZ / z) * ((initial.y - r.top) * k - 300 - y);
    z = newZ;
    initial = now;
    draw();
  };
  cv.onlostpointercapture =
    cv.onpointercancel =
    cv.onpointerup =
      (e) => {
        points.delete(e.pointerId);
        initial = gesture();
      };

  reset();
  return async () => {
    const out = document.createElement('canvas');
    out.width = out.height = 512;
    const context = out.getContext('2d', { alpha: false });
    context.imageSmoothingQuality = 'high';
    context.drawImage(cv, 36, 36, 528, 528, 0, 0, 512, 512);
    const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/webp', 0.89));
    if (blob?.type === 'image/webp') return blob;
    const pixels = context.getImageData(0, 0, 512, 512).data;
    const rgb = new Uint8Array(512 * 512 * 3);
    for (let i = 0, j = 0; i < pixels.length; i += 4) {
      rgb[j++] = pixels[i];
      rgb[j++] = pixels[i + 1];
      rgb[j++] = pixels[i + 2];
    }
    return new Blob([rgb], { type: 'application/x-courtside-rgb' });
  };
}
