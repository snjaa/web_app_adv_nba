import { button, box, el, empty, heading, icon, logo, dataTable } from './detail-ui.js';
import { person, club } from './detail-model.js';
import { detail, cache, queueReplay } from '../live-replay/game-feed.js';
import { indexGame, sides } from '../live-replay/history.js';
import { request } from '../../js/services/api.js';
import { loader } from '../../js/components/LoadingIndicator.js';

export const dateLabel = (date) =>
  new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'America/New_York',
  });
const api = (params, signal) =>
  request('/api/nba?' + new URLSearchParams(params), undefined, { signal });
const tone = (r) => (r === 'W' ? 'dv-good' : 'dv-bad');
export function lastFive(games, open) {
  const latest = games.slice(0, 5);
  return box(
    'dv-last',
    el('small', '', latest.length === 5 ? 'Last 5' : 'Recent'),
    ...latest.map((row) => {
      const b = button(
        row.result || '—',
        () => open(row),
        'dv-badge ' + (row.result ? tone(row.result) : '')
      );
      b.title = [dateLabel(row.date), row.against, row.scored ?? '—', row.allowed ?? '—'].join(
        ' · '
      );
      b.setAttribute('aria-label', b.title);
      return b;
    })
  );
}
export function recentGames(games, open) {
  if (!games.length) return empty('No completed games available for this season.');
  const { wrap, update } = dataTable({ title: 'Recent games', sort: 'date', onPick: open });
  update(games, [
    [
      'date',
      'Date',
      (r) =>
        dateLabel(r.date) +
        ', ' +
        new Date(r.date).toLocaleDateString('en-US', {
          year: 'numeric',
          timeZone: 'America/New_York',
        }),
    ],
    ['against', 'Opponent', (r) => box('dv-inline', logo(r.opponent || {}), r.against)],
    ['venue', 'Location'],
    [
      'result',
      'Result',
      (r) => (r.result ? el('span', 'dv-badge ' + tone(r.result), r.result) : '—'),
    ],
    ['scored', 'Team'],
    ['allowed', 'Opponent PTS'],
    [
      'diff',
      'Diff',
      (r) =>
        r.diff == null ? '—' : el('strong', tone(r.result), (r.diff > 0 ? '+' : '') + r.diff),
    ],
  ]);
  return box('dv-panel dv-table-panel', heading('Recent games', 'replays'), wrap);
}

function replayBox(pbp, game) {
  const model = indexGame(pbp, {}, game),
    snap = model.at(model.total);
  if (
    model.periods.length < 4 ||
    model.periods.some((q, i) => q.q !== i + 1) ||
    sides.some((s, i) => snap.e.score[i] !== (game[s + '_points'] ?? game[s].points))
  )
    return;
  const result = {};
  sides.forEach((side, k) => {
    const players = [];
    for (const [id, p] of model.people) {
      if (p.k !== k) continue;
      const line = snap.rows.get(id);
      if (line)
        players.push({
          ...p,
          statistics: { points: line.pts, rebounds: line.reb, assists: line.ast },
        });
    }
    result[side] = { players, scoring: model.periods.map((q) => ({ points: q.points[k] })) };
  });
  return result;
}
function breakdown(game, summary, derived) {
  const panel = box('dv-breakdown');
  const periods = sides.map((s) =>
    summary?.[s]?.scoring?.length
      ? summary[s].scoring
      : game[s]?.scoring?.length
        ? game[s].scoring
        : derived?.[s].scoring || []
  );
  const n = Math.max(...periods.map((p) => p.length));
  if (n) {
    const table = el('table', 'dv-table');
    const head = table.createTHead().insertRow();
    head.append(
      el('th', '', 'Team'),
      ...Array.from({ length: n }, (_, i) => el('th', '', i < 4 ? 'Q' + (i + 1) : 'OT' + (i - 3)))
    );
    const body = table.createTBody();
    sides.forEach((s, i) => {
      const tr = body.insertRow();
      tr.insertCell().textContent = game[s].alias || game[s].name;
      for (let j = 0; j < n; j++) tr.insertCell().textContent = periods[i][j]?.points ?? '—';
    });
    panel.append(box('dv-scroll', table));
  } else panel.append(empty('Quarter scores unavailable.'));
  panel.append(heading('Top scorers', 'trophy'));
  for (const s of sides) {
    const team = game[s];
    const leaders = (players) =>
      players
        ?.filter((p) => Number.isFinite(p.statistics?.points))
        .sort((a, b) => b.statistics.points - a.statistics.points)[0];
    const p = leaders(summary?.[s]?.players) || leaders(derived?.[s].players);
    const line = p?.statistics;
    panel.append(
      box(
        'dv-performer',
        el('strong', '', p ? person(p) : team.alias),
        el(
          'span',
          '',
          line
            ? [
                line.points + ' PTS',
                (line.rebounds ?? '—') + ' REB',
                (line.assists ?? '—') + ' AST',
              ].join(' · ')
            : 'Unavailable'
        )
      )
    );
  }
  return panel;
}

export function showGame(area, row, context) {
  const { game } = row;
  const dialog = el('dialog', 'dv-game');
  dialog.setAttribute('aria-label', 'Game summary');
  const close = button('', () => dialog.close());
  close.append(icon('close'));
  close.setAttribute('aria-label', 'Close game');
  const score = box('dv-score');
  for (const s of sides)
    score.append(
      box(
        '',
        logo(game[s]),
        el('strong', '', club(game[s])),
        el('b', '', game[s + '_points'] ?? game[s].points ?? '—')
      )
    );
  const body = box(''),
    actions = box('dv-actions');
  dialog.append(heading('Final · ' + dateLabel(row.date), null, close), score, body, actions);
  area.append(dialog);
  const controller = new AbortController();
  const { signal } = controller;
  const dismiss = () => dialog.close();
  context.signal.addEventListener('abort', dismiss, { once: true });
  dialog.onclose = () => {
    controller.abort();
    context.signal.removeEventListener('abort', dismiss);
    dialog.remove();
  };
  dialog.showModal();
  async function load() {
    body.replaceChildren(loader('Loading box score…'));
    actions.replaceChildren();
    let summary = cache.get('summary' + game.id);
    if (!summary && !context.archive)
      summary = await detail(api, 'summary', game.id, signal).catch(() => null);
    if (signal.aborted) return;
    body.replaceChildren(breakdown(game, summary));
    actions.append(el('small', 'dv-caption', 'Checking replay availability…'));
    const pbp = await detail(api, 'pbp', game.id, signal).catch(() => null);
    if (signal.aborted) return;
    actions.replaceChildren();
    if (!pbp) {
      actions.append(el('small', 'dv-caption', 'Replay unavailable.'), button('Retry', load));
      return;
    }
    try {
      const derived = replayBox(pbp, game);
      if (derived) {
        body.replaceChildren(breakdown(game, summary, derived));
        context.periods.set(game.id, derived[row.side].scoring);
        context.updateQuarters?.();
      }
    } catch {
      /* The official box score can still be used without a complete replay. */
    }
    const replay = button(
      'View Replay',
      () => {
        queueReplay(game, context.year, context.stage);
        dialog.close();
        context.close();
        window.navigate('replays');
      },
      'dv-button dv-primary'
    );
    replay.prepend(icon('replays'));
    actions.append(replay);
  }
  load();
}
