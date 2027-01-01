import { esc, image, portrait, icon } from './broadcast.js';
import { stamp, period } from './history.js';
import { playerState, shooting } from './performance.js';
import { badges } from './effects.js';

function jersey(c, p) {
  return `<svg aria-hidden="true" viewBox="0 0 96 108">
 <path fill="#060f22" d="M32 3H64L48 26Z"/>
 <path fill="${c.marker}" stroke="${c.tone}" stroke-width="2" d="M16 8L33 2Q48 19 63 2L80 8Q77 35 91 38L87 101Q48 109 9 101L5 38Q19 35 16 8Z"/>
 <path d="M20 7Q23 34 6 42M76 7Q73 34 90 42M31 3Q48 25 65 3M8 96Q48 103 88 96" fill="none" stroke="${c.secondary}" stroke-width="3"/>
 <path fill="#060e2350" d="M5 42L19 48L12 95H9ZM91 42L77 48L84 95H87Z"/>
 <g text-anchor="middle" font-weight="900" fill="${c.number}"><text x="48" y="38" font-size="13" letter-spacing="1.4">${esc(c.alias)}</text><text x="48" y="81" font-size="47">${esc(p.jersey_number ?? '–')}</text></g></svg>`;
}
const secondary = {
  stl: 'Steals',
  blk: 'Blocks',
  to: 'Turnovers',
  pf: 'Fouls',
  oreb: 'Off. reb',
  dreb: 'Def. reb',
  pm: '+ / −',
};
const control = (action, label, html = label) =>
  '<button data-pf="' +
  action +
  '" aria-label="' +
  label +
  '" title="' +
  label +
  '">' +
  html +
  '</button>';
function identity(c, p, a) {
  const number = esc(p.jersey_number ?? '–');
  return `<div class="pf-bio" style="--club:${c.primary}">
 <span aria-hidden="true">${number}</span><div class="pf-photo">${jersey(c, p)}${portrait(p)}</div>
 <div class="pf-title"><small>${image(c.logo)} ${esc(c.alias)}　/　#${number}</small><strong>${esc(p.full_name)}</strong>
 <small>${esc(p.primary_position || p.position || '')} <span></span></small></div>
 <div class="pf-cycle">${control('prev', 'Previous player', icon('prev'))}${control('next', 'Next player', icon('next'))}</div></div>
 <div class="pf-body">
 <div class="pf-badges"></div>
 <div class="pf-stats">${['pts', 'reb', 'ast', 'min'].map((k) => '<div>' + k.toUpperCase() + '<b data-stat="' + k + '"></b></div>').join('')}</div>
 <div class="pf-small">${Object.entries(c.arena ? { ...secondary, energy: 'Energy' } : secondary)
   .map(([k, v]) => '<span>' + v + ' <b data-stat="' + k + '"></b></span>')
   .join('')}</div>
 <div class="pf-head">Shooting <small></small></div>
 ${shooting(a)
   .map(
     ({ label }) =>
       '<div class="pf-meter"><div>' +
       label +
       '<small></small><b></b></div><div><i></i></div></div>'
   )
   .join('')}
 <div class="pf-head">Recent shots <small>Last 6 attempts</small></div><div class="pf-log"></div>
 ${c.arena ? '<div class="pf-recent"></div>' : ''}
 <div class="pf-actions">${control('map', 'Shot Map', icon('map') + ' Shot Map')}${control('plays', 'View Plays', icon('play') + ' View Plays')}</div>
 <div class="pf-more">${control('follow', 'Follow')}${control('high', 'Possessions')}${control('clear', 'Clear')}</div></div>`;
}

export function playerPanel(host, g, ui, select, action) {
  let bio, current, prevEvent, roster, stats, meters;
  let start;
  const step = (dir) => {
    const ids = roster.filter((id) => !g.people.get(id).unknown);
    if (!ids.length) return;
    const i = ids.indexOf(ui.focus);
    select(ids[i < 0 ? (dir > 0 ? 0 : ids.length - 1) : (i + dir + ids.length) % ids.length]);
  };
  host.onpointerdown = (e) => {
    start = e.isPrimary && e.pointerType === 'touch' ? e : null;
  };
  host.onpointercancel = () => {
    start = null;
  };
  host.onpointerup = (e) => {
    if (!start || start.pointerId !== e.pointerId) return;
    const dx = e.clientX - start.clientX,
      dy = e.clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 1.6 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
  };
  host.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.replay != null) action('replay', +b.dataset.replay);
    const key = b.dataset.pf;
    if (key === 'prev' || key === 'next') step(key === 'next' ? 1 : -1);
    else if (key) action(key);
  };
  const q = (selector) => host.querySelector(selector);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function update(n, value, animate = false) {
    const str = String(value);
    if (n.textContent === str) return;
    if (n.textContent && animate && !reduced.matches)
      n.animate(
        [
          { opacity: 0.35, transform: 'translateY(3px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 220 }
      );
    n.textContent = str;
  }
  return (s) => {
    const p = g.people.get(ui.focus);
    const keyBio =
      ui.live && p
        ? [p.full_name, p.jersey_number, p.reference, p.position, p.primary_position].join('|')
        : '';
    const changed = current !== ui.focus || bio !== keyBio;
    bio = keyBio;
    const subs = !roster || roster.some((id, i) => id !== s.e.line[i]);
    roster = s.e.line;
    current = ui.focus;
    if (!p) {
      if (changed || subs)
        host.innerHTML =
          '<div class="pf-head">On court</div>' +
          roster
            .map((id) => {
              const who = g.people.get(id);
              return (
                '<button class="pf-pick" data-player="' +
                esc(id) +
                '">' +
                image(g.clubs[who.k].logo) +
                ' #' +
                esc(who.jersey_number ?? '–') +
                '　' +
                esc(who.full_name) +
                '</button>'
              );
            })
            .join('');
      return;
    }
    const { a, min, ...rest } = ui.effects.get(p.id) ?? playerState(s, p.id);
    if (changed) {
      const active = document.activeElement?.dataset.pf;
      host.innerHTML = identity(g.clubs[p.k], p, a);
      host.scrollTop = 0;
      const img = q('.rs-face');
      if (img) {
        const show = () => {
          if (img.naturalWidth) img.parentElement?.classList.add('loaded');
        };
        img.onload = show;
        show();
      }
      if (active === 'prev' || active === 'next')
        q('[data-pf=' + active + ']').focus({ preventScroll: true });
      stats = [...host.querySelectorAll('[data-stat]')];
      meters = [...host.querySelectorAll('.pf-meter')];
    }
    update(
      q('.pf-title span'),
      roster.includes(p.id) ? (s.e.verified ? 'On court' : 'Inferred') : 'Bench'
    );
    badges(q('.pf-badges'), { ...rest, min }, stamp);
    const official =
      (!ui.live || ui.live.state === 'Final') && s.e.i === g.events.length - 1
        ? p.statistics
        : null;
    const pm = official?.pls_min ?? (s.e.tracked ? a.pm : null);
    const values = {
      ...a,
      min: official?.minutes ?? (min == null ? '—' : stamp(min)),
      pm:
        pm == null
          ? '—'
          : (official?.pls_min == null && !g.arena ? '~' : '') + (pm > 0 ? '+' : '') + pm,
    };
    if (p.unknown) {
      for (const k of Object.keys(values)) values[k] = '—';
    }
    if (a.oreb + a.dreb !== a.reb) values.oreb = values.dreb = '—';
    if (g.arena) {
      const frame = s.e.segment.frame,
        j = p.seat;
      const u = 1 - (s.left - frame.end) / frame.elapsed;
      values.energy =
        Math.round(frame.startEnergy[p.k][j] * (1 - u) + frame.energy[p.k][j] * u) + '%';
    }
    stats.forEach((n) => update(n, values[n.dataset.stat], n.dataset.stat !== 'min'));
    update(q('.pf-head small'), period(s.e.q) + ' · ' + stamp(Math.ceil(s.left)));
    const map = q('[data-pf=map]');
    const label = ui.mode === 2 ? 'Back to Court' : 'Shot Map';
    if (map.title !== label) {
      map.title = label;
      map.setAttribute('aria-label', label);
      map.innerHTML = icon(ui.mode === 2 ? 'back' : 'map') + label;
    }
    q('[data-pf=follow]').setAttribute('aria-pressed', ui.follow);
    q('[data-pf=high]').setAttribute('aria-pressed', !!ui.high);
    if (!changed && prevEvent === s.e) return;
    prevEvent = s.e;
    shooting(a).forEach(({ made, attempts, pct }, i) => {
      const n = meters[i];
      update(n.querySelector('small'), i === 4 ? 'TS%' : p.unknown ? '—' : made + ' / ' + attempts);
      update(n.querySelector('b'), pct == null ? '—' : pct.toFixed(1) + '%');
      n.querySelector('i').style.transform = 'scaleX(' + Math.min(1, pct / 100) + ')';
    });
    if (g.arena) {
      const events = [];
      for (let i = s.e.i; i >= 0 && events.length < 3; i--) {
        const e = g.events[i],
          stat = e.statistics.find((v) => v.player?.id === p.id);
        if (!stat) continue;
        const label =
          stat === e.shot
            ? e.description
            : {
                personalfoul: 'Personal foul',
                fouldrawn: 'Foul drawn',
                assist: 'Assist',
                steal: 'Steal',
                turnover: 'Turnover',
                block: 'Block',
                rebound: 'Rebound',
              }[stat.type];
        events.push(
          '<button data-replay="' +
            e.t +
            '"><b>' +
            period(e.q) +
            ' · ' +
            esc(e.clock) +
            '</b>' +
            esc(label || e.description) +
            icon('play') +
            '</button>'
        );
      }
      const recent = q('.pf-recent');
      recent.innerHTML = events.length
        ? '<div class="pf-head">Recent actions</div>' + events.join('')
        : '';
    }
    const shots = [];
    for (let i = s.e.i; i >= 0 && shots.length < 6; i--) {
      const e = g.events[i];
      if (e.actor === p.id && e.shot?.type === 'fieldgoal') shots.unshift(e);
    }
    const log = q('.pf-log');
    const key = JSON.stringify(shots.map((e) => [e.id, e.t, e.shot.made, e.description]));
    if (log.dataset.key !== key) {
      log.dataset.key = key;
      log.innerHTML =
        shots
          .map(
            (e) =>
              '<button data-replay="' +
              e.t +
              '" class="' +
              (e.shot.made ? 'made' : 'miss') +
              '" title="' +
              esc(e.description || e.type) +
              '"><b>' +
              (e.shot.made ? (e.shot.three_point_shot ? '+3' : '+2') : '×') +
              '</b>' +
              period(e.q) +
              '<br>' +
              esc(e.clock) +
              '</button>'
          )
          .join('') || '<small>No field goal attempts yet.</small>';
    }
  };
}
