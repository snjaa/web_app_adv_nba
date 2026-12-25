import { clamp, period, stamp } from './history.js';
export function timeline(root, g, ui, seek) {
  const total = g.total,
    max = Math.max(2, ...g.events.map((e) => Math.abs(e.diff)));
  root.innerHTML =
    '<div class="rs-periods">' +
    g.periods
      .map(
        (p, i) =>
          '<button style="flex:' +
          ((g.periods[i + 1]?.t ?? total) - p.t) +
          '">' +
          period(p.q) +
          '</button>'
      )
      .join('') +
    '</div><div class="rs-graph"><canvas width="1800" height="112"></canvas><i></i><output hidden></output></div><input aria-label="Replay position" type="range" min="0" step="any" max="' +
    total +
    '" value="0">';
  const strip = root.firstElementChild,
    graph = strip.nextElementSibling,
    canvas = graph.firstElementChild,
    progress = graph.children[1],
    tip = graph.lastElementChild,
    slider = root.lastElementChild;
  const c = canvas.getContext('2d');
  [...strip.children].forEach(
    (b, i) => (b.onclick = () => seek(i ? g.events[g.periods[i].i].t : 0))
  );
  slider.oninput = () => seek(+slider.value);
  let markers = [],
    last = 0,
    drag = false,
    list,
    index;
  const timeAt = (e) => {
    const r = graph.getBoundingClientRect();
    return clamp((e.clientX - r.left) / r.width) * total;
  };
  function preview(e) {
    const time = timeAt(e),
      t = ui.hide ? Math.min(time, last) : time;
    const nearest = markers.reduce(
      (a, p) => (Math.abs(p.t - time) < Math.abs((a?.t ?? Infinity) - time) ? p : a),
      null
    );
    const near =
      (!ui.hide || time <= last) &&
      nearest &&
      (Math.abs(nearest.t - time) * graph.clientWidth) / total < 5;
    const event = near ? nearest : g.at(t).e;
    tip.hidden = false;
    tip.style.left = clamp(time / total, 0.24, 0.76) * 100 + '%';
    tip.textContent =
      ui.hide && time > last
        ? stamp(time)
        : period(event.q) +
          ' · ' +
          (event.clock || stamp(event.left)) +
          ' · ' +
          event.score.join(' – ') +
          '\n' +
          (event.description || event.type);
    return near ? Math.max(0, event.t - 2) : time;
  }
  graph.onpointermove = (e) => {
    if (drag) seek(timeAt(e));
    else preview(e);
  };
  graph.onpointerdown = (e) => {
    graph.setPointerCapture(e.pointerId);
    drag = true;
    seek(preview(e));
    tip.hidden = true;
  };
  graph.onpointerup = graph.onpointercancel = () => (drag = false);
  graph.onpointerleave = () => (tip.hidden = true);
  function paint(s) {
    c.clearRect(0, 0, 1800, 112);
    c.fillStyle = '#ffffff33';
    c.fillRect(0, 52, 1800, 2);
    const x = (t) => (t / total) * 1800;
    for (const p of g.periods) c.fillRect(x(p.t), 0, 2, 112);
    for (const a of g.events) {
      if (ui.hide && a.i > s.e.i) break;
      const start = x(a.t),
        w = x(g.events[a.i + 1]?.t ?? total) - start + 1,
        h = (a.diff / max) * 48;
      c.fillStyle = g.clubs[a.diff > 0 ? 0 : 1].tone;
      c.fillRect(start, 52, w, -h);
      if (a.change || (a.points && a.analytics.run.some((v) => v >= 8))) {
        c.fillStyle = 'white';
        c.fillRect(start, 49 - h, 5, 6);
      }
    }
    markers = list.filter(
      (e) =>
        (!ui.hide || e.i <= s.e.i) &&
        (ui.focus ||
          ui.filter ||
          e.shot ||
          e.subs.length ||
          e.clutch ||
          /steal|foul|block|turnover/.test(e.tags))
    );
    for (const e of markers) {
      c.fillStyle = e.k < 0 ? '#aaa' : g.clubs[e.k].tone;
      c.fillRect(x(e.t), e.points === 3 ? 96 : 102, ui.focus || ui.filter ? 6 : 3, 10);
    }
  }
  return (s) => {
    last = s.time;
    progress.style.left = (last / total) * 100 + '%';
    slider.value = last;
    if (list !== ui.list || index !== s.e.i) {
      const repaint = list !== ui.list || ui.hide;
      list = ui.list;
      index = s.e.i;
      if (repaint) paint(s);
      [...strip.children].forEach((b, i) =>
        b.setAttribute('aria-current', g.periods[i].q === s.e.q)
      );
    }
  };
}
