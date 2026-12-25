import { playerPanel } from './player.js';
import { esc, options, portrait, image } from './broadcast.js';
import { period, stamp, filters } from './history.js';
const pct = (n, d) => (d ? Math.round((n * 1000) / d) / 10 + '%' : '—');
const minutes = (s, id) =>
  s.e.tracked ? stamp(s.rows.get(id).min + (s.e.line.includes(id) ? s.elapsed : 0)) : '—';
export function focusCard(g, s, ui) {
  const p = g.people.get(ui.focus);
  if (!p) return '';
  const a = s.rows.get(p.id);
  return (
    portrait(p) +
    '<div><b>' +
    esc(p.full_name) +
    ' · ' +
    esc(g.clubs[p.k].alias) +
    ' #' +
    esc(p.jersey_number ?? '–') +
    '</b><br>' +
    a.pts +
    ' PTS　' +
    a.reb +
    ' REB　' +
    a.ast +
    ' AST　' +
    a.fg +
    '/' +
    a.fga +
    ' FG　' +
    minutes(s, p.id) +
    ' MIN</div><div>' +
    ['Follow', 'Stats', 'Possessions', ui.mode === 2 ? 'Back to court' : 'Shot map', 'Clear']
      .map(
        (v, i) =>
          '<button data-focus="' +
          i +
          '" aria-pressed="' +
          (!i && ui.follow) +
          '">' +
          (!i && ui.follow ? 'Following' : v) +
          '</button>'
      )
      .join('') +
    '</div>'
  );
}
export function analysis(root, g, ui, seek, select, refresh, action) {
  const tabs = ['Player', 'Plays', 'Box Score', 'Teams'];
  const ids = [5, 0, 1, 2];
  root.innerHTML =
    '<div class="rs-tabs">' +
    tabs.map((t, i) => '<button data-tab="' + ids[i] + '">' + t + '</button>').join('') +
    '<i></i></div><div class="rs-tools"><select aria-label="Play filter">' +
    options(filters) +
    '</select><select aria-label="Team highlights">' +
    options(
      g.clubs.map((c) => c.alias),
      'Both'
    ) +
    '</select><button>Auto-follow</button></div><div class="rs-feed" tabindex="0"></div>';
  const bar = root.firstElementChild,
    tools = bar.nextElementSibling,
    feed = root.lastElementChild,
    follow = tools.lastElementChild;
  root.insertAdjacentHTML(
    'beforeend',
    '<div class="pf-player" hidden></div><div class="pf-teams" hidden><button data-tab="2">Team stats</button><button data-tab="3">Lineups</button><button data-tab="4">Analytics</button></div><div class="pf-filter" hidden><b></b><button>All players ×</button></div>'
  );
  const player = root.querySelector('.pf-player'),
    teams = root.querySelector('.pf-teams'),
    filter = root.querySelector('.pf-filter');
  root.append(feed);
  const showPlayer = playerPanel(player, g, ui, select, action);
  filter.lastElementChild.onclick = () => select('');
  let current,
    active,
    auto = true,
    shown = -1,
    list,
    oldIndex;
  tools.children[0].onchange = (e) => {
    ui.filter = +e.target.value;
    refresh();
  };
  tools.children[1].onchange = (e) => {
    ui.team = e.target.value;
    refresh();
  };
  const toggle = (value) => {
    auto = value;
    follow.textContent = auto ? 'Auto-follow' : 'Resume follow';
    follow.setAttribute('aria-pressed', auto);
  };
  toggle(true);
  feed.onwheel = feed.ontouchmove = () => {
    if (!current) toggle(false);
  };
  feed.onpointerdown = (e) => {
    if (!current && e.target === feed) toggle(false);
  };
  feed.onkeydown = (e) => {
    if (!current && /Arrow|Page/.test(e.key)) toggle(false);
  };
  follow.onclick = () => {
    toggle(!auto);
    refresh();
  };
  root.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tab) {
      ui.tab = +b.dataset.tab;
      refresh();
    }
    if (b.dataset.player) select(b.dataset.player);
    if (b.dataset.play) seek(g.events[+b.dataset.play].t);
  };
  function play(e) {
    const club = g.clubs[e.k];
    return (
      '<button data-play="' +
      e.i +
      '"><span>' +
      period(e.q) +
      '<b>' +
      esc(e.clock) +
      '</b></span>' +
      (club ? image(club.logo) : '<i></i>') +
      '<span><small>' +
      esc(e.type.replace(/(made|miss|foul|change)$/, ' $1')) +
      '</small>' +
      esc(e.description || e.type) +
      '</span><b>' +
      (e.points ? '+' + e.points : '') +
      '</b></button>'
    );
  }
  function stats(s) {
    const { e, totals } = s;
    const section = (c, k) => '<h4>' + image(c.logo) + esc(c.name) + '</h4>';
    function player(p) {
      return (
        '<button data-player="' +
        esc(p.id) +
        '">' +
        esc(p.jersey_number ?? '–') +
        ' · ' +
        esc(p.full_name) +
        '</button>'
      );
    }
    const box = (k, bench) =>
      [...g.people.values()]
        .filter(
          (p) => p.k === k && !p.unknown && (bench == null || bench !== e.line.includes(p.id))
        )
        .sort(
          (a, b) =>
            +e.line.includes(b.id) - +e.line.includes(a.id) ||
            s.rows.get(b.id).pts - s.rows.get(a.id).pts
        )
        .map((p) => {
          const a = s.rows.get(p.id);
          const official = e.i === g.events.length - 1 ? p.statistics : null;
          const pm = esc(official?.pls_min ?? (e.tracked ? '~' + a.pm : '—'));
          return (
            '<tr class="' +
            (p.id === ui.focus ? 'chosen' : e.line.includes(p.id) ? 'on' : '') +
            '"><td>' +
            player(p) +
            '</td><td>' +
            esc(official?.minutes || minutes(s, p.id)) +
            '</td>' +
            (ui.tab === 1
              ? [
                  a.pts,
                  a.reb,
                  a.ast,
                  a.stl,
                  a.blk,
                  a.to,
                  a.fg + '/' + a.fga,
                  a.three + '/' + a.ta,
                  a.ft + '/' + a.fta,
                ]
              : [a.pf, pm]
            )
              .map((v) => '<td>' + v + '</td>')
              .join('') +
            '</tr>'
          );
        })
        .join('');
    const table = (headers, body) =>
      '<div class="rs-table"><table><thead><tr>' +
      headers.map((v) => '<th>' + esc(v) + '</th>').join('') +
      '</tr></thead><tbody>' +
      body +
      '</tbody></table></div>';
    if (ui.tab === 1)
      return g.clubs
        .map(
          (c, k) =>
            section(c, k) + table('Player MIN PTS REB AST STL BLK TO FG 3PT FT'.split(' '), box(k))
        )
        .join('');
    if (ui.tab === 3)
      return (
        (e.verified
          ? '<p>~ Estimated plus/minus</p>'
          : '<p>Inferred lineup · unconfirmed slots shown on court</p>') +
        g.clubs
          .map(
            (c, k) =>
              section(c, k) +
              [false, true]
                .map(
                  (b) =>
                    '<small>' +
                    (b ? 'Bench' : 'On court') +
                    '</small>' +
                    table(['Player', 'MIN', 'PF', '+/−'], box(k, b))
                )
                .join('')
          )
          .join('') +
        '<h4>Substitutions</h4>' +
        g.events
          .slice(0, e.i + 1)
          .reverse()
          .flatMap((x) =>
            x.subs.map(
              ([a, b]) =>
                '<button data-play="' +
                x.i +
                '">' +
                period(x.q) +
                ' ' +
                esc(x.clock) +
                ' · ' +
                esc(g.people.get(a).full_name) +
                ' → ' +
                esc(g.people.get(b).full_name) +
                '</button>'
            )
          )
          .join('')
      );
    const compare = (label, values) => {
      const nums = values.map((v) => parseFloat(v) || 0),
        max = Math.max(1, ...nums);
      return (
        '<div class="rs-stat"><b>' +
        values[0] +
        '</b>' +
        label +
        '<b>' +
        values[1] +
        '</b><div>' +
        nums
          .map(
            (v, k) =>
              '<i style="--bar:' + g.clubs[k].tone + ';--width:' + (v / max) * 100 + '%"></i>'
          )
          .join('') +
        '</div></div>'
      );
    };
    const pair = compare(
      'Through ' + period(e.q),
      g.clubs.map((c) => esc(c.alias))
    );
    const shooting = [
      ['Field goals', 'fg', 'fga'],
      ['Three-pointers', 'three', 'ta'],
      ['Free throws', 'ft', 'fta'],
    ]
      .map(([name, a, b]) =>
        compare(
          name,
          totals.map((v) => pct(v[a], v[b]))
        )
      )
      .join('');
    if (ui.tab === 2)
      return (
        pair +
        table(
          ['Team', ...g.periods.map((p) => period(p.q))],
          g.clubs
            .map(
              (c, k) =>
                '<tr><td>' +
                esc(c.alias) +
                '</td>' +
                g.periods
                  .map(
                    (p) =>
                      '<td>' +
                      (p.q > e.q ? '—' : p.q === e.q ? e.quarter[k] : p.points[k]) +
                      '</td>'
                  )
                  .join('') +
                '</tr>'
            )
            .join('')
        ) +
        shooting +
        [
          ['Rebounds', 'reb'],
          ['Assists', 'ast'],
          ['Steals', 'stl'],
          ['Blocks', 'blk'],
          ['Turnovers', 'to'],
          ['In the paint', 'paint', 'pointsinthepaint'],
          ['Fast break', 'fast', 'fastbreak'],
          ['Second chance', 'second', '2ndchance'],
        ]
          .filter(([, , flag]) => !flag || g.flags.has(flag))
          .map(([name, key]) =>
            compare(
              name,
              totals.map((v) => v[key])
            )
          )
          .join('')
      );
    const a = e.analytics;
    return (
      pair +
      '<h4>' +
      a.changes +
      ' lead changes</h4>' +
      compare('Biggest lead', a.lead) +
      compare('Best unanswered run', a.best) +
      compare('Current run', a.run) +
      compare('Possessions · est.', a.counts) +
      compare(
        'Effective FG',
        totals.map((t) => pct(t.fg + 0.5 * t.three, t.fga))
      ) +
      compare(
        '2PT attempts',
        totals.map((t) => t.fga - t.ta)
      ) +
      compare(
        '3PT attempts',
        totals.map((t) => t.ta)
      ) +
      shooting +
      (e.i === g.events.length - 1
        ? '<p>' +
          (!g.summary
            ? 'Official summary unavailable.'
            : g.gaps.length
              ? 'Replay / summary differences<br>' + g.gaps.map(esc).join('<br>')
              : 'Player totals checked against Game Summary.') +
          '</p>'
        : '')
    );
  }
  return (s, force = false) => {
    const changed = current !== ui.tab;
    if (changed) {
      current = ui.tab;
      const index = current === 5 ? 0 : Math.min(3, current + 1);
      teams.hidden = index !== 3;
      for (const b of teams.children) b.setAttribute('aria-pressed', +b.dataset.tab === current);
      player.hidden = current !== 5;
      feed.hidden = !player.hidden;
      [...bar.querySelectorAll('button')].forEach((b, j) =>
        b.setAttribute('aria-pressed', j === index)
      );
      bar.style.setProperty('--index', index);
      tools.hidden = !!current;
      feed.classList.toggle('rs-plays', !current);
      feed.scrollTop = 0;
      feed.animate?.([{ opacity: 0.5 }, { opacity: 1 }], {
        duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180,
      });
    }
    filter.hidden = !!current || !ui.focus;
    if (!filter.hidden) filter.firstElementChild.textContent = g.people.get(ui.focus).full_name;
    if (current === 5) {
      showPlayer(s);
      return;
    }
    if (current) {
      if (!changed && !force && oldIndex === s.e.i) {
        if ((current === 1 || current === 3) && s.e.i < g.events.length - 1)
          for (const btn of feed.querySelectorAll('tr.on button,tr.chosen button')) {
            btn.closest('td').nextElementSibling.textContent = minutes(s, btn.dataset.player);
          }
        return;
      }
      oldIndex = s.e.i;
      const x = [...feed.querySelectorAll('.rs-table')].map((n) => n.scrollLeft),
        y = feed.scrollTop;
      feed.innerHTML = stats(s);
      feed.querySelectorAll('.rs-table').forEach((n, i) => (n.scrollLeft = x[i] || 0));
      feed.scrollTop = y;
      return;
    }
    if (changed || list !== ui.list || (ui.hide && shown > s.e.i)) {
      list = ui.list;
      shown = -1;
      feed.replaceChildren();
      active = null;
    }
    const end = ui.hide ? s.e.i : g.events.length - 1;
    if (shown < end) {
      const added = list.filter((e) => e.i > shown && e.i <= end);
      if (added.length) {
        feed.querySelector('p')?.remove();
        feed.insertAdjacentHTML('beforeend', added.map(play).join(''));
      }
      shown = end;
    }
    if (!feed.childElementCount) feed.innerHTML = '<p>No matching plays yet.</p>';
    const target = feed.querySelector('[data-play="' + s.e.i + '"]');
    if (target || force || !active || s.e.i < +active.dataset.play) {
      active?.removeAttribute('aria-current');
      active =
        target || feed.querySelector('[data-play="' + list.findLast((e) => e.i < s.e.i)?.i + '"]');
      if (active) {
        active.setAttribute('aria-current', 'true');
        if (auto) feed.scrollTop = active.offsetTop - feed.clientHeight * 0.34;
      }
    }
  };
}
