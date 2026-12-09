# Courtside IQ — revised component edition

Vanilla HTML, CSS, JavaScript and native Node.js HTTP backend. No frontend framework, bundler or build step.

## Start locally (Node.js 22+)

```sh
cp .env.example .env
npm start
```

Open http://localhost:3000. Local mode does not require npm install. Put your authorized Sportradar NBA Trial v8 key in `.env` as `SPORTRADAR_API_KEY`. Never commit that file. Without a key, NBA features show unavailable data rather than invented results. Use `PORT=3001 npm start` if needed.

## Accounts and access

Guests can open Home, Replay, login, signup and the membership information page. Detailed analytics routes require an account. The server protects profile, roster, standings, team statistics, injuries and hierarchy requests; aggregate leaders/schedule and replay feeds remain public intentionally. Public data can still be used to derive analytics independently. Pro is a waitlist, not paid access. Local users and hashed session tokens persist under `backend/data/` (git ignored); session expiry is 24 hours. Password recovery and verified email are not implemented.

## Optional MongoDB Atlas

1. Create an Atlas database and an application database user with limited read/write privileges. Configure its network access for your backend host.
2. Run `npm install mongodb` in the project root.
3. Set `MONGODB_URI` to your private connection string and `MONGODB_DB=courtside` in `.env`.
4. Restart. The backend creates unique user indexes and a session expiry index. Do not put the URI in frontend code.

MongoDB mode uses a separate database; it does not automatically migrate existing local users. Local mode is intended for one server process. MongoDB mode was implemented but not tested against a live Atlas instance. No credentials included.

## Cloudflare / hosting

Deploy the Node server to a Node-compatible host. In its environment set `NODE_ENV=production`, `HOST=0.0.0.0`, `PUBLIC_ORIGIN=https://your-real-domain`, and the provider secrets. Set PORT to the host's assigned port. Use MongoDB or mount a persistent local data directory with `DATA_DIR`. Configure Cloudflare DNS to point to the hosting provider and use Full (strict) TLS with a valid origin certificate. Preserve the public Host header. Keep the frontend and API on the same origin. Do not cache `/api/*` at the edge. Production config enforces the public origin, sets Secure cookies and HSTS. The built-in rate limits are per socket IP and process; behind a reverse proxy, add edge rate limits and configure a trusted proxy strategy before public release. Do not expose a local dev server as a production service. No Cloudflare account or live deployment was configured.

## Project organization

- `frontend/js/core/`: rendering runtime, state, account policy, router.
- `frontend/js/components/`: reusable UI components.
- `frontend/js/services/`: generic HTTP client and NBA client.
- `frontend/pages/`: page engines; analytics helpers extracted into `data-explorer/statistics.js`.
- `frontend/shell/`: navigation and shared NBA identities.
- `backend/`: routes, service/storage modules, configuration, validators, middleware, tests.
- `frontend/components.html`: component examples.

The bootstrap now imports page engines as ES modules. Some imperative rendering and compatibility globals remain. The inactive legacy folder was removed from this distribution; it is still available in the original ZIP. Main navigation and hero are English; some existing labels remain Mongolian. The old automatic Mongolian DOM translator is not loaded.

## Formatting and checks

```sh
npm install --save-dev prettier
npm run format
npm run format:check
npm test
```

Prettier configuration is included; the formatter itself was not available in the editing environment, so whole-project formatting has not been applied. Tests use temporary local account storage. They do not require an NBA key.

## Replay and projections

Tactical, Cinematic and Analytics replay modes retain the original event-based reconstruction. Continuous player and ball coordinates are not supplied by the current feed. Recorded events and estimated motion must remain distinguished. Predictions are transparent statistical estimates, not trained or validated ML models. Actual tracking data, historical training data and validation are required to improve these features honestly.

See `CHANGELOG.md` for changes and verification limits.
