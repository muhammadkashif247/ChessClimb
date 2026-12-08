# 06 — Testing and E2E

> **Superseded in part by [09-vercel-byok.md](09-vercel-byok.md)**: engine pool, jobs, server LLM calls, quotas and VM deploy are replaced by the browser engine, browser-driven sync/analysis and BYOK AI. Where this file and spec 09 disagree, spec 09 wins.

## Layers
| Layer | Tool | Where | What |
|---|---|---|---|
| Rust unit | `cargo test` | next to the code (`#[cfg(test)]`) | win% formula, labels, every tag rule with hand-built FENs, SAN/clock parsing, SRS, Elo, ladder target, goal templates, LLM SAN-validation, repertoire legality |
| Rust integration | `cargo test --test '*'` + testcontainers Postgres | `apps/api/tests/` | migrations run; auth start→verify against a wiremock chess.com; sync with ETag/304; job claim with SKIP LOCKED in two tasks; puzzle selection SQL |
| Engine tests | needs `stockfish` on PATH, otherwise skipped with a message | `apps/api/tests/engine.rs` | analyse the start position; mate-in-1 FEN gives mate 1; `play` returns a legal move |
| Web unit | Vitest + Testing Library | `apps/web/**/*.test.ts(x)` | `lib/chess.ts`, Board move validation, offline queue, API types guard |
| E2E | Playwright | `e2e/tests/` | full journeys on the docker test stack |

Rule: non-trivial logic ships with a test in the same task. No snapshot tests.

## Test stack (`docker compose --profile test up -d --build`)
Services: `db`, `api` (APP_ENV=test, ANALYSIS_DEPTH=6), `web`, `mock-chesscom`,
`mock-llm`, and `seed` (imports `e2e/fixtures/puzzles.csv`).

### `e2e/mock-chesscom/server.mjs` (Node 22, no dependencies)
- Serves `/pub/player/{u}`, `/stats`, `/games/archives` and `/games/{yyyy}/{mm}` from
  `e2e/fixtures/chesscom/{u}/…json`.
- Sends `ETag` (hash of the file) and answers `If-None-Match` with 304.
- Archive URLs inside the JSON use `http://mock-chesscom:8090`.
- Control endpoints for tests:
  - `POST /__control/location {username, location}` sets the profile `location` (used for verify);
  - `POST /__control/reset`.
- Fixture user `e2e_player`: 3 monthly archives, ~120 rapid 600-second games, built from
  `kashifrb`'s real games with the usernames replaced (`e2e/fixtures/build-fixtures.mjs` documents how).
  It includes at least one game each for: resigned early, failed conversion, hung piece before move 15,
  and lost on time.
- Second user `e2e_other`: 1 archive, 10 games (used for the data-isolation test).

### `e2e/mock-llm/server.mjs`
- OpenAI-compatible `POST /v1/chat/completions`.
- With `response_format.json_schema.name`, returns `e2e/mock-llm/responses/{name}.json`. The
  `move_explanation` fixture uses only the moves from the request (it echoes `played_san`/`best_san`),
  so validation passes.
- Without a schema (chat), returns `"Coach reply: " + first 40 chars of the last user message`.
- `POST /__control/fail {count}` makes the next N calls return 429, to test fallback and templates.

## Playwright (`e2e/playwright.config.ts`)
- `baseURL http://localhost:3000`.
- Projects: `mobile` (viewport 390×844, `isMobile`, `hasTouch`) and `desktop` (1440×900). Chromium only.
- `globalSetup` waits for `/healthz` and resets the mocks.
- Each test uses its own user, or resets state through the API. Tests run serially per user.

### Journeys (one spec file each)
1. `auth.spec`:
   - an unknown username shows an error;
   - start → code shown → verify without the code fails → set the location through mock control →
     verify succeeds → lands on `/onboarding`.
2. `sync.spec`: onboarding shows month progress, then analysis progress, then the continue button
   leads to `/today`. Total games = the fixture count.
3. `today.spec`:
   - the rating and the target `(floor(rating/100)+1)*100` are visible;
   - the plan items are shown;
   - the top weakness card matches `weakness.top[0]`.
4. `insights.spec`: rating history renders points; the openings table has rows; loss methods sum to
   the loss count.
5. `review.spec`: open a loss → labelled moves exist → click a blunder → Explain → the explanation
   card shows. With mock-llm failing, the template text is shown.
6. `puzzles.spec`: solve a fixture puzzle (the moves are known) → the rating changes; fail one → it
   appears again as due (move the clock via the test-only `POST /v1/__test/time-travel` endpoint,
   available only when `APP_ENV=test`).
7. `drill.spec`: answer the threat question, then play a move, then see the result.
8. `scenarios.spec`: start a scenario → play legal moves until the end → see the passed/failed result
   and the debrief.
9. `openings.spec`: the drill line plays through; a wrong move is flagged; deviations are listed.
10. `lessons.spec`: the list shows recommended topics first; open one → it is generating, then shows
    sections → complete the quiz.
11. `coach.spec`: send a message → reply shown → the remaining count goes down.
12. `goals.spec`: the ladder shows rungs including 2000 (passed + current + next 15) and this week's 4–5 goals with progress.
13. `offline.spec`: load puzzles → `context.setOffline(true)` → solve a puzzle → go back online → the
    queued attempt is synced.
14. `isolation.spec`: `e2e_other` cannot open `e2e_player`'s game id (404).
15. `pwa.spec`: the manifest loads, the service worker registers, the icons return 200.

## Commands
```bash
cd apps/api && cargo test
cd apps/web && pnpm test
docker compose --profile test up -d --build && cd e2e && pnpm playwright test
# db-test is a tmpfs: `docker compose --profile test stop` then `up -d` (plus the seed service) gives
# a fresh database. api-test runs migrations on start.
# Some specs call the API directly at RUST_API_URL (default http://localhost:8080) for test-only
# routes (/v1/__test/time-travel). api-test publishes no port, so :8080 must be an API with
# APP_ENV=test on the test DB (not a dev-mode `cargo run`), or the time-travel step gets 404.
```
