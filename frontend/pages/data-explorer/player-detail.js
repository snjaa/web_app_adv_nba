import { trend, seasonValue } from './career-chart.js';
import {
  el,
  box,
  heading,
  hero,
  strip,
  rings,
  mini,
  select,
  categoryTable,
  empty,
  icon,
} from './detail-ui.js';
import { careerRows, short, primary, club, number, seasonLabel, statusOf } from './detail-model.js';
import { clubLabel } from './draft-table.js';
import { CourtStudio } from '../../shell/studio.js';
import { gameStats } from './performance-cards.js';

function ageOf(birthdate) {
  const date = new Date(birthdate),
    today = new Date();
  if (!birthdate || !Number.isFinite(+date)) return null;
  let age = today.getUTCFullYear() - date.getUTCFullYear();
  if (today.toISOString().slice(5, 10) < date.toISOString().slice(5, 10)) age--;
  return age;
}
function moreInfo(p, injuries) {
  const info = el('details', 'dv-panel dv-info');
  info.append(el('summary', '', 'Player information & injury report'));
  const entry = injuries?.teams?.flatMap((t) => t.players || []).find((x) => x.id === p.id);
  const qualified = careerRows(p.seasons || [], 'REG')
    .filter((row) => row.games_played >= 20 && Number.isFinite(row.points))
    .sort((a, b) => b.points - a.points);
  if (qualified.length) {
    const season = (row) => seasonLabel(row.year) + ' · ' + number(row.points, 'points') + ' PPG';
    info.append(
      el(
        'p',
        '',
        'Highest scoring average over at least 20 games · ' +
          season(qualified[0]) +
          (qualified.length > 1 ? ' · Lowest · ' + season(qualified.at(-1)) : '')
      )
    );
  }
  const data = [
    statusOf(p, entry),
    p.draft?.year &&
      [
        p.draft.year + ' draft',
        p.draft.round && 'Round ' + p.draft.round,
        p.draft.pick && 'Pick ' + p.draft.pick,
      ]
        .filter(Boolean)
        .join(' · '),
    p.rookie_year && 'Rookie year ' + p.rookie_year,
    p.salary && 'Reported salary $' + Number(p.salary).toLocaleString('en-US'),
    p.updated && 'Updated ' + new Date(p.updated).toLocaleDateString('en-US'),
  ];
  info.append(el('p', '', data.filter(Boolean).join(' · ')));
  if (entry?.injuries?.length)
    for (const injury of entry.injuries)
      info.append(
        el(
          'p',
          '',
          [injury.status, injury.desc, injury.comment, injury.update_date]
            .filter(Boolean)
            .join(' · ')
        )
      );
  else
    info.append(
      el(
        'p',
        '',
        injuries ? 'No injury reported. Game availability may change.' : 'Injury feed unavailable.'
      )
    );
  return info;
}
const phases = {
  REG: 'Regular season',
  PRE: 'Preseason',
  PST: 'Playoffs',
  PIT: 'Play-in',
  IST: 'NBA Cup',
};
export function playerDetail(area, { p, team, stage, year, injuries, game }) {
  const gp = box('dv-inline');
  const bio = [box('dv-inline', icon('players'), p.primary_position || p.position || '—'), gp];
  const tag = [club(team), p.jersey_number != null ? '#' + p.jersey_number : null]
    .filter(Boolean)
    .join(' · ');
  const facts = [
    ['Age', ageOf(p.birthdate)],
    ['Height', p.height && Math.round(p.height * 2.54) + ' cm'],
    ['Weight', p.weight && Math.round(p.weight * 0.453592) + ' kg'],
  ].filter(([, v]) => v);
  area.append(hero(team, p, tag, bio, facts));
  if (game?.player) area.append(gameStats(game));
  const seasons = (p.seasons || []).filter(
    (s) => s.teams?.length && Number.isInteger(+s.year) && s.year
  );
  if (!seasons.length) {
    gp.remove();
    area.append(empty('Season statistics unavailable.'), moreInfo(p, injuries));
    return;
  }
  const types = [...new Set(seasons.map((s) => s.type))];
  let phase = types.includes(stage) ? stage : types.includes('REG') ? 'REG' : types[0],
    rows,
    current;
  const phaseMenu = select(
    'Competition',
    types.map((t) => [t, phases[t] || t]),
    phase,
    (v) => {
      phase = v;
      reset();
    }
  );
  const season = select('Player season', [], year, (v) => choose(+v));
  const note = el('small', 'dv-caption');
  const summary = box('dv-summary');
  const averages = box(
    'dv-panel',
    heading('Season averages', 'standings', box('dv-tools', phaseMenu, season)),
    summary
  );
  const measure = select('Career statistic', [], 'points', drawTrend);
  const plot = box(''),
    splits = box('');
  const chart = box('dv-panel', heading('Career trend', 'predict', measure), plot);
  const shooting = box(
    'dv-panel',
    heading('Shooting splits', 'target', el('small', 'dv-caption', 'Made / attempted per game')),
    splits
  );
  const history = categoryTable({
    title: 'Career by season',
    sort: 'year',
    rows: [],
    leading: [
      ['year', 'Season', (r) => seasonLabel(r.year)],
      [
        'team',
        'Team',
        (r) => box('dv-inline', ...r.teams.map((t) => clubLabel(t, t.alias || t.name))),
      ],
    ],
    selected: (r) => r === current,
    onPick: (r) => choose(r.year, true),
  });
  area.append(averages, box('dv-pair', chart, shooting), history.root, moreInfo(p, injuries));

  function drawTrend() {
    const [group, key] = measure.value.split(':');
    const values = [...rows].reverse().map((r) => ({
      year: r.year,
      label: seasonLabel(r.year),
      axis: String(r.year),
      value: group === 'line' ? r[key] : seasonValue(r.teams, group, key),
    }));
    const display = (v) =>
      group === 'line'
        ? number(v, key)
        : Number.isFinite(v)
          ? +v.toFixed(2) + (key.endsWith('_pct') ? '%' : '')
          : '—';
    const valid = values.filter((r) => Number.isFinite(r.value));
    const lower = ['turnovers', 'personal_fouls', 'defensive_rating'].includes(key);
    const best = valid.sort((a, b) => (lower ? a.value - b.value : b.value - a.value))[0];
    if (valid.length === 1 && values.length === 1) {
      const result = valid[0];
      plot.replaceChildren(
        box(
          'dv-single',
          el('strong', '', display(result.value)),
          el('span', '', result.label),
          el('small', 'dv-caption', 'One season available')
        )
      );
      return;
    }
    plot.replaceChildren(trend(values, ['value'], (r) => choose(r.year), display, current.year));
    if (best)
      plot.append(
        box(
          'dv-best',
          icon('trophy'),
          lower ? 'Lowest' : 'Peak',
          el('b', '', best.label + ' · ' + display(best.value))
        )
      );
  }
  function choose(y, fromTable = false) {
    current = rows.find((r) => r.year === y) || rows[0];
    season.value = current.year;
    area.parentElement.querySelector('.api-detail-header small').textContent =
      seasonLabel(current.year) + ' · ' + phase;
    const previous = rows.find((r) => r.year === current.year - 1);
    gp.replaceChildren(
      icon('clock'),
      number(current.games_played, 'games_played') + ' games · ' + seasonLabel(current.year)
    );
    note.textContent = previous ? 'vs ' + seasonLabel(previous.year) : 'No previous season';
    summary.replaceChildren(
      strip(current, previous),
      note,
      mini(current, [
        'minutes',
        'personal_fouls',
        'games_played',
        'pra',
        'field_goals_made',
        'three_points_made',
        'free_throws_made',
      ])
    );
    splits.replaceChildren(rings(current));
    history.refresh(rows);
    if (fromTable)
      history.root.querySelector('[aria-current] button')?.focus({ preventScroll: true });
    const focused = plot.contains(document.activeElement);
    drawTrend();
    if (focused) plot.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
  }
  function reset() {
    rows = careerRows(seasons, phase);
    season.replaceChildren(...rows.map((r) => new Option(seasonLabel(r.year), r.year)));
    const prior = measure.value;
    const core = [...primary, 'minutes', 'field_goals_pct', 'three_points_pct', 'free_throws_pct'];
    measure.replaceChildren(...core.map((k) => new Option(short[k], 'line:' + k)));
    for (const group of ['average', 'total']) {
      const section = el('optgroup');
      section.label = group === 'average' ? 'Other per-game averages' : 'Totals and rates';
      const keys = new Set(
        rows.flatMap((r) =>
          r.teams.flatMap((t) =>
            Object.keys(t[group] || {}).filter((k) => Number.isFinite(t[group][k]))
          )
        )
      );
      for (const k of keys) {
        if ((group === 'average' || k.endsWith('_pct')) && core.includes(k)) continue;
        const label = CourtStudio.statLabel(k);
        section.append(new Option(label === k ? k.replaceAll('_', ' ') : label, group + ':' + k));
      }
      if (section.children.length) measure.append(section);
    }
    if ([...measure.options].some((o) => o.value === prior)) measure.value = prior;
    choose(+year);
  }
  reset();
}
