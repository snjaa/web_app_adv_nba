# Courtside Arena · local integration

Implemented against web_app_adv_nba at efc1fbe. The pre-change source archive is data/backups/before-arena-NzTx5U.tar.gz. No remote migration, deployment, push or commit has been performed. The interface is English.

## Running a local game

Use Node 22.16+ with npm. On a fresh checkout run `npm ci`. Run `npm test` for the isolated suite. For a standalone local game use the following command in the project root.

```sh
PORT=3105 npm run start:node
```

Open http://localhost:3105/#arena and sign in. Stop with Ctrl+C. The Node server initializes backend/data/arena.sqlite under the configured DATA_DIR, mirrors account IDs, usernames and favorites, and loads the existing archived player data. This store is separate from Cloudflare D1. No manual Node migrations are needed.

1. Sign in as different registered users in two browser profiles or a normal and private window. Keep both in Arena. A regular second tab shares the first login.
2. From Friends → Add Friend, search the other username and select Add friend. In the second window use Friends → Requests → Accept.
3. Select Challenge beside the online friend. For a quick game choose Live Draft, 1-minute quarters and 8× speed. Set viewing to Everyone to test Watch Live in a third logged-in profile. Send the challenge. Accept within 60 seconds. Both coaches select Ready.
4. Pick players in the highlighted order or let the timer auto-pick. With three bench players there are 16 picks. Random Battle skips the draft. My Team requires both active presets to have five valid starters and the selected number of reserves.
5. Change tactics, call a timeout and reload one window to test recovery. Compare both final scores. Use Match History to replay, pause, track a player and jump to a quarter. For ranked matchmaking both users must queue for the same format. Friend challenges never change Elo.

## Cloudflare

D1 uses DB. The new 0005_arena.sql adds profiles, links, blocks, invitations, matches, seats, results, indexes and reward and cleanup triggers. Existing migrations, including the 0002 NBA archive, are required. Run `npm run db:local` to apply local D1 migrations. The existing Wrangler development command is `npm run dev`. The checked-in wrangler.json has remote bindings enabled for DB, IMAGES and NBA_CACHE. For fully isolated development use Node above, or run Wrangler with a separate local config as tested below.

```sh
node -e "const fs=require('node:fs'), c=require('./wrangler.json'); for(const k of ['d1_databases','r2_buckets','kv_namespaces']) for(const b of c[k]) delete b.remote; fs.writeFileSync('arena-local.json',JSON.stringify(c),{flag:'wx'})"
npx wrangler d1 migrations apply DB --local --config arena-local.json
npx wrangler dev --local --config arena-local.json --port 8787
```

Keep the generated local config out of source control. For a later authorized release, apply `npm run db:remote` before publishing the Worker. The Durable Object class migration is declared in wrangler.json as arena-v1, new SQLite class ArenaObject bound to ARENA. It takes effect when the Worker is deployed.

- ARENA runs one presence and matchmaking hub and one authoritative object per match. Commands are serialized. Room state, event records and alarms are persisted. Clients receive a full snapshot on entry and individual play events during normal play.
- IMAGES is the existing R2 binding. Keep the bucket private. JSON under arena/replays/ must only be served via the authenticated replay handler. The existing image route filters file extensions. Account deletion queues replay keys for the scheduled cleanup.
- NBA_CACHE holds the versioned player catalog for 24 hours. Keep ASSETS, NBA_LIMIT, AUTH_LIMIT and the existing scheduled trigger.
- No new secrets. Optional ARENA_SEASON defaults to 2025. Optional ARENA_ELO_K is an integer from 1 to 100, default 32, captured at room creation. VERIFY_MN_API_KEY is used by normal sign-up. SPORTRADAR_API_KEY serves the site's other live NBA features. Optional TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_VERIFY_SERVICE_SID belong to existing recovery. Optional local HOST, PORT, PUBLIC_ORIGIN and DATA_DIR configure Node. Use the same origin for HTTP and WebSocket access. Keep credentials in the existing server environment.

## Implemented

- Lazy Arena route, existing sessions, team themes, responsive home, custom navigation icon, public competitive profiles, mutual friends, requests, blocks, live activity, private challenges and ranked matching.
- Team identity, three presets, position checks, shared player pool, snake draft, legal auto-picks, cap reservation, balanced random teams and pregame introduction. A lobby expires after 90 seconds. Both coaches must be ready. A disconnected coach's tactics persist. Abandoned rooms are cancelled after roughly one minute with both coaches absent.
- Coaching, assignments, tempo, intensity, substitutions, timeouts, stamina, fouls, overtime, opt-in audio, WebGL Broadcast and Courtside views, Tactical view, tracking and graphics settings. The visual athletes are original generic figures. NBA names, numbers, stats and static portraits identify the underlying player data.
- Match results, statistics, play log, shot and probability charts, insights, history, replay controls, leaderboard and spectator access. Private games restrict playback to coaches. Friends permits a friend of either coach. Everyone permits signed-in spectators. Blocks override spectator access. Sessions and origin are checked on connect. Commands are restricted by session, role, phase, monotonic sequence, 4096-byte input cap and rate limits.

## Simulation assumptions · version 2

The source is the project's 2025–26 regular-season Sportradar archive, 186 eligible unique players across 30 teams in the local snapshot. The same snapshot is available to both coaches without a new live feed request. Ratings, prices, win probabilities and results are game estimates. They have no official NBA standing.

- backend/arena/ratings.js defines the coefficients. Fall back to 10 points, 2.5 assists and 4 rebounds per game where unavailable. Minutes-sensitive features use 32 / max(20, minutes), default 28 minutes. Shooting uses (observed × attempts + prior × weight) / (attempts + weight). Two-point, three-point and free-throw priors are .54, .355 and .78 with weights 80, 80 and 45. Absent attempts use the prior. Guard and big roles change creation, defense and rebounding weights. Derived attributes are rounded and clipped to 0–100.
- Shooting weights three, mid and inside at .42, .33 and .25. Offense weights shooting, handling, passing and usage at .30, .23, .17 and .30. Overall starts at 9 and adds .48 offense, .24 defense and .18/.10 for rebounding/passing for bigs, reversed for other positions. Virtual salary in millions is max(4, round(4 + .6 × (overall − 60) + .42 × points + 1 for PG or C)). The default cap is 150. Draft validation reserves affordable remaining players for both sides. Random Battle pairs similar overall ratings per eligible slot.
- frontend/pages/arena/model.js starts chemistry at 55, then uses position fit, common club, excess high-usage scorers, handling, spacing, passing, paint presence and defense/rebounding. The individual adjustments are shown in the lineup builder. Opening chance is sigmoid((quality A − quality B) / 12), quality = overall + .13 × chemistry.
- backend/arena/simulation.js consumes a seeded 32-bit random stream. Handler weights scale as handling to the fourth power and shooter weights as (usage + 10) squared, adjusted for focus and play style. Turnovers start at .122, adjusted for pressure, skill gap, fatigue and scheme and limited to .045–.32. A lost possession has a .55 steal chance. Intentional fouls bypass the turnover branch.
- The game clock advances in integer seconds per event. A triangular duration of 14 + 12 × (U + V − 1) for independent uniform U,V is modified by pace, pressure, turnovers and second chances, bounded by remaining time and shot clock. Four 6-minute quarters, 4× playback and repeated 2-minute overtime are defaults. The shot clock is 24 seconds, reset to 14 on offensive rebounds. Animation speed does not change the computed points.
- Three-point selection starts at .37 with tactical, skill and late-game adjustments. Inside chance on twos is .72 or .92 for paint and post attacks. The make model adds a shot-type offset, pressure, matchup, energy, chemistry, spacing, passing, scheme, timing and a random openness term to the smoothed log odds. Sigmoid output is clipped to .12–.95. The displayed shot expectation is value × make probability × (1 − turnover probability), before separate foul, block and rebound branches.
- Shooting whistles start at .176 inside, .022 from three and .065 on pull-ups. Blocks depend on location and defender block rating. Free throws use the smoothed rate minus .0006 per missing energy point. Offensive rebounds start at .258 plus .003 per rebounding rating gap and .03 against pressing, bounded to .11–.42. Rebounder weights use the relevant rebound rating squared. A different handler earns an assist on makes with probability .72 + .0015 × passing.
- Active energy drain scales with seconds × .033 × (1.9 − stamina / 100) and workload. Bench recovery is .065 per second, with extra rest during breaks and timeouts. Energy stays in 0–100. Live odds use the score gap scaled by 1.12 × sqrt(seconds left / 15 + 1) with a diminishing opening estimate. Replays read the actual recorded events, player attributes, coaching changes, clock and score rather than sampling new outcomes.
- Elo starts at 1000. Expected A = 1 / (1 + 10^((B − A) / 400)). Ranked delta = round(K × (result − expected)), with the opposite delta for B. Friendly delta is zero. A unique result per match and coach and an insert trigger award once. Weekly rankings use seven days of net change and the season begins October 1 UTC.

## Tests and measurements · initial baseline before the continuation log

- The Node suite covers the local HTTP/WebSocket upgrade and two independent authenticated clients, failed origin/session checks, reconnect, social state, blocks, invites, timers, roster/cap constraints, draft recovery, coaching, spectators, ranked pairing, Elo configuration and duplicate results. Test accounts and the signup mock are confined to temporary test data.
- 100 seeded 4 × 12-minute regulation games averaged 108.535 points and 96.985 possessions per team, 46.7% FG and 33.6% 3PT. A second run with identical starting state reproduced each event. The replay box score for every athlete matched the authoritative box score. Coverage includes clock and point totals, lineup size, 14-second resets, energy bounds and sampled court coordinates. Overtime is exercised separately.
- Headless Edge with two isolated browser sessions at 1280 × 720 and 390 × 830, light and dark, covered saving a preset, invitations, 16 picks, intro, coaching, cameras, reconnect, matching finals and replay controls. One desktop Broadcast sample recorded 367 court draw submissions over 6.10 seconds, about 60 per second. This measures CPU draw submission during a short active interval. Actual display FPS, sustained performance, latency and battery life on physical devices remain unmeasured.
- Local Wrangler with isolated D1, KV and R2 applied migrations 0001–0005. Two players and one read-only spectator finished a Random Battle at 9–10. R2 playback returned the same score and 21 events. Production accounts, provider quotas and remote storage were untouched.

## Remaining limitations and release checks

1. The archived season is partial. Only one game in this snapshot supplies recent form. Historical portraits can fall back to initials. Additional season archives and broader calibration are needed for stronger estimates.
2. The court visualizes authoritative possession events with stylized athletes, collision avoidance, rim response and sound. Physics, officiating and substitution rules are approximations. Low graphics or unavailable WebGL uses a 2D tactical court.
3. Online means a connected Arena session. Presence and social updates target affected users, but the single hub uses an in-memory queue and publishes public match changes more broadly. A hub restart can require re-queueing. Measure sustained load and D1 costs before public launch. Session and block checks for idle spectators run on heartbeat.
4. Verify physical devices, sustained performance on slow networks and recovery across Worker upgrades. Confirm the private R2 bucket policy, deletion queue and retention on staging. No live migration or production deployment has been performed. The site-wide automated suite does not cover every non-Arena page manually.

## File inventory

Changed files

- backend/server.js, backend/services/users.service.js, backend/routes/account.routes.js
- frontend/index.html, frontend/js/app.js, frontend/js/components/Header.js
- frontend/pages/data-explorer/nba-platform.js, frontend/pages/membership/club.js
- cloudflare/worker.js, wrangler.json, package.json, package-lock.json

New files

- backend/arena/ — hub.js, local.js, ratings.js, room.js, simulation.js, store.js, transport.js
- backend/tests/ — arena.test.js, arena-socket.test.js
- cloudflare/arena/object.js, migrations/0005_arena.sql
- frontend/pages/arena/ — ArenaHome.js, Broadcast.js, Draft.js, Friends.js, LiveMatch.js, MatchStats.js, MultiplayerClient.js, arena.css, court.js, model.js, motion.js, portrait.js, renderer.js, sound.js, ui.js
- PROGRESS.md

## Continuation log

### Phases 1 and 2 · verification and presence

Verified the integrated route, migration and room architecture with the original 53 passing tests, a two-session draft and a separate local Worker match with a spectator. Scoped invitations, social actions, presence changes and queue changes to affected connections. Added recovery for disconnected queues and closed rooms, periodic full room snapshots every 24 plays and explicit release of the completed room socket. A 32-session isolated hub test confirmed that an invitation and cancellation sent no extra home snapshots to the 30 unrelated users. All nine simulation and hub tests passed. Room creation, public live listings and results still require broader updates.

### Phase 3 · player coverage and pricing

Expanded the default catalog from 175 to 186 distinct players by including 11 combined multi-team records as TOT. They do not earn a fictitious shared-club bonus. Each card has a ratings breakdown. The optional ARENA_SEASON selects the year of a complete 30-feed archive on both runtimes. Import additional authorized snapshots with scripts/import-nba-snapshot.mjs and a new numbered migration named NNNN_nba_snapshot_YYYY.sql. The checked-in data covers 2025–26. Choose the season before starting games and keep it fixed while drafts are active. The KV key includes season and catalog version.

For up to five latest completed games in that archive, only verified scoring totals enter the form adjustment. The current archive provides one game and 15 matching athletes. The adjustment in millions is .35 × (archived points − season PPG × games) / (games + 4), limited to ±3, applied before salary rounding. The date and sample size appear on the card. Missing form is neutral. Verified all nine hub/simulation tests, including all five salary caps, unique IDs and archived performances. No new provider requests.

### Phase 4 · rules, calibration and movement

Version 2 records the season, starting energy and foul counts. Repeated efforts drain extra energy, fatigue affects defense, movement and rebounding. A sixth foul triggers replacement when possible. The game awards an extra penalty attempt if no legal reserve remains, preserving five active players. Final decisive shots and final odds follow actual scoring.

The unweighted points-for mean across the 30 archived standings records is 115.61. A +0.14 shot log-odds intercept brought the default random-lineup sample closer to that reference. With the new roster and every previous play carried into the next, 100 seeded regulation games yielded 114.02 points and 96.88 possessions per team, 49.0% FG and 36.6% 3PT. This is a single calibration target, not out-of-sample validation.

Motion uses 80 fixed path intervals per possession with interpolation, an iterative separation constraint, transition lanes, planned pressure, screen and cut actions, measured velocities and energetic effort. Throws use gravity at 32.174 ft/s² with flight times mapped to the recorded clock. Added bank, carom, bounce and free-throw formations. All 11 core tests passed, including 31 samples per event across a full game checking positions, distances, ball height, rim contact and continuity across play boundaries. The visual response remains an approximation of the recorded events.

### Phase 5 · broadcast and controls

Added a synchronized ten-second court reveal, staggered static starters, team-colored lighting, reduced-motion handling, dynamic nets, contact shading, floor reflections, hand and slide poses, and small camera emphasis. Tracking offers lane, spacing and shot overlays. Wide screens show a collapsible report next to the court. Small screens retain the coaching sheet. The energy list and substitution controls use the current lineup.

Verified the Broadcast, Courtside and Tactical views in two isolated browser sessions, including a timeout, spacing view and mid-match reload. The new WebGL pass measured 259 court submissions over 4.30 seconds. Desktop and mobile statistics stayed connected after a reload. No real signup SMS was used.

### Phase 6 · live review, statistics and replay access

Added a local slow-motion replay of a completed possession. Back to live returns to the authoritative timeline while the opponent continues playing. Key plays show a brief statistics strip. Archived playback now uses a continuous monotonic clock, including pause, rate changes and quarter jumps. Added tests for private replay delivery, blocks, deletion and queued storage cleanup.

Verified with two isolated Edge sessions on the Node server. Completed 16 picks, reviewed a first-quarter play at 0:37, returned to live, checked energy, coaching and reconnection, and finished 11–9. Checked Tactical fallback and archived playback through Q3. Broadcast submitted 318 draws over 5.28 seconds. All 12 targeted Arena tests passed.

### Phase 7 · audio, small screens, performance and integration

Completed the local implementation and test pass for phases 1–7. Sound stays off until enabled. Dribbles and bounce passes follow ball movement. Blocks, rim, filtered net swishes, whistles, shot-clock warnings and free throws use the same timeline as playback. Steals no longer trigger rim sounds. The motion sampler retains a maximum of four possession tracks and reconstructs older ones on seek. Small-screen camera and control buttons now occupy the row and have a 44px minimum height. Socket handling drops pending work on disconnect and checks input size before allocating encoded data.

- Full local suite passed 60/60, including 900 jersey pairings, audio timing, revoked sessions, malformed messages, binary input, UTF-8 packet length and burst limits. The real Node upgrade and reconnect tests use isolated accounts.
- Two new Edge sessions completed a 16-pick game with opt-in Web Audio, a first-quarter cutaway, a reload, matching 11–12 finals, pause and Q3 playback. Document widths matched 320 and 390 CSS pixels. The 1280 × 720 Broadcast sample measured 318 submissions over 5.284 seconds, approximately 60 per second. This checks submission timing and Web Audio node creation, not physical GPU frame presentation or speaker quality.
- A separate local Worker test finished 11–14 for both coaches and a spectator. The R2 replay returned all 22 recorded plays and the same final score. All test fixtures stayed outside production storage.

## Replay Studio
- Phase 1 complete. Inspected the reference, navigation, themes, shared Live engine and provider cache. Saved replay-before.tar.gz. Indexed provider events and per-play snapshots. Detroit at Atlanta, 2026-12-23 ET, 457 plays, 102–129. All ten slots unique throughout. Compared 13 player statistics with Game Summary with no differences.
- Phase 2 complete. Cached projected floor, team palettes, active marker picking, tactical overlays and coordinate-only heatmap. Checked finite motion and ten slots every 200 ms over the cached game.
- Phase 3 implemented. Library, on-demand quarter scores, hidden scores, studio, player focus, five analysis views, clip filters, fullscreen, timeline and responsive styles connected. Live Game Center retains its original engine.
- Phase 4 verified on local Node with isolated SQLite cache and Edge. Tested 320/375/390/430/768/1024/1280/1440/1920 widths and 844 × 390 fullscreen. Tested filtering, hide scores, retries, transport, heatmap seek, player selection, analysis tabs, fullscreen, appearance changes and cleanup. No browser exceptions. No extra NBA reads during playback. The featured headshots did not complete loading from the NBA CDN in this run. Team logos rendered.
- Detroit–Atlanta has 30 events with lineup changes. All 457 score pairs matched, with five unique players per side at every event. Player counting stats, minutes rounded to seconds, team totals, and the final result matched. Reconstructed plus/minus differed for 12 players by 1–3 points. The Lineups tab marks estimates with ~ and uses official final plus/minus when available. Analytics lists discrepancies. Shot clock and timeouts are only shown when supplied. Replay time includes presentation intervals for simultaneous events.
- Run with node server.js and open /#replays. Backend tests include replay-studio.test.js. Screenshots are in data/previews/replay. No remote changes.
