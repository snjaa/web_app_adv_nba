export let CourtStudio;
import { allowedRoute } from '../js/core/account.js';
(() => {
  'use strict';
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    n.className = cls || '';
    if (text != null) n.textContent = text;
    return n;
  };
  const definitions = {
    points: [
      'Points',
      'Total points scored. Higher values indicate a greater scoring contribution.',
      'PTS',
    ],
    rebounds: ['Rebounds', 'Times a player secured possession after a missed shot.', 'REB'],
    assists: ['Assists', 'Passes that directly led to a teammate scoring.', 'AST'],
    steals: ['Steals', 'Times a defender took the ball away from the opponent.', 'STL'],
    blocks: ['Blocks', 'Opponent shots blocked by the player.', 'BLK'],
    turnovers: ['Turnovers', 'Possessions lost to the opponent. Lower is better.', 'TO'],
    personal_fouls: ['Personal fouls', 'Personal fouls committed. Lower is better.', 'PF'],
    three_points_made: [
      'Three-pointers made',
      'Shots made from beyond the three-point line.',
      '3PM',
    ],
    two_points_made: ['Two-pointers made', 'Shots made from inside the three-point line.', '2PM'],
    free_throws_made: ['Free throws', 'One-point shots taken from the foul line.', 'FTM'],
  };
  const names = {
    dashboard: 'See the game differently.',
    players: 'Behind the player.',
    teams: 'Every team has a story.',
    duel: 'Compare their strengths.',
    compare: 'Build your starting five.',
    predict: 'Project the next game.',
    standings: 'Follow the playoff race.',
    live: 'Welcome to center court.',
    replays: 'Relive the moment.',
  };
  window.navigate = (id) => {
    if (!document.querySelector('.view#' + CSS.escape(String(id)))) id = 'dashboard';
    id = allowedRoute(id);
    document.querySelectorAll('.view').forEach((n) => {
      const yes = n.id === id && !n.hidden;
      if (n.classList.contains('active') !== yes) n.classList.toggle('active', yes);
    });
    document.querySelectorAll('[data-nav]').forEach((n) => {
      const yes = n.dataset.nav === id;
      n.classList.toggle('active', yes);
      if (yes) n.setAttribute('aria-current', 'page');
      else n.removeAttribute('aria-current');
    });
    document.getElementById('page-heading').textContent = names[id] || names.dashboard;
    history.replaceState(null, '', '#' + id);
    document.body.classList.remove('nav-open');
    document.querySelectorAll('.nav-more').forEach((d) => (d.open = false));
    document.body.dataset.page = id;
    document.querySelector('.menu-toggle').setAttribute('aria-expanded', 'false');
  };
  document.querySelectorAll('[data-nav]').forEach(
    (b) =>
      (b.onclick = () => {
        window.navigate(b.dataset.nav);
        window.scrollTo({
          top: 0,
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        });
      })
  );
  document.querySelector('.menu-toggle').onclick = (e) => {
    const open = document.body.classList.toggle('nav-open');
    e.currentTarget.setAttribute('aria-expanded', String(open));
  };
  document.querySelector('.brand').onclick = (e) => {
    e.preventDefault();
    window.navigate('dashboard');
  };
  const dialog = document.getElementById('learn-dialog');
  document.getElementById('learn-close').onclick = () => dialog.close();
  document.querySelectorAll('.guide-open').forEach((b) => (b.onclick = () => dialog.showModal()));
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        dialog.close();
    }
  });
  for (const [title, desc, abbr] of Object.values(definitions)) {
    const item = el('article', 'learn-item');
    item.append(el('b', '', abbr), el('h3', '', title), el('p', '', desc));
    document.getElementById('learn-content').append(item);
  }
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      document.getElementById('globalSearch').focus();
    }
  });
  function hero() {
    return CourtUI.element(CourtUI.Hero, { onNavigate: (id) => window.navigate(id) });
  }
  function journey() {
    const wrap = el('div', 'club-shortcuts');
    wrap.innerHTML = `<button class="shortcut-violet" data-go="duel"><span>THE MATCHUP</span><b>Settle the debate<br>with the numbers.</b><small>Two players. One comparison.</small><i aria-hidden="true">VS</i></button><button class="shortcut-lime" data-go="compare"><span>YOUR STARTING FIVE</span><b>My five.<br>Your five.</b><small>Choose your lineup.</small><i aria-hidden="true">5×5</i></button><button class="shortcut-paper" data-go="membership"><span>COURTSIDE CLUB</span><b>It starts<br>with being a fan.</b><small>Join for free and make yourself at home.</small><i aria-hidden="true">C.</i></button>`;
    wrap.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => navigate(b.dataset.go)));
    return wrap;
  }

  function compare(a, b, labelA = 'Side A', labelB = 'Side B') {
    const wrap = el('div', 'visual-compare');
    let aw = 0,
      bw = 0;
    const rows = [];
    for (const [k, [label, desc, abbr]] of Object.entries(definitions)) {
      const x = a?.[k],
        y = b?.[k],
        valid = Number.isFinite(x) && Number.isFinite(y),
        lower = ['turnovers', 'personal_fouls'].includes(k),
        diff = valid ? x - y : 0;
      const winner =
        !valid || Math.abs(diff) < 0.05 ? 'tie' : (lower ? diff < 0 : diff > 0) ? 'a' : 'b';
      if (winner === 'a') aw++;
      if (winner === 'b') bw++;
      rows.push({ k, label, desc, abbr, x, y, valid, lower, diff, winner });
    }
    const insight = el('div', 'compare-insight');
    insight.append(
      el('span', 'eyebrow', 'AT A GLANCE'),
      el(
        'h3',
        '',
        aw === bw
          ? 'Each side has its strengths.'
          : `${aw > bw ? labelA : labelB} leads in ${Math.max(aw, bw)} categories.`
      ),
      el(
        'p',
        '',
        `Categories led out of 10 · ${labelA}: ${aw}, ${labelB}: ${bw}. These comparisons do not predict the winner.`
      )
    );
    wrap.append(insight);
    for (const r of rows) {
      const row = el('div', 'compare-metric'),
        head = el('div', 'compare-head');
      head.append(
        el('b', '', r.label),
        el('span', '', r.abbr + ' · ' + (r.lower ? 'LOWER IS BETTER' : 'HIGHER IS BETTER'))
      );
      row.append(head);
      const bars = el('div', 'compare-bars');
      const max = Math.max(r.x || 0, r.y || 0, 1);
      for (const [value, side, label] of [
        [r.x, 'a', labelA],
        [r.y, 'b', labelB],
      ]) {
        const line = el('div', 'compare-line ' + side),
          track = el('div', 'compare-track'),
          fill = el('i');
        fill.style.width = (Number.isFinite(value) ? (Math.max(0, value) / max) * 100 : 0) + '%';
        track.append(fill);
        line.append(
          el('span', '', label),
          track,
          el('strong', '', Number.isFinite(value) ? value.toFixed(1) : '—')
        );
        bars.append(line);
      }
      row.append(
        bars,
        el(
          'p',
          'compare-verdict',
          !r.valid
            ? 'Insufficient data for comparison.'
            : r.winner === 'tie'
              ? 'Nearly even.'
              : `${r.winner === 'a' ? labelA : labelB} averages ${Math.abs(r.diff).toFixed(1)} ${r.lower ? 'fewer' : 'more'} per game.`
        )
      );
      const info = el('details', 'metric-help');
      info.append(el('summary', '', r.label + ' explained'), el('p', '', r.desc));
      row.append(info);
      wrap.append(row);
    }
    return wrap;
  }
  function statLabel(key) {
    return definitions[key]?.[0] || key;
  }
  function classify(e) {
    const s = e.statistics || [],
      type = (e.event_type || '').toLowerCase(),
      desc = (e.description || '').toLowerCase();
    const shot = s.find((x) => x.type === 'fieldgoal' || x.type === 'freethrow');
    const base = {
      kind: 'event',
      title: 'Game event',
      explain: 'Recorded action at this moment. See the original description for details.',
      icon: '◉',
      points: 0,
    };
    if (/injury|injured/.test(type + ' ' + desc))
      return {
        ...base,
        kind: 'injury',
        title: 'Injury stoppage',
        explain:
          'The feed recorded an injury-related event. It does not specify a diagnosis or severity.',
        icon: '+',
      };
    if (shot)
      return {
        ...base,
        kind: shot.made ? 'made' : 'miss',
        title: shot.made
          ? `+${shot.points ?? (shot.type === 'freethrow' ? 1 : shot.three_point_shot ? 3 : 2)} SCORE`
          : 'MISSED SHOT',
        explain:
          shot.type === 'freethrow'
            ? 'A made free throw is worth one point.'
            : shot.three_point_shot
              ? 'A shot from beyond the three-point line.'
              : 'A shot from inside the three-point line.',
        icon: shot.made ? '↗' : '↘',
        points: shot.made
          ? (shot.points ?? (shot.type === 'freethrow' ? 1 : shot.three_point_shot ? 3 : 2))
          : 0,
        shot,
      };
    const map = [
      [/startperiod/, 'break', 'PERIOD START', 'The teams begin the next period.', '▶'],
      [/block/, 'block', 'BLOCK', 'A defender blocked the shot.', '✋'],
      [/steal/, 'steal', 'STEAL', 'The defending team took possession.', '⇄'],
      [/rebound/, 'rebound', 'REBOUND', 'A player secured the ball after a missed shot.', '↓'],
      [/turnover/, 'turnover', 'TURNOVER', 'The possession ended in a turnover.', '⇆'],
      [/foul/, 'foul', 'FOUL', 'A foul was recorded. Free throws depend on the call.', '!'],
      [
        /substitution|substitute|lineupchange/,
        'substitution',
        'SUBSTITUTION',
        'The lineup changed. Each team fields five players.',
        '⇄',
      ],
      [/timeout/, 'timeout', 'TIMEOUT', 'Play stopped for a team huddle.', 'Ⅱ'],
      [/review/, 'review', 'OFFICIAL REVIEW', 'The officials are reviewing the play.', '⌕'],
      [
        /violation/,
        'violation',
        'VIOLATION',
        'See the play description for the specific violation.',
        '!',
      ],
      [/jumpball/, 'jumpball', 'JUMP BALL', 'Two players contest possession.', '↑'],
      [
        /endperiod|endgame/,
        'break',
        'END OF PERIOD OR GAME',
        'Play has stopped for this period.',
        '■',
      ],
      [/assist/, 'assist', 'ASSIST', 'A pass set up a teammate to score.', '→'],
    ];
    const types = type + ' ' + s.map((x) => x.type).join(' ');
    for (const [re, kind, title, explain, icon] of map)
      if (re.test(types)) return { ...base, kind, title, explain, icon };
    return base;
  }
  window.CourtStudio = CourtStudio = {
    hero,
    journey,
    compare,
    definitions,
    statLabel,
    classify,
    el,
  };
})();
