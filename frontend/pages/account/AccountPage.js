import { h, useEffect, useMemo, useRef, useState } from '../../js/core/runtime.js';
import { preferences, selectedTeam, teams } from '../../js/core/theme.js';
import { validUsername } from '../../js/core/signup-rules.js';
import { HoldToDelete } from '../../js/components/HoldToDelete.js';
import { deleteAccount } from './delete-account.js';
import { artwork } from './art.js';

function Icon({ name }) {
  return useMemo(() => artwork(name), [name]);
}
const icon = (name) => h(Icon, { name });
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
          { value: team.alias, key: team.alias },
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
function Profile({ account, save, busy, setBusy }) {
  const [username, setUsername] = useState(account.user.username || '');
  const [team, setTeam] = useState(account.profile?.favoriteTeam || '');
  const [editing, setEditing] = useState(false);
  const [feedback, setFeedback] = useState({});
  const input = useRef();
  useEffect(() => {
    if (editing) {
      input.current.focus();
      input.current.select();
    }
  }, [editing]);
  function cancelEdit() {
    setUsername(account.user.username || '');
    setEditing(false);
    setFeedback({});
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (editing && !validUsername(username)) {
      setFeedback({ error: true, message: 'Use 1–60 letters or numbers for your username.' });
      input.current.focus();
      return;
    }
    setBusy('profile');
    setFeedback({});
    try {
      await save({ favoriteTeam: team, ...(editing ? { username } : {}) });
      setUsername(account.user.username || '');
      setEditing(false);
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
    h('h2', null, 'Profile'),
    h(
      'div',
      { className: 'fan-identity' },
      h(
        'span',
        { className: 'fan-initials', 'aria-hidden': 'true' },
        Array.from(account.user.username || account.user.email || '?')
          .slice(0, 2)
          .join('')
          .toUpperCase()
      ),
      h(
        'label',
        null,
        'Username',
        h('input', {
          ref: input,
          name: 'username',
          id: 'account-username',
          autoComplete: 'username',
          maxLength: 60,
          readOnly: !editing,
          disabled: busy === 'profile',
          placeholder: 'Not provided',
          value: username,
          onInput: (e) => {
            setUsername(e.target.value);
            setFeedback({});
          },
          onKeyDown: (e) => {
            if (e.key === 'Escape') cancelEdit();
          },
        })
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'fan-btn fan-edit',
          disabled: !!busy,
          'aria-label': editing ? 'Cancel username edit' : 'Edit username',
          onClick: () => {
            if (editing) cancelEdit();
            else {
              setEditing(true);
              setFeedback({});
            }
          },
        },
        icon(editing ? 'cancel' : 'edit')
      )
    ),
    row('email', 'Email'),
    row('phone', 'Mobile number'),
    h(TeamSelect, {
      value: team,
      disabled: busy === 'profile',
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
        { className: 'fan-btn fan-fill', type: 'submit', disabled: !!busy },
        busy === 'profile' ? 'Saving…' : 'Save changes'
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

function Courtside({ account }) {
  const read = () => window.CourtPersonal?.favorites() || preferences(account.preferences);
  const [prefs, setPrefs] = useState(read);
  useEffect(() => {
    const sync = () => setPrefs(read());
    window.addEventListener('court-preferences', sync);
    return () => window.removeEventListener('court-preferences', sync);
  }, []);
  const team = selectedTeam(prefs);
  const theme = team
    ? team.name + ' colors'
    : { light: 'Light mode', dark: 'Dark mode', system: 'System appearance' }[prefs.theme];
  const count = (kind, label) =>
    h(
      'div',
      null,
      h('strong', { 'data-count': kind }, prefs[kind].length),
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
      'button',
      {
        type: 'button',
        className: 'fan-btn',
        'data-customize': '',
        onClick: () => window.CourtPersonal.open(),
      },
      icon('tune'),
      'Customize'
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
      h('h2', null, 'Membership'),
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

export function AccountPage({ account, save, go }) {
  const [busy, setBusy] = useState('');
  const props = { account, save, go, busy, setBusy };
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
    h(
      'div',
      { className: 'fan-grid' },
      h(Profile, props),
      h('div', { className: 'fan-right' }, h(Courtside, { account }), h(Membership, props))
    ),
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
    )
  );
}
