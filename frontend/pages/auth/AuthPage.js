import { callingCountries } from '../../js/core/calling-codes.js';
import { h, useState, useEffect, useRef } from '../../js/core/runtime.js';
import { useRoute } from '../../js/core/router.js';
import { Button, Field } from '../../js/components/ui.js';
import { auth, request } from '../../js/services/api.js';
import { passwordRules, validUsername } from '../../js/core/signup-rules.js';

function PasswordField({ id, label, value, onInput, busy, signup, visible }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!visible) setShown(false);
  }, [visible]);
  return h(
    'div',
    { className: 'auth-secret' },
    h(
      Field,
      { id, label },
      h('input', {
        id,
        name: id,
        type: shown ? 'text' : 'password',
        value,
        onInput,
        required: true,
        disabled: busy,
        autoComplete: signup ? 'new-password' : 'current-password',
        'aria-describedby': signup ? 'signup-checks' : undefined,
        placeholder: label === 'Password' ? 'Enter password' : 'Repeat password',
      })
    ),
    h(
      'button',
      {
        type: 'button',
        className: 'auth-eye',
        disabled: busy,
        'aria-controls': id,
        'aria-label': (shown ? 'Hide ' : 'Show ') + label.toLowerCase(),
        'aria-pressed': shown,
        onClick: () => setShown(!shown),
      },
      h('span', { 'aria-hidden': true })
    )
  );
}

function SmsInstructions({ session, phone, seconds }) {
  const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  if (!seconds) return h('p', { role: 'status' }, 'This verification has expired.');
  return h(
    'div',
    { className: 'auth-sms' },
    h(
      'p',
      null,
      'Send the exact text below from +976 ' +
        phone.replace(/[^0-9]/g, '').slice(-8) +
        '. Then return here to finish signing up.'
    ),
    h(
      'dl',
      null,
      h('dt', null, 'Send to'),
      h('dd', null, session.shortcode),
      h('dt', null, 'Message'),
      h('dd', null, session.text),
      h('dt', null, 'Expires in'),
      h('dd', { role: 'timer' }, time)
    ),
    h(
      'a',
      {
        className: 'auth-link',
        href: 'sms:' + session.shortcode + '?body=' + encodeURIComponent(session.text),
      },
      'Open SMS app'
    )
  );
}

export function AuthPage({ mode = 'login', onAuthenticated }) {
  const signup = mode === 'signup';
  const visible = useRoute() === mode;
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState('');
  const [username, setUsername] = useState(''),
    [phone, setPhone] = useState(''),
    [confirmation, setConfirmation] = useState('');
  const [country, setCountry] = useState('MN');
  const [step, setStep] = useState(signup ? 'details' : 'password'),
    [channel, setChannel] = useState('email'),
    [code, setCode] = useState('');
  const [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  const [session, setSession] = useState(null),
    [now, setNow] = useState(Date.now);
  const panel = useRef(),
    inFlight = useRef(false),
    feedback = useRef();
  const recovery = step === 'request' || step === 'verify';
  const checks = passwordRules.map(([text, test]) => [text, test(password)]);
  checks.push(['Passwords match', Boolean(password) && password === confirmation]);
  const detailsReady =
    validUsername(username) && /^\+?[\d ()-]+$/.test(phone) && /\d/.test(phone) && country === 'MN';
  const seconds = session ? Math.max(0, Math.ceil((session.expiresAt - now) / 1000)) : 0;
  useEffect(() => {
    if (!visible || step !== 'sms' || !session) return;
    setNow(Date.now());
    if (Date.now() >= session.expiresAt) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= session.expiresAt) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [step, session, visible]);
  useEffect(() => {
    const section = panel.current.closest('.view');
    if (!section?.classList.contains('active')) return;
    section.scrollTop = 0;
    panel.current.querySelector('h1').focus({ preventScroll: true });
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const entry = panel.current.animate(
        [
          { opacity: 0, transform: 'translateY(9px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 190, easing: 'ease-out' }
      );
      return () => entry.cancel();
    }
  }, [step]);
  useEffect(() => {
    if (message && feedback.current.closest('.active'))
      feedback.current.scrollIntoView({ block: 'nearest' });
  }, [message]);

  function changeStep(next) {
    setStep(next);
    setMessage('');
    setCode('');
  }
  async function submit(event) {
    event.preventDefault();
    if (inFlight.current || !visible || panel.current.closest('[inert]')) return;
    if (step === 'details') {
      if (detailsReady) changeStep('password');
      return;
    }
    if (signup && (!detailsReady || !checks.every(([, ok]) => ok))) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    try {
      const details = { email, password, confirmPassword: confirmation, username, phone, country };
      if (signup && (step === 'password' || !seconds)) {
        const data = await request('/api/auth', { action: 'startSignupVerification', ...details });
        setSession(data);
        setNow(Date.now());
        changeStep('sms');
        return;
      }
      if (step === 'request') {
        const response = await request('/api/auth', { action: 'requestCode', email, channel });
        changeStep('verify');
        setMessage(response.message);
        return;
      }
      if (step === 'verify')
        await request('/api/auth', { action: 'verifyCode', email, channel, code });
      else if (signup) await auth.signUp({ ...details, sessionId: session.sessionId });
      else await auth.signIn(email, password);
      // Reuse the account read that used to run on reload. The POST alone
      // doesn't prove the browser accepted the session cookie.
      const current = await request('/api/account');
      if (!current.user) throw Error('Your session could not be confirmed. Please log in again.');
      setBusy(false);
      await onAuthenticated(mode, current);
    } catch (error) {
      setMessage(error.message);
      if (
        panel.current?.closest('.active') &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches
      )
        panel.current.animate?.(
          [0, -4, 4, -2, 2, 0].map((x) => ({ translate: x + 'px 0' })),
          { duration: 300 }
        );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  function field(key, label, value, setValue, { hint, ...props }) {
    const id = mode + '-' + key;
    return h(
      Field,
      { key, id, label, hint },
      h('input', {
        ...props,
        id,
        name: key,
        value,
        disabled: busy,
        required: true,
        onInput: (e) => setValue(e.target.value),
      })
    );
  }
  function secret(key, label, value, setValue) {
    return h(PasswordField, {
      key,
      id: mode + '-' + key,
      label,
      value,
      busy,
      signup,
      visible,
      onInput: (e) => setValue(e.target.value),
    });
  }
  function link(text, onClick) {
    return h('button', { type: 'button', disabled: busy, className: 'auth-link', onClick }, text);
  }
  const [title, action, progress] = {
    details: ['Join the club', 'Continue'],
    password: signup
      ? ['Set a password', 'Verify mobile number', 'Starting verification…']
      : ['Welcome back', 'Log in', 'Signing in…'],
    request: ['Sign in with a code', 'Send code', 'Sending code…'],
    verify: ['Enter your code', 'Verify and sign in', 'Verifying code…'],
    sms: [
      'Verify your mobile number',
      seconds ? 'I sent the SMS · Verify and sign up' : 'Start new verification',
      'Verifying mobile number…',
    ],
  }[step];
  const disabled =
    busy ||
    (step === 'details' && !detailsReady) ||
    (signup && step === 'password' && !checks.every(([, ok]) => ok));
  return h(
    'div',
    { className: 'auth-form', ref: panel, 'data-step': step },
    h('div', { className: 'auth-kicker' }, 'Courtside Club'),
    h('h1', { tabIndex: -1, id: mode + '-title' }, title),
    h(
      'form',
      { onSubmit: submit, 'aria-labelledby': mode + '-title', 'aria-busy': busy },
      step === 'details' &&
        field('username', 'Username', username, setUsername, {
          autoComplete: 'username',
          maxLength: 60,
          placeholder: 'Choose a username',
          hint: 'Letters and numbers only.',
          'aria-invalid': !!username && !validUsername(username),
        }),
      step === 'password' &&
        !signup &&
        field('identifier', 'Email, username or mobile number', email, setEmail, {
          autoComplete: 'username',
          maxLength: 200,
          placeholder: 'For mobile, include country code',
        }),
      step === 'request' &&
        h('p', null, 'Enter your account email and choose where to receive your sign-in code.'),
      (step === 'details' || recovery) &&
        field('email', 'Account email', email, setEmail, {
          type: 'email',
          autoComplete: 'email',
          maxLength: 200,
          readOnly: step === 'verify',
          placeholder: 'Enter your email',
        }),
      step === 'details' &&
        h(
          'div',
          { className: 'auth-phone' },
          h(
            Field,
            { id: 'signup-country', label: 'Phone country or region' },
            h(
              'select',
              {
                id: 'signup-country',
                name: 'country',
                disabled: busy,
                autoComplete: 'country',
                onChange: (e) => setCountry(e.target.value),
              },
              ...callingCountries.map(({ region, name, code }) =>
                h(
                  'option',
                  {
                    key: region,
                    value: region,
                    selected: region === country,
                  },
                  name + ' (+' + code + ')'
                )
              )
            )
          ),
          field('phone', 'Mobile number', phone, setPhone, {
            type: 'tel',
            autoComplete: 'tel-national',
            maxLength: 40,
            placeholder: 'Your number',
          }),
          h(
            'small',
            { role: 'status' },
            'SMS verification is available for Mongolian numbers (+976) only.'
          )
        ),
      signup &&
        step === 'password' &&
        h('input', {
          type: 'text',
          name: 'username',
          autoComplete: 'username',
          value: username,
          hidden: true,
          readOnly: true,
        }),
      step === 'password' && secret('password', 'Password', password, setPassword),
      signup &&
        step === 'password' &&
        secret('confirm', 'Confirm password', confirmation, setConfirmation),
      signup &&
        step === 'password' &&
        h(
          'ul',
          {
            className: 'password-checks',
            id: 'signup-checks',
            'aria-label': 'Password requirements',
          },
          ...checks.map(([text, ok]) =>
            h('li', { key: text, 'data-met': String(ok) }, (ok ? '✓ ' : '○ ') + text)
          )
        ),
      !signup &&
        step === 'password' &&
        h(
          'div',
          { className: 'auth-forgot' },
          link('Forgot password?', () => changeStep('request'))
        ),
      step === 'request' &&
        h(
          Field,
          { label: 'Send code by', id: 'recovery-channel' },
          h(
            'select',
            { id: 'recovery-channel', disabled: busy, onChange: (e) => setChannel(e.target.value) },
            h('option', { value: 'email', selected: channel === 'email' }, 'Email'),
            h(
              'option',
              { value: 'sms', selected: channel === 'sms' },
              'Text message to registered phone'
            )
          )
        ),
      step === 'verify' &&
        field('code', 'Verification code', code, setCode, {
          inputMode: 'numeric',
          autoComplete: 'one-time-code',
          pattern: '[0-9]{4,10}',
          maxLength: 10,
        }),
      step === 'sms' && h(SmsInstructions, { session, phone, seconds }),
      h(
        Button,
        {
          key: 'submit',
          className: 'auth-submit',
          type: 'submit',
          variant: 'primary',
          disabled,
          busy: busy && progress,
        },
        action,
        h('span', { className: 'auth-arrow', 'aria-hidden': true })
      ),
      h(
        'p',
        {
          key: 'feedback',
          ref: feedback,
          role: 'status',
          'aria-live': 'polite',
          className: 'auth-feedback',
        },
        message
      )
    ),
    h(
      'div',
      { className: 'auth-actions' },
      signup && step !== 'details' && link('Edit details', () => changeStep('details')),
      step === 'verify' && link('Request another code', () => changeStep('request')),
      recovery
        ? link('Back to log in', () => changeStep('password'))
        : h(
            'span',
            null,
            signup ? 'Already a member? ' : 'New here? ',
            link(signup ? 'Log in' : 'Sign up', () => window.navigate(signup ? 'login' : 'signup'))
          )
    )
  );
}
