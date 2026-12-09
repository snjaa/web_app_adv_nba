import { h, useState, useEffect, useRef } from '../../js/core/runtime.js';
import { Button, Field, Badge } from '../../js/components/ui.js';
import { auth } from '../../js/services/api.js';
export function AuthPage({ mode = 'login' }) {
  const signup = mode === 'signup';
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await (signup ? auth.signUp : auth.signIn)(email, password);
      location.href = '/#dashboard';
      location.reload();
    } catch (e) {
      if (mounted.current) setError(e.message);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  return h(
    'div',
    { className: 'auth-page-component' },
    h(Badge, { tone: 'accent' }, 'COURTSIDE CLUB'),
    h('h1', null, signup ? 'Create your account' : 'Welcome back'),
    h('p', null, 'Your favorites, your teams, your Courtside.'),
    h(
      'form',
      { className: 'local-auth', onSubmit: submit },
      h(
        Field,
        { label: 'Email', id: `${mode}-email` },
        h('input', {
          id: `${mode}-email`,
          type: 'email',
          value: email,
          onInput: (e) => setEmail(e.target.value),
          autoComplete: 'email',
          required: true,
          maxLength: 200,
        })
      ),
      h(
        Field,
        { label: 'Password', id: `${mode}-password`, hint: 'Use 10–128 characters.' },
        h('input', {
          id: `${mode}-password`,
          type: 'password',
          value: password,
          onInput: (e) => setPassword(e.target.value),
          autoComplete: signup ? 'new-password' : 'current-password',
          required: true,
          minLength: 10,
          maxLength: 128,
        })
      ),
      h(
        Button,
        { type: 'submit', variant: 'primary', disabled: busy },
        busy ? 'Please wait…' : signup ? 'Sign up' : 'Log in'
      ),
      h('p', { role: 'status', 'aria-live': 'polite', className: 'ui-error' }, error)
    ),
    h(
      Button,
      { onClick: () => window.navigate(signup ? 'login' : 'signup') },
      signup ? 'Already a member? Log in' : 'New here? Sign up'
    ),
    h('p', { className: 'auth-small' }, 'Your session stays signed in for up to 24 hours.')
  );
}
