import {
  h,
  teams,
  div,
  btn,
  muted,
  tag,
  text,
  title,
  input,
  field,
  clock,
  left,
  description,
  initials,
  rivals,
  crest,
} from './ui.js';
import { useState, useMemo, useEffect, useRef } from '../../js/core/runtime.js';
import { positions, offenses, defenses, analyze, eligible } from './model.js';
import { portrait } from './portrait.js';
import { loader } from '../../js/components/LoadingIndicator.js';
function Player({ p, taken, choose, disabled }) {
  const team = teams.get(p.team),
    face = useMemo(() => portrait(p, true), [p.id]);
  return div(
    'tilt-track',
    div(
      'tilt-surface',
      h(
        'article',
        {
          'data-pool': p.id,
          className: 'a-player' + (taken ? ' taken' : ''),
          style: { '--club': team?.primary || '#233755', '--edge': team?.secondary || '#f5bc43' },
        },
        div(
          'a-photo',
          h('strong', null, p.overall),
          text('small', p.roles.join('/')),
          face,
          team &&
            h('img', {
              src: team.logo,
              alt: p.team,
              loading: 'lazy',
              onError: (e) => (e.target.hidden = true),
            })
        ),
        div(
          'a-cardcopy',
          h('strong', null, p.name),
          muted(
            p.team +
              ' · ' +
              (p.averages || [p.points, p.rebounds, p.assists])
                .map((v, i) => (v ?? '—') + ' ' + ['PTS', 'REB', 'AST'][i])
                .join(' · ')
          ),
          muted('SHO ' + p.shooting + '   DEF ' + p.defense + '   PLAY ' + p.playmaking),
          h(
            'details',
            null,
            h('summary', null, 'Ratings'),
            div(
              'a-metrics',
              [
                ['Inside', 'inside'],
                ['Midrange', 'mid'],
                ['3PT', 'three'],
                ['FT', 'free'],
                ['Handling', 'handle'],
                ['Passing', 'passing'],
                ['Off. reb', 'oreb'],
                ['Def. reb', 'dreb'],
                ['Interior', 'paint'],
                ['Perimeter', 'perimeter'],
                ['Steal', 'steal'],
                ['Block', 'block'],
                ['Speed', 'speed'],
                ['Stamina', 'stamina'],
                ['IQ', 'iq'],
                ['Clutch', 'clutch'],
              ].map(([k, key]) => div('', muted(k), h('strong', null, p[key])))
            ),
            p.form &&
              muted(
                'Form · ' +
                  p.form.games +
                  ' archived game(s) through ' +
                  p.form.latest +
                  ' · ' +
                  (p.form.adjustment > 0 ? '+' : '') +
                  p.form.adjustment +
                  'M before rounding'
              )
          ),
          btn(taken || 'Select · $' + p.salary + 'M', () => choose(p), 'solid', !!taken || disabled)
        )
      )
    )
  );
}
function Pool({ c, choose, sides, can, lock }) {
  const [q, set] = useState(''),
    [pos, role] = useState('All'),
    [club, team] = useState('All'),
    [sort, order] = useState('overall'),
    [page, goto] = useState(0),
    [only, toggle] = useState(false);
  const filtered = c.pool
    .filter(
      (p) =>
        (!only || (can(p) && !sides.some((t) => t.roster.some((x) => x?.id === p.id)))) &&
        (club === 'All' || p.team === club) &&
        (pos === 'All' || p.roles.includes(pos)) &&
        p.name
          .toLowerCase()
          .normalize('NFD')
          .replace(/\p{M}/gu, '')
          .includes(q.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''))
    )
    .sort((a, b) => (sort === 'salary' ? a.salary - b.salary : b[sort] - a[sort]));
  const filter = (fn) => (x) => {
    fn(x);
    goto(0);
  };
  const taken = new Map(
    sides.flatMap((s) => s.roster.filter(Boolean).map((p) => [p.id, s.kit.abbr]))
  );
  if (!c.pool.length) return loader('Loading the player pool…');
  return div(
    'a-pool',
    div(
      'a-fields',
      input('Search players', q, filter(set), 'search'),
      field('Position', pos, filter(role), ['All', ...positions]),
      field('NBA team', club, filter(team), ['All', ...teams.keys(), ['TOT', 'Multiple teams']]),
      field('Sort by', sort, filter(order), [
        'overall',
        'points',
        'shooting',
        'passing',
        'defense',
        'salary',
      ])
    ),
    btn(
      only ? 'Show all players' : 'Available positions only',
      () => filter(toggle)(!only),
      only ? 'chosen' : ''
    ),
    muted(
      c.pool[0].season +
        '–' +
        String(c.pool[0].season + 1).slice(-2) +
        ' · Project NBA archive · Virtual salaries in millions'
    ),
    h(
      'details',
      null,
      h('summary', null, 'How ratings work'),
      muted(
        'Overall starts at 9, plus 48% offense and 24% defense. Bigs get 18% rebounding and 10% passing. Other positions reverse these weights. Shooting blends small samples with league estimates. Speed, IQ and clutch are estimates. TOT means multiple teams. Prices use game ratings, scoring, position and available archived form.'
      )
    ),
    !filtered.length && muted('No matching players. Try another position or team.'),
    div(
      'a-grid',
      filtered
        .slice(page * 20, page * 20 + 20)
        .map((p) =>
          h(Player, { key: p.id, p, choose, taken: taken.get(p.id), disabled: lock || !can(p) })
        )
    ),
    div(
      'a-line',
      btn('Previous', () => goto(page - 1), '', !page),
      muted(filtered.length + ' players · Page ' + (page + 1)),
      btn('Next', () => goto(page + 1), '', (page + 1) * 20 >= filtered.length)
    )
  );
}
function Analysis({ roster, cap = 0 }) {
  const a = analyze(roster),
    n = roster.filter((p) => !p).length;
  return div(
    'a-analysis',
    tag('$' + a.salary + 'M game salary'),
    cap > 0 && [
      h('progress', { value: a.salary, max: cap }),
      muted(
        '$' +
          (cap - a.salary) +
          'M left · $' +
          (n ? ((cap - a.salary) / n).toFixed(1) : 0) +
          'M / open slot'
      ),
    ],
    div(
      'a-metrics',
      Object.entries(a)
        .filter(([, v]) => typeof v === 'number')
        .slice(0, 8)
        .map(([k, v]) => div('', muted(k), h('strong', null, v)))
    ),
    roster.some(Boolean) && [
      muted('Strength · ' + a.strength + ' / Work on ' + a.weakness),
      h(
        'details',
        null,
        h('summary', null, 'Chemistry factors'),
        a.factors.map(([k, v]) => muted(k + ' ' + (v > 0 ? '+' : '') + v))
      ),
    ]
  );
}
const slot = (i) => positions[i] || 'B' + (i - 4);
function Side({ s, color, cap }) {
  const [open, toggle] = useState(false);
  return h(
    'aside',
    { className: 'a-side' + (open ? ' expanded' : ''), style: { '--kit': color } },
    tag(crest(s.kit)),
    title(s.kit.name),
    btn(
      (open ? 'Hide' : 'Roster') + ' · ' + s.roster.filter(Boolean).length + '/' + s.roster.length,
      () => toggle(!open),
      'a-fold'
    ),
    s.roster.map((p, i) =>
      h(
        'div',
        { key: p?.id || i, className: 'a-slot', 'data-roster': p?.id },
        tag(slot(i)),
        p ? p.name : 'Open',
        p && muted('$' + p.salary + 'M')
      )
    ),
    h(Analysis, { roster: s.roster, cap })
  );
}
export function Lobby({ c, r }) {
  const me = r.teams[c.side],
    colors = rivals(...r.teams.map((s) => s.kit));
  return div(
    'a-section',
    tag('Game room'),
    title(r.phase === 'countdown' ? 'Starting in ' + left(r.deadline, c.now) : 'Ready to play?'),
    muted(description(r.settings)),
    div(
      'a-versus',
      r.teams.map((s, i) =>
        h(
          'article',
          { style: { '--kit': colors[i] } },
          initials(s.user),
          tag(crest(s.kit)),
          muted(s.user.username + ' · ' + s.user.rating),
          title(s.kit.name),
          tag(s.online ? (s.ready ? 'Ready' : 'Not ready') : 'Disconnected')
        )
      )
    ),
    r.phase === 'lobby' &&
      me &&
      div(
        'a-line',
        btn(me.ready ? 'Not ready' : 'Ready', () => c.command('ready'), 'solid'),
        btn('Leave room', () => c.command('leave'))
      )
  );
}
export function Draft({ c, r }) {
  const previous = useRef(
    new Set(r.teams.flatMap((t) => t.roster.filter(Boolean).map((p) => p.id)))
  );
  useEffect(() => {
    const ids = new Set(r.teams.flatMap((t) => t.roster.filter(Boolean).map((p) => p.id)));
    const picked = [...ids].find((id) => !previous.current.has(id));
    previous.current = ids;
    if (!picked || !matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
    const dest = document.querySelector('[data-roster="' + CSS.escape(picked) + '"]');
    const src = document.querySelector('[data-pool="' + CSS.escape(picked) + '"]');
    dest?.animate([{ background: 'var(--bright)' }, { background: 'transparent' }], {
      duration: 800,
    });
    if (!src || !dest?.offsetWidth) return;
    const from = src.getBoundingClientRect(),
      to = dest.getBoundingClientRect();
    const token = document.createElement('div');
    token.textContent = dest.textContent;
    token.className = 'a-pick-fly';
    Object.assign(token.style, {
      top: from.top + 'px',
      left: from.left + 'px',
      width: from.width + 'px',
    });
    document.body.append(token);
    const animation = token.animate(
      [
        { opacity: 1 },
        {
          transform:
            'translate(' + (to.left - from.left) + 'px,' + (to.top - from.top) + 'px) scale(.75)',
          opacity: 0,
        },
      ],
      { duration: 420, easing: 'ease-out' }
    );
    animation.onfinish = () => token.remove();
  }, [r.pick]);
  const i = c.side < 0 ? 0 : c.side,
    me = r.teams[i],
    opp = r.teams[1 - i],
    colors = rivals(...r.teams.map((s) => s.kit)),
    cap = r.settings.format === 'Salary Cap' ? r.settings.cap : 0;
  return div(
    'a-stack',
    div(
      'a-ribbon',
      tag('Round ' + (1 + Math.floor(r.pick / 2)) + ' · Pick ' + (1 + r.pick)),
      title(r.turn === c.side ? 'Your pick' : r.teams[r.turn].user.username + ' picks'),
      btn(c.sound.muted ? 'Sound off' : 'Sound on', () => {
        c.sound.toggle();
        c.redraw();
      }),
      tag(clock(left(r.deadline, c.now)))
    ),
    div(
      'a-draft',
      h(Side, { s: me, color: colors[i], cap }),
      h(Pool, {
        c,
        choose: (p) => c.command('pick', { id: p.id, pick: r.pick }),
        sides: [me, opp],
        can: (p) => me.roster.some((x, k) => !x && eligible(p, k)),
        lock: r.turn !== c.side,
      }),
      h(Side, { s: opp, color: colors[1 - i], cap })
    )
  );
}
export function MyTeam({ c }) {
  const team = c.home.me.team;
  const [kit, update] = useState(team),
    [preset, set] = useState(team.active),
    [index, select] = useState(-1);
  const patch = (data) => update({ ...kit, ...data });
  const lineup = kit.presets[preset],
    roster = lineup.map((id) => c.pool.find((p) => p.id === id) || null);
  const change = (ids) => patch({ presets: kit.presets.map((x, i) => (preset === i ? ids : x)) });
  function swap(from, to) {
    if (from < 0 || from === to) return select(-1);
    const next = [...lineup];
    if ([from, to].some((i) => !Number.isInteger(i) || i < 0 || i >= next.length)) return;
    if (
      (roster[from] && !eligible(roster[from], to)) ||
      (roster[to] && !eligible(roster[to], from))
    )
      return c.error('Choose an eligible position.');
    [next[from], next[to]] = [next[to], next[from]];
    change(next);
    select(-1);
  }
  function choose(p) {
    const ids = [...lineup];
    const target = index >= 0 ? index : roster.findIndex((x, i) => !x && eligible(p, i));
    if (target < 0 || !eligible(p, target)) return c.error('Select an eligible slot first.');
    ids[target] = p.id;
    change(ids);
    select(-1);
  }
  return div(
    'a-stack',
    div(
      'a-line',
      title('My Team'),
      btn('Save team', () => c.send('team', { team: { ...kit, active: preset } }), 'solid')
    ),
    div(
      'a-fields',
      input('Team name', kit.name, (name) => patch({ name })),
      input('Abbreviation', kit.abbr, (x) => patch({ abbr: x.toUpperCase() }), 'text', 4),
      ...['primary', 'secondary', 'jersey'].map((k) =>
        input(k, kit[k], (x) => patch({ [k]: x }), 'color')
      ),
      field('Emblem', kit.emblem, (emblem) => patch({ emblem }), [
        'Bolt',
        'Crown',
        'Star',
        'Shield',
      ]),
      field('Offense', kit.offense, (offense) => patch({ offense }), offenses),
      field('Defense', kit.defense, (defense) => patch({ defense }), defenses)
    ),
    div(
      'a-builder',
      div(
        'a-stack',
        div(
          'a-tabs a-presets',
          [0, 1, 2].map((i) =>
            btn(
              'Preset ' + (i + 1),
              () => {
                set(i);
                select(-1);
              },
              i === preset ? 'chosen' : ''
            )
          )
        ),
        muted(
          'Pick a slot, then a player. Drag or tap two slots to swap. Save to activate this preset.'
        ),
        h(
          'div',
          { className: 'a-half', style: { '--kit': kit.primary, '--trim': kit.secondary } },
          h('b', null, crest(kit)),
          roster.map((p, i) =>
            h(
              'button',
              {
                className: index === i ? 'chosen' : '',
                draggable: !!p,
                onDragStart: (e) => e.dataTransfer.setData('text/plain', String(i)),
                onDragOver: (e) => e.preventDefault(),
                onDrop: (e) => {
                  e.preventDefault();
                  swap(Number(e.dataTransfer.getData('text/plain')), i);
                },
                onClick: () => (index < 0 ? select(i) : swap(index, i)),
              },
              slot(i),
              h('strong', null, p ? p.name : ' + ')
            )
          )
        ),
        index >= 0 &&
          btn('Clear ' + slot(index), () => {
            change(lineup.map((x, i) => (i === index ? null : x)));
            select(-1);
          }),
        h(Analysis, { roster })
      ),
      h(Pool, { c, choose, sides: [{ kit, roster }], can: (p) => index < 0 || eligible(p, index) })
    )
  );
}
