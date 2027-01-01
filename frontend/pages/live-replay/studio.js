import { active, stateOf, quarter, scores, restoreTime } from './live-model.js';
import { fxControls } from './effects.js';
import { button, icon, esc, image, options, decorate } from './broadcast.js';
import { analysis, focusCard } from './analysis.js';
import { timeline } from './timeline.js';
import { arena, controls, preferences, graphics } from './arena3d/view.js';
const positions = new Map();
import { matches, clips, clamp, period, stamp } from './history.js';

export function scoreboard(g) {
  const club = (c, k) =>
    `<div class="rs-club" style="--club:${c.primary};--tone:${c.tone}">${image(c.logo)}<div><small>${esc(c.city)}</small><strong>${esc(c.club)}</strong><em>${esc(c.alias)}</em><small></small></div><b>0</b></div>`;
  return `<div class="rs-score">${club(g.clubs[0])}<div class="rs-clock"><small></small><strong></strong><span></span></div>${club(g.clubs[1])}</div>`;
}
function layout(g) {
  return `<div class="rs-top">${button('back', 'Back to games', icon('back') + ' All games')}<span>${g.clubs.map((c) => esc(c.alias)).join(' &nbsp; / &nbsp; ')}</span><small>Replay Studio</small>${button('games', 'Games library')}${button('keys', 'Keyboard shortcuts')}${button('panel', 'Toggle analysis')}</div>
 <div class="rs-layout"><div class="rs-viewer">
 ${scoreboard(g)}
 <div class="rs-stage"><canvas aria-label="Reconstructed basketball court. Select players in Lineups for keyboard access."></canvas>
 ${controls()}<span class="av-hint" tabindex="0" title="Basketball positions and paths are estimated from recorded events. Drag to orbit and scroll or pinch to zoom.">Reconstructed movement ⓘ</span>
 <span class="rs-moment" hidden></span><span class="rs-pos"></span></div>
 <div class="rs-map" hidden>
 <select aria-label="Shot team">${options(
   g.clubs.map((c) => c.alias),
   'Both teams'
 )}</select><select aria-label="Shot quarter">${options(
   g.periods.map((p) => [p.q, period(p.q)]),
   'All periods'
 )}</select>
 <select aria-label="Shot type">${options(
   [...new Set(g.events.map((e) => e.shot?.shot_type).filter(Boolean))].map((v) => [v, v]),
   'All shots'
 )}</select>
 <select aria-label="Shot result">${options(
   [
     ['Made', 'Made'],
     ['Missed', 'Missed'],
   ],
   'All results'
 )}</select>
 <select aria-label="Shot player">${options(
   [...g.people.values()].filter((p) => !p.unknown).map((p) => [p.id, p.full_name]),
   'All players'
 )}</select><span></span></div>
 <div class="rs-focus" hidden></div>
 <div class="rs-deck"><div class="rs-timeline"></div>
 <div class="rs-transport">
 ${button('restart', 'Restart')}${button('before', 'Previous play')}${button('rewind', 'Back 10 seconds', '−10')}${button('play', 'Play')}${button('forward', 'Forward 10 seconds', '+10')}${button('after', 'Next play')}
 <span></span>${button('shot', 'Shot Replay', icon('shot') + '<b>Shot Replay</b>')}${button('clutch', 'Final two minutes', icon('clock') + ' 2:00')}
 <select aria-label="Playback speed">${options([0.25, 0.5, 1, 1.5, 2, 4].map((x) => [x, x + '×']))}</select>
 ${button('settings', 'Replay settings')}${button('full', 'Fullscreen')}
 </div><div class="rs-key">${g.clubs.map((c) => '<span style="color:' + c.tone + '">● ' + esc(c.alias) + '</span>').join('')} &nbsp; Score difference <span></span></div></div>
 </div><aside class="rs-analysis"></aside></div>
 <dialog><div>${button('close', 'Close')}<h3>Replay settings</h3></div><section>
 <label>Markers <select>${options(['Jersey', 'Name', 'Compact'].map((x) => [x, x]))}</select></label>
 ${[
   ['high', 'Highlights only'],
   ['skip', 'Skip dead time'],
   ['trails', 'Tactical trails'],
   ['space', 'Tactical spacing'],
   ['assign', 'Estimated matchups'],
 ]
   .map(([id, v]) => '<label>' + v + '<input type="checkbox" data-setting="' + id + '"></label>')
   .join('')}
 ${graphics()}<p>Play-by-play events are recorded. Paths, matchups and possession estimates are reconstructed. Only recorded locations appear on the shot map.</p></section>
 <section><p>Space　 Play / pause</p><p>← →　 Seek 10 seconds</p><p>1 – 4　 Select quarter</p><p>F　 Fullscreen</p><p>Esc　 Clear focus / exit fullscreen</p></section></dialog>`;
}
export function mount(root, g, hide, close, live = null) {
  decorate(g);
  // Arena receives the full next possession ahead of its presentation. A local
  // transport can review the published prefix, never advance the server.
  const limit = () => (live?.edge && ui.live.state !== 'Final' ? live.edge(g) : g.total);
  const reviewing = !!live?.replay;
  root.innerHTML = layout(g);
  const ui = {
    live: live ? { state: stateOf(live) } : null,
    mode: 0,
    ...preferences(),
    tab: 0,
    filter: 0,
    team: '',
    hide: hide || !!live,
    focus: '',
    follow: false,
    style: 'Jersey',
    map: ['', '', '', ''],
    trails: true,
  };
  const q = (s) => root.querySelector(s),
    all = (s) => [...root.querySelectorAll(s)],
    act = (id) => q('[data-act="' + id + '"]');
  const controller = new AbortController(),
    { signal } = controller;
  const stage = q('.rs-stage'),
    map = q('.rs-map'),
    focus = q('.rs-focus'),
    moment = q('.rs-moment'),
    clock = q('.rs-clock'),
    clubs = all('.rs-club'),
    dialog = q('dialog'),
    speed = q('.rs-transport select'),
    runtime = q('.rs-transport span');
  if (live) {
    speed.insertAdjacentHTML('beforebegin', button('edge', 'Go Live', 'Go Live'));
    act('edge').onclick = goEdge;
    act('full').before(act('panel'));
    for (const [id, title] of [
      ['before', 'Previous play'],
      ['after', 'Next play'],
      ['settings', 'Settings and game data'],
    ]) {
      act(id).title = title;
      act(id).setAttribute('aria-label', title);
    }
    q('.rs-top').hidden = true;
    dialog.querySelector('section p').textContent =
      'Player positions and ball movement are reconstructed from recorded plays, not optical tracking. The clock follows reported events. Shot maps show recorded locations. Game days use Eastern time. Tip-off times are local.';
  }
  if (g.arena) {
    ui.limit = limit;
    root.addEventListener(
      'error',
      (e) => {
        if (e.target.tagName !== 'IMG') return;
        if (e.target.src.includes('/1040x760/'))
          e.target.src = e.target.src.replace('/1040x760/', '/260x190/');
        else e.target.hidden = true;
      },
      { capture: true, signal }
    );
    act('clutch').insertAdjacentHTML(
      'afterend',
      button('highlight', 'Next highlight', icon('highlight') + '<b>Next highlight</b>')
    );
    act('highlight').onclick = () => {
      const next = nextHighlight();
      if (next) playerAction('replay', next.t);
    };
    for (const [id, label] of [
      ['before', 'Previous possession'],
      ['after', 'Next possession'],
    ]) {
      act(id).title = label;
      act(id).setAttribute('aria-label', label);
    }
    act('edge').hidden = reviewing;
    dialog.querySelector('section p').textContent =
      'The room controls the score and game clock. Playback and cameras are private to this screen. Movement is reconstructed from recorded possessions. Coach commands always affect the live game.';
    q('.av-hint').textContent = 'Courtside Arena · 5v5';
    q('.av-hint').title = 'Drag to orbit. Pinch or scroll to zoom. Select a player to track.';
  }
  const fx = fxControls(root, g, ui, select, refresh);
  let paint = 0,
    roomFrame = 0;
  function invalidate() {
    if (playing || catchUp || roomFrame || paint || signal.aborted || document.hidden) return;
    paint = requestAnimationFrame(() => {
      paint = 0;
      if (!playing && !catchUp && !signal.aborted) drawCourt.draw(g.at(time));
    });
  }
  const drawCourt = arena(
    root,
    g,
    ui,
    select,
    (t) => playerAction('replay', t),
    invalidate,
    signal
  );
  const session = g.events[0].id;
  const panel = analysis(q('aside'), g, ui, seek, select, refresh, playerAction),
    track = timeline(q('.rs-timeline'), g, ui, seek);
  let time = live?.resume
      ? Math.min(limit(), live.resume.time)
      : reviewing
        ? 0
        : live
          ? limit()
          : Math.min(g.total, positions.get(session) || 0),
    following = !!live && !reviewing && !live.resume,
    catchUp = 0,
    frame,
    playing = false,
    last,
    prev = -2,
    lastSecond = -1,
    nextBoundary = 0,
    segments = [],
    nav = [],
    lastMove,
    scoreTimer;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function filter() {
    ui.list = g.events.filter(
      (e) =>
        !e.hiddenPlay &&
        matches(e, ui.filter) &&
        (!ui.focus || e.ids.includes(ui.focus)) &&
        (ui.team === '' ||
          e.k === +ui.team ||
          e.statistics.some((s) => s.team?.id === g.clubs[+ui.team].id))
    );
    nav = g.arena ? g.events.filter((e) => e.possessionStart) : ui.list;
    segments = clips(
      ui.high && !ui.filter && !ui.focus && ui.team === ''
        ? ui.list.filter((e) => e.points || /block|steal/.test(e.tags))
        : ui.list
    );
  }
  function refresh() {
    filter();
    render(true);
  }
  function select(id) {
    ui.focus = id;
    ui.tab = id ? 5 : 0;
    if (id && !root.classList.contains('immersive')) {
      q('aside').hidden = false;
      q('.rs-layout').classList.remove('wide');
    }
    ui.follow = ui.camera === 3;
    ui.high = false;
    if (ui.focus) {
      ui.filter = 0;
      ui.team = '';
      ui.map = ['', '', '', ''];
      all('.rs-map select')
        .slice(0, 4)
        .forEach((n) => (n.value = ''));
      q('.rs-tools select').value = '0';
      q('.rs-tools select:nth-child(2)').value = '';
    }
    q('.rs-map select:last-of-type').value = ui.focus;
    refresh();
  }
  function camera(i) {
    if (i !== -1) {
      if (stage.classList.contains('av-flat') && i === 1) i = 0;
      ui.camera = i;
      ui.follow = i === 3;
      drawCourt.save();
    }
    ui.mode = i === -1 ? 2 : i === 2 ? 1 : 0;
    map.hidden = i !== -1;
    all('[data-camera]').forEach((b, j) => b.setAttribute('aria-pressed', j === ui.camera));
    render(true);
  }
  function playerAction(key, t) {
    if (key === 'clear') return select('');
    if (key === 'follow') {
      return camera(ui.follow ? 0 : 3);
    }
    if (key === 'high') {
      if (ui.high) {
        ui.high = false;
        refresh();
        return;
      }
      ui.high = true;
      refresh();
      if (segments.length) {
        seek(segments[0][0]);
        play(true);
      }
    }
    if (key === 'map') {
      if (ui.mode === 2) return camera(ui.camera);
      ui.map.fill('');
      all('.rs-map select')
        .slice(0, 4)
        .forEach((n) => (n.value = ''));
      return camera(-1);
    }
    if (key === 'plays') {
      ui.tab = 0;
      ui.team = '';
      ui.filter = 0;
      all('.rs-tools select').forEach((b) => (b.selectedIndex = 0));
      refresh();
    }
    if (key === 'replay') {
      ui.high = ui.skip = false;
      if (ui.mode === 2) camera(ui.camera);
      seek(t - 3);
      play(true);
    }
  }
  function nextHighlight() {
    const end = limit();
    return g.events.find((e) => e.highlight && e.t > time + 0.1 && e.t <= end);
  }
  function announce(s) {
    const { e } = s;
    const scorer = s.rows.get(e.actor);
    const run = e.k >= 0 ? e.analytics.run[e.k] : 0;
    const msg =
      time >= g.total && (!live || ui.live.state === 'Final')
        ? 'Final · ' + e.score.join(' – ')
        : e.i < 0
          ? ''
          : e.highlight ||
            (e.subs.length
              ? 'Substitution · ' + g.people.get(e.subs[0][1]).full_name
              : e.type === 'startperiod'
                ? period(e.q) + ' begins'
                : e.type === 'endperiod'
                  ? 'End of ' + period(e.q)
                  : e.points
                    ? e.left <= 1
                      ? 'Buzzer beater'
                      : scorer &&
                          Math.floor(scorer.pts / 10) > Math.floor((scorer.pts - e.points) / 10)
                        ? g.people.get(e.actor).full_name + ' · ' + scorer.pts + ' PTS'
                        : run >= 8
                          ? run + '–0 run'
                          : '+' + e.points + ' · ' + (g.clubs[e.k]?.alias || '')
                    : e.tags?.includes('block')
                      ? 'Block'
                      : e.tags?.includes('steal')
                        ? 'Steal'
                        : '');
    clearTimeout(scoreTimer);
    moment.hidden = !msg;
    moment.textContent = msg;
    if (msg && (live || time < g.total))
      scoreTimer = setTimeout(() => (moment.hidden = true), 1350);
  }
  function render(force = false) {
    const s = g.at(time),
      { e } = s;
    const available = limit();
    const edge = time >= available,
      final = edge && (!live || ui.live.state === 'Final');
    const changed = e.i !== prev,
      second = Math.ceil(s.left);
    if (changed || force) {
      if (force && !playing && !following) {
        moment.hidden = true;
        clubs.forEach((n) => n.querySelector('.lg-bonus')?.remove());
      }
      stage.classList.toggle('clutch', !!e.clutch);
      clubs.forEach((node, k) => {
        const n = node.lastElementChild;
        const value =
          live && !g.arena && final && scores(live)[k] !== '–' ? scores(live)[k] : e.score[k];
        const delta = value - Number(n.firstChild.nodeValue);
        if (
          (playing || following) &&
          prev >= 0 &&
          changed &&
          e.i > prev &&
          delta > 0 &&
          delta <= 3 &&
          e.delta?.[k] === delta &&
          !reduced.matches
        ) {
          node.animate([{ boxShadow: 'inset 0 0 40px var(--tone)' }, { boxShadow: 'none' }], {
            duration: 700,
          });
          const bonus = document.createElement('span');
          bonus.className = 'lg-bonus';
          bonus.textContent = '+' + delta;
          n.append(bonus);
          bonus.animate(
            [
              { opacity: 1, transform: 'translateY(8px)' },
              { opacity: 0, transform: 'translateY(-18px)' },
            ],
            { duration: 900 }
          ).onfinish = () => bonus.remove();
        }
        if (+n.firstChild.nodeValue !== value && !reduced.matches)
          n.animate(
            [
              { transform: 'translateY(-6px)', opacity: 0.45 },
              { transform: 'none', opacity: 1 },
            ],
            { duration: 250 }
          );
        if (n.firstChild.nodeValue !== String(value)) n.firstChild.nodeValue = value;
        node.classList.toggle(
          'ball',
          e.pos === k && !final && !(edge && ui.live?.state === 'Halftime')
        );
        const timeout =
          (following ? live?.timeouts?.[k] : null) ??
          e[sidesKey(k) + '_timeouts_remaining'] ??
          e[sidesKey(k)]?.remaining_timeouts ??
          (time >= g.total ? g.clubs[k].remaining_timeouts : null);
        node.querySelector('div small:last-child').textContent =
          e.fouls[k] +
          (e.fouls[k] === 1 ? ' foul' : ' fouls') +
          (e.bonus[k] ? ' · Bonus' : '') +
          (timeout != null ? ' · ' + timeout + ' TO' : '');
      });
      q('.rs-pos').textContent =
        (following && live?.intermission) ||
        (final
          ? 'Final'
          : edge && ui.live?.state === 'Halftime'
            ? 'Halftime'
            : e.pos >= 0
              ? '●  ' + g.clubs[e.pos].alias + ' possession'
              : '');
      q('.rs-key span:last-child').textContent = g.arena
        ? g.clubs[0].alias + ' win probability · ' + e.winProbability + '%'
        : e.verified
          ? 'Sportradar NBA'
          : 'Inferred lineup';
      const state = final ? 'Final' : following ? ui.live.state : playing ? 'Replay' : 'Paused';
      act('shot').disabled = !g.events.some((a) => a.shot && a.i <= e.i);
      clock.firstElementChild.textContent = state.toUpperCase();
      clock.firstElementChild.dataset.state = state;
      if (
        changed &&
        prev >= 0 &&
        (e.i === prev + 1 || (g.arena && e.i > prev && e.t - time > -0.4)) &&
        (playing || following)
      )
        announce(s);
      else if (changed) moment.hidden = true;
      prev = e.i;
    }
    // Minute boundaries may fall between clock ticks on fractional provider clocks.
    if (changed || force || second !== lastSecond || s.elapsed >= nextBoundary) {
      fx(s);
      nextBoundary = Infinity;
      if (e.tracked)
        for (const id of e.line) {
          const min = s.rows.get(id).min;
          nextBoundary = Math.min(nextBoundary, Math.floor(min + s.elapsed) + 1 - min);
        }
      if (
        g.arena &&
        changed &&
        prev >= 0 &&
        !reduced.matches &&
        clock.dataset.period !== String(e.q)
      )
        clock.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 360 });
      clock.dataset.period = e.q;
      clock.children[1].textContent =
        live && edge && following && live.clock
          ? String(live.clock).replace(/^(\d):/, '0$1:')
          : stamp(second);
      const sc =
        (live && edge && following ? live.shot_clock : null) ?? e.shot_clock ?? e.shotclock;
      const shot =
        sc != null && Number.isFinite(+sc) ? Math.max(0, Math.ceil(sc - s.elapsed)) : null;
      clock.lastElementChild.textContent =
        quarter(e.q) + (final ? '' : ' · ') + (final ? '' : shot == null ? 'SC —' : 'SC ' + shot);
      ui.shotClock = final ? null : shot;
      clock.lastElementChild.title = shot == null ? 'Shot clock unavailable' : 'Shot clock';
      clock.lastElementChild.classList.toggle('warning', shot != null && shot < 5);
      if (ui.focus && root.classList.contains('immersive')) {
        const prevFace = focus.querySelector('img'),
          temp = document.createElement('template');
        temp.innerHTML = focusCard(g, s, ui);
        const img = temp.content.querySelector('img');
        if (img && prevFace && prevFace.src === img.src) img.replaceWith(prevFace);
        focus.replaceChildren(temp.content);
      }
      focus.hidden = !ui.focus;
      if (!q('aside').hidden) panel(s, force);
      lastSecond = second;
    }
    if (g.arena) {
      if (changed || force) act('highlight').disabled = !nextHighlight();
      live.present?.(s, following, playing, final);
    }
    const label = reviewing
      ? stamp(time) + ' / ' + stamp(g.total)
      : live
        ? following
          ? ''
          : stamp(Math.ceil(available - time)) + ' behind'
        : stamp(time) + ' / ' + stamp(g.total);
    if (live && (changed || force)) {
      const end = act('edge'),
        finished = ui.live.state === 'Final';
      end.textContent = following ? ui.live.state.toUpperCase() : finished ? 'To Final' : 'Go Live';
      end.dataset.state = following ? ui.live.state : 'Review';
      end.title = finished ? 'To Final' : 'Go Live';
      end.setAttribute('aria-label', end.title);
      end.disabled = following;
      speed.disabled = !g.arena && following && !finished;
      act('forward').disabled = act('after').disabled = following || edge;
      act('before').disabled = act('rewind').disabled = time <= 0;
      const pause = playing || (following && active(ui.live.state));
      const title = pause ? 'Pause' : 'Play';
      if (act('play').title !== title) {
        act('play').title = title;
        act('play').setAttribute('aria-label', title);
        act('play').innerHTML = icon(pause ? 'pause' : 'play');
      }
    }
    if (runtime.textContent !== label) runtime.textContent = label;
    track(s);
    drawCourt.draw(s);
  }
  function sidesKey(k) {
    return k ? 'home' : 'away';
  }
  function goEdge() {
    cancelAnimationFrame(frame);
    playing = false;
    catchUp = 0;
    ui.high = ui.skip = false;
    speed.value = '1';
    following = true;
    time = limit();
    render(true);
    followRoom();
  }

  function followRoom() {
    if (!g.arena || roomFrame || !following || document.hidden || signal.aborted || time >= g.total)
      return;
    roomFrame = requestAnimationFrame(() => {
      roomFrame = 0;
      if (!following || signal.aborted) return;
      time = limit();
      render();
      followRoom();
    });
  }
  function seek(t) {
    if (live) {
      following = false;
      if (catchUp) play(false);
    }
    time = clamp(t, 0, limit());
    last = performance.now();
    if (time >= g.total) play(false);
    render(true);
  }
  function tick(now) {
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    time = Math.min(limit(), time + dt * (catchUp || +speed.value));
    if (ui.high && !following) {
      const clip = segments.find((a) => a[1] >= time);
      if (!clip) {
        play(false);
        return;
      }
      time = Math.max(time, clip[0]);
    }
    if (ui.skip && !ui.high && !following) {
      const { b } = g.at(time);
      if (b.dead && b.t - time > 0.2) time = b.t - 0.2;
    }
    time = Math.min(time, limit());
    render();
    if (time >= limit()) {
      if (live) goEdge();
      else play(false);
    } else frame = requestAnimationFrame(tick);
  }
  function play(value) {
    cancelAnimationFrame(frame);
    playing = value;
    catchUp = 0;
    if (value) {
      if (live) following = false;
      if (time >= g.total) {
        if (live && active(ui.live.state)) return goEdge();
        time = 0;
        render(true);
      }
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    const b = act('play');
    b.innerHTML = icon(value ? 'pause' : 'play');
    b.title = value ? 'Pause' : 'Play';
    b.setAttribute('aria-label', b.title);
    render(true);
    wake();
  }
  function jump(dir) {
    const next =
      dir > 0 ? nav.find((e) => e.t > time + 0.1) : nav.findLast((e) => e.t < time - 0.1);
    if (next && next.t <= limit()) seek(next.t);
  }
  function wake() {
    root.classList.remove('idle');
    clearTimeout(lastMove);
    if (root.classList.contains('immersive') && (playing || following))
      lastMove = setTimeout(() => root.classList.add('idle'), 3000);
  }
  let wasHidden = false;
  function normal() {
    if (root.classList.contains('immersive')) {
      q('aside').hidden = wasHidden && !ui.focus;
      q('.rs-layout').classList.toggle('wide', q('aside').hidden);
      render(true);
    }
    root.classList.remove('immersive', 'idle');
    document.body.classList.remove('rs-lock');
  }
  function fullscreen() {
    if (root.classList.contains('immersive')) {
      if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
      normal();
      return;
    }
    wasHidden = q('aside').hidden;
    q('aside').hidden = true;
    q('.rs-layout').classList.add('wide');
    root.classList.add('immersive');
    render(true);
    document.body.classList.add('rs-lock');
    wake();
    root.requestFullscreen?.().catch(() => {});
  }
  function settings(keys) {
    dialog.querySelector('h3').textContent = keys
      ? 'Keyboard shortcuts'
      : live
        ? 'Settings & game data'
        : 'Replay settings';
    dialog.querySelectorAll('section').forEach((n, i) => (n.hidden = !!i !== keys));
    all('[data-setting]').forEach((n) => (n.checked = !!ui[n.dataset.setting]));
    dialog.showModal();
  }
  document.addEventListener(
    'fullscreenchange',
    () => {
      if (!document.fullscreenElement) normal();
    },
    { signal }
  );
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        if (live && following) goEdge();
        else play(false);
      } else if (g.arena && following) goEdge();
      else render(true);
    },
    { signal }
  );
  root.addEventListener('pointermove', wake, { signal });
  root.addEventListener('pointerdown', wake, { signal });
  const actions = {
    back: close,
    games: close,
    keys: () => settings(true),
    settings: () => settings(false),
    close: () => dialog.close(),
    panel: () => {
      q('aside').hidden = !q('aside').hidden;
      q('.rs-layout').classList.toggle('wide', q('aside').hidden);
      render(true);
    },
    play: () => {
      if (following && active(ui.live.state)) {
        following = false;
        play(false);
      } else play(!playing);
    },
    restart: () => seek(0),
    before: () => jump(-1),
    after: () => jump(1),
    forward: () => seek(time + 10),
    rewind: () => seek(time - 10),
    clutch: () => {
      const e = g.events.find((a) => a.q === g.periods.at(-1).q && a.left <= 120);
      if (e) seek(Math.max(0, e.t - (120 - e.left)));
    },
    shot: () => {
      const e = g.events.findLast((a) => a.shot && a.t <= time);
      if (e) playerAction('replay', e.t);
    },
    map: () => playerAction('map'),
    graphics: () => settings(false),
    full: fullscreen,
  };
  for (const [key, fn] of Object.entries(actions)) act(key).onclick = fn;
  speed.value = '1';
  if (g.arena)
    speed.onchange = () => {
      if (following && active(ui.live.state)) play(true);
    };
  all('[data-camera]').forEach((b, i) => (b.onclick = () => camera(i)));
  all('.rs-map select').forEach(
    (b, i) =>
      (b.onchange = () => {
        if (i === 4) select(b.value);
        else {
          ui.map[i] = b.value;
          render(true);
        }
      })
  );
  q('dialog select').onchange = (e) => {
    ui.style = e.target.value;
    render(true);
  };
  all('[data-setting]').forEach(
    (n) =>
      (n.onchange = () => {
        ui[n.dataset.setting] = n.checked;
        refresh();
      })
  );
  focus.onclick = (e) => {
    const id = e.target.closest('button')?.dataset.focus;
    if (id === '0') playerAction('follow');
    if (id === '1') {
      ui.tab = 1;
      if (q('aside').hidden) actions.panel();
      refresh();
    }
    if (id === '2') playerAction('high');
    if (id === '3') playerAction('map');
    if (id === '4') select('');
  };
  document.addEventListener(
    'keydown',
    (e) => {
      if (
        !root.isConnected ||
        dialog.open ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        document.querySelector('dialog[open],.iq-popup:not([hidden])')
      )
        return;
      if (e.key === 'Escape') {
        if (root.classList.contains('immersive')) fullscreen();
        else if (ui.focus) select('');
        return;
      }
      if (
        e.target.closest('input,select,textarea,[contenteditable]') ||
        (e.key === ' ' && e.target.closest('button') && e.target.matches(':focus-visible'))
      )
        return;
      const action = {
        ' ': actions.play,
        ArrowLeft: actions.rewind,
        ArrowRight: actions.forward,
        f: fullscreen,
      }[e.key.toLowerCase()];
      if (action) {
        e.preventDefault();
        action();
        wake();
      } else if (/^[1-4]$/.test(e.key)) q('.rs-periods').children[+e.key - 1]?.click();
    },
    { signal }
  );
  // A paused viewer still receives the growing seekable range.
  const edgeTimer =
    g.arena &&
    !reviewing &&
    setInterval(() => {
      if (following || playing || document.hidden || ui.live.state === 'Final') return;
      const end = limit();
      act('highlight').disabled = !nextHighlight();
      act('forward').disabled = act('after').disabled = time >= end;
      runtime.textContent = stamp(Math.ceil(end - time)) + ' behind';
      track(g.at(time));
    }, 400);
  filter();
  camera(ui.camera);
  if (live?.resume ? live.resume.playing : reviewing) play(true);
  else followRoom();
  function destroy() {
    if (!live && session) {
      positions.set(session, time);
      if (positions.size > 24) positions.delete(positions.keys().next().value);
    }
    clearInterval(edgeTimer);
    cancelAnimationFrame(roomFrame);
    cancelAnimationFrame(paint);
    controller.abort();
    q('.pf-guide')?.close();
    cancelAnimationFrame(frame);
    clearTimeout(scoreTimer);
    clearTimeout(lastMove);
    if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
    root.classList.remove('immersive', 'idle');
    document.body.classList.remove('rs-lock');
    drawCourt.destroy();
  }
  function update(next, game) {
    const old = g.at(time);
    const lastPlay = g.events.at(-1);
    const wasLive = ui.live.state === 'Live';
    live = game;
    ui.live.state = stateOf(game);
    if (next) {
      decorate(next);
      Object.assign(g, next);
      drawCourt.update();
      if (!g.people.has(ui.focus)) {
        ui.focus = '';
        ui.follow = ui.camera === 3;
      }
      const add = (n, v, label) => {
        if (![...n.options].some((o) => o.value === String(v))) n.add(new Option(label, v));
      };
      const fields = map.querySelectorAll('select');
      for (const p of g.periods) add(fields[1], p.q, period(p.q));
      for (const v of new Set(g.events.map((e) => e.shot?.shot_type).filter(Boolean)))
        add(fields[2], v, v);
      for (const p of g.people.values()) if (!p.unknown) add(fields[4], p.id, p.full_name);
      time = g.arena ? Math.min(time, limit()) : restoreTime(old, g);
      filter();
    }
    if (g.arena && following) {
      time = limit();
      render(true);
      followRoom();
      return;
    }
    if (following) {
      const gap = g.total - time;
      if (
        wasLive &&
        ui.live.state === 'Live' &&
        gap > 0 &&
        gap <= 90 &&
        (catchUp || g.events.at(-1).id !== lastPlay.id) &&
        !reduced.matches &&
        !document.hidden
      ) {
        if (!catchUp) {
          catchUp = Math.max(1, gap / 4);
          last = performance.now();
          frame = requestAnimationFrame(tick);
        }
      } else {
        cancelAnimationFrame(frame);
        catchUp = 0;
        time = g.total;
      }
    }
    render(true);
  }
  return live ? { destroy, update, select } : destroy;
}
