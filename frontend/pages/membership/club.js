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
    const signup = id === 'signup';
    $(id).innerHTML =
      `<div class="auth-layout"><div class="auth-poster"><span class="club-eyebrow">COURTSIDE CLUB</span><h2>YOUR TEAM.<br>YOUR TAKE.<br>YOUR GAME.</h2><p>There is a seat here for every basketball fan.</p></div><div class="auth-content"><div class="auth-tabs"><button data-go="login" class="${signup ? '' : 'active'}">Log in</button><button data-go="signup" class="${signup ? 'active' : ''}">Sign up</button></div><h1>${signup ? 'Тавтай морил, фэн минь.' : 'Эргээд тавтай морил.'}</h1><p>${signup ? 'Үнэгүй аккаунтаа үүсгээд дуртай багаа хадгалаарай.' : 'Өөрийн аккаунт, дуртай баг болон гишүүнчлэлээ удирдаарай.'}</p><a class="auth-continue" target="_top" hidden>ChatGPT-ээр үргэлжлүүлэх</a><p class="club-status" role="status">Log in холболтыг бэлтгэж байна…</p><p class="auth-small">Нэвтрэлт ChatGPT-ээр баталгаажна. Бид таны нууц үгийг авахгүй. Бүртгүүлснээр төлбөр үүсэхгүй.</p><div class="auth-free"><button data-go="dashboard">Бүртгэлгүйгээр үргэлжлүүлэх</button></div></div></div>`;
    wire($(id));
  }
  $('membership').innerHTML =
    `<div class="club-intro"><span class="club-eyebrow">COURTSIDE CLUB / MEMBERSHIP</span><h1>Тоглолт хүн бүрийнх.<br>Өөрийн өнцгөө нэм.</h1><p>Эхлээд үнэгүй судал. Дараагийн түвшинд бэлэн бол Pro-ийн хүлээлгийн жагсаалтад нэгд.</p></div><div class="plans"><article class="plan plan-free"><span class="plan-label">THE EVERYDAY FAN</span><h2>Free.</h2><p>Өдөр тутмын сагсны булан.</p><div class="plan-price">0₮ <small>/ үргэлж үнэгүй</small></div><ul><li>Тоглолтын replay · 3 өөр горим</li><li>Тоглогч, багийн статистик ба лигийн хүснэгт</li><li>1v1, 5v5 харьцуулалт ба үндсэн таамаг</li><li>Аккаунт үүсгээд дуртай багаа хадгалах</li><li>Өнөөдрийн тоглогч, тоглолтын хуваарь</li></ul><button class="primary" data-go="signup">Үнэгүй нэгдэх</button><p class="plan-note">Картын мэдээлэл шаардлагагүй. Үндсэн хэсгүүд нээлттэй.</p></article><article class="plan plan-pro"><span class="plan-flag">COMING SOON</span><span class="plan-label">FOR THE DEEP DIVE</span><h2>Pro.</h2><p>Илүү гүн судлах дараагийн алхам.</p><div class="plan-price">Тун удахгүй</div><p class="plan-note">Төлөвлөсөн үйлчилгээ · одоогоор идэвхгүй</p><ul><li>Хадгалсан харьцуулалт ба хувийн цуглуулга</li><li>Статистик экспортлох боломж</li><li>Баг, тоглогчийн өөрчлөлтийн мэдэгдэл</li><li>Өргөтгөсөн таамгийн тайлан</li></ul><button class="cover-button" id="join-pro">Pro хүлээлгийн жагсаалтад нэгдэх</button><p class="plan-note">Үнэ хараахан тогтоогдоогүй. Төлбөр авахгүй, автоматаар сунгахгүй.</p><p id="pro-status" class="plan-note" role="status"></p></article></div><div class="club-faq"><details><summary>Одоо юу ашиглаж болох вэ?</summary><p>Replay-ийн бүх горим, статистик, харьцуулалт болон үндсэн таамаг үнэгүй. Pro боломжууд нээгдээгүй; жагсаалтад бүртгүүлэх нь захиалга, төлбөр биш.</p></details><details><summary>Replay нь бодит хөдөлгөөний бичлэг мөн үү?</summary><p>Үгүй. Оноо, үйл явдал, шидэлтийн цэгүүд API-ийн бүртгэлээс ирнэ. Cinematic болон Tactical дахь завсрын хөдөлгөөн нь тайлбарлах зориулалттай тооцоолол.</p></details><details><summary>Хүлээлгийн жагсаалтаас яаж гарах вэ?</summary><p>My account хэсэгт Pro сонирхлын сонголтыг цуцлаад хадгална.</p></details></div>`;
  wire($('membership'));
  $('join-pro').onclick = async () => {
    const status = $('pro-status');
    try {
      await load();
      if (!account?.user) {
        sessionStorage.setItem('court-pro-intent', '1');
        go('signup');
        return;
      }
      const p = account.profile || {};
      await save({
        displayName: p.displayName || account.user.displayName.slice(0, 60),
        favoriteTeam: p.favoriteTeam || '',
        proInterest: true,
      });
      status.textContent = 'Хүлээлгийн жагсаалтад бүртгэгдлээ. Төлбөр үүсээгүй.';
      renderAccount();
    } catch (e) {
      status.textContent = e.message;
    }
  };
  async function load() {
    if (loading) return loading;
    loading = (async () => {
      const r = await fetch('/api/account', { credentials: 'same-origin', cache: 'no-store' });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || 'Аккаунтын холболт түр боломжгүй.');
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
        n.textContent = e.message + ' Дахин ачаалаад оролдоно уу.';
        n.classList.add('error');
      }
      $('account').textContent = e.message;
      throw e;
    } finally {
      loading = null;
    }
  }
  async function save(profile) {
    const r = await fetch('/api/account', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
    });
    const d = await r.json();
    if (!r.ok) throw Error(d.error || 'Unable to save.');
    account.profile = profile;
  }
  function renderAccount() {
    const root = $('account');
    if (!account?.user) {
      root.innerHTML =
        '<div class="club-intro"><span class="club-eyebrow">YOUR COURTSIDE</span><h1>Welcome to your Courtside.</h1><p>Дуртай баг, профайл болон Pro сонирхлоо энд хадгална.</p><button class="primary" data-go="login">Log in</button></div>';
      wire(root);
      return;
    }
    root.innerHTML =
      '<div class="club-intro"><span class="club-eyebrow">YOUR COURTSIDE</span><h1>My account.</h1><p class="account-email"></p></div><div class="account-layout"><form class="account-form"><label>Харагдах нэр<input name="displayName" required maxlength="60" autocomplete="nickname"></label><label>Миний баг<select name="favoriteTeam"><option value="">Багаа сонгох</option></select></label><label class="check-label"><input type="checkbox" name="proInterest"> Pro хүлээлгийн жагсаалтад нэгдэх (үнэгүй)</label><p class="secinfo">Нэр, дуртай баг, Pro сонирхол нь таны аккаунттай хадгалагдана. Энэ сонголт төлбөр үүсгэхгүй.</p><button class="primary" type="submit">Өөрчлөлт хадгалах</button><p class="club-status" role="status" aria-live="polite"></p></form><aside class="account-aside"><span class="plan-label">YOUR MEMBERSHIP</span><h2>FREE MEMBER.</h2><p>Таны үндсэн үйлчилгээ үнэгүй. Идэвхтэй төлбөртэй захиалга байхгүй.</p><button class="pillbtn" data-go="membership">Багцуудыг харах</button><a class="sign-out" target="_top">Гарах</a></aside></div>';
    root.querySelector('.account-email').textContent = account.user.email;
    const form = root.querySelector('form'),
      p = account.profile || {};
    form.elements.displayName.value = p.displayName || account.user.displayName.slice(0, 60);
    for (const t of teams) {
      const o = document.createElement('option');
      o.value = t;
      o.textContent = t;
      form.elements.favoriteTeam.append(o);
    }
    form.elements.favoriteTeam.value = p.favoriteTeam || '';
    form.elements.proInterest.checked =
      p.proInterest || sessionStorage.getItem('court-pro-intent') === '1';
    root.querySelector('.sign-out').href = account.signOut;
    wire(root);
    form.onsubmit = async (e) => {
      e.preventDefault();
      const button = form.querySelector('button'),
        status = form.querySelector('.club-status');
      button.disabled = true;
      status.textContent = 'Saving…';
      try {
        await save({
          displayName: form.elements.displayName.value.trim(),
          favoriteTeam: form.elements.favoriteTeam.value,
          proInterest: form.elements.proInterest.checked,
        });
        sessionStorage.removeItem('court-pro-intent');
        status.classList.remove('error');
        status.textContent = 'Saved. Your account has been updated.';
      } catch (e) {
        status.classList.add('error');
        status.textContent = e.message;
      } finally {
        button.disabled = false;
      }
    };
  }
  const original = window.navigate;
  window.navigate = (id) => {
    original(id);
    if (['account', 'login', 'signup', 'membership'].includes(id) && !account)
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
  renderAccount();
  load().catch(() => {});
  document.body.dataset.page = document.querySelector('.view.active')?.id || 'dashboard';
})();
