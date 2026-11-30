/* Shared extensions use the supplied snapshot. No invented live scores. */
(() => {
  'use strict';
  const data = window.COURTSIDE_SNAPSHOT;
  const $ = id => document.getElementById(id);
  const E = (tag, cls = '', text) => {
    const n = document.createElement(tag); n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = x => Number.isFinite(x) ? x.toFixed(1) : '—';
  const teams = data.hierarchy.conferences.flatMap(c => c.divisions.flatMap(d => d.teams));
  const standings = data.standings.conferences.flatMap(c => c.divisions.flatMap(d => d.teams.map(t => ({...teams.find(x=>x.id===t.id),...t,conference:c.name}))));
  const records = new Map();
  for (const c of data.leaders.categories || []) for (const r of c.ranks || []) {
    if (r.player?.id && r.average && r.total) records.set(r.player.id, {...r.player,average:r.average,total:r.total,teams:r.teams});
  }
  for (const p of data.stats.players) records.set(p.id,{...p,teams:[data.stats]});
  const players = [...records.values()];
  const full = p => p.full_name || [p.first_name,p.last_name].filter(Boolean).join(' ');
  const teamName = t => [t.market,t.name].filter(Boolean).join(' ');
  const logo = t => `<img class="extra-logo" src="assets/teams/${esc(t.reference)}.svg" alt="${esc(teamName(t))}">`;
  const photo = p => `<img class="extra-photo" src="assets/players/${esc(p.reference)}.png" alt="${esc(full(p))}" loading="lazy">`;
  const button = (label, fn, alt = false) => {
    const b=E('button','btn'+(alt?' alt':''),label);b.type='button';b.onclick=fn;return b;
  };
  const go = id => {window.navigate(id);window.scrollTo(0,0);};
  const title = (root, tag, text, sub) => {
    root.replaceChildren(); const h=E('div','page-header'); const d=E('div');
    d.append(E('span','eyebrow',tag),E('h1','title',text),E('p','subtitle',sub));h.append(d);root.append(h);
  };
  const panel = (title, text) => {const n=E('article','panel');n.append(E('h3','',title));if(text)n.append(E('p','',text));return n;};
  const key = () => 'iq-rebuilt-v1-'+(window.Auth?.user?.id || 'guest');
  const fresh = () => ({picks:[],runs:[],roster:[],rerolls:3,choices:[],trial:false});
  let state;
  function load(){try{state={...fresh(),...JSON.parse(localStorage.getItem(key())||'{}')};}catch{state=fresh();}}
  function save(){try{localStorage.setItem(key(),JSON.stringify(state));}catch{}}
  load();
  window.addEventListener('authchange',()=>{load();refresh();});
  let a='OKC',b='BOS';
  function predict(A,B){
    const diff=t=>(t.points_for||0)-(t.points_against||0);
    const pct=t=>t.win_pct ?? t.wins/(t.wins+t.losses);
    return Math.max(8,Math.min(92,Math.round(100/(1+Math.exp(-(.72*(diff(A)-diff(B))/12+1.8*(pct(A)-pct(B))))))));
  }
  function dribbler() {
    return `<svg class="home-dribbler" viewBox="0 0 380 414" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="dribble-skin" x2=".8" y2="1" gradientUnits="objectBoundingBox">
          <stop stop-color="#cb8054"/><stop offset=".6" stop-color="#ad603f"/><stop offset="1" stop-color="#804434"/>
        </linearGradient>
        <linearGradient id="dribble-jersey" x2=".9" y2=".7">
          <stop stop-color="#9ef6fa"/><stop offset=".45" stop-color="#35c2e1"/><stop offset="1" stop-color="#167cae"/>
        </linearGradient>
        <radialGradient id="dribble-leather" cx=".33" cy=".25" r=".85">
          <stop stop-color="#ffc05d"/><stop offset=".6" stop-color="#ee822f"/><stop offset="1" stop-color="#ba501e"/>
        </radialGradient>
      </defs>
      <g fill="none" stroke="currentColor" stroke-width="1.3" opacity=".33">
        <ellipse cx="190" cy="371" rx="175" ry="25"/><path d="M16 371h348m-170-24-18 49"/>
      </g>
      <ellipse cx="184" cy="367" rx="76" ry="6" fill="#102f53" opacity=".2"/>
      <ellipse class="dribble-shadow" cx="292" cy="369" rx="23" ry="4" fill="#15375b" opacity=".32"/>
      <!-- Feet stay planted under the hips throughout the bounce. -->
      <g stroke-linejoin="round">
        <path fill="url(#dribble-skin)" d="M151 225l31 4-17 56q0 22-9 43l-3 14-16-1 3-30q-5-14-2-30z"/>
        <path fill="url(#dribble-skin)" d="m188 229 30-5 12 54q5 17 0 33l3 29-16 3-6-23q-7-18-6-37z"/>
        <path fill="#192e48" d="m140 267 28 3-5 26-25-3z"/>
        <path fill="none" stroke="#42637a" stroke-width="2" d="m141 273 24 3m-24 10 21 2"/>
        <path fill="none" stroke="#814930" stroke-width="2" stroke-linecap="round" d="M212 279q6 4 12 0m-4 15 2 13"/>
        <path fill="#edf7fc" d="m137 323 19 1-3 23-18 1zm76 1 18-2 3 24-18 2z"/>
        <path fill="none" stroke="#499eb7" stroke-width="2" d="m138 329 16 1m62-1 14-2"/>
        <g fill="#203958" stroke="#12283f" stroke-width="2">
          <path d="m134 339 20 1 3 14q2 10-3 12h-34q-6-1-5-6 1-6 10-9z"/>
          <path d="m214 340 20-1 8 12q10 4 10 12 0 3-5 3h-32q-5-2-3-10z"/>
        </g>
        <g fill="none" stroke-linecap="round">
          <path stroke="#80e6ee" stroke-width="4" d="M117 363q16 3 37 0m60 0q19 3 35 0"/>
          <path stroke="#e4f5fa" stroke-width="2" d="m133 347 10 3m-14 2 11 3m84-5 10-3m-6 8 10-3"/>
        </g>
      </g>
      <g class="dribble-body">
        <!-- Relaxed right arm and the upper part of the dribbling arm. -->
        <path fill="url(#dribble-skin)" d="M155 106q-13-3-19 12l-12 36q-3 9-3 20l-3 24-5 9-1 11q1 3 4 0l2-9 1 11q2 3 4-1l1-9 3 5q3 1 3-3l-3-13 9-30 18-34z"/>
        <path fill="#243952" d="m123 159 14 5-8 31-12-3 3-20z"/>
        <path fill="url(#dribble-skin)" d="M211 105q12-3 18 10l17 35q6 11-2 17-8 5-15-4l-21-30z"/>
        <path fill="none" stroke="#dc9462" stroke-width="3" stroke-linecap="round" d="M220 114q5 6 8 15"/>
        <!-- Front of the uniform. -->
        <path fill="#192e4d" stroke="#152942" stroke-width="2" d="M148 189q35 4 71 0l7 55-35 4-8-21-7 21-35-4z"/>
        <path fill="#223b58" d="m152 195 32 2-9 44-26-2z"/>
        <path fill="none" stroke="#4dd5df" stroke-width="4" d="m143 239 31 4m19 0 31-4"/>
        <path fill="url(#dribble-skin)" d="M171 81h24l1 16 12 7-24 18-25-18 12-7z"/>
        <path fill="#854d38" d="M171 85h24l1 11q-12 7-25-3z"/>
        <path fill="url(#dribble-jersey)" stroke="#175574" stroke-width="2" d="m148 105 18-7q3 10 17 13 13-3 18-13l17 7q-4 19 6 31l-5 59q-35 6-72 0l-5-59q10-12 6-31z"/>
        <path fill="#16769a" d="m143 138 8-10 6 60q8 4 22 8l-31-2z"/>
        <g fill="none" stroke-linejoin="round">
          <path stroke="#dcfcfa" stroke-width="3" d="M166 99q4 11 17 14 14-3 19-14m-53 8q3 17-6 29m74-29q-3 19 6 29"/>
          <path stroke="#176385" stroke-width="2" opacity=".7" d="m151 184 17 5m29 2 15-4"/>
        </g>
        <path fill="#f4fbff" stroke="#185b79" stroke-width="1.5" stroke-linejoin="round" d="M169 134h28v6l-16 29h-10l17-28h-19z"/>
        <!-- Both eyes and shoulders face the viewer. -->
        <g stroke-linecap="round" stroke-linejoin="round">
          <path fill="#ad6948" d="M164 64q-9-7-9 2 0 9 9 11zm38 0q9-7 9 2 0 9-9 11z"/>
          <path fill="url(#dribble-skin)" stroke="#75432f" stroke-width="1.3" d="M162 52q2-18 21-18t21 18l-1 19q-1 9-8 16-6 6-12 6t-13-6q-7-7-8-16z"/>
          <path fill="#242633" d="M161 65q-5-2-4-10-5-4-1-10-2-6 4-9 0-6 7-7 3-6 10-4 5-5 11-1 7-3 12 2 6-1 9 5 6 2 5 9 5 6 0 11 1 7-7 14l-2 5-2-14-1-7q-7 1-10-4-5 5-11 3-5 4-11 1l-4 6-2 13z"/>
          <path fill="none" stroke="#34303a" stroke-width="2.5" d="M161 40q1-6 7-6m9-4q5-3 9 0m9 1q6-1 8 4"/>
          <path fill="none" stroke="#422d2c" stroke-width="2.3" d="M167 57q5-2 10 0m12 0q5-2 10 0"/>
          <path fill="#fff0da" d="M167 63q5-4 10 0-5 3-10 0zm22 0q5-4 10 0-5 3-10 0z"/>
          <g fill="#2c292b"><circle cx="172" cy="62.7" r="1.8"/><circle cx="194" cy="62.7" r="1.8"/></g>
          <path fill="none" stroke="#86492f" stroke-width="1.6" d="m183 65-2 8q2 2 5 0"/>
          <path fill="none" stroke="#60392f" stroke-width="1.8" d="M176 80q7 3 14 0"/>
        </g>
        <!-- Forearm hinges at the elbow; fingertips meet the top of the ball. -->
        <g class="dribble-arm">
          <path fill="url(#dribble-skin)" d="M234 151q4-3 12 1l25 12 12 3q6 0 10 4l9 10q2 4-2 4l-10-9-2 1 8 9q1 4-3 2l-11-10-6-1-8-2-32-7q-8-2-7-9 0-5 5-8z"/>
          <path fill="none" stroke="#df9867" stroke-width="2" stroke-linecap="round" d="m243 155 21 10"/>
          <path stroke="#192f4d" stroke-width="5" d="m271 164-3 10"/>
        </g>
      </g>
      <g class="dribble-ball">
        <circle cx="292" cy="207" r="20" fill="url(#dribble-leather)" stroke="#6d391f" stroke-width="1.7"/>
        <g fill="none" stroke="#783e21" stroke-width="1.65">
          <path d="m275 197 34 20m-27 7 20-34m-29 14q19 8 17 23m5-40q0 15 17 20"/>
        </g>
      </g>
    </svg>`;
  }
  function wire(root){root.querySelectorAll('[data-extra-go]').forEach(n=>n.onclick=()=>go(n.dataset.extraGo));root.querySelectorAll('img').forEach(i=>i.onerror=()=>{i.hidden=true;});}
  function home(root, liveStandouts){
    const A=standings.find(t=>t.alias===a), B=standings.find(t=>t.alias===b);const p=predict(A,B);
    root.innerHTML=`<div class="hero home-hero"><div class="hero-copy"><span class="eyebrow">BEYOND THE BOX SCORE</span><h1>Тоглолтыг ойлго.<br><span class="gradient-text">Өөрийн тавыг бүтээ.</span></h1><p>Хэн хожих вэ? Хэн юугаараа илүү вэ? NBA-ийн тоог тайлбартай харж, бүрэлдэхүүнээ 3D талбайд турш.</p><div class="hero-buttons"><button class="btn" data-extra-go="match">Ялалтын таамаг →</button><button class="btn alt" data-extra-go="replays">Тоглолтын явц · 3D →</button></div><div class="mini-nav"><span class="pill green">${teams.length} NBA TEAMS</span><span class="pill purple">3D INTERACTIVE</span>
      <span class="pill green">${players.length} PLAYERS</span>
      <span class="pill purple">${data.pbp.periods.reduce((count, period) => count + period.events.length, 0)} ARCHIVED EVENTS</span></div></div>${dribbler()}<div class="hero-pred"><div class="panel-head"><h3>⚡ Хэн хожих вэ?</h3><span class="pill">АРХИВ</span></div><div class="duo"><div>${logo(A)}<strong>${A.alias}</strong><span class="meta">${A.wins}–${A.losses}</span></div><span class="vs">VS</span><div>${logo(B)}<strong>${B.alias}</strong><span class="meta">${B.wins}–${B.losses}</span></div></div><div class="row"><strong class="teal">${p}%</strong><span class="meta">ЗАГВАРЫН ТООЦОО</span><strong class="violet">${100-p}%</strong></div><div class="probbar" style="--percent:${p}%"></div><p class="muted-note">Улирлын статистикт суурилсан туршилтын загвар</p><button class="btn alt" data-extra-go="match">Тооцооллыг үзэх →</button></div></div>
    <div class="grid g3"><article class="panel"><div class="panel-head"><h3>♛ Fantasy баг</h3><span class="pill green">5 ТОГЛОГЧ</span></div><p>Таван тоглогч сонго. PTS, REB, AST зэрэг улирлын үзүүлэлтээр fantasy оноогоо хар.</p><div class="mini-nav">${['PG','SG','SF','PF','C'].map(r=>`<span class="pill">${r}</span>`).join('')}</div><button class="btn alt" data-extra-go="fantasy">Багаа бүрдүүлэх →</button></article><article class="panel"><div class="panel-head"><h3>◎ Өдрийн таамаг</h3><span class="pill purple">АРХИВЫН ДАСГАЛ</span></div><p>Хадгалсан тоглолтын ялагчийг сонгоод үр дүнтэй харьцуул. Өөрийн зөв таамгийн тоог хяна.</p><button class="btn alt" data-extra-go="challenge">Таамаг хийх →</button></article><article class="panel"><div class="panel-head"><h3>✦ 82–0 тоглоом</h3><span class="pill warn">ШИНЭ</span></div><p>Санамсаргүй сонголтоос таван байрлал дүүргэ. Улирлын симуляцаа ажиллуулж рекордоо хадгал.</p><button class="btn alt" data-extra-go="season82">Улирлаа эхлүүлэх →</button></article></div>
    <div class="grid g2 home-bottom"><article class="panel archive-game">
      <div class="panel-head"><h3>Архивын тоглолт</h3><span class="pill">2025.10.22 · УБ</span></div>
      <div class="duo">
        <div>${logo(data.pbp.home)}<strong>OKC</strong></div>
        <strong class="big-num">125 : 124</strong>
        <div>${logo(data.pbp.away)}<strong>HOU</strong></div>
      </div>
      <p>Хоёр нэмэлт үе · Box score, гарааны тав, үйл явдал бүрийг үз.</p>
      <button class="btn" data-extra-go="replays">Тоглолтыг нээх →</button>
    </article><article class="panel home-standouts"></article></div>`;
    wire(root);
    window.HomeStandouts.render(root.querySelector('.home-standouts'), liveStandouts);
  }
  function match(){
    const root=$('match');title(root,'MATCH WINNER PREDICTION','Аль баг давуу вэ?','Хоёр багийг сонгоход архивын улирлын үзүүлэлтээр дахин тооцно.');
    const tools=panel('Харьцуулах багууд');const row=E('div','extra-toolbar');
    [a,b].forEach((val,i)=>{const l=E('label','',i?'Б баг':'А баг');const sel=E('select','form');sel.setAttribute('aria-label',i?'Б баг':'А баг');teams.forEach(t=>{const o=E('option','',teamName(t));o.value=t.alias;sel.append(o);});sel.value=val;sel.onchange=()=>{if(i)b=sel.value;else a=sel.value;match();};l.append(sel);row.append(l);});tools.append(row);root.append(tools);
    const A=standings.find(t=>t.alias===a),B=standings.find(t=>t.alias===b);const pa=predict(A,B);
    if(a===b){root.append(E('p','notice','Өөр хоёр баг сонгоно уу.'));return;}
    const grid=E('div','grid g3 home-bottom');
    for(const t of [A,B]){const n=panel(teamName(t));n.insertAdjacentHTML('afterbegin',logo(t));for(const [k,v] of [['W–L',`${t.wins}–${t.losses}`],['PPG',fmt(t.points_for)],['OPP PPG',fmt(t.points_against)],['WIN%',fmt(100*(t.win_pct??t.wins/(t.wins+t.losses)))+'%']]){const r=E('div','metric');r.append(E('span','',k),E('strong','',v));n.append(r);}grid.append(n);}
    const mid=panel('Тооцоолсон магадлал');mid.innerHTML+=`<div class="big-num gradient-text">${pa}% : ${100-pa}%</div><div class="probbar" style="--percent:${pa}%"></div><p>${esc(pa>=50?teamName(A):teamName(B))} загварын тооцоогоор давуу.</p>`;mid.append(button('Таамгийг хадгалах',()=>{state.picks.push({a,b,pa,date:new Date().toISOString()});save();match();},true));mid.append(E('p','muted-note',`Хадгалсан: ${state.picks.length}`));grid.insertBefore(mid,grid.lastChild);root.append(grid);
    root.append(panel('Яаж тооцсон бэ?','sigmoid(0.72 × net point differential зөрүү / 12 + 1.8 × win rate зөрүү). Довтолгоо, хамгаалалт, W–L-ийг ашиглана. Гэмтэл, одоогийн бүрэлдэхүүн, сүүлийн тоглолтын түүх бүрэн биш тул баталгаажуулсан прогноз гэж үзэхгүй.'));
    if(state.picks.length){const h=panel('Миний хадгалсан тооцоо');state.picks.slice(-5).reverse().forEach(x=>h.append(E('p','',`${x.a} ${x.pa}% — ${x.b} ${100-x.pa}% · ${new Date(x.date).toLocaleDateString('mn-MN')}`)));h.append(button('CSV татах',()=>download('predictions.csv','\ufeffDate,Team A,Team B,A %,B %\n'+state.picks.map(x=>`${x.date},${x.a},${x.b},${x.pa},${100-x.pa}`).join('\n'),'text/csv')));root.append(h);}
  }
  const roles=['PG','SG','SF','PF','C'];
  function eligible(role){return players.filter(p=>p.primary_position===role && !state.roster.includes(p.id) && Number.isFinite(p.average?.points));}
  function roll(){const pool=eligible(roles[state.roster.length]);state.choices=pool.sort(()=>Math.random()-.5).slice(0,3).map(p=>p.id);save();}
  function rating(p){const x=p.average;return x.points+1.2*(x.rebounds||0)+1.5*(x.assists||0)+3*(x.steals||0)+3*(x.blocks||0)-(x.turnovers||0);}
  function simulate(ids){const score=ids.map(id=>rating(records.get(id))).reduce((a,b)=>a+b,0);const baseline=roles.reduce((s,r)=>{const a=players.filter(p=>p.primary_position===r).map(rating);return s+a.reduce((x,y)=>x+y,0)/a.length;},0);const prob=1/(1+Math.exp(-(score-baseline)/35));const results=Array.from({length:82},()=>Math.random()<prob);return {score,prob,wins:results.filter(Boolean).length,results,ids:[...ids],date:new Date().toISOString()};}
  function season82(){
    const root=$('season82');title(root,'82–0 · SEASON CHALLENGE','82 тоглолтод хэд хожих вэ?','Оруулсан 2025 оны өгөгдлөөр ажиллах хувилбар. Бүх үеийн тоглогчдын сан ороогүй.');
    const bar=panel(`Бүрэлдэхүүн · ${state.roster.length}/5`,'PG → SG → SF → PF → C. Байрлал бүрд гурван сонголтоос нэгийг авна. Дахин сугалах нийт 3 эрхтэй.');
    const slots=E('div','extra-roster');roles.forEach((r,i)=>{const p=records.get(state.roster[i]);const n=E('div','lineup-card');n.innerHTML=`<span class="position">${r}</span>${p?photo(p)+`<b>${esc(full(p))}</b><strong>${fmt(rating(p))}</strong><small>Fantasy index</small>`:'<strong>＋</strong><small>Сонгох байрлал</small>'}`;slots.append(n);});bar.append(slots);root.append(bar);
    if(state.roster.length<5){if(!state.choices.length)roll();const p=panel(`${roles[state.roster.length]} · Тоглогчоо сонго`);const grid=E('div','grid g3');state.choices.forEach(id=>{const x=records.get(id);if(!x)return;const n=panel(full(x),`${fmt(x.average.points)} PTS · ${fmt(x.average.rebounds)} REB · ${fmt(x.average.assists)} AST`);n.insertAdjacentHTML('afterbegin',photo(x));n.append(button('Сонгох',()=>{state.roster.push(id);state.choices=[];save();season82();}));grid.append(n);});p.append(grid);const reroll=button(`Дахин сугалах · ${state.rerolls} эрх`,()=>{state.rerolls--;roll();season82();},true);reroll.disabled=state.rerolls<=0;p.append(reroll);root.append(p);}
    else {const p=panel('Таван байрлал бэлэн','Одоо 82 тоглолтын туршилтын улирлыг тооцоолно.');p.append(button('82 тоглолтыг тоглуулах',()=>{const run=simulate(state.roster);state.runs.push(run);state.roster=[];state.choices=[];state.rerolls=3;save();season82();}));root.append(p);}
    const actions=E('div','extra-toolbar');actions.append(button('Бүрэлдэхүүнийг цэвэрлэх',()=>{state.roster=[];state.choices=[];state.rerolls=3;save();season82();},true));root.append(actions);
    if(state.runs.length){const run=state.runs.at(-1),p=panel('Сүүлийн улирлын үр дүн');p.append(E('strong','big-num gradient-text',`${run.wins} – ${82-run.wins}`));p.append(E('p','',`Туршилтын ялалтын магадлал ${(run.prob*100).toFixed(1)}% · Fantasy индекс ${fmt(run.score)}`));const dots=E('div','season-dots');run.results.forEach((w,i)=>{const d=E('span',w?'won':'lost',w?'W':'L');d.title=`Тоглолт ${i+1}: ${w?'Хожсон':'Хожигдсон'}`;dots.append(d);});p.append(dots,button('Үр дүнгийн SVG зураг татах',()=>shareRun(run),true));root.append(p);const history=panel('Миний дээд амжилтууд');state.runs.slice().sort((a,b)=>b.wins-a.wins).slice(0,5).forEach((r,i)=>history.append(E('p','',`${i+1}. ${r.wins}–${82-r.wins} · ${fmt(r.score)} FP · ${new Date(r.date).toLocaleDateString('mn-MN')}`)));root.append(history);}
    root.append(panel('Тооцооны тайлбар','Fantasy индекс = PTS + 1.2 REB + 1.5 AST + 3 STL + 3 BLK − TO. Таван байрлалын сангийн дундажтай харьцуулж sigmoid((индекс − суурь)/35)-аар магадлал гаргаад 82 санамсаргүй туршилт хийнэ. Энэ нь тоглоомын симуляц; бодит хуваарь, баталгаажуулсан forecast биш.'));wire(root);
  }
  function download(name,text,mime){const u=URL.createObjectURL(new Blob([text],{type:mime}));const a=E('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
  function shareRun(r){const names=r.ids.map(id=>full(records.get(id)));download('COURTSIDE-82-0.svg',`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="650"><rect width="1000" height="650" fill="#050915"/><g font-family="Arial" fill="#eff6ff"><text x="60" y="80" font-size="30">COURTSIDE IQ · 82–0</text><text x="60" y="220" fill="#37b7ff" font-size="110">${r.wins} – ${82-r.wins}</text>${names.map((n,i)=>`<text x="60" y="${300+i*45}" font-size="25">${roles[i]} · ${esc(n)}</text>`).join('')}<text x="60" y="600" font-size="18">2025 archive · Simulation · Fantasy index ${fmt(r.score)}</text></g></svg>`,'image/svg+xml');}
  function injuries(){
    const root=$('injuries');title(root,'INJURY REPORT','Гэмтэл ба бүрэлдэхүүний мэдээ','Оруулсан архивын мэдээ. Өнөөдрийн тоглох эсэхийг батлах мэдээлэл биш.');
    const list=data.injuries.teams.flatMap(t=>(t.players||[]).flatMap(p=>(p.injuries||[]).map(i=>({t,p,i}))));
    const q=E('input','form');q.placeholder='Тоглогч эсвэл баг хайх';q.setAttribute('aria-label',q.placeholder);const results=E('div','grid g3 home-bottom');root.append(q,results);
    function draw(){results.replaceChildren();list.filter(x=>(full(x.p)+' '+teamName(x.t)).toLowerCase().includes(q.value.toLowerCase())).forEach(({t,p,i})=>{const n=panel(full(p));n.append(E('p','',teamName(t)),E('strong','pill warn',({Out:'Тоглохгүй',Questionable:'Тодорхойгүй',Doubtful:'Тоглох магадлал бага',Probable:'Тоглох боломжтой'})[i.status]||i.status),E('p','',i.desc),E('small','meta',i.update_date));results.append(n);});if(!results.children.length)results.append(E('p','','Тохирох мэдээ алга.'));}q.oninput=draw;draw();
  }
  function plans(){const root=$('plans');title(root,'COURTSIDE IQ PRO','Үзэхээс цааш — өөрийнхөөрөө шинжил','Үндсэн тоглолт, график, баг, тоглогчдын мэдээллийг бүртгэлгүй үзнэ.');
 const status=E('div','pro-status',window.Auth?.user?(state.trial?'Pro туршилт нээлттэй · төлбөргүй':'Аккаунт бэлэн · Pro туршилтаа нээгээрэй'):'Pro туршихдаа л бүртгүүлж нэвтэрнэ. Үндсэн сайт нээлттэй.');root.append(status);
 const grid=E('div','pro-cards');
 for(const [name,desc,target,cta]of [
 ['Fantasy лаборатори','Таван тоглогчоо сонго. PTS, REB, AST болон хамгаалалтын үзүүлэлтээр багийн оноогоо харьцуул. Одоогоор улирлын дундаж дээрх туршилт; онлайн улирлын лиг биш.','fantasy','Багаа бүрдүүлэх'],
 ['Нарийн харьцуулалт','Бүрэлдэхүүнээ өөрчлөхөд аль багийн давуу тал хэрхэн солигдохыг үз. 5v5 үр дүнг таамгийн тайлбартай харьцуул.','compare','5v5 шинжлэх'],
 ['Тоглогчийн таамаг','Улирлын дундаж болон өрсөлдөгчийн үзүүлэлтэд суурилсан тоглогчийн тооцоог судал. Үр дүн нь баталгаатай ирээдүй биш.','predict','Тооцоогоо үзэх']]){const card=panel(name,desc);card.append(button(cta,()=>{if(!window.Auth?.user){Auth.open('plans','register');return;}if(!state.trial){state.trial=true;save();}go(target);},true));grid.append(card);}root.append(grid);
 const actions=panel('Яагаад Pro?','Өөрийн баг бүрдүүлэх, олон тоглогчийг зэрэг харьцуулах, тооцоогоо хадгалж судлах хэрэгтэй үед ашиглана. Зөвхөн тоглолт үзэх бол үнэгүй хувилбар хангалттай.');actions.append(button(window.Auth?.user?(state.trial?'Туршилтыг хаах':'Pro-г үнэгүй турших'):'Бүртгүүлээд Pro турших',()=>{if(!window.Auth?.user){Auth.open('plans','register');return;}state.trial=!state.trial;save();plans();}));actions.append(button('NBA мэдлэгээ сорих · үнэгүй',()=>go('media'),true));root.append(actions,panel('Төлбөр ба хөгжүүлэлтийн төлөв','Энэ хувилбар мөнгө авахгүй. Pro нь хөтөчид хадгалагдах туршилтын эрх; төлбөр болон серверээр хамгаалсан subscription холбогдоогүй. Fantasy улирлын лиг, өдөр тутмын бодит онооны нийлбэр дараагийн хөгжүүлэлт.'));
 }
  let quizIndex=0,answered=null,quizScore=0;
  const quiz=[['AST юу илэрхийлдэг вэ?',['Оновчтой дамжуулалт','Хаалт','Бөмбөг алдалт'],0],['NBA-ийн үндсэн тоглолт хэдэн үетэй вэ?',['2','4','6'],1],['3 онооны шугамын гаднаас оруулбал?',['1 PTS','2 PTS','3 PTS'],2],['REB гэж юу вэ?',['Самбараас бөмбөг авалт','Торгуулийн шидэлт','Техникийн алдаа'],0],['Бөмбөг алдалтын товчлол?',['BLK','TO','AST'],1]];
  quiz.push(['10 шидэлтээс 5 орвол FG% хэд вэ?',['25%','50%','75%'],1,'FG% = 5 / 10 × 100 = 50%.'],['10 оролдлогоос 4 хоёр оноо, 2 гурван оноо оржээ. eFG%?',['60%','70%','80%'],1,'FGM=6, 3PM=2. eFG%=(6+0.5×2)/10=70%.'],['Графикийн зөрүү +8-аас +2 болсон бол?',['Эзэн багийн давуу тал багассан','Эзэн баг хожигдсон','Оноо тэнцсэн'],0,'Эзэн баг 2 оноогоор тэргүүлсэн хэвээр, харин зөрүү 6 оноогоор багассан.'],['70% магадлал нь юу гэсэн үг вэ?',['Заавал хожно','Тооцоогоор давуу боловч хожигдож болно','70 оноо авна'],1,'Магадлал бол баталгаа биш. Манай тайлбарлах загвар түүхэн үр дүнгээр баталгаажаагүй.']);
  function media(){const root=$('media');title(root,'NBA IQ','Тооноос тоглолтыг ойлго','Богино тайлбар, бодит тооцооны дасгал. Бүртгэл шаардахгүй.');const grid=E('div','pro-cards');
 for(const [name,desc]of [['Их оноо = илүү үр ашигтай юу?','30 оноо авахад хэдэн шидэлт зарцуулсныг бас хар. FG% нь оруулсан шидэлт / нийт оролдлого; TS% нь 3 оноо болон торгуулийн шидэлтийг хамтад нь авч үзнэ.'],['Тоглолтын эргэлтийг харах','Онооны зөрүүний шугам 0-ийг огтлоход тэргүүлэл солигдож байна. Огцом өсөлт нь нэг багийн дараалсан онооны үеийг харуулна.'],['Fantasy ба 5v5','5v5 нь бүрэлдэхүүний харьцуулалт. Жинхэнэ Fantasy лиг нь улирлын турш тоглогчдын бодит амжилтаас оноо цуглуулна. Манай Fantasy одоогоор бүрэлдэхүүний туршилт.']])grid.append(panel(name,desc));root.append(grid);
 const q=panel(`Мэдлэгийн сорил · ${quizIndex+1}/${quiz.length}`,quiz[quizIndex][0]);quiz[quizIndex][1].forEach((answer,i)=>{const b=button(answer,()=>{if(answered!==null)return;answered=i;if(i===quiz[quizIndex][2])quizScore++;media();},true);b.disabled=answered!==null;q.append(b);});if(answered!==null){q.append(E('p','',answered===quiz[quizIndex][2]?'Зөв ✓':'Зөв хариулт: '+quiz[quizIndex][1][quiz[quizIndex][2]]));q.append(E('p','meta',quiz[quizIndex][3]||'Товчлолыг мэдвэл тоглолтын статистикийг илүү хялбар уншина.'));q.append(button(quizIndex===quiz.length-1?'Дахин эхлэх':'Дараагийн асуулт',()=>{if(quizIndex===quiz.length-1){quizIndex=0;quizScore=0;}else quizIndex++;answered=null;media();}));}q.append(E('p','meta',`Зөв хариулт: ${quizScore}`));root.append(q);
 const links=panel('Цааш унших · эх сурвалжаас нь');[['NBA мэдээ','https://www.nba.com/news'],['NBA статистик','https://www.nba.com/stats'],['NBA видео','https://www.nba.com/watch']].forEach(([text,url])=>{const a=E('a','btn alt',text+' ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer';links.append(a);});root.append(links);}

  const renderers={match,season82,injuries,plans,media};
  function refresh(){const id=document.querySelector('.view.active')?.id;if(renderers[id])renderers[id]();}
  window.addEventListener('iq-route',refresh);window.addEventListener('hashchange',()=>{const id=location.hash.slice(1);if($(id)?.classList.contains('view'))window.navigate(id);});
  window.IQExtra={home,players,teams,predict,simulate,rating,isPro:()=>!!window.Auth?.user&&state.trial,gate(root){if(window.Auth?.user&&state.trial)return false;root.replaceChildren(panel('Pro дэлгэрэнгүй шинжилгээ','Төлбөргүй туршилтыг нээгээд энэ хэсгийн бүх тооцоог ашиглана.'));root.append(button('Pro туршилт нээх',()=>go('plans')));return true;}};
  document.addEventListener('DOMContentLoaded',()=>{const wanted=location.hash.slice(1);if($(wanted)?.classList.contains('view'))window.navigate(wanted);refresh();});
})();
