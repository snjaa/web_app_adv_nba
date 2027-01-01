import { h, div, title, muted, tag, btn, clock } from './ui.js';
import { useMemo } from '../../js/core/runtime.js';
import { period } from '../live-replay/history.js';
import { sum } from './model.js';
export function totals(r, n) {
  const box = r.teams.map((t) =>
    t.roster.map(() => ({
      pts: 0,
      reb: 0,
      ast: 0,
      stl: 0,
      blk: 0,
      pf: 0,
      to: 0,
      fg: 0,
      fga: 0,
      three: 0,
      tpa: 0,
      ft: 0,
      fta: 0,
      sec: 0,
      pm: 0,
      off: 0,
    }))
  );
  const frames = r.frames.slice(0, n),
    quarters = [],
    leads = [0, 0],
    runs = [0, 0],
    run = [0, 0],
    offTO = [0, 0],
    poss = [0, 0];
  let afterTurnover = false;
  for (const [i, f] of frames.entries()) {
    for (const [s, p, k, v] of f.events) box[s][p][k] += v;
    const s = f.a,
      pts = f.after[s] - f.before[s],
      prior = frames[i - 1];
    if (!prior || prior.a !== s || prior.q !== f.q) {
      poss[s]++;
      afterTurnover = prior?.q === f.q && prior.a !== s && prior.events.some((x) => x[2] === 'to');
    }
    if (afterTurnover) offTO[s] += pts;
    (quarters[f.q - 1] ??= [0, 0])[s] += pts;
    leads[s] = Math.max(leads[s], f.after[s] - f.after[1 - s]);
    if (pts) {
      run[s] += pts;
      run[1 - s] = 0;
      runs[s] = Math.max(run[s], runs[s]);
    }
    f.on.forEach((row, team) =>
      row.forEach((p) => {
        box[team][p].sec += f.elapsed;
        box[team][p].pm += s === team ? pts : -pts;
      })
    );
  }
  return { box, frames, quarters, leads, runs, offTO, poss, run };
}
const columns = ['pts', 'reb', 'ast', 'stl', 'blk', 'pf', 'to', 'pm'];
const pc = (n, d) => (d ? ((100 * n) / d).toFixed(1) + '%' : '—');
function chart({ frames, r }) {
  const el = document.createElement('canvas');
  el.width = 760;
  el.height = 468;
  el.className = 'a-chart';
  const g = el.getContext('2d');
  g.fillStyle = '#131d33';
  g.fillRect(0, 0, 760, 468);
  g.lineWidth = 2;
  g.strokeStyle = '#53607e';
  g.strokeRect(4, 4, 752, 400);
  g.beginPath();
  g.moveTo(380, 4);
  g.lineTo(380, 404);
  g.stroke();
  const circle = (x, y, w) => {
    g.beginPath();
    g.arc(x, y, w, 0, 2 * Math.PI);
    g.stroke();
  };
  circle(380, 204, 48);
  for (let i = 0; i < 2; i++) {
    g.save();
    if (i) {
      g.translate(760, 0);
      g.scale(-1, 1);
    }
    g.strokeRect(4, 140, 152, 128);
    circle(156, 204, 48);
    circle(46, 204, 6);
    g.beginPath();
    g.moveTo(4, 28);
    g.arc(46, 204, 190, -1.186, 1.186);
    g.lineTo(4, 380);
    g.stroke();
    g.restore();
  }
  for (const f of frames)
    if (f.events.some((x) => x[2] === 'fga')) {
      const x = 4 + 8 * f.spot[0],
        y = 4 + 8 * f.spot[1];
      g.strokeStyle = f.make ? '#90ffd7' : '#ff8670';
      if (f.make) circle(x, y, 5);
      else {
        g.beginPath();
        g.moveTo(x - 4, y - 4);
        g.lineTo(x + 4, y + 4);
        g.moveTo(x + 4, y - 4);
        g.lineTo(x - 4, y + 4);
        g.stroke();
      }
    }
  g.font = 'bold 21px sans-serif';
  g.fillStyle = 'white';
  g.textAlign = 'center';
  g.fillText(
    r.teams[1].kit.abbr +
      '    ←             ○  Made      ×  Missed             →    ' +
      r.teams[0].kit.abbr,
    380,
    442
  );
  return el;
}
export function Stats({ v, data, track }) {
  const { r, f } = v,
    { box, frames, quarters, leads, runs, offTO, poss, run } = data;
  const shots = useMemo(() => chart({ frames, r }), [frames.length]);
  const labels = r.teams.map((t) => t.kit.abbr);
  const lines = box.map((b, i) => {
    const n = (k) => sum(b, k);
    return [
      n('pts'),
      poss[i],
      pc(n('fg'), n('fga')),
      pc(n('three'), n('tpa')),
      n('ft') + '/' + n('fta'),
      n('reb'),
      n('off'),
      n('ast'),
      n('to'),
      offTO[i],
      sum(b.slice(5), 'pts'),
      leads[i],
      runs[i],
      run[i],
    ];
  });
  return div(
    'a-stack',
    title('Match insights'),
    div(
      'a-cols',
      lines.map((l, i) =>
        div(
          'a-analysis',
          tag(labels[i]),
          l[9] +
            ' points off turnovers · ' +
            l[6] +
            ' offensive rebounds · ' +
            l[10] +
            ' bench points'
        )
      )
    ),
    div('a-line', ...labels.map(tag)),
    [
      'Points',
      'Possessions',
      'FG',
      '3PT',
      'Free throws',
      'Rebounds',
      'Offensive rebounds',
      'Assists',
      'Turnovers',
      'Off turnovers',
      'Bench',
      'Biggest lead',
      'Best run',
      'Current run',
    ].map((k, i) => div('a-line', lines[0][i], muted(k), lines[1][i])),
    title('Period scoring'),
    quarters.map((q, i) => div('a-line', q[0], tag(period(i + 1)), q[1])),
    title('Win probability · ' + labels[0]),
    div(
      'a-prob',
      frames.map((x) =>
        h('i', {
          style: { height: x.odds + '%' },
          title: period(x.q) + ' ' + clock(x.end) + ' · ' + x.odds + '%',
        })
      )
    ),
    muted(
      'Opening estimate ' +
        r.odds +
        '% · Current ' +
        (frames.at(-1)?.odds ?? r.odds) +
        '% · Simulation only'
    ),
    title('Shot chart'),
    shots,
    r.teams.map((t, i) =>
      div(
        'a-stack',
        title(t.kit.name),
        div(
          'a-table',
          h(
            'table',
            null,
            h(
              'thead',
              null,
              h(
                'tr',
                null,
                ['Player', 'Min', ...columns, 'FG', '3PT', 'FT', 'Energy'].map((k) =>
                  h('th', null, k.toUpperCase())
                )
              )
            ),
            h(
              'tbody',
              null,
              t.roster.map((p, j) => {
                const b = box[i][j],
                  active = f.on[i].includes(j);
                return h(
                  'tr',
                  null,
                  h(
                    'td',
                    null,
                    active ? btn('● ' + p.name, () => track(i * 10 + j), 'link') : p.name
                  ),
                  [
                    clock(b.sec),
                    ...columns.map((k) => b[k]),
                    b.fg + '/' + b.fga,
                    b.three + '/' + b.tpa,
                    b.ft + '/' + b.fta,
                    f.energy[i][j] + '%',
                  ].map((x) => h('td', null, x))
                );
              })
            )
          )
        )
      )
    ),
    title('Play by play'),
    div(
      'a-feed',
      frames
        .slice()
        .reverse()
        .map((x) =>
          div('a-line', tag(period(x.q) + ' ' + clock(x.end)), describe(x, r), x.after.join('–'))
        )
    )
  );
}
export function describe(f, r) {
  const name = (s, i) => r.teams[s].roster[i].name;
  return (
    name(f.a, f.make == null ? f.handler : f.shooter) +
    ' · ' +
    (f.block
      ? 'Blocked by ' + name(1 - f.a, f.defender)
      : f.kind + (f.make == null ? '' : f.make ? ' made' : ' missed')) +
    (f.ft.length ? ' · FT ' + f.ft.filter(Boolean).length + '/' + f.ft.length : '') +
    (f.board ? ' · REB ' + name(...f.board) : '') +
    (f.disqualified != null ? ' · Fouled out · ' + name(1 - f.a, f.disqualified) : '') +
    (f.shortHanded ? ' · No eligible sub · Technical FT' : '')
  );
}
export function Result({ v, data, stats }) {
  const { r, c } = v;
  const leaders = data.box
    .flatMap((b, i) =>
      b.map((x, j) => ({
        name: r.teams[i].roster[j].name,
        x,
        value: x.pts + x.reb + x.ast + x.stl + x.blk - x.to - (x.fga - x.fg),
      }))
    )
    .sort((a, b) => b.value - a.value);
  const best = leaders[0];
  const delta = r.delta[c.side];
  return div(
    'a-result',
    tag('Final • ' + r.settings.format),
    h(
      'h1',
      null,
      c.side < 0 ? 'Final score' : r.score[c.side] > r.score[1 - c.side] ? 'Victory' : 'Defeat'
    ),
    title(r.teams[0].kit.name + '   ' + r.score.join(' – ') + '   ' + r.teams[1].kit.name),
    c.side >= 0 &&
      tag(
        r.settings.ranked
          ? (delta > 0 ? '+' : '') + delta + ' rating'
          : 'Friendly · Rating unchanged'
      ),
    tag(r.teams[Number(r.score[1] > r.score[0])].kit.name + ' wins'),
    div(
      'a-tabs',
      data.quarters.map((scores, i) => tag(period(i + 1) + ' · ' + scores.join('–')))
    ),
    muted('Match MVP'),
    title(best.name),
    best.x.pts + ' PTS · ' + best.x.reb + ' REB · ' + best.x.ast + ' AST',
    muted(
      leaders
        .slice(1, 3)
        .map(({ name, x }) => name + ' · ' + x.pts + ' PTS · ' + x.reb + ' REB · ' + x.ast + ' AST')
        .join('   /   ')
    ),
    div(
      'a-tabs',
      data.box.map((team, k) =>
        tag(
          r.teams[k].kit.abbr +
            ' · ' +
            pc(sum(team, 'fg'), sum(team, 'fga')) +
            ' FG · ' +
            sum(team, 'reb') +
            ' REB · ' +
            sum(team, 'ast') +
            ' AST'
        )
      )
    ),
    r.settings.ranked &&
      muted(
        r.teams
          .map((t, k) => '@' + t.user.username + ' ' + (r.delta[k] > 0 ? '+' : '') + r.delta[k])
          .join('  /  ')
      ),
    div(
      'a-tabs',
      c.side >= 0 &&
        btn(
          'Rematch',
          () => {
            const to = r.teams[1 - c.side].user.id;
            if (c.home.people.some((u) => u.id === to && u.relation === 'friend'))
              c.send('challenge', { to, settings: r.settings });
            else return c.profile(to);
            c.go('Play');
          },
          'bright'
        ),
      btn('Watch replay', () => c.replay(r.id)),
      btn('Full statistics', stats),
      btn('Return to Arena', () => c.go('Arena Home'))
    )
  );
}
