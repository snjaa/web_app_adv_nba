const eastern = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const friendly = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
export const gameDate = (value) => eastern.format(new Date(value));
const teamKey = (t) => t.alias || t.id || t.name;
const title = (t) => [t.market, t.name].filter(Boolean).join(' ') || t.alias;
const inPlay = (g) => ['inprogress', 'halftime'].includes(g.status);
export function gameDays(games, team = '', live = false) {
  const days = new Map();
  for (const game of games) {
    if (!game.id || !game.home || !game.away || !Number.isFinite(Date.parse(game.scheduled)))
      continue;
    if (
      !['closed', 'complete', 'final', 'completed'].includes(game.status) &&
      !(live && inPlay(game))
    )
      continue;
    if (team && ![teamKey(game.home), teamKey(game.away)].includes(team)) continue;
    const date = gameDate(game.scheduled);
    if (!days.has(date)) days.set(date, []);
    days.get(date).push(game);
  }
  return new Map([...days].sort(([a], [b]) => b.localeCompare(a)));
}

export const pickerMarkup = `
  <label>Season<select class="formcontrol" data-n="season"></select></label>
  <label>Phase<select class="formcontrol" data-n="stage">
    <option value="REG">Regular season</option><option value="PST">Playoffs</option><option value="PRE">Preseason</option>
  </select></label>
  <label>Team<select class="formcontrol" data-n="team"></select></label>
  <label>Game day · ET<select class="formcontrol" data-n="date"></select></label>
  <label class="nba-game-label">Matchup<select class="formcontrol" data-n="games"></select></label>
  <button class="pillbtn" type="button" data-n="retry" hidden>Retry</button>`;

const cache = new Map();
export async function seasonFeed(api, season, stage) {
  const key = season + stage;
  let entry = cache.get(key);
  if (!entry || entry.until < Date.now()) {
    const task = api({ type: 'season-schedule', season, stage }).then((r) => r.data.games || []);
    entry = { task, until: Date.now() + 300000 };
    if (cache.size >= 6) cache.delete(cache.keys().next().value);
    cache.set(key, entry);
    task.catch(() => cache.delete(key));
  }
  return entry.task;
}

export function gamePicker(center, api) {
  const n = center.n,
    season = n('season'),
    phase = n('stage'),
    team = n('team'),
    date = n('date'),
    games = n('games');
  const now = new Date();
  const current = now.getUTCFullYear() - (now.getUTCMonth() < 8 ? 1 : 0);
  for (let y = current; y >= 2018; y--)
    season.append(new Option(y + '–' + String(y + 1).slice(-2), String(y)));
  let all = [],
    days = new Map(),
    initial = true;
  function reset(message) {
    center.generation++;
    center.busy = false;
    center.pause();
    center.events = [];
    center.gameId = null;
    center.scheduledGame = null;
    center.games = [];
    games.replaceChildren();
    games.disabled = true;
    center.finishLoad?.();
    center.emptyCourt(message, null);
    center.status(message);
  }
  function choose() {
    center.gameId = games.value;
    center.scheduledGame = center.games.find((g) => g.id === games.value);
    if (center.scheduledGame) center.loadGame(true);
  }
  function selectDate() {
    const matches = days.get(date.value) || [];
    if (!matches.length) {
      reset('No played games for this selection.');
      return;
    }
    const prev = games.value;
    center.games = matches;
    games.replaceChildren(
      ...matches.map(
        (g) =>
          new Option(
            (g.away.alias || g.away.name) +
              ' @ ' +
              (g.home.alias || g.home.name) +
              (inPlay(g) ? ' · Live' : ''),
            g.id
          )
      )
    );
    games.disabled = false;
    games.value = (matches.find((g) => g.id === prev) || matches.find(inPlay) || matches[0]).id;
    choose();
  }
  function selectTeam() {
    const old = date.value;
    days = gameDays(all, team.value, center.live);
    date.replaceChildren(
      ...Array.from(
        days.keys(),
        (day) => new Option(friendly.format(new Date(day + 'T12:00:00Z')), day)
      )
    );
    if (days.has(old)) date.value = old;
    date.disabled = !days.size;
    selectDate();
  }
  function options(selected) {
    const teams = new Map();
    for (const matches of gameDays(all, '', center.live).values()) {
      for (const g of matches) for (const t of [g.home, g.away]) teams.set(teamKey(t), title(t));
    }
    team.replaceChildren(
      new Option('All teams', ''),
      ...[...teams]
        .sort((a, b) => a[1].localeCompare(b[1]))
        .map(([id, name]) => new Option(name, id))
    );
    if (teams.has(selected)) team.value = selected;
    team.disabled = !teams.size;
    selectTeam();
  }
  center.followSchedule = center.live;
  async function load(background = false) {
    const selected = team.value;
    if (background === true) {
      const stamp = center.generation;
      center.lastPoll = Date.now();
      const latest = await api({ type: 'schedule', date: gameDate(Date.now()) }).catch(() => null);
      if (!latest || stamp !== center.generation || !center.followSchedule) return;
      const today = latest.data?.games || [];
      const changed = today.some((g) => inPlay(g) && (g.season?.type || 'REG') === phase.value);
      if (!changed) return;
      const map = new Map(all.map((g) => [g.id, g]));
      for (const g of today)
        if (map.has(g.id) || (g.season?.type || 'REG') === phase.value) map.set(g.id, g);
      all = [...map.values()];
      date.replaceChildren();
      games.replaceChildren();
      options(selected);
      return;
    }
    n('retry').onclick = () => load();
    reset('');
    center.loading('Loading game days…');
    const token = center.generation;
    center.ready = true;
    center.busy = true;
    n('retry').hidden = true;
    team.disabled = date.disabled = true;
    team.replaceChildren();
    date.replaceChildren();
    try {
      if (initial) {
        initial = false;
        const info = await api({ type: 'availability' }).catch(() => null);
        if (token !== center.generation) return;
        if (!info?.live && info?.archiveSeason) season.value = info.archiveSeason;
      }
      const feed = seasonFeed(api, season.value, phase.value);
      const today = gameDate(Date.now());
      const daily =
        center.live && +season.value === current
          ? api({ type: 'schedule', date: today }).catch(() => null)
          : null;
      const [seasonResult, dailyResult] = await Promise.allSettled([feed, daily]);
      const latest = dailyResult.value;
      if (seasonResult.status === 'rejected' && !latest?.data?.games?.length)
        throw seasonResult.reason;
      const history = seasonResult.value;
      if (token !== center.generation) return;
      const combined = new Map((history || []).map((g) => [g.id, g]));
      for (const g of latest?.data?.games || []) {
        if (combined.has(g.id) || (g.season?.type || 'REG') === phase.value) combined.set(g.id, g);
      }
      all = [...combined.values()];
      options(selected);
    } catch (error) {
      if (token !== center.generation) return;
      reset(error.message || 'Schedule unavailable. Please retry.');
      n('retry').hidden = false;
    } finally {
      if (token === center.generation) center.busy = false;
      center.lastPoll = Date.now();
    }
  }
  for (const field of [team, date, games, season, phase]) {
    field.addEventListener('change', () => {
      center.followSchedule = false;
    });
  }
  season.onchange = phase.onchange = () => load();
  team.onchange = selectTeam;
  date.onchange = selectDate;
  games.onchange = choose;
  return load;
}
