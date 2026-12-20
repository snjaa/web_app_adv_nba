import { beginLoading, busyButton } from '../../js/components/LoadingIndicator.js';
import { accountStore } from '../../js/core/account.js';
import { validUsername } from '../../js/core/signup-rules.js';
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id),
    teams = [
      'ATL',
      'BOS',
      'BKN',
      'CHA',
      'CHI',
      'CLE',
      'DAL',
      'DEN',
      'DET',
      'GSW',
      'HOU',
      'IND',
      'LAC',
      'LAL',
      'MEM',
      'MIA',
      'MIL',
      'MIN',
      'NOP',
      'NYK',
      'OKC',
      'ORL',
      'PHI',
      'PHX',
      'POR',
      'SAC',
      'SAS',
      'TOR',
      'UTA',
      'WAS',
    ];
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
    `<div class="club-intro"><span class="club-eyebrow">COURTSIDE CLUB / MEMBERSHIP</span><h1>The game is for everyone.<br>Add your perspective.</h1><p>Explore for free. When you are ready, join the Pro waitlist.</p></div><div class="plans"><article class="plan plan-free"><span class="plan-label">THE EVERYDAY FAN</span><h2>Free.</h2><p>Your daily basketball hub.</p><div class="plan-price">Free <small>forever</small></div><ul><li>Game replay · 3 view modes</li><li>Player stats, team stats and standings</li><li>1v1, 5v5 comparisons and basic projections</li><li>Create an account and save your favorite team</li><li>Daily player pick and game schedule</li></ul><button class="primary" data-go="signup">Join for free</button><p class="plan-note">No card required. Core features are open.</p></article><article class="plan plan-pro"><span class="plan-flag">COMING SOON</span><span class="plan-label">FOR THE DEEP DIVE</span><h2>Pro.</h2><p>Go deeper into the game.</p><div class="plan-price">Coming soon</div><p class="plan-note">Planned features</p><ul><li>Saved comparisons and personal collections</li><li>Stat exports</li><li>Team and player updates</li><li>Advanced projection reports</li></ul><button class="cover-button" id="join-pro">Join the Pro waitlist</button><p class="plan-note">Pricing is pending. Joining is free and does not start a subscription.</p><p id="pro-status" class="plan-note" role="status"></p></article></div><div class="club-faq"><details><summary>What can I use now?</summary><p>Replay modes, stats, comparisons and basic projections are free. Pro features are coming soon. Joining the waitlist is free.</p></details><details><summary>Does replay use real player tracking?</summary><p>No. Scores, plays and shot locations come from the play-by-play feed. Cinematic and Tactical use estimated movement between recorded events.</p></details><details><summary>How do I leave the waitlist?</summary><p>Open My account, clear the Pro waitlist checkbox and save your changes.</p></details></div>`;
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
      const p = account.profile || {};
      await save({ favoriteTeam: p.favoriteTeam || '', proInterest: true });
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
        const r = await fetch('/api/account', {
          signal: AbortSignal.timeout(30000),
          credentials: 'same-origin',
          cache: 'no-store',
        });
        data = await r.json();
        if (!r.ok) throw Error(data.error || 'Account connection temporarily unavailable.');
      }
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
      if (data.user) {
        const b = document.querySelector('.join-link');
        b.textContent = 'My account';
        b.onclick = () => go('account');
        document.querySelector('.login-link').hidden = true;
      }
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
      $('account').textContent = e.message;
      throw e;
    } finally {
      finish?.();
      loading = null;
    }
  }
  async function save(profile) {
    const r = await fetch('/api/account', {
      signal: AbortSignal.timeout(30000),
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
    });
    const d = await r.json();
    if (!r.ok) throw Error(d.error || 'Unable to save.');
    account.profile = { favoriteTeam: profile.favoriteTeam, proInterest: profile.proInterest };
    if (typeof d.username === 'string') account.user.username = d.username;
  }
  function renderAccount() {
    const root = $('account');
    if (!account?.user) {
      root.innerHTML =
        '<div class="club-intro"><span class="club-eyebrow">YOUR COURTSIDE</span><h1>Welcome to your Courtside.</h1><p>Save your favorite team, profile and Pro preferences here.</p><button class="primary" data-go="login">Log in</button></div>';
      wire(root);
      return;
    }
    root.innerHTML = `
  <header class="club-intro"><h1>My account</h1></header>
  <div class="account-layout">
    <form class="account-form">
      <h2>Profile</h2>
      <div class="account-username">
        <label for="account-username">Username</label>
        <div class="username-control">
          <input id="account-username" name="username" autocomplete="username" maxlength="60" placeholder="Not provided" readonly>
          <button type="button" class="pillbtn edit-username" aria-label="Edit username" title="Edit username">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1 12-12a2.8 2.8 0 0 0-4-4L4 15z"/></svg>
          </button>
        </div>
      </div>
      <div class="account-detail"><span>Email</span><strong data-account="email"></strong></div>
      <div class="account-detail"><span>Mobile number</span><strong data-account="phone"></strong></div>
      <label>My team<select name="favoriteTeam"><option value="">Choose a team</option></select></label>
      <label class="check-label"><input type="checkbox" name="proInterest"> Join the Pro waitlist</label>
      <button class="primary" type="submit">Save changes</button>
      <p class="club-status" role="status" aria-live="polite"></p>
    </form>
    <aside class="account-aside">
      <section class="account-personal">
        <h2>My Courtside</h2>
        <p>Choose your colors and follow players and teams.</p>
        <button class="pillbtn" type="button" data-customize>Customize</button>
      </section><span class="plan-label">YOUR MEMBERSHIP</span><h2>Free member</h2>
      <button class="pillbtn" data-go="membership">View plans</button><a class="sign-out" target="_top">Sign out</a>
    </aside>
  </div>`;
    root.querySelector('[data-customize]').onclick = () => window.CourtPersonal?.open();
    const form = root.querySelector('form'),
      fields = form.elements,
      profile = account.profile || {};
    const status = form.querySelector('.club-status'),
      edit = form.querySelector('.edit-username');
    const username = fields.username;
    username.value = account.user.username || '';
    edit.onclick = () => {
      username.readOnly = false;
      username.required = true;
      edit.hidden = true;
      username.focus();
      username.select();
    };
    for (const value of root.querySelectorAll('[data-account]')) {
      value.textContent = account.user[value.dataset.account] || 'Not provided';
    }
    for (const team of teams) fields.favoriteTeam.add(new Option(team, team));
    fields.favoriteTeam.value = profile.favoriteTeam || '';
    fields.proInterest.checked =
      profile.proInterest || sessionStorage.getItem('court-pro-intent') === '1';
    root.querySelector('.sign-out').href = account.signOut;
    wire(root);
    form.onsubmit = async (event) => {
      event.preventDefault();
      const button = form.querySelector('[type=submit]');
      if (button.disabled) return;
      const changes = {
        favoriteTeam: fields.favoriteTeam.value,
        proInterest: fields.proInterest.checked,
      };
      if (!username.readOnly) {
        if (!validUsername(username.value)) {
          status.textContent = 'Use 1–60 letters or numbers for your username.';
          username.focus();
          return;
        }
        changes.username = username.value;
      }
      const finish = busyButton(button, 'Saving changes…');
      status.textContent = '';
      try {
        await save(changes);
        sessionStorage.removeItem('court-pro-intent');
        username.value = account.user.username || '';
        username.readOnly = true;
        username.required = false;
        edit.hidden = false;
        status.classList.remove('error');
        status.textContent = 'Changes saved.';
      } catch (error) {
        status.classList.add('error');
        status.textContent = error.message;
      } finally {
        finish();
      }
    };
  }
  const original = window.navigate;
  window.navigate = (id) => {
    original(id);
    if (id === 'account' || (['login', 'signup', 'membership'].includes(id) && !account))
      load().catch(() => {});
  };
  window.addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    if (
      [
        'account',
        'login',
        'signup',
        'membership',
        'dashboard',
        'players',
        'draft',
        'teams',
        'live',
        'replays',
        'standings',
        'duel',
        'compare',
        'predict',
      ].includes(id)
    )
      navigate(id);
  });
  accountStore.subscribe(() => load(accountStore.get()).catch(() => {}));
  renderAccount();
  load(accountStore.get()).catch(() => {});
  document.body.dataset.page = document.querySelector('.view.active')?.id || 'dashboard';
})();
