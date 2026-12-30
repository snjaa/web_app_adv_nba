import { h, useEffect, useRef, useState } from '../../js/core/runtime.js';
import { usernameKey, validUsername } from '../../js/core/signup-rules.js';
import { glyph } from './FriendArt.js';

const normalize = (value) => usernameKey(value.trim().replace(/^@/, '').trim());
const empty = { rows: [], phase: 'idle', index: -1, term: '' };
export function useFriendSearch(c, visible) {
  const [value, setValue] = useState('');
  const [result, set] = useState(empty);
  const work = useRef(),
    field = useRef();
  function stop() {
    clearTimeout(work.current?.timer);
    work.current?.controller.abort();
  }
  useEffect(() => () => stop(), []);
  useEffect(() => {
    if (!visible && ['waiting', 'loading'].includes(result.phase)) {
      stop();
      set(empty);
    } else if (visible && value && result.phase === 'idle') search(value);
  }, [visible]);
  useEffect(() => {
    if (visible && value && result.phase === 'done') search(value, result.exact);
  }, [c.identityVersion]);
  function search(raw, exact = false) {
    stop();
    const term = normalize(raw);
    setValue(raw);
    if (!term) return set({ ...empty, phase: exact ? 'required' : 'idle' });
    if (!validUsername(term)) return set({ ...empty, phase: 'invalid' });
    const controller = new AbortController();
    const { signal } = controller;
    const base = { ...empty, term, exact };
    set({ ...base, phase: 'waiting' });
    async function run() {
      set({ ...base, phase: 'loading' });
      try {
        const { rows } = await c.request('search', { query: term, exact }, signal);
        if (!signal.aborted) set({ ...base, rows, phase: 'done' });
      } catch (e) {
        if (!signal.aborted) set({ ...base, phase: 'error', error: e.message });
      }
    }
    work.current = { controller, timer: exact ? null : setTimeout(run, 275) };
    if (exact) run();
  }
  function clear() {
    search('');
    field.current?.focus();
  }
  function pick(u) {
    if (!u) return;
    search(u.username, true);
    field.current?.focus();
  }
  function key(e) {
    if (e.isComposing) return;
    const n = result.rows.length;
    if (e.key === 'Enter') return submit(e);
    if (e.key === 'Escape') {
      e.preventDefault();
      if (result.phase === 'dismissed' || !value) clear();
      else {
        stop();
        set({ ...empty, phase: 'dismissed' });
      }
    } else if (n && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      const i =
        e.key === 'ArrowDown'
          ? (result.index + 1) % n
          : result.index <= 0
            ? n - 1
            : result.index - 1;
      set({ ...result, index: i });
      document.getElementById('fr-option-' + i)?.scrollIntoView({ block: 'nearest' });
    }
  }
  function submit(e) {
    e.preventDefault();
    if (result.phase === 'loading' && result.exact) return;
    const selected = result.rows[result.index];
    if (selected) pick(selected);
    else search(value, true);
  }
  const { phase, term, rows, exact, error, index } = result;
  const missing = phase === 'done' && exact && rows[0]?.username !== term;
  const busy = phase === 'loading';
  const form = h(
    'form',
    { className: 'fr-find', onSubmit: submit, autocomplete: 'off' },
    h('label', { htmlFor: 'fr-query' }, 'Search by username'),
    h(
      'div',
      { className: 'fr-searchline' },
      h(
        'div',
        { className: 'fr-field' },
        h('span', { 'aria-hidden': true }, '@'),
        h('input', {
          ref: field,
          id: 'fr-query',
          role: 'combobox',
          value,
          placeholder: 'Enter a username',
          maxLength: 125,
          'aria-controls': 'fr-matches',
          'aria-expanded': !!rows.length,
          'aria-autocomplete': 'list',
          'aria-activedescendant': index >= 0 ? 'fr-option-' + index : null,
          autocapitalize: 'off',
          spellcheck: 'false',
          onKeyDown: key,
          onInput: (e) => {
            if (e.isComposing) {
              stop();
              setValue(e.target.value);
              set(empty);
            } else search(e.target.value.replace(/^\s*@\s*/, ''));
          },
          onCompositionEnd: (e) => search(e.target.value),
        }),
        busy && h('i', { className: 'fr-spinner', 'aria-hidden': true }),
        value &&
          h(
            'button',
            { type: 'button', className: 'fr-clear', 'aria-label': 'Clear search', onClick: clear },
            glyph('close')
          )
      ),
      h(
        'button',
        {
          type: 'submit',
          className: 'fr-primary',
          'aria-label': 'Search',
          disabled: busy && exact,
        },
        glyph('search'),
        'Search'
      )
    )
  );
  const feedback = (name, title, body, action, handler, cls = '') =>
    h(
      'div',
      { className: 'fr-feedback ' + cls },
      glyph(name),
      h(
        'div',
        null,
        h('strong', null, title),
        h('p', null, body),
        action && h('button', { type: 'button', className: 'fr-retry', onClick: handler }, action)
      )
    );
  const message = missing
    ? feedback(
        'userX',
        'No user found',
        'No account matches @' + term + '.',
        'Clear search',
        clear,
        rows.length ? '' : 'fr-empty'
      )
    : phase === 'error'
      ? feedback(
          'alert',
          'Search unavailable',
          error,
          'Try again',
          () => search(value, exact),
          'fr-error'
        )
      : phase === 'invalid'
        ? feedback(
            'alert',
            'Check the username',
            'Use up to 60 letters or numbers.',
            'Clear search',
            clear,
            'fr-error'
          )
        : phase === 'required'
          ? feedback('search', 'Enter a username', 'Type a username to start searching.')
          : busy
            ? h('p', { className: 'fr-hint' }, 'Searching…')
            : phase === 'done' && !rows.length
              ? h('p', { className: 'fr-hint' }, 'Press Search to check this username.')
              : null;
  const title = missing
    ? 'Similar usernames'
    : exact
      ? 'Exact match'
      : rows[0]?.username === term
        ? 'Matching usernames'
        : 'Suggestions';
  return { form, term, index, pick, rows, title, message, idle: phase === 'idle' && !value };
}

// Contiguous matches take precedence. For typos, highlight the longest shared
// subsequence without putting user text into HTML.
export function highlighted(name, term) {
  if (!term) return name;
  const i = name.indexOf(term);
  if (i >= 0) return [name.slice(0, i), h('mark', null, term), name.slice(i + term.length)];
  const a = [...name],
    b = [...term],
    dp = Array.from({ length: a.length + 1 }, () => new Uint8Array(b.length + 1));
  for (let j = a.length - 1; j >= 0; j--)
    for (let k = b.length - 1; k >= 0; k--)
      dp[j][k] = a[j] === b[k] ? 1 + dp[j + 1][k + 1] : Math.max(dp[j + 1][k], dp[j][k + 1]);
  const out = [];
  for (let j = 0, k = 0; j < a.length;) {
    if (a[j] === b[k]) {
      out.push(h('mark', null, a[j++]));
      k++;
    } else if (k < b.length && dp[j][k + 1] > dp[j + 1][k]) k++;
    else out.push(a[j++]);
  }
  return out;
}
