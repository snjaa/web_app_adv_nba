import { useState, useMemo, useRef, useEffect } from '../../js/core/runtime.js';
import { useRoute } from '../../js/core/router.js';
import { portrait } from './portrait.js';
import { h, initials, div, field, btn, rivals, title, muted, tag, left } from './ui.js';
import { offenses, defenses } from './model.js';
import { mount } from '../live-replay/studio.js';
import { arenaGame, emblem } from './match-data.js';
import { Stats, Result, totals } from './MatchStats.js';
import { hardwood } from './court.js';
import { cuesBetween } from './sound.js';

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
    tag((r.settings.ranked ? 'Ranked' : 'Friendly') + ' · Courtside Arena'),
    tag('Starting five  /  Tip-off in ' + left(r.deadline, c.now)),
    div(
      'a-versus',
      r.teams.map((t, i) =>
        h(
          'article',
          { style: { '--kit': colors[i] } },
          div('a-line', initials(t.user), tag('@' + t.user.username)),
          h('img', { src: emblem(t.kit), width: 52, height: 54, alt: '' }),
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
    p = t.tactics,
    timeouts = t.timeouts ?? f.timeouts[s];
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
        'Timeout · ' + timeouts,
        () => c.command('timeout'),
        'solid',
        !timeouts || r.pause != null || !!r.break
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
function Game({ c, r, resume }) {
  const back = () => c.go(c.fromHistory ? 'Match History' : 'Arena Home');
  const replay = c.replaying,
    finished = r.phase === 'finished';
  const [panel, show] = useState(''),
    [ended, end] = useState(false),
    [, volume] = useState(0);
  const host = useRef(),
    viewer = useRef(),
    last = useRef(),
    report = useRef(),
    atEnd = useRef(false);
  const f = r.frames.at(-1);
  const game = useMemo(() => arenaGame(r), [r.frames, f.seq]);
  const data = useMemo(
    () =>
      finished || panel === 'Coach'
        ? totals(r, finished ? r.frames.length : r.frames.length - 1)
        : null,
    [f.seq, finished, panel === 'Coach']
  );
  // Mount once per room. Lobby refreshes, coaching changes and snapshots must
  // leave the current camera, selected athlete and local replay position intact.
  function present(s, following, playing, final) {
    const segment = s.e.segment,
      ms = segment.ms(s.time);
    if (
      last.current &&
      (following || playing) &&
      !c.sound.muted &&
      Math.abs(s.time - last.current.time) < 2
    ) {
      const prev = last.current;
      if (
        prev.segment.frame.seq !== segment.frame.seq &&
        Math.abs(prev.segment.end - segment.start) < 0.002
      )
        cuesBetween(prev.segment.frame, prev.ms, prev.segment.frame.duration).forEach(c.sound.cue);
      cuesBetween(
        segment.frame,
        prev.segment.frame.seq === segment.frame.seq ? prev.ms : 0,
        ms
      ).forEach(c.sound.cue);
    }
    last.current = { segment, ms, time: s.time };
    resume.current = following ? null : { time: s.time, playing };
    if (atEnd.current !== final) {
      atEnd.current = final;
      if (final) c.sound.cue('horn');
      end(final);
    }
  }
  const source = {
    status: finished ? 'final' : r.break === 'Halftime' ? 'halftime' : 'live',
    edge: (g) => g.edge(c.now),
    intermission: r.break,
    timeouts: r.break ? r.teams.map((t) => t.timeouts) : null,
    replay,
    present,
    resume: resume.current,
  };
  useEffect(() => {
    const studio = mount(host.current, game, true, back, source);
    viewer.current = { studio, game, source };
    return () => studio.destroy();
  }, [r.id, replay]);
  useEffect(() => {
    const current = viewer.current;
    if (current.source === source) return;
    current.studio.update(current.game === game ? null : game, source);
    current.game = game;
    current.source = source;
  }, [game, finished, r.break]);
  useEffect(() => {
    if (ended || panel) report.current?.scrollIntoView({ block: 'nearest' });
  }, [ended, panel]);
  const v = { r, c, f, box: data?.box };
  function toggle(name) {
    show(panel === name ? '' : name);
  }
  const result = ended && finished;
  return div(
    'a-stack a-match',
    div(
      'a-line a-matchhead',
      tag(r.settings.ranked ? 'Ranked' : 'Friendly'),
      muted(
        r.teams.map((t) => '@' + t.user.username).join('  /  ') +
          ' · ' +
          r.settings.minutes +
          ' min · ' +
          (replay ? 'Replay' : r.settings.speed + '×')
      ),
      !finished &&
        c.side >= 0 &&
        btn('Coach', () => toggle('Coach'), panel === 'Coach' ? 'chosen' : ''),
      btn(
        c.sound.muted ? 'Sound off' : 'Sound on',
        () => toggle('Sound'),
        panel === 'Sound' ? 'chosen' : ''
      ),
      btn(c.fromHistory ? 'Back to Match History' : 'Back to Arena', back)
    ),
    div('a-broadcast', h('div', { ref: host, className: 'rs-studio' })),
    !finished &&
      r.teams.some((t) => !t.online) &&
      muted('Coach disconnected. Play continues with the last saved tactics.'),
    h(
      'div',
      { ref: report, className: 'a-stack a-postgame', key: 'report' },
      result && h(Result, { v, data, stats: () => toggle('Statistics') }),
      panel &&
        (panel === 'Sound' ||
          (panel === 'Coach' && !finished) ||
          (panel === 'Statistics' && result)) &&
        div(
          'a-report a-section' + (panel === 'Coach' ? ' is-coach' : ''),
          btn('Close ' + panel, () => show(''), 'a-close'),
          panel === 'Coach'
            ? h(Coach, { v })
            : panel === 'Sound'
              ? div(
                  'a-stack',
                  title('Sound desk'),
                  btn(c.sound.muted ? 'Enable audio' : 'Mute', () => {
                    c.sound.toggle();
                    volume((x) => x + 1);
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
              : h(Stats, {
                  v,
                  data,
                  track: (id) => {
                    viewer.current.studio.select(Math.floor(id / 10) + '-' + (id % 10));
                    host.current.scrollIntoView({ block: 'start' });
                  },
                })
        )
    )
  );
}
export function LiveMatch({ r, c }) {
  // The app keeps Arena sockets alive across routes. Scope WebGL, global
  // shortcuts and animation frames to the visible viewer only.
  const route = useRoute(),
    resume = useRef(null);
  if (route !== 'arena') return null;
  return r.phase === 'intro' ? h(Intro, { r, c }) : h(Game, { r, c, resume });
}
