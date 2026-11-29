/* Session state comes from the server. Passwords/tokens never go into localStorage. */
(() => {
  'use strict';
  let user = null, loading = true, available = true, nextPage = location.hash === '#account' ? 'account' : null, mode = 'login', authRevision = 0;
  const publicPages = new Set(["dashboard", "match", "live", "replays", "lab", "fantasy", "challenge", "season82", "players", "teams", "standings", "duel", "compare", "predict", "injuries", "leaderboard", "media", "plans"]);
  const dialog = document.getElementById('auth-dialog');
  const form = document.getElementById('auth-form');
  const notice = document.getElementById('auth-message');
  const account = document.getElementById('account');
  const text = (id, value) => { document.getElementById(id).textContent = value; };
  async function api(path, data) {
    let response;
    try { response = await fetch(path, { method: data === undefined ? 'GET' : 'POST', credentials: 'same-origin',
      headers: data === undefined ? {} : { 'Content-Type': 'application/json', 'X-CSRF-Protection': '1' },
      body: data === undefined ? undefined : JSON.stringify(data), cache: 'no-store' }); }
    catch { throw new Error('Сервертэй холбогдож чадсангүй. node server.js ажиллаж байгаа эсэхийг шалгана уу.'); }
    let body;
    try { body = await response.json(); }
    catch { throw new Error('Нэвтрэлтийг ажиллуулахын тулд node server.js ажиллуулаад localhost:3000 хаягаар орно уу.'); }
    if (!response.ok) throw Object.assign(new Error(body.error || 'Хүсэлт амжилтгүй боллоо.'), { status: response.status });
    return body;
  }
  function open(target = null, tab = 'login') {
    if (target) nextPage = target;
    setMode(tab); notice.textContent = available ? '' : 'Нэвтрэлт сервер шаарддаг. node server.js ажиллуулаад localhost:3000 хаягаар орно уу.';
    if (!dialog.open) dialog.showModal();
  }
  function setMode(tab) {
    mode = tab; form.reset(); notice.textContent = '';
    form.elements.name.disabled = tab !== 'register';
    form.elements.confirmPassword.disabled = tab !== 'register';
    form.querySelectorAll('[data-register]').forEach(n => n.hidden = tab !== 'register');
    form.elements.password.autocomplete = tab === 'register' ? 'new-password' : 'current-password';
    form.elements.password.minLength = tab === 'register' ? 10 : 1;
    text('auth-title', tab === 'register' ? 'Өөрийн аккаунтыг нээ.' : 'Тавтай морил.');
    text('auth-submit', tab === 'register' ? 'Аккаунт үүсгэх' : 'Нэвтрэх');
    dialog.querySelectorAll('[data-auth-tab]').forEach(b => { b.classList.toggle('active', b.dataset.authTab === tab); b.setAttribute('aria-pressed', String(b.dataset.authTab === tab)); });
  }
  function render() {
    document.body.classList.toggle('is-member', !!user);
    document.querySelectorAll('[data-nav]').forEach(b => {
      const locked = !publicPages.has(b.dataset.nav) && !user;
      b.classList.toggle('requires-login', locked);
      if (locked) b.setAttribute('title', 'Нэвтэрч ашиглах'); else b.removeAttribute('title');
    });
    document.getElementById('account-entry').hidden = !user;
    document.getElementById('guest-entry').hidden = !!user;
    text('session-label', loading ? 'Шалгаж байна…' : user ? user.name : 'Зочин');
    text('member-greeting', user ? user.name : 'Миний аккаунт');
    text('member-email', user?.email || '');
    if (user) {
      account.querySelector('[name=name]').value = user.name;
      account.querySelector('[name=favoriteTeam]').value = user.favoriteTeam;
      account.querySelector('[name=email]').value = user.email;
      text('member-created', 'Бүртгүүлсэн: ' + new Date(user.createdAt).toLocaleDateString('mn-MN', { timeZone: 'Asia/Ulaanbaatar' }));
    }
    account.querySelectorAll('input[type=password]').forEach(n => n.value = '');
    window.dispatchEvent(new CustomEvent('authchange', { detail: { user } }));
  }
  function guard(id) {
    if (publicPages.has(id) || user) return true;
    nextPage = id;
    if (!loading) open(id);
    return false;
  }
  function signedOut(message = '') {
    authRevision++; user = null; nextPage = null;
    document.querySelectorAll('.api-detail-dialog[open]').forEach(d => d.close());
    account.querySelectorAll('form').forEach(f => f.reset());
    render(); window.navigate?.('dashboard');
    if (message) { open(); notice.textContent = message; }
  }
  async function sync() {
    const revision = authRevision;
    try {
      const result = await api('/api/auth/me');
      if (revision !== authRevision) return;
      const previous = user, changed = JSON.stringify(user) !== JSON.stringify(result.user);
      user = result.user; available = true;
      if (previous && !user) signedOut(); else if (changed || loading) render();
    } catch {
      if (revision !== authRevision) return;
      available = false;
      if (user) signedOut();
    } finally { if (loading) { loading = false; render(); } }
  }
  const ready = sync().then(() => {
    if (nextPage && user) { const target = nextPage; nextPage = null; window.navigate?.(target); }
    else if (nextPage) open(nextPage);
  });
  window.Auth = { get user() { return user; }, get loading() { return loading; }, guard, open, ready };
  document.querySelectorAll('[data-auth-tab]').forEach(b => b.onclick = () => setMode(b.dataset.authTab));
  document.getElementById('auth-close').onclick = () => { nextPage = null; dialog.close(); };
  dialog.addEventListener('cancel', () => { nextPage = null; });
  document.getElementById('guest-entry').onclick = () => open();
  document.getElementById('account-entry').onclick = () => window.navigate('account');
  form.addEventListener('submit', async e => {
    e.preventDefault(); const button = document.getElementById('auth-submit'); button.disabled = true; notice.textContent = 'Түр хүлээнэ үү…';
    const data = Object.fromEntries(new FormData(form));
    try {
      if (mode === 'register' && data.password !== data.confirmPassword) throw new Error('Нууц үгийн давталт таарахгүй байна.');
      const result = await api('/api/auth/' + mode, data); authRevision++; user = result.user; available = true; render();
      form.reset(); dialog.close(); const target = nextPage || 'account'; nextPage = null; window.navigate(target);
    } catch (e) { notice.textContent = e.message; }
    finally { button.disabled = false; }
  });
  account.querySelectorAll('form[data-action]').forEach(f => f.addEventListener('submit', async e => {
    e.preventDefault(); const button = f.querySelector('button[type=submit]'), message = f.querySelector('[role=status]');
    button.disabled = true; message.textContent = 'Хадгалж байна…';
    try {
      const data = Object.fromEntries(new FormData(f));
      if (f.dataset.action === 'password' && data.newPassword !== data.confirmPassword) throw new Error('Шинэ нууц үгийн давталт таарахгүй байна.');
      const result = await api('/api/account/' + f.dataset.action, data);
      if (f.dataset.action === 'delete') { signedOut(); open(null, 'register'); notice.textContent = 'Таны аккаунт устгагдлаа.'; }
      else { authRevision++; user = result.user; render(); message.textContent = 'Амжилттай хадгаллаа.'; }
    } catch (e) {
      message.textContent = e.message;
      if (e.status === 401) { const result = await api('/api/auth/me').catch(() => null); if (!result?.user) signedOut('Дахин нэвтэрнэ үү.'); }
    } finally { button.disabled = false; }
  }));
  document.getElementById('logout-button').onclick = async e => {
    e.currentTarget.disabled = true;
    try { await api('/api/auth/logout', {}); signedOut(); }
    catch (err) { text('account-message', err.message); }
    finally { document.getElementById('logout-button').disabled = false; }
  };
  window.addEventListener('hashchange', () => {
    const id = location.hash.slice(1) || 'dashboard';
    if (!guard(id)) window.navigate?.('dashboard'); else window.navigate?.(id);
  });
  // Catch expiry and sign-out from another tab without persisting auth state in browser storage.
  setInterval(sync, 60000);
  window.addEventListener('focus', sync);
})();
