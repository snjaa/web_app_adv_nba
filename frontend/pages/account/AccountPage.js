import { h, useEffect, useMemo, useRef, useState } from '../../js/core/runtime.js';
import { preferences, selectedTeam, teams } from '../../js/core/theme.js';
import { Banner, Photos, Appearance, usePhoto, glyph as icon } from './Photo.js';
import { request } from '../../js/services/api.js';
import { validUsername, usernameKey } from '../../js/core/signup-rules.js';
import { HoldToDelete } from '../../js/components/HoldToDelete.js';
import { deleteAccount } from './delete-account.js';
import { Following } from './Following.js';
import { manage } from '../home/following-ui.js';
import { artwork } from './art.js';

function Feedback({ message, error }) {
  return h(
    'span',
    { className: 'fan-feedback' + (error ? ' fan-error' : ''), role: 'status' },
    message
  );
}
function TeamSelect({ value, onChange, disabled }) {
  const logo = (team) =>
    h('img', {
      key: team.alias,
      src: team.logo,
      alt: '',
      loading: 'lazy',
      onError: (e) => {
        e.currentTarget.hidden = true;
      },
    });
  const options = useMemo(
    () =>
      [...teams.values()].map((team) =>
        h(
          'option',
          { value: team.alias, key: team.alias, style: { '--club': team.primary } },
          CSS.supports('appearance', 'base-select') && logo(team),
          team.name
        )
      ),
    []
  );
  const current = teams.get(value);
  return h(
    'label',
    { className: 'fan-line' },
    icon('team'),
    h(
      'span',
      null,
      'Favorite team',
      h(
        'span',
        { className: 'fan-select' },
        h(
          'select',
          { name: 'favoriteTeam', value, onChange, disabled },
          h('option', { value: '' }, 'Choose a team'),
          options
        ),
        current && logo(current)
      )
    )
  );
}

function EditProfile({ account, save, busy, setBusy, close }) {
  const dialog = useRef();
  const old = account.user.username || '',
    initial = account.identity.displayName || '';
  const [name, rename] = useState(old),
    [display, show] = useState(initial);
  const [check, checkName] = useState(null),
    [error, report] = useState('');
  const changed = usernameKey(name) !== old;
  const valid = validUsername(name),
    available = check?.name === name && check.available;
  const full = display.trim() || name;
  const readable = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'-]{0,59}$/u.test(full);
  const ready = valid && readable && (changed ? available : full !== initial) && !busy;
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    el.querySelector('input').select();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (!valid || !changed) return;
    const controller = new AbortController();
    const id = setTimeout(async () => {
      try {
        const result = await request(
          '/api/account?username=' + encodeURIComponent(name),
          undefined,
          { signal: controller.signal }
        );
        if (!controller.signal.aborted) checkName({ name, available: result.available });
      } catch {
        if (!controller.signal.aborted)
          checkName({ name, error: 'Unable to check availability. Try again.' });
      }
    }, 350);
    return () => {
      clearTimeout(id);
      controller.abort();
    };
  }, [name, changed, valid]);
  const status = !valid
    ? 'Use 1–60 letters or numbers.'
    : !changed
      ? 'Current username'
      : check?.name !== name
        ? 'Checking availability…'
        : check.error || (available ? 'Username available' : 'Username already taken');
  const invalid = !valid || (changed && check?.name === name && !available);
  async function submit(e) {
    e.preventDefault();
    if (!ready) return;
    setBusy('profile');
    try {
      await save({ username: name, displayName: full });
      close(changed ? 'Username successfully updated.' : 'Profile updated.');
    } catch (e) {
      report(e.message);
    } finally {
      setBusy('');
    }
  }
  return h(
    'dialog',
    {
      ref: dialog,
      className: 'profile-modal edit-user',
      'aria-label': 'Edit profile',
      onCancel: (e) => {
        e.preventDefault();
        if (!busy) close();
      },
    },
    h(
      'form',
      { onSubmit: submit },
      h('h2', null, 'Edit profile'),
      h('p', null, old ? 'Current username @' + old : 'Choose your username'),
      h(
        'label',
        null,
        'Username',
        h(
          'span',
          null,
          '@',
          h('input', {
            id: 'account-username',
            autoComplete: 'username',
            maxLength: 60,
            value: name,
            disabled: !!busy,
            onInput: (e) => {
              if (usernameKey(display) === usernameKey(name)) show(e.target.value);
              rename(e.target.value);
              checkName(null);
              report('');
            },
          }),
          Array.from(name).length + '/60'
        )
      ),
      h(
        'small',
        {
          className: invalid ? 'fan-error' : changed && available ? 'profile-ok' : '',
          role: 'status',
        },
        invalid ? icon('alert') : changed && available && icon('check'),
        status
      ),
      h(
        'label',
        null,
        'Display name',
        h(
          'span',
          null,
          h('input', {
            autoComplete: 'name',
            maxLength: 60,
            value: display,
            placeholder: name,
            disabled: !!busy,
            onInput: (e) => {
              show(e.target.value);
              report('');
            },
          })
        )
      ),
      !readable &&
        h(
          'small',
          { className: 'fan-error' },
          'Start with a letter or number. Use letters, numbers, spaces, periods, hyphens or apostrophes.'
        ),
      error && h('small', { role: 'alert', className: 'fan-error' }, icon('alert'), error),
      h(
        'div',
        { className: 'profile-actions' },
        h(
          'button',
          { type: 'button', className: 'fan-btn', disabled: !!busy, onClick: () => close() },
          'Cancel'
        ),
        h(
          'button',
          { type: 'submit', className: 'fan-btn fan-fill', disabled: !ready },
          icon('save'),
          busy ? 'Saving…' : 'Save changes'
        )
      )
    )
  );
}
function Profile({ account, save, busy, setBusy, edit }) {
  const [team, setTeam] = useState(account.profile?.favoriteTeam || '');
  const [feedback, setFeedback] = useState({});
  const dirty = team !== (account.profile?.favoriteTeam || '');
  async function submit(event) {
    event.preventDefault();
    if (busy || !dirty) return;
    setBusy('team');
    setFeedback({});
    try {
      await save({ favoriteTeam: team });
      setFeedback({ message: 'Changes saved.' });
    } catch (error) {
      setFeedback({ error: true, message: error.message });
    } finally {
      setBusy('');
    }
  }
  const row = (key, label) =>
    h(
      'div',
      { className: 'fan-line' },
      icon(key),
      h(
        'div',
        null,
        label,
        h('strong', { 'data-account': key }, account.user[key] || 'Not provided')
      )
    );
  return h(
    'form',
    { className: 'fan-panel fan-profile', onSubmit: submit },

    h('h2', null, 'Profile information'),
    h(
      'div',
      { className: 'fan-line' },
      icon('user'),
      h(
        'div',
        null,
        'Username',
        h('strong', null, account.user.username ? '@' + account.user.username : 'Not provided')
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'fan-btn fan-edit',
          disabled: !!busy,
          'aria-label': 'Edit username',
          onClick: edit,
        },
        icon('edit')
      )
    ),
    row('email', 'Email'),
    row('phone', 'Mobile number'),
    h(TeamSelect, {
      value: team,
      disabled: busy === 'team',
      onChange: (e) => {
        setTeam(e.target.value);
        setFeedback({});
      },
    }),
    h(
      'div',
      { className: 'fan-save' },
      h(
        'button',
        { className: 'fan-btn fan-fill', type: 'submit', disabled: !!busy || !dirty },
        icon('save'),
        busy === 'team' ? 'Saving…' : 'Save changes'
      ),
      h(Feedback, feedback)
    )
  );
}

function Basketball() {
  const ball = useMemo(() => artwork('ball'), []);
  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const surface = ball.querySelector('g[clip-path]');
    let previous,
      rotation = 0;
    function reset() {
      previous = undefined;
    }
    function follow(event) {
      if (event.pointerType === 'touch' || motion.matches || !ball.closest('#account.active'))
        return;
      const rect = ball.getBoundingClientRect();
      const x = event.clientX - rect.left - rect.width / 2;
      const y = event.clientY - rect.top - rect.height / 2;
      if (Math.hypot(x, y) < 4) return reset();
      const angle = Math.atan2(y, x);
      if (previous !== undefined) {
        // Keep the signed shortest arc when crossing the ±180° boundary.
        const delta = angle - previous;
        rotation += Math.atan2(Math.sin(delta), Math.cos(delta));
        surface.style.transform = 'rotate(' + rotation + 'rad)';
      }
      previous = angle;
    }
    const controller = new AbortController();
    const options = { signal: controller.signal, passive: true };
    window.addEventListener('pointermove', follow, options);
    window.addEventListener('blur', reset, options);
    document.documentElement.addEventListener('pointerleave', reset, options);
    motion.addEventListener('change', reset, options);
    return () => controller.abort();
  }, [ball]);
  return ball;
}

function usePrefs(account) {
  const read = () => window.CourtPersonal?.favorites() || preferences(account.preferences);
  const [prefs, setPrefs] = useState(read);
  useEffect(() => {
    const sync = () => setPrefs(read());
    window.addEventListener('court-preferences', sync);
    return () => window.removeEventListener('court-preferences', sync);
  }, []);
  return prefs;
}
function Courtside({ prefs }) {
  const team = selectedTeam(prefs);
  const theme = team
    ? team.name + ' colors'
    : { light: 'Light mode', dark: 'Dark mode', system: 'System appearance' }[prefs.theme];
  const count = (kind, label) =>
    h(
      'button',
      { type: 'button', onClick: () => manage(kind) },
      h('strong', { 'data-count': kind, key: prefs[kind].length }, prefs[kind].length),
      label + (prefs[kind].length === 1 ? '' : 's')
    );
  return h(
    'section',
    { className: 'fan-ticket' },
    h(Basketball),
    h('h2', null, 'My Courtside'),
    h('p', { className: 'fan-theme' }, theme),
    h('div', { className: 'fan-counts' }, count('players', 'Player'), count('teams', 'Team')),
    h(
      'div',
      { className: 'fy-ticket-actions' },
      h(
        'button',
        { type: 'button', className: 'fan-btn', onClick: () => manage() },
        icon('tune'),
        'Manage following'
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'fan-btn',
          'data-customize': '',
          onClick: () => window.CourtPersonal.open(),
        },
        'Customize'
      )
    )
  );
}

function Membership({ account, go, save, busy, setBusy }) {
  const [joined, setJoined] = useState(!!account.profile?.proInterest);
  const [feedback, setFeedback] = useState(() => {
    try {
      if (!joined && sessionStorage.getItem('court-pro-intent'))
        return { message: 'Turn on the switch to finish joining the waitlist.' };
    } catch {
      /* Storage is optional. */
    }
    return {};
  });
  async function toggle(event) {
    const next = event.target.checked;
    setBusy('membership');
    setJoined(next);
    setFeedback({ message: 'Saving…' });
    try {
      await save({ proInterest: next });
      setFeedback({
        message: next ? 'You joined the Pro waitlist.' : 'You left the Pro waitlist.',
      });
    } catch (error) {
      setJoined(!next);
      setFeedback({ error: true, message: error.message });
    } finally {
      setBusy('');
    }
  }
  return h(
    'section',
    { className: 'fan-panel fan-plan' },
    h(
      'div',
      { className: 'fan-between' },
      h('h2', null, icon('crown'), 'Membership'),
      h(
        'button',
        { type: 'button', className: 'fan-link', onClick: () => go('membership') },
        'View plans',
        icon('arrow')
      )
    ),
    h('p', null, account.plan === 'pro' ? 'Pro plan' : 'Free plan'),
    h(
      'label',
      null,
      h('input', {
        type: 'checkbox',
        role: 'switch',
        name: 'proInterest',
        checked: joined,
        onChange: toggle,
        disabled: !!busy,
      }),
      'Join the Pro waitlist'
    ),
    h(Feedback, feedback)
  );
}

export function AccountPage({ account, save, go, photo }) {
  const [busy, setBusy] = useState('');
  const [editing, edit] = useState(false),
    [notice, notify] = useState('');
  const props = {
    account,
    save,
    go,
    photo,
    busy,
    setBusy,
    edit: () => {
      notify('');
      edit(true);
    },
  };
  const pictures = usePhoto(props),
    prefs = usePrefs(account);
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => notify(''), 3500);
      return () => clearTimeout(id);
    }
  }, [notice]);
  const trash = useMemo(() => artwork('trash'), []);
  return h(
    'div',
    { className: 'fan-page' },
    h(
      'header',
      { className: 'fan-heading' },
      h('h1', null, 'My account'),
      h(
        'button',
        { className: 'sign-out fan-btn', type: 'button', disabled: !!busy },
        icon('exit'),
        'Sign out'
      )
    ),
    h(Banner, { ...pictures, prefs, edit: props.edit }),
    h(
      'div',
      { className: 'fan-grid' },
      h(Photos, pictures),
      h(Appearance, { ...pictures, prefs }),
      h(Profile, props),
      h('div', { className: 'fan-right' }, h(Courtside, { prefs }), h(Membership, props))
    ),
    h(Following, { prefs }),
    h(
      'section',
      { className: 'fan-danger' },
      h(
        'div',
        null,
        h('h2', null, 'Delete account'),
        h('p', null, 'Permanently remove your profile, favorites and preferences.')
      ),
      h(HoldToDelete, { icon: trash, onComplete: deleteAccount, disabled: !!busy })
    ),
    notice && h('div', { className: 'photo-saved', role: 'status' }, icon('check'), notice),
    editing &&
      h(EditProfile, {
        ...props,
        close: (message) => {
          edit(false);
          notify(message || '');
        },
      })
  );
}
