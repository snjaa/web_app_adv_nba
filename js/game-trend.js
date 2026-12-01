/* Transparent event-based estimate; no trained or calibrated forecast is claimed. */
(function(root){
'use strict';
function point(e){const period=Math.max(1,Number(e.periodSequence)||1), parts=String(e.clock||'12:00').split(':').map(Number),remaining=(parts[0]||0)*60+(parts[1]||0), elapsed=period<=4?(period-1)*720+720-remaining:2880+(period-5)*300+300-remaining;const lead=(e.home_points||0)-(e.away_points||0);const left=period<=4?Math.max(0,2880-elapsed):Math.max(0,remaining);const probability=50+50*Math.tanh(lead/(4+14*Math.sqrt(left/2880)));return {elapsed:Math.max(0,elapsed),lead,probability};}
root.GameTrend={point};if(typeof module!=='undefined')module.exports=root.GameTrend;
if(typeof document==='undefined')return;
const ns='http://www.w3.org/2000/svg';
function node(tag,attrs={}){const n=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));return n;}
root.GameTrend.render=function(container,c){const events=c.events.slice(0,c.index+1), pts=events.map(point),p=pts.at(-1);if(!p){container.replaceChildren();return;}
const mode=container.dataset.mode||'lead',home=c.data.home.alias||'HOME',away=c.data.away.alias||'AWAY';container.replaceChildren();const head=document.createElement('div');head.className='trend-head';const title=document.createElement('strong');title.textContent=mode==='lead'?'Тоглолтын эргэлт':'Хожих магадлал · тооцоо';const select=document.createElement('select');select.setAttribute('aria-label','Графикийн төрөл');for(const [v,t]of [['lead','Онооны зөрүү'],['probability','Хожих магадлал']]){const o=document.createElement('option');o.value=v;o.textContent=t;select.append(o);}select.value=mode;select.onchange=()=>{container.dataset.mode=select.value;root.GameTrend.render(container,c);};head.append(title,select);
const current=document.createElement('div');current.className='trend-value';current.textContent=mode==='lead'?(p.lead===0?'Оноо тэнцүү':`${p.lead>0?home:away} +${Math.abs(p.lead)} оноогоор тэргүүлж байна`):`${home} ${p.probability.toFixed(0)}% · ${away} ${(100-p.probability).toFixed(0)}%`;
const svg=node('svg',{viewBox:'0 0 520 210',role:'img','aria-label':current.textContent});const max=Math.max(10,...pts.map(p=>Math.abs(p.lead))),end=Math.max(2880,p.elapsed),x=v=>44+v/end*455,y=v=>mode==='lead'?96-v/max*78:174-v/100*156;
for(const v of mode==='lead'?[-max,0,max]:[0,50,100]){svg.append(node('line',{x1:44,x2:499,y1:y(v),y2:y(v),stroke:'currentColor',opacity:.15}));const t=node('text',{x:1,y:y(v)+4,fill:'currentColor','font-size':13});t.textContent=mode==='lead'?String(v):v+'%';svg.append(t);}
for(let q=0;q<=4;q++){const t=node('text',{x:x(q*720),y:200,fill:'currentColor','font-size':13});t.textContent=q===0?'Эхлэл':'Q'+q;svg.append(t);}
const values=pts.map(p=>[x(p.elapsed),y(mode==='lead'?p.lead:p.probability)]);svg.append(node('polyline',{points:values.map(v=>v.join(',')).join(' '),fill:'none',stroke:'var(--blue)','stroke-width':2.5,'stroke-linejoin':'round'}));const last=values.at(-1);svg.append(node('circle',{cx:last[0],cy:last[1],r:4,fill:'var(--blue)'}));
const note=document.createElement('small');note.textContent=mode==='lead'?`${home} ↑ · ${away} ↓ · Сонгосон мөч хүртэлх бодит оноо`:'Зөвхөн онооны зөрүү, үлдсэн хугацааны тайлбарлах загвар. Баталгаажуулсан таамаг биш.';
container.append(head,current,svg,note);
};
})(typeof window!=='undefined'?window:globalThis);
