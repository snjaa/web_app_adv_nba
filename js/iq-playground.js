/* COURTSIDE IQ · Playground. No external libraries, no hidden data feeds. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const node = (tag, className = '', value) => { const e = document.createElement(tag); e.className = className; if (value !== undefined) e.textContent = String(value); return e; };
  const btn = (text, fn, kind='iq-button') => { const b=node('button',kind,text);b.type='button';b.addEventListener('click',fn);return b; };
  const money = v => Number.isFinite(v) ? v.toFixed(1) : '—';
  const storeKey=()=> 'courtside-iq-playground-v2-'+(window.Auth?.user?.id||'guest');
  const load = () => { try { const d=JSON.parse(localStorage.getItem(storeKey())||'{}');return {fantasy:Array.isArray(d.fantasy)?d.fantasy:[], saved:Array.isArray(d.saved)?d.saved:[], picks:d.picks&&typeof d.picks==='object'?d.picks:{}, labA:Array.isArray(d.labA)?d.labA:[],labB:Array.isArray(d.labB)?d.labB:[]}; } catch {return {fantasy:[],saved:[],picks:{},labA:[],labB:[]};} };
  let state=load();
  let position='PG',activeSide=0,filter='',currentGame='';
  const save=()=>{try{localStorage.setItem(storeKey(),JSON.stringify(state));}catch{}};
  const bridge=()=>window.CourtsideBridge;
  const players=()=>bridge()?.players()||[];
  const list=()=>[...players()].filter(p=>Number.isFinite(p.average?.points));
  const byId=id=>players().find(p=>p.id===id);
  const stat=(p,k)=>Number(p?.average?.[k])||0;
  const fantasyScore=p=>stat(p,'points')+1.2*stat(p,'rebounds')+1.5*stat(p,'assists')+3*stat(p,'steals')+3*stat(p,'blocks')-stat(p,'turnovers');
  const strength=arr=>{
    const ps=arr.map(byId).filter(Boolean);
    if (!ps.length) return null;
    const points=ps.reduce((s,p)=>s+stat(p,'points'),0);
    const assists=ps.reduce((s,p)=>s+stat(p,'assists'),0);
    const rebounds=ps.reduce((s,p)=>s+stat(p,'rebounds'),0);
    const defense=ps.reduce((s,p)=>s+stat(p,'steals')+stat(p,'blocks'),0);
    const turnovers=ps.reduce((s,p)=>s+stat(p,'turnovers'),0);
    return {count:ps.length,points,assists,rebounds,defense,turnovers,score:points+.7*assists+.36*rebounds+1.2*defense-.5*turnovers};
  };
  const predict=(a,b)=>{
    const A=strength(a),B=strength(b);
    if (!A||!B||A.count!==5||B.count!==5) return null;
    // Experimental index, NOT calibrated winning probability. Relative advantage only.
    const diff=A.score-B.score; const edge=50+45*Math.tanh(diff/65);
    return {A,B,diff,edge};
  };
  const header=(kicker,title,subtitle)=>{const h=node('div','iq-heading');h.innerHTML=`<span class="iq-eyebrow">${kicker}</span><h1>${title}</h1><p>${subtitle}</p>`;return h;};
  const badge=(s,cls='')=>node('span','iq-tag '+cls,s);
  const panel=(title,subtitle)=>{const p=node('section','iq-panel');const hd=node('div','iq-panel-head');hd.append(node('h3','',title));if(subtitle)hd.append(node('p','',subtitle));p.append(hd);return p;};
  const notice=(text)=>node('p','iq-notice',text);
  const go=(id)=>{window.navigate(id);window.scrollTo({top:0,behavior:'smooth'});};
  const playerSelect=(value,onchange,exclude=[])=>{
    const sel=node('select','iq-select');sel.setAttribute('aria-label','Тоглогч сонгох');
    const emp=node('option','','Тоглогч сонгох');emp.value='';sel.append(emp);
    list().filter(p=>!exclude.includes(p.id)||p.id===value).sort((a,b)=>a.name.localeCompare(b.name)).forEach(p=>{const o=node('option','',`${p.name} · ${money(stat(p,'points'))} PPG`);o.value=p.id;sel.append(o);});
    sel.value=value||'';sel.onchange=()=>onchange(sel.value);return sel;
  };
  const statline=(p)=>{const line=node('div','iq-statline');[['PTS','points'],['REB','rebounds'],['AST','assists']].forEach(([n,k])=>{const item=node('div');item.append(node('strong','',money(stat(p,k))),node('span','',n));line.append(item);});return line;};
  const empty=(text)=>{const n=node('div','iq-empty');n.append(node('div','iq-empty-mark','◌'),node('p','',text));return n;};
  function viewTitle(root,k,t,sub){root.replaceChildren(header(k,t,sub));}

  function lineupCourt(ids,interactive=false,side=0){
    const court=node('div','iq-court'); court.setAttribute('aria-label','Таван тоглогчийн тактикийн талбай');
    const surface=node('div','iq-court-surface');surface.append(node('div','iq-court-ring'),node('div','iq-court-arc'),node('div','iq-court-lane'),node('div','iq-court-center'));
    const coords=[[50,84],[23,61],[77,61],[32,27],[68,27]];
    ids.forEach((id,i)=>{const p=byId(id);const chip=node('button','iq-court-player');chip.type='button';chip.style.left=coords[i][0]+'%';chip.style.top=coords[i][1]+'%';chip.title=p?.name||'Сул байрлал';chip.append(node('b','',String(i+1)),node('small','',p?.name?.split(' ').slice(-1)[0]||'+' ));if(interactive)chip.onclick=()=>{if(p){window.CourtsideBridge?.setPredictPlayer(p.id);go('predict');}};else chip.disabled=true;surface.append(chip);});court.append(surface);return court;
  }
  function lineupColumns(){
    const grid=node('div','iq-columns');
    [0,1].forEach(i=>{
      const ids=i===0?state.labA:state.labB;
      const p=panel(`SIDE ${i?'B':'A'} · ${ids.length}/5`,'Тоглогч бүрийг улирлын дунджаар тооцно');
      p.append(lineupCourt(ids,true,i));
      const items=node('div','iq-slots');
      for(let n=0;n<5;n++){
        const row=node('div','iq-slot');row.append(badge(`0${n+1}`));const chosen=byId(ids[n]);
        row.append(node('span','iq-slot-name',chosen?.name||'Тоглогч нэмэх'));
        if(chosen){row.append(btn('×',()=>{ids.splice(n,1);save();renderLab();},'iq-remove'));}
        items.append(row);
      }
      p.append(items);grid.append(p);
    });return grid;
  }
  function renderLab(){
    const root=$('lab');viewTitle(root,'01 / ANALYTICS STUDIO','Бүрэлдэхүүний 3D','5v5 бүрэлдэхүүн, талбайн дүрслэл, харьцуулалт, туршилтын давуу байдлын индекс — нэг дор.');
    const jump=node('div','iq-actions');jump.append(btn('↗ Одоогийн 5v5 Compare',()=>go('compare'),'iq-button ghost'),btn('⇄ 1v1 Duel',()=>go('duel'),'iq-button ghost'),btn('↺ Replay Center',()=>go('replays'),'iq-button ghost'));root.append(jump);
    if(list().length<2){root.append(empty('Улирлын тоглогчдын өгөгдлийг ачаалж байна.'));return;}
    const selector=panel('БҮРЭЛДЭХҮҮНЭЭ СОНГО','Энд сонгосон бүрэлдэхүүн тусдаа хадгалагдах бөгөөд Compare руу илгээж болно.');
    const choice=node('div','iq-select-row');const side=node('select','iq-select');[['0','А тал'],['1','Б тал']].forEach(([v,t])=>{const o=node('option','',t);o.value=v;side.append(o);});side.value=String(activeSide);side.onchange=()=>{activeSide=Number(side.value);renderLab();};
    choice.append(side,playerSelect('',id=>{if(!id)return;const target=activeSide?state.labB:state.labA;const both=[...state.labA,...state.labB];if(target.length>=5||both.includes(id))return;target.push(id);save();renderLab();},[...state.labA,...state.labB]));
    choice.append(btn('Цэвэрлэх',()=>{state.labA=[];state.labB=[];save();renderLab();},'iq-button ghost'));
    selector.append(choice);root.append(selector,lineupColumns());
    const result=panel('БҮРЭЛДЭХҮҮНИЙ ХАРЬЦУУЛАЛТ','Зөвхөн харьцангуй индекс. Энэ нь бодит ялалтын баталгаажсан магадлал биш.');
    const pred=predict(state.labA,state.labB);
    if(pred){
      const row=node('div','iq-result');row.append(node('div','iq-score','A · '+money(pred.A.score)),node('div','iq-score','B · '+money(pred.B.score)));result.append(row);
      const meter=node('div','iq-meter');const fill=node('div','iq-meter-fill');fill.style.width=pred.edge+'%';meter.append(fill);result.append(meter);
      const caption=node('div','iq-meter-labels');caption.append(node('span','','A · '+pred.edge.toFixed(0)+' индекс'),node('span','','B · '+(100-pred.edge).toFixed(0)+' индекс'));result.append(caption);
      const breakdown=node('div','iq-metric-grid');[['Оноо','points'],['Самбар','rebounds'],['Дамжуулалт','assists'],['Хамгаалалт','defense'],['Алдалт','turnovers']].forEach(([label,key])=>{const v=node('div','iq-metric');v.append(node('small','',label),node('strong','',`${money(pred.A[key])} : ${money(pred.B[key])}`));breakdown.append(v);});result.append(breakdown);
      const tools=node('div','iq-actions');tools.append(btn('→ 5v5 Compare-д харьцуулах',()=>{bridge()?.setLineup([state.labA,state.labB]);go('compare');}));tools.append(btn('♡ A бүрэлдэхүүнийг хадгалах',()=>{const ids=[...state.labA];if(state.saved.length>=10)state.saved.shift();state.saved.push({id:Date.now(),title:'Matchup A · '+new Date().toLocaleDateString('mn-MN'),ids});save();renderLab();},'iq-button ghost'));result.append(tools);
    }else result.append(empty('Хоёр талд тус бүр таван тоглогч сонгоход харьцуулалт гарна.'));
    result.append(notice('Индекс = PTS + 0.7×AST + 0.36×REB + 1.2×(STL+BLK) − 0.5×TO. 50:50-ийг төв болгон дүрслэв. Багийн chemistry, минут, хамгаалалтын matchup, гэмтэл тооцоогүй.'));
    root.append(result);
    const saved=panel('ХАДГАЛСАН БҮРЭЛДЭХҮҮН','Энэ браузер дээр хадгалагдана; өөр төхөөрөмжийн аккаунтад синк хийхгүй.');
    if(!state.saved.length)saved.append(empty('Хадгалсан бүрэлдэхүүн алга.'));
    state.saved.slice().reverse().forEach(item=>{const row=node('div','iq-saved');row.append(node('strong','',item.title),node('span','',item.ids.map(x=>byId(x)?.name||'—').join(' · ')));row.append(btn('A талд ачаалах',()=>{state.labA=item.ids.filter(id=>!!byId(id));state.labB=state.labB.filter(id=>!state.labA.includes(id));save();renderLab();},'iq-button ghost'));row.append(btn('Устгах',()=>{state.saved=state.saved.filter(x=>x.id!==item.id);save();renderLab();},'iq-button ghost'));saved.append(row);});root.append(saved);
  }
  function setDuel(ids){if(ids?.length===2){state.labA=ids[0]?[ids[0]]:[];state.labB=ids[1]?[ids[1]]:[];save();renderLab();}}

  function renderFantasy(){if(window.IQExtra?.gate($('fantasy')))return;
    const root=$('fantasy');viewTitle(root,'02 / ROSTER BUILDER','Fantasy баг','5 тоглогчийн fantasy баг бүрдүүл. Улирлын дундаж статистикийг ил тод томьёогоор оноо болгоно.');
    const top=node('div','iq-triple');[['БҮРЭЛДЭХҮҮН',state.fantasy.length+'/5'],['ДУНДАЖ FANTASY',money(state.fantasy.reduce((s,id)=>s+fantasyScore(byId(id)),0))],['ӨГӨГДЛИЙН САН',list().length+' players']].forEach(([a,b])=>{const d=node('div','iq-kpi');d.append(node('span','',a),node('strong','',b));top.append(d);});root.append(top);
    const body=node('div','iq-columns');const roster=panel('YOUR STARTING FIVE','Нэг тоглогчийг давхар сонгохгүй.');
    roster.append(lineupCourt(state.fantasy,true));const choices=node('div','iq-slots');
    for(let i=0;i<5;i++){
      const id=state.fantasy[i],p=byId(id),row=node('div','iq-slot');row.append(badge(['PG','SG','SF','PF','C'][i]));row.append(node('span','iq-slot-name',p?p.name:'Сул байрлал'));
      if(p){row.append(node('strong','',money(fantasyScore(p))+' FP'));row.append(btn('×',()=>{state.fantasy.splice(i,1);save();renderFantasy();},'iq-remove'));}choices.append(row);
    }
    roster.append(choices,btn('Бүрэлдэхүүнээ цэвэрлэх',()=>{state.fantasy=[];save();renderFantasy();},'iq-button ghost'));body.append(roster);
    const poolPanel=panel('PLAYER MARKET','Дундаж fantasy оноогоор эрэмбэлсэн. Бодит salary cap ашиглаагүй.');
    const inp=node('input','iq-select');inp.placeholder='Нэрээр хайх…';inp.value=filter;inp.setAttribute('aria-label','Тоглогчийн нэрээр хайх');inp.oninput=()=>{filter=inp.value;renderFantasy();const field=$('fantasy').querySelector('input');field?.focus();field?.setSelectionRange(filter.length,filter.length);};poolPanel.append(inp);
    const picks=node('div','iq-market');list().filter(p=>p.name.toLowerCase().includes(filter.toLowerCase())).sort((a,b)=>fantasyScore(b)-fantasyScore(a)).slice(0,28).forEach(p=>{
      const item=node('div','iq-market-row');const txt=node('div');txt.append(node('strong','',p.name),node('small','',`${p.team||'NBA'} · ${money(stat(p,'points'))} PPG`));item.append(txt,node('b','',money(fantasyScore(p))+' FP'));
      const add=btn(state.fantasy.includes(p.id)?'✓':'Add +',()=>{if(state.fantasy.length>=5||state.fantasy.includes(p.id))return;state.fantasy.push(p.id);save();renderFantasy();},'iq-button ghost');add.disabled=state.fantasy.length>=5||state.fantasy.includes(p.id);item.append(add);picks.append(item);
    });poolPanel.append(picks);body.append(poolPanel);root.append(body);
    const actions=panel('YOUR TEAM · NEXT ACTION','Хадгалсан таван тоглогчоо Бүрэлдэхүүний 3D-ийн A талд шилжүүлж харьцуулж болно.');
    const row=node('div','iq-actions');const send=btn('◈ Бүрэлдэхүүний 3D руу илгээх →',()=>{state.labA=[...state.fantasy];state.labB=state.labB.filter(id=>!state.labA.includes(id));save();go('lab');});send.disabled=state.fantasy.length!==5;row.append(send,btn('⇄ 1v1 Duel үзэх',()=>go('duel'),'iq-button ghost'));actions.append(row,notice('Fantasy = PTS + 1.2×REB + 1.5×AST + 3×STL + 3×BLK − TO. Энэ нь улирлын дундаж дээрх туршилтын оноо; жинхэнэ өдөр тутмын fantasy тэмцээн биш.'));root.append(actions);
  }
  function games(){return bridge()?.schedule()||[];}
  const finished=g=>['closed','complete','completed'].includes((g.status||'').toLowerCase()) && Number.isFinite(Number(g.home.points)) && Number.isFinite(Number(g.away.points));
  const winner=g=>Number(g.home.points)>Number(g.away.points)?'home':Number(g.away.points)>Number(g.home.points)?'away':'tie';
  function renderChallenge(){
    const root=$('challenge');viewTitle(root,'03 / PICK THE WINNER','Өдрийн таамаг','NBA тоглолтын ялагчийг сонго. Өгөгдөлд байгаа тоглолт дээр туршилтын горимоор оноогоо шалга.');
    const all=games();if(!all.length){root.append(empty('Одоогийн өгөгдөлд тоглолтын хуваарь алга. Live API эсвэл хадгалсан snapshot-аа шалгаарай.'));return;}
    const note=panel('HOW IT WORKS','Хадгалсан жишээний өнгөрсөн тоглолтыг Practice гэж тэмдэглэнэ; өнөөдрийн live тоглолт гэж үзэхгүй.');
    note.append(notice(bridge()?.isSnapshot()?'Snapshot горим: зөвхөн 2025-10-21-ний архивын тоглолт байна. Энэ нь өдөр тутмын шууд тэмцээн биш.':'API горим: тоглолтын статус болон оноог API-аас авна. Үр дүн гараагүй тоглолтын сонголт браузерт хадгалагдана.'));root.append(note);
    const grid=node('div','iq-game-grid');all.slice(0,30).forEach(g=>{
      const card=panel((g.date?new Date(g.date).toLocaleDateString('mn-MN'):'NBA Game')+' · '+(finished(g)?'PRACTICE':'PICK'),'');card.classList.add('iq-game');
      const matchup=node('div','iq-match-names');matchup.append(node('strong','',g.away.name||'Away'),node('span','','VS'),node('strong','',g.home.name||'Home'));card.append(matchup);
      if(finished(g))card.append(badge('ARCHIVE · '+g.away.points+' : '+g.home.points,'iq-archive'));
      const saved=state.picks[g.id];const choose=node('div','iq-actions');['away','home'].forEach(side=>{
        const b=btn('✓ '+(g[side].name||side),()=>{state.picks[g.id]=side;save();renderChallenge();},'iq-button '+(saved===side?'selected':'ghost'));
        if(saved===side)b.setAttribute('aria-pressed','true');choose.append(b);
      });card.append(choose);
      if(saved){const result=node('p','iq-choice-result',finished(g)?`Сонгосон: ${g[saved].name} · ${winner(g)==='tie'?'Тэнцээ':winner(g)===saved?'Зөв сонгосон (+10)':'Буруу (0)'}`:`Сонголт хадгалагдлаа: ${g[saved].name}. Үр дүн хараахан гараагүй.`);card.append(result);}
      card.append(btn('↺ Replay Center →',()=>go('replays'),'iq-button ghost'));grid.append(card);
    });root.append(grid);
    const data=scoreboard();const summary=panel('CHALLENGE SCORE','Нэг тоглолт дээр зөв таавал +10. Архивын тоглолт бол сургалтын practice оноо.');
    const row=node('div','iq-triple');[['Нийт сонголт',data.total],['Зөв таасан',data.correct],['Practice оноо',data.points]].forEach(([a,b])=>{const k=node('div','iq-kpi');k.append(node('span','',a),node('strong','',b));row.append(k);});summary.append(row,btn('Миний амжилт →',()=>go('leaderboard')));root.append(summary);
  }
  function scoreboard(){const picks=Object.entries(state.picks);let correct=0,settled=0;for(const [id,side] of picks){const g=games().find(x=>x.id===id);if(g&&finished(g)){settled++;if(winner(g)===side)correct++;}}return {total:picks.length,correct,settled,points:correct*10};}
  function renderLeaderboard(){
    const root=$('leaderboard');viewTitle(root,'04 / PERSONAL RECORDS','Миний амжилт','Чиний fantasy, prediction болон хадгалсан бүрэлдэхүүний товч тойм.');
    const s=scoreboard(),row=node('div','iq-triple');[['Таны practice оноо',s.points],['Зөв / шийдэгдсэн',`${s.correct} / ${s.settled}`],['Хадгалсан lineup',state.saved.length]].forEach(([a,b])=>{const k=node('div','iq-kpi');k.append(node('span','',a),node('strong','',b));row.append(k);});root.append(row);
    const sections=node('div','iq-columns');const f=panel('FANTASY TEAM','Энэ төхөөрөмж дээрх бүрэлдэхүүн.');
    if(state.fantasy.length){f.append(node('strong','iq-large-number',money(state.fantasy.reduce((n,id)=>n+fantasyScore(byId(id)),0))+' FP'));state.fantasy.forEach(id=>f.append(node('p','iq-player-name',byId(id)?.name||'Мэдээлэл олдсонгүй')));}else f.append(empty('Fantasy бүрэлдэхүүн үүсгээгүй.'));
    f.append(btn('Fantasy баг →',()=>go('fantasy')));sections.append(f);
    const p=panel('PREDICTION HISTORY','Одоогийн өгөгдөлд байгаа тоглолтуудын сонголт.');
    Object.entries(state.picks).forEach(([id,side])=>{const g=games().find(x=>x.id===id);if(!g)return;const r=node('div','iq-saved');r.append(node('strong','',`${g.away.name} vs ${g.home.name}`),node('span','',`Сонголт: ${g[side]?.name||side} · ${finished(g)?(winner(g)===side?'Зөв':'Буруу'):'Хүлээгдэж буй'}`));p.append(r);});if(!Object.keys(state.picks).length)p.append(empty('Одоогоор таамаглал хийж үзээгүй.'));p.append(btn('Өдрийн таамаг →',()=>go('challenge')));sections.append(p);root.append(sections);
    root.append(notice('Энэ scoreboard зөвхөн өөрийн браузерийн localStorage-д хадгалагдана. Бусад хэрэглэгчийн бодит онлайн leaderboard, мөнгөн шагнал, бооцоо байхгүй. Browser storage цэвэрлэхэд мэдээлэл арилна.'));
  }
  const renders={lab:renderLab,fantasy:renderFantasy,challenge:renderChallenge,leaderboard:renderLeaderboard};
  const refresh=()=>{const current=document.querySelector('.view.active')?.id;if(renders[current])renders[current]();};
  Object.keys(renders).forEach(id=>{const e=$(id);if(!e)return;new MutationObserver(()=>{if(e.classList.contains('active'))renders[id]();}).observe(e,{attributes:true,attributeFilter:['class']});});
  window.addEventListener('courtside-data',refresh);
  window.addEventListener('authchange',()=>{state=load();refresh();});
  window.addEventListener('hashchange',refresh);
  function importLineups(sides){if(!Array.isArray(sides)||sides.length!==2)return;state.labA=[...(sides[0]||[])].slice(0,5);state.labB=[...(sides[1]||[])].slice(0,5);save();renderLab();}
  window.IQPlayground={setDuel,importLineups,refresh,predict,fantasyScore};
  Object.values(renders).forEach(fn=>fn());
})();
