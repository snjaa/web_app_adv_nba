import { h, createRoot, useState, useEffect, useMemo } from '../../js/core/runtime.js';
import { Button, Card, StatGrid, DataTable, Field, Tabs, Badge } from '../../js/components/ui.js';
function Counter({ name }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    console.info('Mounted', name);
    return () => console.info('Unmounted', name);
  }, [name]);
  return h(
    Card,
    { title: name },
    h('p', null, `Count: ${count}`),
    h(Button, { variant: 'primary', onClick: () => setCount((n) => n + 1) }, 'Add one')
  );
}
function ComponentLab() {
  const [theme, setTheme] = useState('light'),
    [query, setQuery] = useState(''),
    [reversed, setReversed] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const names = useMemo(
    () =>
      ['Player A', 'Player B', 'Player C'].filter((n) =>
        n.toLowerCase().includes(query.toLowerCase())
      ),
    [query]
  );
  const order = reversed ? [...names].reverse() : names;
  return h(
    'div',
    null,
    h('a', { href: '/' }, 'Back to Courtside'),
    h('h1', null, 'Component Lab'),
    h(Badge, { tone: 'accent' }, 'ZERO DEPENDENCIES'),
    h(
      'p',
      null,
      'Increment a counter, then reverse the list. Each keyed component keeps its own state.'
    ),
    h(Tabs, {
      value: theme,
      onChange: setTheme,
      items: [
        { value: 'light', label: 'Day' },
        { value: 'dark', label: 'Night' },
      ],
    }),
    h(
      'section',
      null,
      h(
        Field,
        { label: 'Filter components', id: 'filter' },
        h('input', { id: 'filter', value: query, onInput: (e) => setQuery(e.target.value) })
      )
    ),
    h(Button, { onClick: () => setReversed((v) => !v) }, 'Reverse order'),
    h('section', null, ...order.map((name) => h(Counter, { key: name, name }))),
    h(
      Card,
      { title: 'Shared statistics component' },
      h(StatGrid, {
        items: [
          { label: 'PTS', value: '24.5' },
          { label: 'REB', value: '7.2' },
          { label: 'AST', value: '5.4' },
        ],
      }),
      h('small', null, 'Illustrative component values, not NBA data.')
    ),
    h(
      Card,
      { title: 'Shared table' },
      h(DataTable, {
        headers: ['Component', 'Used for'],
        rows: [
          ['Card', 'Home, teams, player details'],
          ['StatGrid', 'Profiles and favorite players'],
          ['AuthPage', 'Login and signup'],
          ['Header', 'Main navigation'],
        ],
      })
    )
  );
}
createRoot(document.getElementById('lab')).render(h(ComponentLab));
