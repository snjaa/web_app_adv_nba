import { icon } from '../../js/components/NavigationIcon.js';
import { Avatar } from '../../js/components/Avatar.js';
import { artwork } from '../account/art.js';
import { beginLoading, busyButton } from '../../js/components/LoadingIndicator.js';
import { accountStore } from '../../js/core/account.js';
import { h, createRoot } from '../../js/core/runtime.js';
import { request } from '../../js/services/api.js';
import { AccountPage } from '../account/AccountPage.js';
import { showDeletionNotice } from '../account/delete-account.js';
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  let settings;
  const trigger = $('iq-user'),
    menu = $('iq-user-panel');
  const iconRoot = createRoot(trigger),
    menuRoot = createRoot(menu);
  function profileAction(id) {
    if (!id) return go('account');
    if (document.body.dataset.page === 'account') return document.getElementById(id)?.click();
    go('account');
    const show = () => document.getElementById(id)?.click();
    if (loading) loading.then(show, () => {});
    else show();
  }
  function navbar() {
    const signed = !!account?.user;
    document.querySelector('.join-link').hidden = signed;
    document.querySelector('.login-link').hidden = signed;
    trigger.hidden = !signed;
    if (!signed) {
      iconRoot.render(null);
      menuRoot.render(null);
      menu.hidden = true;
      return;
    }
    const u = { ...account.user, ...account.identity },
      name = u.username || 'My account';
    const picture = () => h(Avatar, { u, frame: u.frame !== false });
    const entry = (icon, label, func, cls = '') =>
      h('button', { type: 'button', onClick: func, className: cls }, artwork(icon), label);
    iconRoot.render(
      h(
        'span',
        { className: 'profile-trigger' },
        picture(),
        h('strong', null, name),
        icon('down')
      )
    );
    menuRoot.render(
      h(
        'div',
        null,
        h(
          'div',
          { className: 'profile-summary' },
          picture(),
          h('strong', null, u.username ? '@' + name : name)
        ),
        entry('user', 'My Account', () => profileAction()),
        entry('camera', 'Change photo', () => profileAction('choose-photo')),
        entry('exit', 'Sign out', null, 'sign-out')
      )
    );
  }
  function publish() {
    const current = accountStore.get();
    if (account?.user && current.user?.email === account.user.email) {
      Object.assign(current, {
        identity: account.identity,
        user: account.user,
        profile: account.profile,
      });
      navbar();
    }
  }
  function photo(owner, patch) {
    if (owner !== account) return;
    Object.assign(owner.identity, patch);
    publish();
  }
  let account = null,
    loading = null;
  function go(id) {
    navigate(id);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function wire(root) {
    root.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => go(b.dataset.go)));
  }
  for (const id of ['login', 'signup']) {
    $(id).innerHTML =
      '<div class="auth-mount"></div><a class="auth-continue" hidden></a><span class="club-status" hidden></span>';
  }
  $('membership').innerHTML =
    `<div class="club-intro"><span class="club-eyebrow">COURTSIDE CLUB / MEMBERSHIP</span><h1>The game is for everyone.<br>Add your perspective.</h1><p>Explore for free. When you are ready, join the Pro waitlist.</p></div><div class="plans"><article class="plan plan-free"><span class="plan-label">THE EVERYDAY FAN</span><h2>Free.</h2><p>Your daily basketball hub.</p><div class="plan-price">Free <small>forever</small></div><ul><li>Game replay · 3 view modes</li><li>Player stats, team stats and standings</li><li>1v1, 5v5 comparisons and basic projections</li><li>Create an account and save your favorite team</li><li>Daily player pick and game schedule</li></ul><button class="primary" data-go="signup">Join for free</button><p class="plan-note">No card required. Core features are open.</p></article><article class="plan plan-pro"><span class="plan-flag">COMING SOON</span><span class="plan-label">FOR THE DEEP DIVE</span><h2>Pro.</h2><p>Go deeper into the game.</p><div class="plan-price">Coming soon</div><p class="plan-note">Planned features</p><ul><li>Saved comparisons and personal collections</li><li>Stat exports</li><li>Team and player updates</li><li>Advanced projection reports</li></ul><button class="cover-button" id="join-pro">Join the Pro waitlist</button><p class="plan-note">Pricing is pending. Joining is free and does not start a subscription.</p><p id="pro-status" class="plan-note" role="status"></p></article></div><div class="club-faq"><details><summary>What can I use now?</summary><p>Replay modes, stats, comparisons and basic projections are free. Pro features are coming soon. Joining the waitlist is free.</p></details><details><summary>Does replay use real player tracking?</summary><p>No. Scores, plays and shot locations come from the play-by-play feed. Cinematic and Tactical use estimated movement between recorded events.</p></details><details><summary>How do I leave the waitlist?</summary><p>Open My account and turn off the Pro waitlist switch.</p></details></div>`;
  wire($('membership'));
  $('join-pro').onclick = async () => {
    const status = $('pro-status');
    const button = $('join-pro');
    if (button.disabled) return;
    const finish = busyButton(button, 'Joining waitlist…');
    try {
      await load();
      if (!account?.user) {
        sessionStorage.setItem('court-pro-intent', '1');
        go('signup');
        return;
      }
      await save({ proInterest: true });
      status.textContent = 'You joined the waitlist for free.';
      renderAccount();
    } catch (e) {
      status.textContent = e.message;
    } finally {
      finish();
    }
  };
  async function load(initial) {
    if (loading) return loading;
    const finish =
      !initial && $('account').classList.contains('active')
        ? beginLoading($('account'), 'Loading account…', { size: 'small', variant: 'inline' })
        : null;
    loading = (async () => {
      let data = initial;
      if (!data) {
        await writing.catch(() => {});
        const r = await fetch('/api/account', {
          signal: AbortSignal.timeout(30000),
          credentials: 'same-origin',
          cache: 'no-store',
        });
        data = await r.json();
        if (!r.ok) throw Error(data.error || 'Account connection temporarily unavailable.');
      }
      if (data.user) data.identity ??= { avatar: null, frame: true };
      account = data;
      for (const id of ['login', 'signup']) {
        const root = $(id),
          a = root.querySelector('.auth-continue');
        a.href = data.user ? '#account' : data.signIn;
        a.hidden = true;
        if (data.user) {
          a.removeAttribute('target');
          a.textContent = 'My account';
          a.onclick = (e) => {
            e.preventDefault();
            go('account');
          };
        }
        root.querySelector('.club-status').textContent = '';
      }
      navbar();
      renderAccount();
      return data;
    })();
    try {
      return await loading;
    } catch (e) {
      for (const id of ['login', 'signup']) {
        const n = $(id).querySelector('.club-status');
        n.textContent = e.message + ' Reload and try again.';
        n.classList.add('error');
      }
      settings?.unmount();
      settings = null;
      $('account').textContent = e.message;
      throw e;
    } finally {
      finish?.();
      loading = null;
    }
  }
  // Both controls use one complete profile on the server. Serialize writes
  // and merge only saved values, never the other control's unsaved draft.
  let writing = Promise.resolve();
  function save(changes) {
    const owner = account;
    writing = writing
      .catch(() => {})
      .then(async () => {
        if (!owner?.user || owner !== account) throw Error('Please reopen My account.');
        const profile = { ...owner.profile, ...changes };
        const result = await request('/api/account', profile);
        if (result?.ok !== true) throw Error('Unable to save.');
        if (owner !== account) return;
        owner.profile = { favoriteTeam: profile.favoriteTeam, proInterest: profile.proInterest };
        if (typeof result.username === 'string') owner.user.username = result.username;
        if (result.displayName) owner.identity.displayName = result.displayName;
        publish();
        if (changes.proInterest !== undefined) {
          try {
            sessionStorage.removeItem('court-pro-intent');
          } catch {
            /* Storage may be disabled. */
          }
        }
      });
    return writing;
  }
  function renderAccount() {
    const root = $('account');
    settings?.unmount();
    settings = null;
    if (!account?.user) {
      root.innerHTML =
        '<div class="club-intro"><span class="club-eyebrow">YOUR COURTSIDE</span><h1>Welcome to your Courtside.</h1><p>Save your favorite team, profile and Pro preferences here.</p><button class="primary" data-go="login">Log in</button></div>';
      wire(root);
      return;
    }
    root.replaceChildren();
    settings = createRoot(root);
    settings.render(h(AccountPage, { account, save, go, photo }));
  }
  const original = window.navigate;
  window.navigate = (id) => {
    original(id);
    if (id === 'account' || (['login', 'signup', 'membership'].includes(id) && !account))
      load().catch(() => {});
  };
  accountStore.subscribe(() => load(accountStore.get()).catch(() => {}));
  showDeletionNotice();
  load(accountStore.get()).catch(() => {});
  document.body.dataset.page = document.querySelector('.view.active')?.id || 'dashboard';
})();
