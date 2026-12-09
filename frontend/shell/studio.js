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
      'Оноо',
      'Сагсанд оруулж авсан нийт оноо. Их байх тусам онооны хувь нэмэр өндөр.',
      'PTS',
    ],
    rebounds: [
      'Самбараас авалт',
      'Амжилтгүй шидэлтийн дараа бөмбөгийг эзэмшилдээ авсан тоо.',
      'REB',
    ],
    assists: ['Оновчтой дамжуулалт', 'Багийн найзаа шууд оноо авахад хүргэсэн дамжуулалт.', 'AST'],
    steals: [
      'Бөмбөг таслалт',
      'Өрсөлдөгчөөс бөмбөгийг булаан авч довтолгоог нь зогсоосон тоо.',
      'STL',
    ],
    blocks: ['Хаалт', 'Өрсөлдөгчийн шидэлтийг хаасан тоо.', 'BLK'],
    turnovers: ['Бөмбөг алдалт', 'Бөмбөгөө өрсөлдөгчид алдсан тоо. Бага байх нь давуу.', 'TO'],
    personal_fouls: [
      'Хувийн алдаа',
      'Дүрэм зөрчиж бүртгүүлсэн хувийн алдаа. Бага байх нь давуу.',
      'PF',
    ],
    three_points_made: [
      '3 онооны шидэлт',
      'Гурван онооны шугамын гаднаас амжилттай оруулсан шидэлт.',
      '3PM',
    ],
    two_points_made: ['2 онооны шидэлт', 'Шугамын дотроос амжилттай оруулсан шидэлт.', '2PM'],
    free_throws_made: [
      'Торгуулийн шидэлт',
      'Алдааны дараа хамгаалалтгүй шидэж авсан нэг оноо.',
      'FTM',
    ],
  };
  const names = {
    dashboard: 'Тоглолтыг өөрөөр хар.',
    players: 'Тоглогчийн цаадах түүх.',
    teams: 'Баг бүр өөр өнгөтэй.',
    duel: 'Хэн, юугаараа давуу вэ?',
    compare: 'Өөрийн тавыг бүрдүүл.',
    predict: 'Дараагийн тоглолтыг төсөөл.',
    standings: 'Улирлын өрсөлдөөнийг хар.',
    live: 'Талбайн голд тавтай морил.',
    replays: 'Тэр мөчийг дахин мэдэр.',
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
    wrap.innerHTML = `<button class="shortcut-violet" data-go="duel"><span>THE MATCHUP</span><b>Маргаанаа<br>тоогоор шийд.</b><small>Хоёр тоглогч. Нэг харьцуулалт.</small><i aria-hidden="true">VS</i></button><button class="shortcut-lime" data-go="compare"><span>YOUR STARTING FIVE</span><b>Миний тав.<br>Чиний тав.</b><small>Өөрийн бүрэлдэхүүнээ сонго.</small><i aria-hidden="true">5×5</i></button><button class="shortcut-paper" data-go="membership"><span>COURTSIDE CLUB</span><b>Фэн байхаас<br>эхэлнэ.</b><small>Үнэгүй нэгд. Өөрийн буланг бүтээ.</small><i aria-hidden="true">C.</i></button>`;
    wrap.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => navigate(b.dataset.go)));
    return wrap;
  }

  function compare(a, b, labelA = 'А тал', labelB = 'Б тал') {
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
      el('span', 'eyebrow', 'ЯЛГААГ НЭГ ХАРАЛТААР'),
      el(
        'h3',
        '',
        aw === bw
          ? 'Хоёр тал өөр өөр давуу талтай.'
          : `${aw > bw ? labelA : labelB} ${Math.max(aw, bw)} үзүүлэлтээр давуу.`
      ),
      el(
        'p',
        '',
        `10 хэмжүүрээс ${labelA}: ${aw}, ${labelB}: ${bw}. Энэ нь тоглолтын ялагчийг тогтоохгүй.`
      )
    );
    wrap.append(insight);
    for (const r of rows) {
      const row = el('div', 'compare-metric'),
        head = el('div', 'compare-head');
      head.append(
        el('b', '', r.label),
        el('span', '', r.abbr + ' · ' + (r.lower ? 'БАГА НЬ ДАВУУ' : 'ИХ НЬ ДАВУУ'))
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
            ? 'Мэдээлэл дутуу — харьцуулах боломжгүй.'
            : r.winner === 'tie'
              ? 'Бараг тэнцүү үзүүлэлт.'
              : `${r.winner === 'a' ? labelA : labelB} нэг тоглолтод ${Math.abs(r.diff).toFixed(1)}-ээр ${r.lower ? 'цөөн' : 'илүү'}.`
        )
      );
      const info = el('details', 'metric-help');
      info.append(el('summary', '', r.label + ' гэж юу вэ?'), el('p', '', r.desc));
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
      title: 'Тоглолтын үйл явдал',
      explain: 'Тухайн мөчийн бүртгэл. Дэлгэрэнгүйг эх тайлбараас үзээрэй.',
      icon: '◉',
      points: 0,
    };
    if (/injury|injured/.test(type + ' ' + desc))
      return {
        ...base,
        kind: 'injury',
        title: 'Гэмтлийн улмаас саатав',
        explain:
          'Эх өгөгдөлд гэмтэлтэй холбоотой үйл явдал бүртгэгдсэн. Онош, хүндрэлийг эндээс тогтоохгүй.',
        icon: '+',
      };
    if (shot)
      return {
        ...base,
        kind: shot.made ? 'made' : 'miss',
        title: shot.made
          ? `+${shot.points ?? (shot.type === 'freethrow' ? 1 : shot.three_point_shot ? 3 : 2)} ОНОО`
          : 'ШИДЭЛТ АЛДЛАА',
        explain:
          shot.type === 'freethrow'
            ? 'Торгуулийн шидэлт: амжилттай бол 1 оноо.'
            : shot.three_point_shot
              ? 'Гурван онооны шугамын гаднаас хийсэн шидэлт.'
              : 'Хоёр онооны бүсээс хийсэн шидэлт.',
        icon: shot.made ? '↗' : '↘',
        points: shot.made
          ? (shot.points ?? (shot.type === 'freethrow' ? 1 : shot.three_point_shot ? 3 : 2))
          : 0,
        shot,
      };
    const map = [
      [
        /startperiod/,
        'break',
        'ҮЕ ЭХЭЛЛЭЭ',
        'Багууд дараагийн үеийн тоглолтоо эхлүүлж байна.',
        '▶',
      ],
      [/block/, 'block', 'ШИДЭЛТИЙГ ХААЛАА', 'Өрсөлдөгчийн шидэлтийг хамгаалагч зогсоов.', '✋'],
      [/steal/, 'steal', 'БӨМБӨГ ТАСАЛЛАА', 'Хамгаалж буй баг бөмбөгийг булаан авчээ.', '⇄'],
      [
        /rebound/,
        'rebound',
        'САМБАРААС АВЛАА',
        'Алдсан шидэлтийн дараа бөмбөгийг дахин эзэмшив.',
        '↓',
      ],
      [
        /turnover/,
        'turnover',
        'БӨМБӨГ АЛДЛАА',
        'Энэ багийн довтолгоо бөмбөг алдалтаар дуусав.',
        '⇆',
      ],
      [
        /foul/,
        'foul',
        'АЛДАА ГАРГАЛАА',
        'Дүрмийн зөрчил бүртгэгдэв. Бүх алдаа торгуулийн шидэлт болдоггүй.',
        '!',
      ],
      [
        /substitution|substitute|lineupchange/,
        'substitution',
        'СЭЛГЭЭ',
        'Бүрэлдэхүүн өөрчлөгдөв. Талбайд баг бүрээс таван тоглогч байна.',
        '⇄',
      ],
      [/timeout/, 'timeout', 'ЗАВСАРЛАГА', 'Багууд тоглолтыг түр зогсоож зөвлөлдөнө.', 'Ⅱ'],
      [/review/, 'review', 'ШҮҮГЧИЙН ШАЛГАЛТ', 'Шүүгчид үйл явдлыг дахин шалгаж байна.', '⌕'],
      [
        /violation/,
        'violation',
        'ДҮРМИЙН ЗӨРЧИЛ',
        'Хугацаа, алхалт эсвэл бусад зөрчлийг эх тайлбараас үзээрэй.',
        '!',
      ],
      [
        /jumpball/,
        'jumpball',
        'МАРГААНТАЙ БӨМБӨГ',
        'Хоёр тоглогч бөмбөгний эзэмшлийн төлөө үсэрнэ.',
        '↑',
      ],
      [/endperiod|endgame/, 'break', 'ҮЕ / ТОГЛОЛТ ДУУСАВ', 'Тухайн үеийн тоглолт зогслоо.', '■'],
      [
        /assist/,
        'assist',
        'ОНОВЧТОЙ ДАМЖУУЛАЛТ',
        'Багийн найздаа оноо авах боломж бүрдүүлэв.',
        '→',
      ],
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
