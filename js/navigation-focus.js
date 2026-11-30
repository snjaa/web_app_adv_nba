(() => {
 'use strict';
 const groups=[['Нүүр',[['dashboard','Нүүр']]],['Тоглолтууд',[['replays','3D тоглолт'],['live','Хуваарь / Оноо']]],['Тоглогчид',[['players','Тоглогчид'],['duel','1v1'],['predict','Тоглогчийн таамаг']]],['Багууд',[['teams','Багууд'],['standings','Хүснэгт'],['injuries','Гэмтэл']]],['Миний баг · 5v5',[['lab','3D бүрэлдэхүүн'],['compare','5v5 харьцуулалт']]],['NBA мэдлэг',[['media','Сорил ба эх сурвалж']]],['Fantasy',[['fantasy','Багаа бүрдүүлэх']]],['Таамаг',[['match','Хэн хожих вэ?'],['challenge','Миний сонголт'],['leaderboard','Үр дүн']]]];
 const nav=document.getElementById('nav');nav.replaceChildren();const buttons=[];
 for(const [name,items]of groups){const b=document.createElement('button');b.textContent=name;b.onclick=()=>navigate(items[0][0]);nav.append(b);buttons.push(b);}
 const pro=document.createElement('button');pro.textContent='◇ Pro';pro.className='quiet-pro';pro.onclick=()=>navigate('plans');nav.append(pro);
 const tabs=document.createElement('nav');tabs.className='focus-tabs';tabs.setAttribute('aria-label','Хэсгийн сонголт');document.getElementById('main-content').prepend(tabs);
 const theme=document.createElement('button');theme.id='theme-toggle';theme.type='button';theme.className='theme-toggle';document.querySelector('.topbar')?.append(theme);
 let currentTheme;
 try { currentTheme = localStorage.getItem('iq-theme'); } catch {}
 function setTheme(mode) {
   const light = mode === 'light';
   document.documentElement.dataset.theme = mode;
   theme.textContent = light ? '☾' : '☀';
   theme.setAttribute('aria-label', light ? 'Бараан горимд шилжих' : 'Цайвар горимд шилжих');
   try { localStorage.setItem('iq-theme', mode); } catch {}
 }
 setTheme(currentTheme === 'light' ? 'light' : 'dark');
 theme.onclick = () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
 const navigateOriginal=window.navigate;window.navigate=id=>navigateOriginal(['season82'].includes(id)?'dashboard':id);
 function refresh(){const id=location.hash.slice(1)||'dashboard';const group=groups.findIndex(g=>g[1].some(i=>i[0]===id));buttons.forEach((b,i)=>{b.classList.toggle('active',i===group);if(i===group)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});tabs.replaceChildren();for(const [target,title]of groups[group]?.[1]||[]){const b=document.createElement('button');b.textContent=title;b.classList.toggle('active',target===id);b.onclick=()=>navigate(target);tabs.append(b);}tabs.hidden=(groups[group]?.[1].length||0)<2;document.body.classList.toggle('match-mode',['live','replays'].includes(id));
 const home=document.getElementById('dashboard');home.querySelectorAll('[data-extra-go="season82"],[data-extra-go="media"]').forEach(b=>b.closest('article')?.remove());home.querySelectorAll('.hero-court').forEach(n=>n.hidden=true);home.querySelector('.hero')?.classList.add('focused-home');
 }
 window.addEventListener('iq-route',refresh);window.addEventListener('courtside-data',()=>requestAnimationFrame(refresh));new MutationObserver(()=>{const home=document.getElementById('dashboard');if(home.querySelector('[data-extra-go="season82"]'))refresh();}).observe(document.getElementById('dashboard'),{childList:true,subtree:true});refresh();
})();
