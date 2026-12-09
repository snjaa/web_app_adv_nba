# Component architecture

This project owns its small component runtime. It resembles the basic React programming model but does not use React, any other framework, or a third-party library. Native ES modules run directly in the browser. No JSX compilation or bundling is required.

## Where things live

| Folder/file                                    | Responsibility                                                    |
| ---------------------------------------------- | ----------------------------------------------------------------- |
| `frontend/index.html`                          | HTML shell and module entry                                       |
| `frontend/js/app.js`                           | Boots components and existing basketball engines                  |
| `frontend/js/core/runtime.js`                  | Virtual nodes, DOM patching, keyed identity, hooks, cleanup       |
| `frontend/js/core/store.js`                    | Shared state and component subscriptions                          |
| `frontend/js/core/router.js`                   | Hash-route adapter and `useRoute()`                               |
| `frontend/js/components/ui.js`                 | Button, Card, Badge, EmptyState, StatGrid, DataTable, Field, Tabs |
| `frontend/js/components/Header.js`             | Main navigation                                                   |
| `frontend/js/components/Hero.js`               | Homepage feature                                                  |
| `frontend/js/components/PlayerCard.js`         | Reusable player card                                              |
| `frontend/pages/auth/AuthPage.js`              | One stateful form used for both login and signup                  |
| `frontend/pages/component-lab/ComponentLab.js` | Interactive examples                                              |
| `frontend/js/services/api.js`                  | Shared request and authentication service                         |
| `frontend/styles/tokens.css`                   | Semantic design tokens and themes                                 |
| `frontend/styles/components.css`               | Shared component styles                                           |
| `frontend/pages/home/personal.css`             | Favorites and customization layout                                |
| `backend/`                                     | Plain Node HTTP server: routes, services, middleware              |

## Your first component

A component is a function receiving props and returning one UI tree. `h` is the plain-JavaScript alternative to JSX.

```js
import { h, createRoot, useState } from './core/runtime.js';
import { Button, Card } from './components/ui.js';

function ScoreCard({ name, initialScore = 0 }) {
  const [score, setScore] = useState(initialScore);

  return h(
    Card,
    { title: name },
    h('p', null, `Score: ${score}`),
    h(
      Button,
      {
        variant: 'primary',
        onClick: () => setScore((previous) => previous + 2),
      },
      '+2 points'
    )
  );
}

createRoot(document.getElementById('example')).render(h(ScoreCard, { name: 'My team' }));
```

Add `<div id="example"></div>` to the page. Import the file using `<script type="module" src="js/example.js"></script>`. Do not call `ScoreCard()` directly if it uses hooks; render it through `h(ScoreCard, props)`.

## API

| API                                  | Purpose                                                  |
| ------------------------------------ | -------------------------------------------------------- |
| `h(type, props, ...children)`        | Describe an HTML element or function component           |
| `createRoot(container).render(tree)` | Mount or update a component tree                         |
| `root.unmount()`                     | Remove DOM and run effect cleanups                       |
| `useState(initial)`                  | Component-local state; accepts functional updates        |
| `useEffect(fn, deps)`                | Run after commit; return a cleanup function              |
| `useRef(initial)`                    | Persistent mutable reference or DOM ref                  |
| `useMemo(fn, deps)`                  | Recompute a value when dependencies change               |
| `createStore(initial)`               | Shared store with get, set, subscribe                    |
| `useStore(store)`                    | Subscribe a component to shared state                    |
| `useRoute()`                         | Subscribe to the active page hash                        |
| `element(Component, props)`          | Produce a static DOM component for older imperative code |

State updates are batched in a microtask. Existing elements are patched rather than replacing the entire page. Inputs keep their DOM identity. Each function component keeps its own hooks. Event listeners are replaced when handlers change. Text is created with text nodes, not evaluated as HTML.

## Rules

1. Call hooks at the top level of a component, in the same order on every render. Do not put hooks inside loops, conditionals, callbacks or ordinary utility functions.
2. Return one root element. Use `h('div', null, ...children)` to group multiple nodes.
3. Use a stable unique `key` for dynamic lists, such as an NBA player ID. Array indexes are only appropriate for static rows.
4. Treat state as immutable: use `setPlayers(old => [...old, player])`, not `players.push(player)`.
5. Always clean up subscriptions, timers and other effects.
6. Keep animated court positions out of full-tree state updates on every frame. The replay engine uses `requestAnimationFrame` and owns its court DOM.
7. `element()` is for static, hook-free adapters. Interactive components belong under a retained `createRoot()`.
8. Do not independently mutate DOM owned by a retained component root. Existing NBA engines own their own separate DOM regions.

## Controlled input

```js
const [query, setQuery] = useState('');
return h('input', {
  value: query,
  onInput: (event) => setQuery(event.target.value),
  'aria-label': 'Search player',
});
```

## Effect and cleanup

```js
const [seconds, setSeconds] = useState(0);
useEffect(() => {
  const timer = setInterval(() => setSeconds((n) => n + 1), 1000);
  return () => clearInterval(timer);
}, []);
```

## Shared state

```js
import { createStore, useStore } from './core/store.js';
const favorites = createStore([]);

function FavoriteCount() {
  const players = useStore(favorites);
  return h('p', null, `${players.length} followed players`);
}
// This store is in-memory. Persist user records via /api/preferences.
favorites.set((old) => [...old, { id: 'player-id', name: 'Player' }]);
```

## Styling a component

```css
.my-component {
  color: var(--text);
  background: var(--surface);
  padding: var(--space-3);
  border: 1px solid var(--line);
  border-radius: var(--card-radius);
}
```

Use tokens instead of repeating colors across pages. Theme selection changes token values, so all consuming components update together.

## Existing NBA integration

The existing API/replay engines remain separate from the rendering runtime. `CourtUI.element(Card, {title})` lets their imperative render functions use the same Card as a stateful page. Player/profile/team tables and grids now share those components. The bootstrap imports existing page engines as ES modules after registering component adapters. Some imperative pages still use compatibility globals.

This is a focused teaching runtime, not a React-compatible implementation. It does not implement JSX, SSR/hydration, concurrent rendering, error boundaries, portals, fragments, or synthetic events. It supports standard HTML; existing SVG court rendering stays in the replay engine.

## Verification

- Open `/components.html` and increment Player A.
- Reverse the list: Player A should still show its own count.
- Type in the filter: focus and text should remain stable.
- Switch Day/Night.
- Inspect the console: filtered-out counter components run cleanup.
- Run `npm test` (or `node --test tests/*.test.js`) for account API checks. Tests start their own local server on port 3099.

The browser preview checks the component UI. Live NBA responses still require your authorized API key in `.env`.
