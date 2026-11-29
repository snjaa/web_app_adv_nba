(() => {
    'use strict';
    const el = (tag, cls, text) => { const n = document.createElement(tag); n.className = cls || ''; if (text != null)
        n.textContent = text; return n; };
    const definitions = { points: ['Оноо', 'Сагсанд оруулж авсан нийт оноо. Их байх тусам онооны хувь нэмэр өндөр.', 'PTS'], rebounds: ['Самбараас авалт', 'Амжилтгүй шидэлтийн дараа бөмбөгийг эзэмшилдээ авсан тоо.', 'REB'], assists: ['Оновчтой дамжуулалт', 'Багийн найзаа шууд оноо авахад хүргэсэн дамжуулалт.', 'AST'], steals: ['Бөмбөг таслалт', 'Өрсөлдөгчөөс бөмбөгийг булаан авч довтолгоог нь зогсоосон тоо.', 'STL'], blocks: ['Хаалт', 'Өрсөлдөгчийн шидэлтийг хаасан тоо.', 'BLK'], turnovers: ['Бөмбөг алдалт', 'Бөмбөгөө өрсөлдөгчид алдсан тоо. Бага байх нь давуу.', 'TO'], personal_fouls: ['Хувийн алдаа', 'Дүрэм зөрчиж бүртгүүлсэн хувийн алдаа. Бага байх нь давуу.', 'PF'], three_points_made: ['3 онооны шидэлт', 'Гурван онооны шугамын гаднаас амжилттай оруулсан шидэлт.', '3PM'], two_points_made: ['2 онооны шидэлт', 'Шугамын дотроос амжилттай оруулсан шидэлт.', '2PM'], free_throws_made: ['Торгуулийн шидэлт', 'Алдааны дараа хамгаалалтгүй шидэж авсан нэг оноо.', 'FTM'] };
    const names = { match:'Багийн ялалтын таамаг', season82:'82–0 · Улирлын туршилт', injuries:'Гэмтлийн мэдээлэл', media:'Медиа ба сагсны сорил', plans:'Үнэгүй ба Pro', account: 'Миний аккаунт', dashboard: 'Тоглолтыг өөрөөр хар.', players: 'Тоглогчийн цаадах түүх.', teams: 'Баг бүр өөр өнгөтэй.', duel: 'Хэн, юугаараа давуу вэ?', compare: 'Өөрийн тавыг бүрдүүл.', predict: 'Дараагийн тоглолтыг төсөөл.', standings: 'Улирлын өрсөлдөөнийг хар.', live: 'Талбайн голд тавтай морил.', replays: 'Тэр мөчийг дахин мэдэр.', lab: 'Matchup Lab · Тоглолтын загвар.', fantasy: 'Fantasy · Мөрөөдлийн тав.', challenge: 'Prediction Challenge · Сонголтоо хий.', leaderboard: 'My Scoreboard · Амжилтаа хяна.' };
    window.navigate = id => { if (window.Auth && !Auth.guard(id)) { if (!document.querySelector('.view.active:not([hidden])')) document.getElementById('dashboard')?.classList.add('active'); return false; } if (!document.getElementById(id))
        id = 'dashboard'; document.querySelectorAll('.view').forEach(n => { const yes = n.id === id && !n.hidden; if (n.classList.contains('active') !== yes)
        n.classList.toggle('active', yes); }); document.querySelectorAll('[data-nav]').forEach(n => { const yes = n.dataset.nav === id; n.classList.toggle('active', yes); if (yes)
        n.setAttribute('aria-current', 'page');
    else
        n.removeAttribute('aria-current'); }); document.getElementById('page-heading').textContent = names[id] || names.dashboard; history.replaceState(null, '', '#' + id); window.dispatchEvent(new CustomEvent('iq-route',{detail:id})); document.body.classList.remove('nav-open'); document.querySelector('.menu-toggle').setAttribute('aria-expanded', 'false'); };
    if (document.querySelector('.menu-toggle')) {
        document.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => { window.navigate(b.dataset.nav); window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); });
        document.querySelector('.menu-toggle').onclick = e => { const open = document.body.classList.toggle('nav-open'); e.currentTarget.setAttribute('aria-expanded', String(open)); };
        document.querySelector('.brand').onclick = e => { e.preventDefault(); window.navigate('dashboard'); };
        const dialog = document.getElementById('learn-dialog');
        document.getElementById('learn-close').onclick = () => dialog.close();
        document.querySelectorAll('.guide-open').forEach(b => b.onclick = () => dialog.showModal());
        dialog.addEventListener('click', e => { if (e.target === dialog) {
            const r = dialog.getBoundingClientRect();
            if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
                dialog.close();
        } });
        for (const [title, desc, abbr] of Object.values(definitions)) {
            const item = el('article', 'learn-item');
            item.append(el('b', '', abbr), el('h3', '', title), el('p', '', desc));
            document.getElementById('learn-content').append(item);
        }
        document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            document.getElementById('globalSearch').focus();
        } });
    }
    function hero() { const box = el('section', 'studio-hero'); box.innerHTML = `<div class="hero-copy"><span class="eyebrow"><i class="status-dot"></i> NBA-Г ОЙЛГОХ ШИНЭ ӨНЦӨГ</span><h1>Зүгээр бүү хар.<br><em>Тоглолтыг мэдэр.</em></h1><p>Талбай дээр юу болов? Хэн юугаараа илүү вэ?<br>Тоо бүрийг утгатай, мөч бүрийг ойрхон.</p><div class="hero-buttons"><button class="primary" data-go="live">Талбай руу орох <span>↗</span></button><button class="hero-secondary" data-go="duel">Хоёр тоглогч харьцуулах →</button></div><div class="hero-foot"><span><b>30</b> багийн ертөнц</span><span><b>5 × 5</b> таны бүрэлдэхүүн</span><span><b>3D</b> үйл явдлын дүрслэл</span></div></div><div class="hero-art" aria-hidden="true"><div class="orbit orbit-a"></div><div class="orbit orbit-b"></div><div class="hero-ball"><i></i><i></i><i></i></div><div class="hero-platform"><div class="mini-key"></div><div class="mini-circle"></div><span>COURTSIDE IQ</span></div><div class="floating-label fl-top"><i>↗</i> Тоог ойлго.</div><div class="floating-label fl-bottom"><i>◉</i> Мөчийг мэдэр.</div><span class="hero-art-caption">3D ДИЗАЙНЫ ДҮРСЛЭЛ</span></div>`; box.querySelectorAll('[data-go]').forEach(b => b.onclick = () => window.navigate(b.dataset.go)); return box; }
    function journey() { const wrap = el('div', 'journey-grid'); for (const [num, title, desc, id] of [['01', 'Талбай дээр юу болов?', 'Оноо, бөмбөг алдалт, хаалт — хөдөлгөөнөөр тайлбарлана.', 'replays'], ['02', 'Хэн юугаараа илүү вэ?', 'Тэнцүү хэмжүүр, ялгааг нь хэлсэн тайлбар.', 'duel'], ['03', 'Шинэ тоглогч нээ.', 'Өдөр бүр олны анхааралд бага өртсөн нэг тоглогч.', 'players']]) {
        const b = el('button', 'journey');
        b.append(el('span', 'journey-num', num), el('h3', '', title), el('p', '', desc), el('span', 'journey-arrow', '↗'));
        b.onclick = () => window.navigate(id);
        wrap.append(b);
    } return wrap; }
    function compare(a, b, labelA = 'А тал', labelB = 'Б тал') { const wrap = el('div', 'visual-compare'); let aw = 0, bw = 0; const rows = []; for (const [k, [label, desc, abbr]] of Object.entries(definitions)) {
        const x = a?.[k], y = b?.[k], valid = Number.isFinite(x) && Number.isFinite(y), lower = ['turnovers', 'personal_fouls'].includes(k), diff = valid ? x - y : 0;
        const winner = !valid || Math.abs(diff) < .05 ? 'tie' : (lower ? diff < 0 : diff > 0) ? 'a' : 'b';
        if (winner === 'a')
            aw++;
        if (winner === 'b')
            bw++;
        rows.push({ k, label, desc, abbr, x, y, valid, lower, diff, winner });
    } const insight = el('div', 'compare-insight'); insight.append(el('span', 'eyebrow', 'ЯЛГААГ НЭГ ХАРАЛТААР'), el('h3', '', aw === bw ? 'Хоёр тал өөр өөр давуу талтай.' : `${aw > bw ? labelA : labelB} ${Math.max(aw, bw)} үзүүлэлтээр давуу.`), el('p', '', `10 хэмжүүрээс ${labelA}: ${aw}, ${labelB}: ${bw}. Энэ нь тоглолтын ялагчийг тогтоохгүй.`)); wrap.append(insight); for (const r of rows) {
        const row = el('div', 'compare-metric'), head = el('div', 'compare-head');
        head.append(el('b', '', r.label), el('span', '', r.abbr + ' · ' + (r.lower ? 'БАГА НЬ ДАВУУ' : 'ИХ НЬ ДАВУУ')));
        row.append(head);
        const bars = el('div', 'compare-bars');
        const max = Math.max(r.x || 0, r.y || 0, 1);
        for (const [value, side, label] of [[r.x, 'a', labelA], [r.y, 'b', labelB]]) {
            const line = el('div', 'compare-line ' + side), track = el('div', 'compare-track'), fill = el('i');
            fill.style.width = (Number.isFinite(value) ? Math.max(0, value) / max * 100 : 0) + '%';
            track.append(fill);
            line.append(el('span', '', label), track, el('strong', '', Number.isFinite(value) ? value.toFixed(1) : '—'));
            bars.append(line);
        }
        row.append(bars, el('p', 'compare-verdict', !r.valid ? 'Мэдээлэл дутуу — харьцуулах боломжгүй.' : r.winner === 'tie' ? 'Бараг тэнцүү үзүүлэлт.' : `${r.winner === 'a' ? labelA : labelB} нэг тоглолтод ${Math.abs(r.diff).toFixed(1)}-ээр ${r.lower ? 'цөөн' : 'илүү'}.`));
        const info = el('details', 'metric-help');
        info.append(el('summary', '', r.label + ' гэж юу вэ?'), el('p', '', r.desc));
        row.append(info);
        wrap.append(row);
    } return wrap; }
    function statLabel(key) { return definitions[key]?.[0] || key; }
    function classify(e) { const s = e.statistics || [], type = (e.event_type || '').toLowerCase(), desc = (e.description || '').toLowerCase(); const shot = s.find(x => x.type === 'fieldgoal' || x.type === 'freethrow'); const base = { kind: 'event', title: 'Тоглолтын үйл явдал', explain: 'Тухайн мөчийн бүртгэл. Дэлгэрэнгүйг эх тайлбараас үзээрэй.', icon: '◉', points: 0 }; if (/injury|injured/.test(type + ' ' + desc))
        return { ...base, kind: 'injury', title: 'Гэмтлийн улмаас саатав', explain: 'Эх өгөгдөлд гэмтэлтэй холбоотой үйл явдал бүртгэгдсэн. Онош, хүндрэлийг эндээс тогтоохгүй.', icon: '+' }; if (shot)
        return { ...base, kind: shot.made ? 'made' : 'miss', title: shot.made ? `+${shot.points ?? (shot.type === 'freethrow' ? 1 : shot.three_point_shot ? 3 : 2)} ОНОО` : 'ШИДЭЛТ АЛДЛАА', explain: shot.type === 'freethrow' ? 'Торгуулийн шидэлт: амжилттай бол 1 оноо.' : shot.three_point_shot ? 'Гурван онооны шугамын гаднаас хийсэн шидэлт.' : 'Хоёр онооны бүсээс хийсэн шидэлт.', icon: shot.made ? '↗' : '↘', points: shot.made ? (shot.points ?? (shot.type === 'freethrow' ? 1 : shot.three_point_shot ? 3 : 2)) : 0, shot }; const map = [[/startperiod/, 'break', 'ҮЕ ЭХЭЛЛЭЭ', 'Багууд дараагийн үеийн тоглолтоо эхлүүлж байна.', '▶'], [/block/, 'block', 'ШИДЭЛТИЙГ ХААЛАА', 'Өрсөлдөгчийн шидэлтийг хамгаалагч зогсоов.', '✋'], [/steal/, 'steal', 'БӨМБӨГ ТАСАЛЛАА', 'Хамгаалж буй баг бөмбөгийг булаан авчээ.', '⇄'], [/rebound/, 'rebound', 'САМБАРААС АВЛАА', 'Алдсан шидэлтийн дараа бөмбөгийг дахин эзэмшив.', '↓'], [/turnover/, 'turnover', 'БӨМБӨГ АЛДЛАА', 'Энэ багийн довтолгоо бөмбөг алдалтаар дуусав.', '⇆'], [/foul/, 'foul', 'АЛДАА ГАРГАЛАА', 'Дүрмийн зөрчил бүртгэгдэв. Бүх алдаа торгуулийн шидэлт болдоггүй.', '!'], [/substitution|substitute|lineupchange/, 'substitution', 'СЭЛГЭЭ', 'Бүрэлдэхүүн өөрчлөгдөв. Талбайд баг бүрээс таван тоглогч байна.', '⇄'], [/timeout/, 'timeout', 'ЗАВСАРЛАГА', 'Багууд тоглолтыг түр зогсоож зөвлөлдөнө.', 'Ⅱ'], [/review/, 'review', 'ШҮҮГЧИЙН ШАЛГАЛТ', 'Шүүгчид үйл явдлыг дахин шалгаж байна.', '⌕'], [/violation/, 'violation', 'ДҮРМИЙН ЗӨРЧИЛ', 'Хугацаа, алхалт эсвэл бусад зөрчлийг эх тайлбараас үзээрэй.', '!'], [/jumpball/, 'jumpball', 'МАРГААНТАЙ БӨМБӨГ', 'Хоёр тоглогч бөмбөгний эзэмшлийн төлөө үсэрнэ.', '↑'], [/endperiod|endgame/, 'break', 'ҮЕ / ТОГЛОЛТ ДУУСАВ', 'Тухайн үеийн тоглолт зогслоо.', '■'], [/assist/, 'assist', 'ОНОВЧТОЙ ДАМЖУУЛАЛТ', 'Багийн найздаа оноо авах боломж бүрдүүлэв.', '→']]; const types = type + ' ' + s.map(x => x.type).join(' '); for (const [re, kind, title, explain, icon] of map)
        if (re.test(types))
            return { ...base, kind, title, explain, icon }; return base; }
    window.CourtStudio = { hero, journey, compare, definitions, statLabel, classify, el };
})();
