/* Focused match cockpit: recorded event statistics, never invented tracking data. */
(() => {
 'use strict';
 const el=(tag,cls='',text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 function stats(events,ids){const s={PTS:0,REB:0,AST:0,STL:0,BLK:0,TO:0,PF:0,FGM:0,FGA:0,PM3:0,PA3:0,FTM:0,FTA:0};for(const e of events)for(const v of e.statistics||[]){if(!ids.has(v.player?.id))continue;if(v.type==='fieldgoal'){s.FGA++;if(v.three_point_shot)s.PA3++;if(v.made){s.FGM++;s.PTS+=v.points??(v.three_point_shot?3:2);if(v.three_point_shot)s.PM3++;}}else if(v.type==='freethrow'){s.FTA++;if(v.made){s.FTM++;s.PTS+=v.points??1;}}else{const k={rebound:'REB',assist:'AST',steal:'STL',block:'BLK',turnover:'TO',personalfoul:'PF',offensivefoul:'PF'}[v.type];if(k)s[k]++;}}
 s.MISS=s.FGA-s.FGM;s['FG%']=s.FGA?(100*s.FGM/s.FGA).toFixed(1)+'%':'—';s['eFG%']=s.FGA?(100*(s.FGM+.5*s.PM3)/s.FGA).toFixed(1)+'%':'—';s['TS%']=(s.FGA+.44*s.FTA)?(100*s.PTS/(2*(s.FGA+.44*s.FTA))).toFixed(1)+'%':'—';s['AST/TO']=s.TO?(s.AST/s.TO).toFixed(2):'—';s.FG=s.FGM+'/'+s.FGA;s['3PT']=s.PM3+'/'+s.PA3;s.FT=s.FTM+'/'+s.FTA;return s;}
 const metricNames={PTS:'Оноо',FG:'Шидэлт',MISS:'Алдсан шидэлт',REB:'Самбар',AST:'Дамжуулалт','FG%':'Оновч','3PT':'3 оноо',FT:'Торгууль',STL:'Таслалт',BLK:'Хаалт',TO:'Алдалт',PF:'Алдаа','eFG%':'Шидэлтийн үр ашиг','TS%':'Нийт шидэлтийн үр ашиг','AST/TO':'Дамжуулалт / алдалт',TRACK:'Хурд · зай'};
 let preferences;try{preferences=JSON.parse(localStorage.getItem('iq-match-metrics')||'null');}catch{}const selectedMetrics=new Set(Array.isArray(preferences)?preferences:['PTS','FG','MISS','REB','TRACK']);
 const ui=new Map();
 function fitValue(line) {
   if (!line) return;
   const available = line.parentElement.clientWidth;
   if (!available) return;
   line.style.fontSize = '';
   const natural = line.getBoundingClientRect().width;
   if (natural > available) {
     const size = parseFloat(getComputedStyle(line).fontSize);
     line.style.fontSize = Math.floor(size * (available - 1) / natural) + 'px';
   }
 }
 function fitReadout(readout) {
   readout.style.removeProperty('--readout-scale');
   let scale = 1;
   for (const value of readout.querySelectorAll('.focus-metrics b')) {
     const available = value.parentElement.clientWidth;
     const width = value.getBoundingClientRect().width;
     if (available > 0 && width > available) {
       scale = Math.min(scale, (available - 1) / width);
     }
   }
   if (scale < 1) readout.style.setProperty('--readout-scale', String(scale));
 }
 function mount(c){if(ui.has(c))return;const stage=c.root.querySelector('.arena-stage');if(!stage)return;
 const picker=c.root.querySelector('.nba-picker'),pickerWrap=el('details','focus-picker');pickerWrap.append(el('summary','','Тоглолт / өдөр сонгох'));picker.before(pickerWrap);pickerWrap.append(picker);
 const toolbar=el('div','focus-toolbar');const scope=el('select'),player=el('select'),mode=el('select');scope.setAttribute('aria-label','Хэнийг дагах');player.setAttribute('aria-label','Дагах тоглогч');mode.setAttribute('aria-label','Статистикийн түвшин');
 for(const [v,t]of [['all','Тоглолт бүхэлдээ'],['player','Нэг тоглогч'],['home','Эзэн баг'],['away','Зочин баг']]){const o=el('option','',t);o.value=v;scope.append(o);}for(const [v,t]of [['basic','Ерөнхий'],['advanced','Нарийвчилсан']]){const o=el('option','',t);o.value=v;mode.append(o);}
 const label=(text,input)=>{const l=el('label','',text);l.append(input);return l;};toolbar.append(label('Дагах',scope),label('Тоглогч',player),label('Статистик',mode));
 const options=el('details','focus-options'),summary=el('summary','','Үзүүлэлт сонгох');options.append(summary);const choices=el('div','focus-choices');for(const [key,title]of Object.entries(metricNames)){const l=el('label'),check=el('input');check.type='checkbox';check.dataset.metric=key;check.checked=selectedMetrics.has(key);check.onchange=()=>{if(check.checked)selectedMetrics.add(key);else selectedMetrics.delete(key);try{localStorage.setItem('iq-match-metrics',JSON.stringify([...selectedMetrics]));}catch{}update(c);};l.append(check,document.createTextNode(title+' · '+key));choices.append(l);}options.append(choices);toolbar.append(options);
 const full=el('button','focus-expand','⛶ Бүтэн дэлгэц');full.type='button';full.onclick=async()=>{try{if(stage.classList.contains('focus-expanded')){stage.classList.remove('focus-expanded');document.body.classList.remove('focus-lock');full.textContent='⛶ Бүтэн дэлгэц';syncPanels();return;}if(document.fullscreenElement)await document.exitFullscreen();else await stage.requestFullscreen();}catch{stage.classList.toggle('focus-expanded');document.body.classList.toggle('focus-lock',stage.classList.contains('focus-expanded'));full.textContent=stage.classList.contains('focus-expanded')?'✕ Буцах':'⛶ Бүтэн дэлгэц';syncPanels();}};toolbar.append(full);
 const layout=el('div','focus-layout'),sidebar=el('aside','focus-sidebar');sidebar.setAttribute('aria-label','Тоглолтын мэдээлэл');layout.append(stage,sidebar);c.n('content').prepend(toolbar,layout);stage.classList.add('focus-stage');
 const score=el('div','focus-score'),readout=el('div','focus-readout'),leaders=el('div','focus-leaders'),note=el('div','focus-note');score.setAttribute('aria-live','off');stage.append(score,readout,leaders,note);
 const bottom=el('div','focus-bottom');bottom.append(c.root.querySelector('.nba-controls'),c.n('seek'));stage.append(bottom);
 const camera=el('div','focus-camera');let yaw=0,tilt=28;const applyCamera=()=>{stage.style.setProperty('--court-yaw',yaw+'deg');stage.style.setProperty('--court-tilt',tilt+'deg');};
 for(const [text,aria,fn]of [['↶','Камер зүүн эргүүлэх',()=>yaw-=8],['↷','Камер баруун эргүүлэх',()=>yaw+=8],['◩','Камерын налалт солих',()=>tilt=tilt===28?0:28],['↺','Камер сэргээх',()=>{yaw=0;tilt=28;}]]){const b=el('button','',text);b.type='button';b.setAttribute('aria-label',aria);b.onclick=()=>{fn();applyCamera();};camera.append(b);}stage.append(camera);
 const court = c.n('court');
 court.title = 'Талбай дээр чирж харах өнцгийг өөрчилнө';
 let drag = null;
 court.addEventListener('pointerdown', event => {
   if (!event.isPrimary || event.button !== 0 || event.target.closest('button, .nba-person')) return;
   court.setPointerCapture(event.pointerId);
   drag = {id: event.pointerId, x: event.clientX, y: event.clientY, yaw, tilt};
   court.classList.add('camera-dragging');
 });
 court.addEventListener('pointermove', event => {
   if (event.pointerId !== drag?.id) return;
   yaw = drag.yaw + (event.clientX - drag.x) * 0.22;
   tilt = Math.max(0, Math.min(65, drag.tilt - (event.clientY - drag.y) * 0.2));
   applyCamera();
 });
 function endCameraDrag(event) {
   if (event.pointerId !== drag?.id) return;
   drag = null;
   court.classList.remove('camera-dragging');
 }
 court.addEventListener('pointerup', endCameraDrag);
 court.addEventListener('pointercancel', endCameraDrag);
 court.addEventListener('lostpointercapture', endCameraDrag);
 const close=el('button','focus-exit','✕ Буцах');close.onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();stage.classList.remove('focus-expanded');document.body.classList.remove('focus-lock');full.textContent='⛶ Бүтэн дэлгэц';syncPanels();};stage.append(close);document.addEventListener('keydown',e=>{if(e.key==='Escape'&&stage.classList.contains('focus-expanded'))close.click();});
 const description=el('p','focus-caption','Цэнхэр хүрээ: дагаж буй · Шар: бүртгэгдсэн бөмбөгтэй үйлдэл. Байрлал, хөдөлгөөн нь тайлбарлах дүрслэл; статистик нь сонгосон мөч хүртэлх бүртгэл.');layout.after(description);
 const analysis=el('div','match-analysis'),trend=el('section','game-trend');const details=el('details','focus-records');details.open=true;details.append(el('summary','','Үйл явдлын бүртгэл'));const timeline=c.n('timeline');details.append(c.root.querySelector('.moment-tags'),timeline);analysis.append(details,trend);c.n('content').append(analysis);
 const existingBox=c.root.querySelector('.extra-boxscore');if(existingBox)analysis.after(existingBox);
 function syncPanels(){const expanded=document.fullscreenElement===stage||stage.classList.contains('focus-expanded');(expanded?stage:sidebar).append(score,note,readout,leaders);(expanded?stage:analysis).append(trend);trend.classList.toggle('trend-overlay',expanded);full.textContent=expanded?'✕ Буцах':'⛶ Бүтэн дэлгэц';}
 document.addEventListener('fullscreenchange',syncPanels);syncPanels();
 const sizeObserver = new ResizeObserver(entries => {
   for (const {target} of entries) {
     if (target === readout) fitReadout(readout);
     else fitValue(score.querySelector('.focus-match-score'));
   }
 });
 sizeObserver.observe(score);
 sizeObserver.observe(readout);
 ui.set(c,{scope,player,mode,stage,score,readout,leaders,note,options,trend,lastEvent:null});
 scope.onchange=()=>{c.focusScope=scope.value;c.selected=player.value||c.selected;c.highlight();c.renderPlayer();update(c);};player.onchange=()=>{scope.value=c.focusScope='player';c.selected=player.value;c.n('player').value=c.selected;c.highlight();c.renderPlayer();update(c);};mode.onchange=()=>{for(const k of ['eFG%','TS%','AST/TO','STL','BLK','TO']){if(mode.value==='advanced')selectedMetrics.add(k);else selectedMetrics.delete(k);}choices.querySelectorAll('input').forEach(n=>n.checked=selectedMetrics.has(n.dataset.metric));update(c);};
 c.root.addEventListener('click',e=>{if(e.target.closest('.nba-person')){scope.value=c.focusScope='player';update(c);}});
 c.focusScope='all';update(c);
 }
 function update(c){const u=ui.get(c);if(!u)return;const event=c.events?.[c.index];if(!event||!c.roster)return;
 const signature=[...c.roster.keys()].join(',');if(u.signature!==signature){u.signature=signature;u.player.replaceChildren();for(const p of c.roster.values()){const o=el('option','',p.full_name);o.value=p.id;u.player.append(o);}}
 if(c.selected)u.player.value=c.selected;u.player.closest('label').hidden=u.scope.value!=='player';c.focusScope=u.scope.value;
 for(const side of ['home','away'])u.scope.querySelector(`option[value="${side}"]`).textContent=c.data[side].alias||c.data[side].name;
 const ps=[...c.roster.values()],chosen=ps.filter(p=>u.scope.value==='all'||u.scope.value==='player'&&p.id===c.selected||p.side===u.scope.value),ids=new Set(chosen.map(p=>p.id));const until=c.events.slice(0,c.index+1),s=stats(until,ids);
 const title=u.scope.value==='player'?(c.roster.get(c.selected)?.full_name||'Тоглогч'):u.scope.value==='all'?'Тоглолтын нийт':c.data[u.scope.value].name;
 const scoreSlot = el('span', 'focus-score-slot');
 scoreSlot.append(el('span','focus-match-score',`${c.data.home.alias} ${event.home_points??0} : ${event.away_points??0} ${c.data.away.alias}`));
 u.score.replaceChildren(scoreSlot,el('small','',`${event.periodLabel} · ${event.clock||'—'}`));
 fitValue(scoreSlot.firstElementChild);
 u.readout.replaceChildren(el('h4','',title));const metrics=el('div','focus-metrics');const keys=[...selectedMetrics].filter(k=>k==='TRACK'||k in s);
 for(const k of keys){if(k==='TRACK')continue;const cell=el('div');cell.append(el('small','',k),el('b','',String(s[k])));cell.title=metricNames[k];metrics.append(cell);}u.readout.append(metrics);
 if(keys.includes('TRACK'))u.readout.append(el('p','tracking-missing','Хурд / гүйсэн зай / дээд хурд: —\nХэмжсэн tracking өгөгдөл ирээгүй.'));
 if(u.mode.value==='advanced')u.readout.append(el('p','focus-formula','eFG% = (FGM + 0.5 × 3PM) / FGA · TS% = PTS / [2 × (FGA + 0.44 × FTA)]. 0 оролдлого: —'));
 fitReadout(u.readout);
 u.leaders.replaceChildren();u.leaders.hidden=u.scope.value==='player';if(u.scope.value!=='player'){const rows=chosen.map(p=>({p,s:stats(until,new Set([p.id]))}));for(const [key,label]of [['FGM','Оновчтой шидэлт'],['MISS','Алдсан шидэлт']]){const max=Math.max(0,...rows.map(r=>r.s[key]));const best=rows.filter(r=>r.s[key]===max);u.leaders.append(el('p','',`${label}: ${max?best.slice(0,2).map(r=>r.p.full_name).join(', ')+(best.length>2?' …':''):'—'} · ${max}`));}}
 const possession=event.possession?.name||'тодорхойгүй';u.note.textContent=`${CourtStudio.classify(event).title} · Эзэмшил: ${possession}`;
 for(const [id,v]of c.points){v.el.classList.toggle('focus-picked',u.scope.value==='player'?id===c.selected:u.scope.value!=='all'&&v.p.side===u.scope.value);v.el.classList.toggle('focus-dim',u.scope.value==='player'?id!==c.selected:u.scope.value!=='all'&&v.p.side!==u.scope.value);}
 // Event actors are not always the ball owner. Only a recorded shooting/turnover actor is marked.
 const holder=(event.statistics||[]).find(v=>['fieldgoal','freethrow','turnover'].includes(v.type))?.player?.id;c.ballHolder=holder||null;
 for(const [id,v]of c.points)v.el.classList.toggle('has-ball',id===holder);
 if(u.lastEvent!==event.id){u.lastEvent=event.id;u.stage.classList.remove('signal-score','signal-foul','signal-gap');const kind=CourtStudio.classify(event).kind,actor=(event.statistics||[]).find(v=>v.player)?.player?.id;const tone=kind==='foul'?'signal-foul':kind==='made'&&ids.has(actor)?'signal-score':Math.abs((event.home_points||0)-(event.away_points||0))>=20?'signal-gap':'';if(tone){void u.stage.offsetWidth;u.stage.classList.add(tone);}}
 window.GameTrend?.render(u.trend,c);
 }
 window.MatchFocus={update,stats,clear(c,message){const u=ui.get(c);if(!u)return;u.trend.replaceChildren();u.score.textContent='— : —';u.readout.replaceChildren();u.leaders.replaceChildren();u.note.textContent=message;u.player.replaceChildren();u.signature=null;u.lastEvent=null;c.root.querySelector('.extra-boxscore')?.remove();}};for(const c of window.CourtsideCenters||[])mount(c);
})();
