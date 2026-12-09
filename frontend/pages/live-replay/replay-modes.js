export let ReplayModes;
/* Three lenses over the same recorded event stream. No synthetic analytics. */
(() => {
  'use strict';
  const ns = 'http://www.w3.org/2000/svg',
    mk = (tag, cls, text) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text !== undefined) e.textContent = text;
      return e;
    },
    svg = (tag, attrs) => {
      const n = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      return n;
    };
  function summarize(events, player) {
    let made = 0,
      attempts = 0,
      three = 0,
      threeA = 0,
      ft = 0,
      ftA = 0,
      points = 0;
    for (const e of events)
      for (const s of e.statistics || []) {
        if (player && s.player?.id !== player) continue;
        if (s.type === 'fieldgoal') {
          attempts++;
          if (s.three_point_shot) threeA++;
          if (s.made) {
            made++;
            if (s.three_point_shot) three++;
            points += s.points ?? (s.three_point_shot ? 3 : 2);
          }
        }
        if (s.type === 'freethrow') {
          ftA++;
          if (s.made) ft++;
        }
      }
    return {
      made,
      attempts,
      three,
      threeA,
      ft,
      ftA,
      points,
      fg: attempts ? (made / attempts) * 100 : null,
      efg: attempts ? ((made + 0.5 * three) / attempts) * 100 : null,
      ppa: attempts ? points / attempts : null,
    };
  }
  function attach(c) {
    c.mode = 'tactical';
    const host = mk('div', 'replay-modebar');
    host.setAttribute('aria-label', 'Replay mode');
    const modes = [
      ['tactical', 'TACTICAL', 'Байрлал ба тактик'],
      ['cinematic', 'CINEMATIC', 'Тоглолтыг мэдэр'],
      ['analytics', 'ANALYTICS', 'Бүртгэл ба тоонууд'],
    ];
    for (const [id, title, sub] of modes) {
      const b = mk('button', 'mode-tab');
      b.type = 'button';
      b.dataset.mode = id;
      b.setAttribute('aria-pressed', String(id === c.mode));
      b.append(mk('b', '', title), mk('span', '', sub));
      b.onclick = () => setMode(c, id);
      host.append(b);
    }
    c.root.querySelector('.replay-guide').after(host);
    c.modebar = host;
    const stage = c.n('court').parentElement;
    c.cameraButton = c.root.querySelector('.arena-controls button');
    c.cameraButton.hidden = true;
    const arrowLayer = svg('svg', {
      viewBox: '0 0 100 100',
      preserveAspectRatio: 'none',
      'aria-hidden': 'true',
    });
    arrowLayer.classList.add('tactical-arrows');
    const arrowId = 'move-' + c.root.id;
    arrowLayer.innerHTML = `<defs><marker id="${arrowId}" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0L5 2.5L0 5" fill="#d8f563"/></marker></defs><g></g>`;
    c.n('court').append(arrowLayer);
    c.arrows = arrowLayer.querySelector('g');
    c.arrowId = arrowId;
    const effect = mk('div', 'event-fx');
    effect.setAttribute('aria-hidden', 'true');
    effect.innerHTML = '<i></i><i></i><i></i><i></i><i></i><i></i><b></b>';
    c.n('court').append(effect);
    c.effect = effect;
    const caption = mk('p', 'mode-caption');
    caption.dataset.n = 'mode-caption';
    stage.before(caption);
    const charts = mk('div', 'replay-analytics');
    charts.hidden = true;
    charts.innerHTML =
      '<div class="analytics-heading"><span>THE SHOT STORY</span><h3>Шидэлт бүр өөр түүхтэй.</h3></div><div class="analytics-controls"><label>Хамрах хүрээ<select data-a="scope"><option value="through">Сонгосон мөч хүртэл</option><option value="full">Бүтэн тоглолт</option></select></label><label>Тоглогч<select data-a="player"><option value="all">Бүх тоглогч</option><option value="selected">Дагаж буй тоглогч</option></select></label><label>Дүрслэл<select data-a="layer"><option value="shots">Шидэлтийн цэгүүд</option><option value="heat">Шидэлтийн нягтрал</option><option value="events">Бүх үйл явдлын цэг</option></select></label></div><div class="analytics-kpis" data-a="kpis"></div><div class="shot-map" data-a="map"></div><div class="shot-legend"><span>● Оносон</span><span>× Алдсан</span><span>● Бусад үйл явдал</span></div><p class="analytics-note" data-a="note"></p><p class="analytics-note">Цэгийг дарж тэр мөчид очно. Heatmap нь шидэлтийн давтамж; тоглогчийн хөдөлгөөний зураглал биш. eFG% нь 3 онооны шидэлтийн нэмэлт үнэ цэнийг тооцно.</p>';
    stage.after(charts);
    c.charts = charts;
    charts.querySelectorAll('select').forEach((el) => (el.onchange = () => analytics(c)));
    const explore = mk('div', 'replay-explore');
    explore.innerHTML =
      '<b>МӨЧӨӨ ОЛ.</b><button data-find="made">Дараагийн оноо</button><button data-find="defense">Дараагийн хамгаалалт</button><button data-find="foul">Дараагийн алдаа</button><span role="status"></span>';
    c.root.querySelector('.nba-controls').after(explore);
    explore.querySelectorAll('button').forEach(
      (b) =>
        (b.onclick = () => {
          let found = -1;
          for (let i = c.index + 1; i < c.events.length; i++) {
            const kind = CourtStudio.classify(c.events[i]).kind;
            if (
              kind === b.dataset.find ||
              (b.dataset.find === 'defense' && ['steal', 'block', 'rebound'].includes(kind))
            ) {
              found = i;
              break;
            }
          }
          if (found >= 0) {
            c.seek(found);
            explore.querySelector('span').textContent = '';
          } else
            explore.querySelector('span').textContent = 'Үлдсэн хэсэгт энэ төрлийн үйл явдал алга.';
        })
    );
    c.explore = explore;
    setMode(c, 'tactical');
  }
  function setMode(c, id) {
    c.mode = id;
    c.root.dataset.replayMode = id;
    c.modebar
      .querySelectorAll('button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === id)));
    const stage = c.n('court').parentElement;
    stage.hidden = id === 'analytics';
    stage.classList.toggle('flat', id !== 'cinematic');
    c.charts.hidden = id !== 'analytics';
    c.n('mode-caption').textContent = {
      tactical:
        'TACTICAL · 10 тоглогчийн байрлал, сумнууд тооцоолсон. Тасархай дугуй нь бүртгэгдсэн үйл явдлын цэг.',
      cinematic:
        'CINEMATIC · Бодит үйл явдлыг тайлбарласан анимац. Камер, нисэлт, завсрын хөдөлгөөн тооцоолсон.',
      analytics: 'ANALYTICS · Зөвхөн API-д бүртгэгдсэн үйл явдал, шидэлтийн цэг ба статистик.',
    }[id];
    onEvent(c);
  }
  function onEvent(c) {
    if (!c.modebar) return;
    c.arrows.replaceChildren();
    c.effect.className = 'event-fx';
    c.effect.querySelector('b').textContent = '';
    if (!c.scene) {
      if (c.mode === 'analytics') analytics(c);
      return;
    }
    const scene = c.scene;
    const prev = c.previousScene;
    if (!scene.dead && prev)
      for (const [id, to] of scene.targets) {
        const from = prev.targets.get(id);
        if (!from || Math.hypot(to.x - from.x, to.y - from.y) < 4) continue;
        const path = svg('path', {
          d: `M${from.x} ${from.y} Q${(from.x + to.x) / 2} ${(from.y + to.y) / 2 - 3} ${to.x} ${to.y}`,
          stroke: '#d8f563',
          'stroke-width': id === c.selected ? 0.75 : 0.4,
          fill: 'none',
          'stroke-dasharray': '1.5 1',
          'marker-end': `url(#${c.arrowId})`,
          opacity: id === c.selected ? 1 : 0.5,
        });
        c.arrows.append(path);
      }
    const screen = /screen/i.test(
      (scene.e.plays || []).map((p) => p.name).join(' ') +
        ' ' +
        (scene.e.qualifiers || []).map((p) => p.qualifier).join(' ')
    );
    c.n('mode-caption').textContent += screen ? ' • Screen бүртгэгдсэн; байрлал нь ирээгүй.' : '';
    c.lastFxKey = null;
    if (c.mode === 'analytics') analytics(c);
  }
  function frame(c, t, frame, reduced) {
    if (!c.modebar || !c.scene) return;
    const scene = c.scene,
      court = c.n('court');
    if (c.mode === 'cinematic' && !reduced) {
      const turn = (scene.basket === 'right' ? 1 : -1) * Math.sin(t * Math.PI) * 2.5;
      court.style.transform = `rotateX(24deg) rotateZ(${turn}deg) scale(${1 + Math.sin(t * Math.PI) * 0.025})`;
    } else court.style.transform = '';
    const fxKey = scene.e.id + ':' + frame.result;
    if (fxKey !== c.lastFxKey) {
      c.lastFxKey = fxKey;
      const p =
        scene.shot && scene.hoop ? scene.hoop : scene.targets.get(scene.actor) || { x: 50, y: 50 };
      c.effect.style.left = p.x + '%';
      c.effect.style.top = p.y + '%';
      c.effect.className = 'event-fx';
      c.effect.querySelector('b').textContent = '';
      if (frame.result) {
        const kind = scene.block ? 'block' : scene.kind;
        c.effect.dataset.kind = kind;
        c.effect.className = 'event-fx result ' + kind;
        c.effect.querySelector('b').textContent =
          {
            made:
              '+' +
              (scene.shot?.points ??
                (scene.shot?.type === 'freethrow' ? 1 : scene.shot?.three_point_shot ? 3 : 2)),
            miss: 'MISS',
            foul: 'FOUL',
            rebound: 'REB',
            steal: 'STEAL',
            block: 'BLOCK',
            turnover: 'TO',
            substitution: 'SUB',
            injury: 'STOP',
            timeout: 'TIMEOUT',
            violation: 'STOP',
            break: 'BREAK',
            jumpball: 'TIP',
          }[kind] || '';
      }
    }
    for (const [id, v] of c.points) {
      v.el.classList.toggle('event-actor', id === scene.actor && frame.result);
      v.el.dataset.event = scene.block ? 'block' : scene.kind;
    }
  }
  function analytics(c) {
    const panel = c.charts;
    if (!panel) return;
    const q = (k) => panel.querySelector(`[data-a="${k}"]`),
      full = q('scope').value === 'full',
      player = q('player').value === 'selected' ? c.selected : null,
      events = full ? c.events : c.events.slice(0, c.index + 1),
      layer = q('layer').value,
      summary = summarize(events, player);
    q('kpis').replaceChildren();
    for (const [label, value] of [
      ['FG', summary.made + '/' + summary.attempts],
      ['FG%', summary.fg == null ? '—' : summary.fg.toFixed(1) + '%'],
      ['eFG%', summary.efg == null ? '—' : summary.efg.toFixed(1) + '%'],
      ['PTS / FGA', summary.ppa == null ? '—' : summary.ppa.toFixed(2)],
      ['3PT', summary.three + '/' + summary.threeA],
      ['FT', summary.ft + '/' + summary.ftA],
    ]) {
      const tile = mk('div');
      tile.append(mk('small', '', label), mk('strong', '', value));
      q('kpis').append(tile);
    }
    const map = q('map');
    map.replaceChildren();
    const outline = c.n('court').querySelector('svg').cloneNode(true);
    outline.removeAttribute('aria-hidden');
    outline.setAttribute('aria-label', 'Recorded NBA event locations');
    map.append(outline);
    let plotted = 0,
      missing = 0;
    const bins = new Map();
    events.forEach((e, index) => {
      const shot = (e.statistics || []).find((s) => s.type === 'fieldgoal'),
        participant =
          layer === 'events'
            ? (e.statistics || []).some((s) => s.player?.id === player)
            : shot?.player?.id === player;
      if (player && !participant) return;
      if (layer !== 'events' && !shot) return;
      const p = ReplayMotion.location(e);
      if (!p) {
        if (shot) missing++;
        return;
      }
      plotted++;
      if (layer === 'heat') {
        const x = Math.min(9, Math.floor(p.x / 10)),
          y = Math.min(5, Math.floor(p.y / 16.667)),
          key = x + ',' + y;
        bins.set(key, (bins.get(key) || 0) + 1);
        return;
      }
      const dot = mk(
        'button',
        'shot-dot ' + (shot ? (shot.made ? 'made' : 'miss') : 'other'),
        shot ? (shot.made ? '•' : '×') : '•'
      );
      dot.style.left = p.x + '%';
      dot.style.top = p.y + '%';
      dot.title = `${e.periodLabel} ${e.clock} · ${e.description || e.event_type}`;
      dot.setAttribute('aria-label', dot.title);
      dot.classList.toggle('current', index === c.index);
      dot.onclick = () => {
        c.seek(index);
      };
      map.append(dot);
    });
    if (layer === 'heat') {
      const max = Math.max(1, ...bins.values());
      for (const [key, count] of bins) {
        const [x, y] = key.split(',').map(Number),
          tile = mk('div', 'heat-cell', String(count));
        tile.style.left = x * 10 + '%';
        tile.style.top = (y * 100) / 6 + '%';
        tile.style.background = `rgba(255,123,54,${0.2 + (0.7 * count) / max})`;
        tile.title = count + ' recorded shots';
        map.append(tile);
      }
    }
    q('note').textContent =
      `${full ? 'Бүтэн тоглолт' : 'Сонгосон мөч хүртэл'} · ${player ? c.roster?.get(player)?.full_name || 'Тоглогч' : 'Бүх тоглогч'} · ${plotted} бүртгэгдсэн цэг${missing ? ' · ' + missing + ' шидэлтийн байрлал ирээгүй' : ''}. PTS/FGA нь торгуулийн оноог оруулахгүй.`;
    if (!plotted) {
      const empty = mk('div', 'shot-empty', 'Энэ сонголтод байрлалтай үйл явдал алга.');
      map.append(empty);
    }
  }
  window.ReplayModes = ReplayModes = { attach, onEvent, frame, analytics, summarize };
})();
