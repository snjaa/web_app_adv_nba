import { useState, useMemo, useRef, useEffect } from '../../js/core/runtime.js';
import { portrait } from './portrait.js';
import { h, initials, div, field, btn, rivals, title, muted, tag, left } from './ui.js';
import { offenses, defenses, clamp } from './model.js';
import { Broadcast, Score, period } from './Broadcast.js';
import { Stats, Result, totals, describe } from './MatchStats.js';
import { hardwood } from './court.js';
import { cuesBetween } from './sound.js';
import { timeline } from './motion.js';

function Starter({ p }) {
  const photo = useMemo(() => portrait(p), [p.id]);
  return div('', photo, p.name, tag(p.overall));
}
function Intro({ c, r }) {
  const colors = rivals(...r.teams.map((t) => t.kit));
  const elapsed = useMemo(() => Math.max(0, 10000 - (r.deadline - c.now)), [r.id]);
  const floor = useMemo(() => {
    const canvas = hardwood(r.teams, colors);
    canvas.className = 'a-intro-floor';
    canvas.setAttribute('aria-hidden', 'true');
    return canvas;
  }, [r.id]);
  return h(
    'div',
    {
      className: 'a-intro',
      style: {
        '--intro-offset': -elapsed + 'ms',
        '--left-team': colors[0],
        '--right-team': colors[1],
      },
    },
    floor,
    div('a-spots'),
    tag('Starting five  /  Tip-off in ' + left(r.deadline, c.now)),
    div(
      'a-versus',
      r.teams.map((t, i) =>
        h(
          'article',
          { style: { '--kit': colors[i] } },
          div('a-line', initials(t.user), tag('@' + t.user.username)),
          title(t.kit.name),
          t.roster.slice(0, 5).map((p) => h(Starter, { p, key: p.id })),
          muted(
            'OFF ' +
              t.analysis.offense +
              '  ·  DEF ' +
              t.analysis.defense +
              '  ·  CHEM ' +
              t.analysis.chemistry
          ),
          title((i ? 100 - r.odds : r.odds) + '%')
        )
      )
    ),
    h('b', { className: 'a-vs' }, 'VS'),
    muted('Simulated opening win probability · For gameplay only'),
    c.side >= 0 &&
      btn(
        r.teams[c.side].skip ? 'Waiting for opponent' : 'Skip intro together',
        () => c.command('skip'),
        'bright',
        r.teams[c.side].skip
      )
  );
}
function Coach({ v }) {
  const { r, f, c } = v,
    s = c.side,
    t = r.teams[s],
    p = t.tactics;
  const options = (i) => f.on[i].map((x) => [x, r.teams[i].roster[x].name]);
  const us = options(s),
    them = options(1 - s),
    auto = [-1, 'Automatic'];
  const control = (label, key, values) =>
    field(
      label,
      values.some((x) => Array.isArray(x) && x[0] === -1) && !values.some((x) => x[0] === p[key])
        ? -1
        : p[key],
      (value) => c.command('coach', { key, value }),
      values
    );
  const [out, choose] = useState(-1);
  const bench = t.roster.map((player, i) => [i, player.name]).filter(([i]) => !f.on[s].includes(i));
  const selected = f.on[s].includes(out) ? out : f.on[s][0];
  return div(
    'a-stack',
    div(
      'a-line',
      title('Coach desk'),
      btn(
        'Timeout · ' + f.timeouts[s],
        () => c.command('timeout'),
        'solid',
        !f.timeouts[s] || r.pause != null
      )
    ),
    muted('Changes apply on the next play. High pressure costs energy.'),
    h(
      'details',
      null,
      h('summary', null, 'On-court energy'),
      div(
        'a-rotation',
        us.map(([j, name]) =>
          div(
            '',
            h('strong', null, name),
            h('progress', { value: f.energy[s][j], max: 100, 'aria-label': name + ' energy' }),
            muted(f.energy[s][j] + '%')
          )
        )
      )
    ),
    div(
      'a-fields',
      control('Offense', 'offense', offenses),
      control('Defense', 'defense', defenses),
      control('Tempo', 'tempo', [
        [-1, 'Patient'],
        [0, 'Normal'],
        [1, 'Fast'],
      ]),
      control('Intensity', 'intensity', [
        [-1, 'Conserve'],
        [0, 'Normal'],
        [1, 'High'],
      ]),
      control('Handler', 'handler', [auto, ...us]),
      control('Primary scorer', 'scorer', [auto, ...us]),
      control('Late shot', 'clutch', [auto, ...us]),
      control('Double target', 'target', [auto, ...them])
    ),
    div(
      'a-tabs',
      ['intentional', 'auto'].map((k) =>
        btn(
          (k === 'auto' ? 'Auto rotation' : 'Intentional foul') + (p[k] ? ' · On' : ' · Off'),
          () => c.command('coach', { key: k, value: !p[k] }),
          p[k] ? 'chosen' : ''
        )
      )
    ),
    h(
      'details',
      null,
      h('summary', null, 'Defensive assignments'),
      div(
        'a-fields',
        them.map(([, name], slot) =>
          field(
            'Guard ' + name,
            p.assign[slot],
            (value) => c.command('coach', { key: 'assign', value, slot }),
            us.map(([, n], i) => [i, n])
          )
        )
      )
    ),
    bench.length > 0 && [
      title('Substitutions'),
      field(
        'Coming out',
        selected,
        choose,
        us.map(([i, n]) => [i, n + ' · ' + f.energy[s][i] + '%'])
      ),
      div(
        'a-tabs',
        bench.map(([i, n]) =>
          btn(
            'In · ' + n + ' · ' + f.energy[s][i] + '%',
            () => c.command('sub', { out: selected, in: i }),
            '',
            v.box[s][i].pf >= 6
          )
        )
      ),
      t.pending && muted('Next in · ' + t.roster[t.pending[1]].name),
    ]
  );
}
function Tracking({ v, data, track, setFollow, setPaths }) {
  const { r, f, selected } = v,
    s = Math.floor(selected / 10),
    j = selected % 10,
    slot = f.on[s]?.indexOf(j);
  const defender = s === f.a ? f.assign[slot] : f.assign.indexOf(slot);
  const options = r.teams.flatMap((t, i) =>
    f.on[i].map((id) => [10 * i + id, t.kit.abbr + ' · ' + t.roster[id].name])
  );
  const b = data.box[s]?.[j];
  return div(
    'a-stack',
    field('Track on court', slot >= 0 ? selected : -1, track, [
      [-1, 'Select an athlete'],
      ...options,
    ]),
    slot >= 0 && [
      title(r.teams[s].roster[j].name),
      muted(
        b.pts + ' PTS · ' + b.ast + ' AST · ' + b.reb + ' REB · ' + f.energy[s][j] + '% energy'
      ),
      h('small', { ref: v.readout }),
      muted('Matchup · ' + r.teams[1 - s].roster[f.on[1 - s][defender]].name),
      btn(v.follow ? 'Release camera' : 'Follow with camera', () => setFollow(!v.follow)),
      btn('Clear selection', () => track(-1)),
    ],
    field('Tactical overlay', v.overlay, v.changeOverlay, ['None', 'Spacing', 'Shots']),
    btn(v.paths ? 'Hide lanes' : 'Show tactical lanes', () => setPaths(!v.paths))
  );
}
function Playback({ v, seek, toggle, speed }) {
  const { r, index, playing, rate } = v,
    frames = r.frames;
  const jump = frames.findIndex((f, i) => i > index && f.moment);
  return div(
    'a-stack',
    div(
      'a-line',
      btn(playing ? 'Pause' : 'Play', toggle, 'solid'),
      btn('Next possession', () => seek(index + 1), '', index === frames.length - 1),
      btn('Next highlight', () => seek(jump), '', jump < 0),
      div(
        'a-periods',
        [...new Set(frames.map((x) => x.q))].map((q) =>
          btn(
            period(q),
            () => seek(frames.findIndex((x) => x.q === q)),
            frames[index]?.q === q ? 'chosen' : ''
          )
        )
      ),
      div(
        'a-speeds',
        [0.5, 1, 2, 4].map((x) => btn(x + '×', () => speed(x), rate === x ? 'chosen' : ''))
      )
    ),
    h('input', {
      type: 'range',
      'aria-label': 'Seek by possession',
      min: 0,
      max: frames.length - 1,
      value: index,
      onInput: (e) => seek(+e.target.value),
    })
  );
}
function Game({ c, r }) {
  const replay = c.replaying,
    final = r.phase === 'finished' && !replay;
  const [index, go] = useState(0),
    [rate, speed] = useState(1),
    [playing, setPlay] = useState(true),
    [review, setReview] = useState(null),
    [mode, change] = useState('Broadcast'),
    [panel, show] = useState(final ? 'Statistics' : ''),
    [selected, select] = useState(-1),
    [follow, setFollow] = useState(false),
    [paths, setPaths] = useState(true),
    [overlay, changeOverlay] = useState('None'),
    readout = useRef();
  const [quality, setQuality] = useState('Automatic'),
    [shadows, setShadows] = useState(true),
    limit = useRef(1760);
  const [, rerender] = useState(0),
    screen = useRef(),
    cursor = useRef(0),
    anchor = useRef(performance.now());
  const n = replay ? index : r.frames.length - 1,
    f = r.frames[n];
  const ms = () =>
    final
      ? f.duration
      : clamp(
          replay
            ? cursor.current + (playing ? (performance.now() - anchor.current) * rate : 0)
            : c.now - f.t0,
          0,
          f.duration
        );
  function rebase() {
    cursor.current = ms();
    anchor.current = performance.now();
  }
  useEffect(() => {
    if (!review) return;
    const id = setTimeout(() => setReview(null), review.length);
    return () => clearTimeout(id);
  }, [review]);
  function instant(i) {
    if (review) return setReview(null);
    const play = r.frames[i];
    const length = clamp(play.duration * 1.45, 2200, 6500);
    setReview({ play, index: i, length, started: performance.now() });
  }
  const v = {
    quality,
    shadows,
    limit,
    c,
    r,
    ms,
    f,
    index: n,
    selected,
    mode,
    follow,
    paths,
    readout,
    overlay,
    changeOverlay,
    rate,
    playing,
  };
  function seek(i, carry = 0) {
    cursor.current = carry;
    anchor.current = performance.now();
    go(i);
    rerender((x) => x + 1);
  }
  useEffect(() => {
    let old = -1;
    if (final) {
      c.sound.cue('horn');
      show('Statistics');
      return;
    }
    const timer = setInterval(() => {
      const time = ms();
      if (!c.sound.muted) cuesBetween(f, old, time).forEach(c.sound.cue);
      if (replay && playing && time >= f.duration) {
        const extra = cursor.current + (performance.now() - anchor.current) * rate - f.duration;
        if (n + 1 < r.frames.length) return seek(n + 1, Math.min(extra, 400));
        cursor.current = f.duration;
        setPlay(false);
      }
      if (time !== old) rerender((x) => x + 1);
      old = time;
    }, 100);
    return () => clearInterval(timer);
  }, [n, playing, rate, final]);
  useEffect(() => {
    if (selected >= 0 && !f.on[Math.floor(selected / 10)].includes(selected % 10)) {
      select(-1);
      setFollow(false);
    }
  }, [n]);
  function track(id) {
    select(id);
    if (id < 0) setFollow(false);
    if (id >= 0) show('Tracking');
  }
  const t = timeline(f, ms()),
    complete = ms() >= f.duration || final;
  const count = n + Number(complete);
  const data = useMemo(() => totals(r, count), [count]);
  v.box = data.box;
  const prev = data.frames.at(-1),
    moment = t.u > 0.87 && f.moment;
  // Review only completed plays. The scoreboard and room keep their live clock.
  const picture = review
    ? {
        ...v,
        review: true,
        selected: -1,
        follow: false,
        f: review.play,
        index: review.index,
        ms: () =>
          clamp((performance.now() - review.started) / review.length, 0, 1) * review.play.duration,
      }
    : v;
  if (!review && prev?.moment && (complete || ms() < 1500)) {
    const who = prev.block
      ? [1 - prev.a, prev.defender]
      : prev.steal != null
        ? [1 - prev.a, prev.steal]
        : [prev.a, prev.shooter];
    const [side, id] = who,
      stat = data.box[side][id];
    picture.flash = {
      seq: prev.seq,
      heading: prev.moment,
      name: r.teams[side].roster[id].name,
      line: stat.pts + ' PTS  ·  ' + stat.reb + ' REB  ·  ' + stat.ast + ' AST',
    };
  }
  const panelComponent = useMemo(
    () =>
      panel === 'Statistics'
        ? h(Stats, { v, data, track })
        : panel === 'Coach'
          ? h(Coach, { v })
          : panel === 'Tracking'
            ? h(Tracking, { v, data, track, setFollow, setPaths })
            : panel === 'Settings'
              ? div(
                  'a-stack',
                  title('Display'),
                  field('Rendering quality', quality, setQuality, [
                    'Automatic',
                    'High',
                    'Medium',
                    'Low',
                  ]),
                  muted('Low uses the overhead 2D court.'),
                  btn(shadows ? 'Shadows on' : 'Shadows off', () => setShadows(!shadows)),
                  title('Sound desk'),
                  btn(c.sound.muted ? 'Enable audio' : 'Mute', () => {
                    c.sound.toggle();
                    rerender((x) => x + 1);
                  }),
                  Object.entries(c.sound.levels).map(([k, value]) =>
                    h(
                      'label',
                      null,
                      k,
                      h('input', {
                        type: 'range',
                        min: 0,
                        max: 100,
                        value,
                        onInput: (e) => c.sound.adjust(k, +e.target.value),
                      })
                    )
                  )
                )
              : null,
    [panel, r, count, n, selected, follow, paths, overlay, c.sound.muted, quality, shadows]
  );
  const stats = () => {
    show('Statistics');
    requestAnimationFrame(() =>
      screen.current?.querySelector('.a-report')?.scrollIntoView({ behavior: 'smooth' })
    );
  };
  return h(
    'div',
    {
      ref: screen,
      className:
        'a-stack a-stage' +
        (!final && panel ? ' a-has-report' : '') +
        (f.q >= 4 && t.clock <= 40 && Math.abs(t.score[0] - t.score[1]) <= 5 ? ' clutch' : ''),
    },
    final
      ? h(Result, { v, data, stats })
      : [
          h(Score, { v, t }),
          h(Broadcast, { view: picture, mode, track }),
          div(
            'a-line a-call',
            tag(
              moment || r.teams[f.a].kit.abbr + ' • ' + (f.off === 5 ? 'Fast break' : 'Possession')
            ),
            muted(moment ? describe(f, r) : prev ? describe(prev, r) : 'Opening tip'),
            tag((prev?.odds ?? r.odds) + '% ' + r.teams[0].kit.abbr)
          ),
          replay &&
            h(Playback, {
              v,
              seek,
              toggle: () => {
                rebase();
                if (!playing && n === r.frames.length - 1 && ms() >= f.duration) seek(0);
                setPlay(!playing);
              },
              speed: (x) => {
                rebase();
                speed(x);
              },
            }),
          div(
            'a-line a-controls',
            div(
              'a-tabs a-cameras',
              ['Broadcast', 'Tactical', 'Courtside'].map((x) =>
                btn(x, () => change(x), mode === x ? 'chosen' : '')
              )
            ),
            div(
              'a-tabs',
              div(
                'a-panels',
                [
                  ...(!replay && c.side >= 0 ? ['Coach'] : []),
                  'Tracking',
                  'Statistics',
                  'Settings',
                ].map((x) => btn(x, () => show(x === panel ? '' : x), panel === x ? 'chosen' : ''))
              ),
              !replay &&
                btn(
                  review ? 'Back to live' : 'Instant replay',
                  () => instant(count - 1),
                  review ? 'chosen' : '',
                  !count
                ),
              document.fullscreenEnabled &&
                btn('Fullscreen', () =>
                  document.fullscreenElement
                    ? document.exitFullscreen()
                    : screen.current.requestFullscreen()
                )
            )
          ),
          !replay &&
            r.teams.some((t) => !t.online) &&
            muted('Coach disconnected. Play continues with the last saved tactics.'),
        ],
    panelComponent &&
      div(
        'a-report a-section' + (!final && panel === 'Coach' ? ' is-coach' : ''),
        !final && btn('Close ' + panel, () => show(''), 'a-close'),
        panelComponent
      )
  );
}
export function LiveMatch({ r, c }) {
  return r.phase === 'intro' ? h(Intro, { r, c }) : h(Game, { r, c });
}
