import { quarter } from './live-model.js';
import { clamp, period, stamp } from './history.js';
export function timeline(root, g, ui, seek) {
  let source = g.events,
    total = g.total,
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
  [...strip.querySelectorAll('button')].forEach(
    (b, i) => (b.onclick = () => seek(i ? g.events[g.periods[i].i].t : 0))
  );
  function periods() {
    const end = g.events.at(-1),
      count = Math.max(4, end.q);
    const finished = ui.live.state === 'Final';
    const length = g.periodLength || 720;
    const future = finished ? 0 : end.left + Math.max(0, 4 - end.q) * length;
    const width = Math.max(0.07, total / (total + future));
    root.style.setProperty('--played', width * 100 + '%');
    const buttons = strip.querySelectorAll('button');
    for (let i = 0; i < count; i++) {
      const p = g.periods.find((x) => x.q === i + 1);
      const b = buttons[i] || document.createElement('button');
      b.textContent = quarter(i + 1);
      b.disabled = !p;
      const span = p ? (g.periods[g.periods.indexOf(p) + 1]?.t ?? total) - p.t : 0;
      b.style.flex = finished
        ? String(span || 1)
        : String(i + 1 === end.q ? span + end.left : span || length);
      if (p) b.onclick = () => seek(i ? g.events[p.i].t : 0);
      if (!buttons[i]) strip.append(b);
    }
    for (let i = count; i < buttons.length; i++) buttons[i].remove();
    slider.max = total;
    slider.setAttribute('aria-label', 'Playback position');
    graph.classList.toggle('lg-edge', ui.live.state !== 'Final');
  }
  if (ui.live) periods();
  slider.oninput = () => seek(+slider.value);
  let edgeIndex,
    markers = [],
    last = 0,
    drag = false,
    list,
    index;
  const timeAt = (e) => {
    const r = graph.getBoundingClientRect();
    return clamp((e.clientX - r.left) / r.width) * total;
  };
  function preview(e) {
    const time = Math.min(timeAt(e), ui.limit?.() ?? total),
      t = ui.hide ? Math.min(time, last) : time;
    const nearest = markers.reduce(
      (a, p) => (Math.abs(p.t - time) < Math.abs((a?.t ?? Infinity) - time) ? p : a),
      null
    );
    const near =
      (g.arena || !ui.hide || time <= last) &&
      nearest &&
      (Math.abs(nearest.t - time) * graph.clientWidth) / total < 5;
    const event = near ? nearest : g.at(t).e;
    tip.hidden = false;
    tip.style.left = ui.live
      ? clamp((time / total) * graph.clientWidth, 100, root.clientWidth - 100) + 'px'
      : clamp(time / total, 0.24, 0.76) * 100 + '%';
    tip.textContent =
      ui.hide && time > last
        ? near && g.arena
          ? period(event.q) +
            ' · ' +
            event.clock +
            ' · ' +
            (event.highlight ? 'Highlight' : event.type)
          : stamp(time)
        : (ui.live ? quarter(event.q) : period(event.q)) +
          ' · ' +
          (event.clock || stamp(event.left)) +
          ' · ' +
          event.score.join(' – ') +
          '\n' +
          ([g.people.get(event.actor)?.full_name, event.type].filter(Boolean).join(' · ') +
            '\n' +
            (event.description || ''));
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
      if (a.highlight || a.change || (a.points && a.analytics.run.some((v) => v >= 8))) {
        c.fillStyle = 'white';
        c.fillRect(start, 49 - h, 5, 6);
      }
    }
    markers = list.filter(
      (e) =>
        (g.arena ? e.i <= edgeIndex : !ui.hide || e.i <= s.e.i) &&
        (ui.focus ||
          ui.filter ||
          e.shot ||
          e.subs.length ||
          e.clutch ||
          /steal|foul|block|turnover/.test(e.tags))
    );
    for (const e of markers) {
      c.fillStyle = e.k < 0 ? '#aaa' : g.clubs[e.k].tone;
      if (e.highlight) {
        c.beginPath();
        c.arc(x(e.t), 85, 6, 0, Math.PI * 2);
        c.fill();
      }
      c.fillRect(x(e.t), e.points === 3 ? 96 : 102, ui.focus || ui.filter ? 6 : 3, 10);
    }
  }
  return (s) => {
    if (
      ui.live &&
      (source !== g.events || graph.classList.contains('lg-edge') === (ui.live.state === 'Final'))
    ) {
      source = g.events;
      total = g.total;
      max = Math.max(2, ...g.events.map((e) => Math.abs(e.diff)));
      periods();
      list = null;
    }
    last = s.time;
    progress.style.left = (last / total) * 100 + '%';
    if (ui.limit) {
      const edge = ui.limit();
      const available = g.at(edge).e.i;
      if (available !== edgeIndex) list = null;
      edgeIndex = available;
      graph.style.setProperty('--edge', (edge / total) * 100 + '%');
      if (slider.max !== String(edge)) slider.max = edge;
      slider.style.width = 'calc(var(--played,100%) * ' + edge / total + ')';
    }
    slider.value = last;
    if (list !== ui.list || index !== s.e.i) {
      const repaint = list !== ui.list || ui.hide;
      list = ui.list;
      index = s.e.i;
      if (repaint) paint(s);
      [...strip.querySelectorAll('button')].forEach((b, i) =>
        b.setAttribute('aria-current', (ui.live ? i + 1 : g.periods[i].q) === s.e.q)
      );
    }
  };
}
