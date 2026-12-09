import { NBAIdentity } from '../../shell/nba-identity.js';
(() => {
  'use strict';
  const el = (t, c, text) => {
    const n = document.createElement(t);
    if (c) n.className = c;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const palettes = {
    ATL: ['#b51f35', '#ffcd00'],
    BOS: ['#006b42', '#b8e4cd'],
    BKN: ['#202020', '#dadada'],
    CHA: ['#1d1160', '#53c6c3'],
    CHI: ['#ac1233', '#f9b5c5'],
    CLE: ['#74002b', '#ffb81c'],
    DAL: ['#00538c', '#9cd5ff'],
    DEN: ['#0e2240', '#fec524'],
    DET: ['#bc1231', '#b9d8ff'],
    GSW: ['#164ca0', '#ffc72c'],
    HOU: ['#b60833', '#fbb7c9'],
    IND: ['#002d62', '#fdbb30'],
    LAC: ['#163d77', '#ff9b9b'],
    LAL: ['#552583', '#fdb927'],
    MEM: ['#263f73', '#9bbde2'],
    MIA: ['#98002e', '#f9a01b'],
    MIL: ['#00471b', '#eee1c6'],
    MIN: ['#0c2340', '#9be66c'],
    NOP: ['#0c2340', '#dfc385'],
    NYK: ['#0062a8', '#ff9a4e'],
    OKC: ['#006ca8', '#ffab5e'],
    ORL: ['#006eab', '#a4dbff'],
    PHI: ['#006bb6', '#ffc1ca'],
    PHX: ['#48217c', '#ff9d48'],
    POR: ['#a51a25', '#ffc0c0'],
    SAC: ['#5a2d81', '#d9c2ed'],
    SAS: ['#25292e', '#c4ced4'],
    TOR: ['#ad1434', '#ffc2d0'],
    UTA: ['#40256c', '#b9a4ef'],
    WAS: ['#002b5c', '#ffb8c6'],
  };
  const fresh = () => ({ players: [], teams: [], theme: 'light', themeTeam: 'LAL' });
  let prefs = fresh(),
    signed = false,
    ready = false,
    busy = false,
    message = 'Loading your preferences…',
    tab = 'players';
  try {
    prefs = { ...fresh(), ...JSON.parse(localStorage.getItem('court-guest') || '{}') };
  } catch {}
  const media = matchMedia('(prefers-color-scheme: dark)');
  function apply() {
    const d = document.documentElement,
      isDark = prefs.theme === 'dark' || (prefs.theme === 'system' && media.matches);
    d.dataset.theme = isDark ? 'dark' : 'light';
    d.dataset.teamTheme = String(prefs.theme === 'team');
    const colors = palettes[prefs.themeTeam] || palettes.LAL;
    d.style.setProperty('--fan-primary', prefs.theme === 'team' ? colors[0] : '#5131ce');
    d.style.setProperty('--fan-secondary', prefs.theme === 'team' ? colors[1] : '#d8f563');
  }
  media.addEventListener('change', apply);
  apply();
  const modal = el('dialog', 'personal-dialog');
  modal.setAttribute('aria-labelledby', 'personal-title');
  modal.innerHTML =
    '<header><div><small>YOUR COURTSIDE</small><h2 id="personal-title">Өөрийнхөөрөө тохируул.</h2></div><button type="button" class="pillbtn" aria-label="Close customization">✕</button></header><p class="personal-status" role="status"></p><section class="theme-settings"><h3>Өнгөний горим</h3><div class="theme-options"></div><label>Багийн өнгө<select aria-label="Theme team"></select></label></section><div class="follow-tabs"><button data-kind="players">Тоглогчид</button><button data-kind="teams">Багууд</button></div><label class="follow-search">Хайх<input type="search" aria-label="Search favorites" placeholder="Тоглогч эсвэл багийн нэр…"></label><p class="follow-count"></p><div class="follow-options"></div><p>Дагахаа болихын тулд ✓ товчийг дахин дарна. Дээд тал нь 30 тоглогч, 30 баг.</p>';
  document.body.append(modal);
  modal.querySelector('header button').onclick = () => modal.close();
  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      const r = modal.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        modal.close();
    }
  });
  function open() {
    drawOptions();
    modal.showModal();
    modal.querySelector('input').focus();
  }
  const launcher = el('button', 'personal-launch', '◐ Миний булан');
  launcher.type = 'button';
  launcher.onclick = open;
  document.querySelector('.topbar').append(launcher);
  for (const [value, label] of [
    ['light', '☀ Өдөр'],
    ['dark', '☾ Шөнө'],
    ['system', '◐ Систем'],
    ['team', '★ Багийн өнгө'],
  ]) {
    const b = el('button', 'theme-choice', label);
    b.dataset.theme = value;
    b.onclick = () => update({ ...prefs, theme: value });
    modal.querySelector('.theme-options').append(b);
  }
  const teamSelect = modal.querySelector('select');
  for (const a of Object.keys(palettes)) {
    const o = el('option', '', a);
    o.value = a;
    teamSelect.append(o);
  }
  teamSelect.onchange = () => update({ ...prefs, themeTeam: teamSelect.value, theme: 'team' });
  modal.querySelectorAll('[data-kind]').forEach(
    (b) =>
      (b.onclick = () => {
        tab = b.dataset.kind;
        drawOptions();
      })
  );
  modal.querySelector('input').oninput = drawOptions;
  function name(p) {
    return (
      p.full_name ||
      [p.first_name, p.last_name].filter(Boolean).join(' ') ||
      [p.market, p.name].filter(Boolean).join(' ') ||
      p.name ||
      'Unknown'
    );
  }
  function record(p) {
    return {
      id: p.id,
      name: name(p),
      reference: String(p.reference || '')
        .replace(/\D/g, '')
        .slice(0, 12),
      alias: p.alias || '',
    };
  }
  function followButton(p, kind) {
    const b = el('button', 'follow-button');
    b.type = 'button';
    b.dataset.follow = p.id;
    b.dataset.kind = kind;
    const on = prefs[kind].some((x) => x.id === p.id);
    b.textContent = on ? '✓ Дагаж байна' : '+ Дагах';
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', `${on ? 'Unfollow' : 'Follow'} ${name(p)}`);
    b.disabled = !ready || busy;
    b.onclick = (e) => {
      e.stopPropagation();
      const exists = prefs[kind].some((x) => x.id === p.id);
      if (!exists && prefs[kind].length >= 30) {
        message = '30 сонголтын хязгаарт хүрлээ.';
        drawOptions();
        return;
      }
      update({
        ...prefs,
        [kind]: exists ? prefs[kind].filter((x) => x.id !== p.id) : [...prefs[kind], record(p)],
      });
    };
    return b;
  }
  function syncButtons() {
    document.querySelectorAll('[data-follow]').forEach((b) => {
      const on = prefs[b.dataset.kind].some((x) => x.id === b.dataset.follow);
      b.textContent = on ? '✓ Дагаж байна' : '+ Дагах';
      b.setAttribute('aria-pressed', String(on));
      b.disabled = !ready || busy;
    });
  }
  async function update(next) {
    if (!ready || busy) return;
    busy = true;
    const previous = prefs;
    prefs = next;
    apply();
    message = signed ? 'Хадгалж байна…' : 'Энэ хөтөч дээр хадгаллаа.';
    render();
    drawOptions();
    try {
      if (signed) {
        const r = await fetch('/api/preferences', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(prefs),
        });
        const d = await r.json();
        if (!r.ok) throw Error(d.error);
        message = 'Аккаунттай хадгаллаа.';
      } else localStorage.setItem('court-guest', JSON.stringify(prefs));
    } catch (e) {
      prefs = previous;
      apply();
      message = 'Хадгалж чадсангүй: ' + e.message;
    } finally {
      busy = false;
      render();
      drawOptions();
      syncButtons();
    }
  }
  function drawOptions() {
    const data = window.CourtData?.snapshot();
    modal.querySelector('.personal-status').textContent =
      message + (signed ? '' : ' · Нэвтрээгүй сонголтууд зөвхөн энэ хөтөч дээр хадгалагдана.');
    modal.querySelectorAll('.theme-choice').forEach((b) => {
      b.setAttribute('aria-pressed', String(prefs.theme === b.dataset.theme));
      b.disabled = !ready || busy;
    });
    teamSelect.value = prefs.themeTeam;
    teamSelect.disabled = !ready || busy;
    modal
      .querySelectorAll('[data-kind]')
      .forEach((b) => b.setAttribute('aria-pressed', String(tab === b.dataset.kind)));
    const query = modal.querySelector('input').value.toLowerCase(),
      items = new Map();
    for (const p of prefs[tab]) items.set(p.id, { ...p, full_name: p.name });
    for (const p of data?.[tab] || []) items.set(p.id, p);
    const rows = [...items.values()]
      .filter(
        (p) => name(p).toLowerCase().includes(query) || p.alias?.toLowerCase().includes(query)
      )
      .sort(
        (a, b) =>
          Number(prefs[tab].some((x) => x.id === b.id)) -
            Number(prefs[tab].some((x) => x.id === a.id)) || name(a).localeCompare(name(b))
      );
    const grid = modal.querySelector('.follow-options');
    grid.replaceChildren();
    for (const p of rows.slice(0, 100)) {
      const row = el('div', 'follow-option');
      row.append(
        NBAIdentity.avatar(p, tab === 'players' ? 'player' : 'team'),
        el('strong', '', name(p)),
        followButton(p, tab)
      );
      grid.append(row);
    }
    modal.querySelector('.follow-count').textContent =
      `${prefs[tab].length} дагаж байна · ${rows.length} үр дүн${rows.length > 100 ? ' · Эхний 100, нэрээр хайна уу.' : ''}`;
    if (!rows.length)
      grid.append(
        el(
          'p',
          '',
          'Мэдээлэл хараахан ирээгүй эсвэл хайлттай тохирохгүй байна. NBA түлхүүрээ тохируулаад дахин ачаална уу.'
        )
      );
  }
  const number = (v) => (Number.isFinite(v) ? v.toFixed(1) : '—');
  function render() {
    const home = document.getElementById('dashboard');
    if (!home) return;
    let section = home.querySelector('.my-courtside');
    if (!section) {
      section = el('section', 'my-courtside');
      home.prepend(section);
    }
    section.replaceChildren();
    const head = el('header'),
      title = el('div');
    title.append(el('small', '', 'MY COURTSIDE'), el('h2', '', 'Миний тоглолт. Миний хүмүүс.'));
    const edit = el('button', 'pillbtn', 'Тохируулах');
    edit.onclick = open;
    head.append(title, edit);
    section.append(head);
    const data = window.CourtData?.snapshot();
    section.append(
      el(
        'p',
        'personal-sub',
        `${data?.season || 'NBA'} · Нэг тоглолтын дундаж · ${signed ? 'Аккаунттай хадгалагдсан' : 'Энэ хөтөч дээр хадгалагдсан'}`
      )
    );
    if (!prefs.players.length && !prefs.teams.length) {
      section.append(
        el('p', '', 'Дуртай тоглогч, багаа дагаад тэдний үзүүлэлтийг эндээс хараарай.')
      );
      return;
    }
    for (const kind of ['players', 'teams']) {
      if (!prefs[kind].length) continue;
      section.append(el('h3', '', kind === 'players' ? 'Миний тоглогчид' : 'Миний багууд'));
      const grid = el('div', 'favorite-grid');
      for (const saved of prefs[kind]) {
        const p = data?.[kind].find((x) => x.id === saved.id),
          item = el('article', 'favorite-card'),
          identity = p || { ...saved, full_name: saved.name };
        item.append(NBAIdentity.avatar(identity, kind === 'players' ? 'player' : 'team', true));
        const link = el('button', 'favorite-name', saved.name);
        link.onclick = () =>
          kind === 'players' ? CourtData.showPlayer(saved.id) : CourtData.showTeam(saved.id);
        item.append(link, followButton(identity, kind));
        const stats = el('div', 'favorite-stats');
        if (kind === 'players') {
          for (const [key, label] of [
            ['points', 'PTS'],
            ['rebounds', 'REB'],
            ['assists', 'AST'],
            ['steals', 'STL'],
            ['blocks', 'BLK'],
            ['three_points_made', '3PM'],
          ]) {
            const cell = el('div');
            cell.append(el('strong', '', number(p?.average?.[key])), el('small', '', label));
            stats.append(cell);
          }
        } else {
          const d = data?.teamData.get(saved.id),
            r = data?.standings.find((t) => t.id === saved.id);
          for (const [label, value] of [
            ['W', r?.wins ?? '—'],
            ['L', r?.losses ?? '—'],
            ['PTS', number(d?.own_record?.average?.points)],
            ['OPP PTS', number(d?.opponents?.average?.points)],
          ]) {
            const cell = el('div');
            cell.append(el('strong', '', value), el('small', '', label));
            stats.append(cell);
          }
        }
        const items = [...stats.children].map((cell, i) => ({
          key: i,
          label: cell.querySelector('small').textContent,
          value: cell.querySelector('strong').textContent,
        }));
        item.append(CourtUI.element(CourtUI.StatGrid, { items, className: 'favorite-stats' }));
        if (!p || (kind === 'teams' && !data?.teamData.has(saved.id)))
          item.append(
            el('p', 'personal-sub', 'Энэ улирлын мэдээлэл хүлээгдэж байна эсвэл боломжгүй.')
          );
        grid.append(item);
      }
      section.append(grid);
    }
  }
  window.CourtPersonal = { followButton };
  window.addEventListener('court-data', () => {
    render();
    if (modal.open) drawOptions();
  });
  (async () => {
    try {
      const r = await fetch('/api/account');
      if (!r.ok) throw Error('Account unavailable');
      const a = await r.json();
      signed = !!a.user;
      if (signed) {
        const r = await fetch('/api/preferences');
        if (!r.ok) throw Error('Preferences unavailable');
        prefs = { ...fresh(), ...(await r.json()) };
        message = 'Өөрийн аккаунтын тохиргоо.';
      } else message = 'Өөрийн сонголтуудаа нэмээрэй.';
      ready = true;
      apply();
    } catch {
      message = 'Холболт амжилтгүй. node server.js ажиллуулаад хуудсаа дахин ачаална уу.';
    }
    render();
    drawOptions();
    syncButtons();
  })();
})();
