import {h,createRoot,element} from './core/runtime.js';
import {PlayerCard} from './components/PlayerCard.js';
import {Hero} from './components/Hero.js';
import {Header} from './components/Header.js';
import {AuthPage} from '../pages/auth/AuthPage.js';
import * as UI from './components/ui.js';
import {auth,request} from './services/api.js';
import {accountStore} from './core/account.js';
import {takePending} from './core/preference-writer.js';
import {initialPreferences,applyTheme,preferences} from './core/theme.js';
import {connectRouter} from './core/router.js';

// Static components shared with the event-driven NBA visualization engines.
window.CourtUI={...UI,PlayerCard,Hero,element,h};
createRoot(document.querySelector('.masthead')).render(h(Header));

// Initialize account state before route guards and page engines.
try {
  const account = await request('/api/account').catch(() => ({user:null}));
  const pending=takePending(account.user);
  accountStore.set({...account,pending});
  applyTheme(pending?preferences(pending):initialPreferences(account));
  document.documentElement.removeAttribute('data-starting');
  for (const file of ['shell/nba-identity.js','shell/studio.js','pages/live-replay/replay-motion.js','pages/live-replay/replay-modes.js','pages/live-replay/nba-center.js','pages/data-explorer/nba-platform.js','pages/membership/club.js','pages/home/personal.js']) await import(`../${file}`);
  connectRouter();
  window.navigate(location.hash.slice(1) || 'dashboard');
  for(const mode of ['login','signup']) {
    const content=document.querySelector(`#${mode} .auth-content`);
    // The account service still updates these hidden compatibility elements.
    content.replaceChildren();
    const mount=document.createElement('div');content.append(mount);
    for(const cls of ['auth-continue','club-status']){const n=document.createElement(cls==='auth-continue'?'a':'span');n.className=cls;n.hidden=true;content.append(n);}
    createRoot(mount).render(h(AuthPage,{mode}));
  }
  document.addEventListener('click',async event=>{
    if(!event.target.closest('.sign-out'))return;
    event.preventDefault();await auth.signOut();location.href='/#dashboard';location.reload();
  });
} catch(error) {
  document.documentElement.removeAttribute('data-starting');
  const p=document.createElement('p');p.setAttribute('role','alert');p.textContent=error.message+' — Check the server and reload.';document.body.prepend(p);console.error(error);
}
