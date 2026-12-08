# 09 — Vercel hosting, browser engine, BYOK AI

**This spec overrides older specs wherever they disagree** (engine pool, jobs, LLM client, quotas,
Docker/Oracle deploy). `api-contract.md` is updated to match.

## Goals
- Everything runs on Vercel (free Hobby plan) plus Neon Postgres (free).
- **BYOK always.** Each user brings their own Groq or OpenRouter key. ChessClimb never has an AI key.
  **The key never reaches any ChessClimb server**: not the BFF, not the API, not logs.
- Rule zero is unchanged: Stockfish supplies every chess fact, the AI only explains supplied facts, and
  AI output is validated before display (else the template).

## Topology
- **Two Vercel projects from one repo:**
  - `apps/web`: Next.js (framework preset).
  - `apps/api`: Rust runtime (beta).
- **Rust on Vercel:**
  - One catch-all function `apps/api/api/main.rs` (crate `vercel_runtime` 2.x with its `axum` feature).
  - It serves `chessclimb_api::routes::router(state)`, the same `Router` local dev serves with
    `cargo run --bin api`.
  - `apps/api/vercel.json` rewrites every path to that function and declares the daily cron.
- **Database:**
  - Neon. Use the pooled connection string.
  - `DB_MAX_CONNECTIONS` (default 5; set 2 on Vercel).
  - Migrations never run on cold start: run `cargo run --bin migrate` (new binary, runs `sqlx::migrate!`)
    by hand or in CI.
  - Local `cargo run --bin api` still migrates on start for convenience.
- **Access:**
  - The browser never calls the API. The Next.js BFF is the only caller.
  - Every API request except `/healthz` and the cron route must carry `X-Api-Secret: $API_SHARED_SECRET`,
    otherwise 401 `bad_secret`.
  - Required when `APP_ENV=prod`; optional (unchecked if empty) in dev and test.
  - The BFF adds the header from its own env.
- **Client IP:** the BFF reads `x-real-ip` (else the first `x-forwarded-for` hop). Vercel overwrites both
  on inbound requests. **Never `cf-connecting-ip`**, because a client can send it.
  - The BFF sends the value as the custom header `x-client-ip`, because Vercel rewrites
    `x-forwarded-for` on the API project's side.
  - The API reads `x-client-ip`, else the first `x-forwarded-for` hop in local dev. It trusts the header
    only because the secret proves the caller is the BFF.
  - With no valid IP, the auth limiter is skipped and a warning is logged. There is no shared "unknown"
    bucket.
- **Migrations on Neon:** use the direct (non-pooled) connection string for `migrate`. The deployed
  function uses the pooled one with `DB_MAX_CONNECTIONS=2`.

## Config (API)
- **Removed:** `STOCKFISH_PATH, ENGINE_POOL_SIZE, ANALYSIS_DEPTH, BACKGROUND_DEPTH, GROQ_*, OPENROUTER_*,
  LLM_*, COACH_DAILY_LIMIT`.
- **Added:**
  - `API_SHARED_SECRET` (required in prod);
  - `CRON_SECRET` (required in prod);
  - `DB_MAX_CONNECTIONS` (default 5).
- **Kept:** `APP_ENV, BIND_ADDR, DATABASE_URL, CHESSCOM_BASE_URL, CHESSCOM_USER_AGENT, AUTH_DEV_BYPASS`
  (still refused in prod), `SYNC_INTERVAL_HOURS`.
- **Web:**
  - `RUST_API_URL`, `API_SHARED_SECRET`;
  - `NEXT_PUBLIC_APP_ENV` (`test` enables the test overrides below);
  - `NEXT_PUBLIC_AI_BASE_URL_OVERRIDE` (honoured only when `NEXT_PUBLIC_APP_ENV=test`);
  - `NEXT_PUBLIC_ENGINE_NODE_SCALE` (default 1; E2E uses 0.05).

## Removed from the API
- `src/engine/` pool, UCI driver and `engine_cache`. Keep only the `Eval` type
  `{best_uci, cp, mate, pv_uci}` (raw UCI score, **side to move's view**) where analysis code needs it.
- `src/jobs/` (queue, dispatch, scheduler), `src/llm/`, all LLM calls in `src/coach/`, `tower_governor`.
- Endpoints: `POST /sync`, `POST /games/{id}/explain/{ply}`, `POST /scenario-runs/{id}/move`,
  `GET|POST /coach/messages`.
- `api generate-lessons` subcommand. The Stockfish build in `apps/api/Dockerfile` (the Docker image
  stays for local use only).

## Migration `0004_vercel.sql`
- `drop table jobs, engine_cache, llm_cache, llm_usage, coach_messages;`
- Lessons become per user:
  - `drop table lessons;`
  - `create table lessons (user_id uuid not null references users on delete cascade, id text not null,
    content jsonb not null, model text not null, created_at timestamptz not null default now(),
    primary key (user_id, id));`
  - `id` is the topic id from `data/lesson-topics.json`.
- `create table auth_attempts (key text not null, window_start timestamptz not null,
  count int not null default 0, primary key (key, window_start));`

## Later migrations
- `0005_refresh.sql`: `profiles.refreshed_at`, `games.analysed_at` (self-healing milestone refresh).
- `0006_sync_guard.sql`: `users.sync_started_at`. A `start:true` is ignored within 60 s of the last start
  or 5 min of the last completed sync, unless the last round ended in `error`.

## Abuse caps
- Puzzle attempts: at most 2000 per user per 24 h (429). `ms` is clamped to 0..600000.
- Scenario start reuses the user's active run for that scenario.
- Cron also prunes attempts older than 90 days and active runs older than 1 day.
- Auth limiter: `start` 10/min, `verify` 30/min per IP. IPv6 is keyed by /64.
- Body limits: auth 4 KB, small JSON 32 KB, bulk attempts 64 KB, lessons 64 KB, analysis 256 KB.

## Rate limit (auth only)
- `POST /auth/start` and `/auth/verify`: at most 10 per client IP per minute.
- Fixed window `date_trunc('minute', now())`, one upsert:
  `insert … on conflict do update set count = auth_attempts.count + 1 returning count`.
- Over the limit → 429 `rate_limited`.
- No other server limits: engine work runs on the user's device, and AI calls are paid by the user's
  own key.

## Cron
- `apps/api/vercel.json` crons: `{"path":"/v1/cron/daily","schedule":"0 3 * * *"}`.
- Vercel calls it with `Authorization: Bearer $CRON_SECRET`; anything else → 401.
- It deletes:
  - expired sessions and verifications;
  - `auth_attempts` older than 1 day.

## Sync (browser-driven)
`POST /sync/step {start?: bool}`:
- **`start: true` begins a round** when none is running:
  1. list archives;
  2. mark months to fetch: every month never completed, plus the current month;
  3. `sync_state = syncing`, `months_total` = count.
- **Each call:**
  - takes the user row lock with `select … for update skip locked` (busy → return the state with
    `busy: true`);
  - fetches **one** month (serial, ETag, User-Agent, existing `chesscom/` client and `sync/` storage);
  - advances `months_done`.
- **The call that finishes the last month also:**
  - runs `stats::compute_and_store`;
  - sets `sync_state = done` and `last_synced_at`;
  - marks analysis candidates (latest 100 by `end_time` = deep, the rest = background), as
    `analysis/latest.rs` did.
- Each call stays well under 10 s.
- **The web app runs the loop:**
  - onboarding page;
  - the app layout on load when `last_synced_at` is older than `SYNC_INTERVAL_HOURS` (6);
  - "Sync now".
  - It calls `start: true` once, then `{}` until `done`.

## Analysis (browser engine, server rules)
- **`GET /analysis/queue?n=3`:**
  - returns games still to analyse: deep (latest 100) first, newest first, then background;
  - each item carries `nodes`: deep 150000, background 60000.
- **The browser:**
  1. replays `moves_uci` from `start_fen` with chess.js;
  2. evaluates every position (`ply_count + 1` positions: start and after each move) with
     `go nodes N × NEXT_PUBLIC_ENGINE_NODE_SCALE`;
  3. posts them.
- **`POST /analysis/{game_id} {evals}` (server side):**
  - **Checks:**
    - the game belongs to the user;
    - `evals.len() == ply_count + 1`;
    - each `best_uci` is legal in its position (skip terminal positions);
    - `pv_uci` is truncated to 10 moves;
    - `cp` is clamped to ±10000.
  - **Terminal positions** (mate or stalemate) are re-scored by the server, as `analysis/evals.rs`
    `terminal` does.
  - **Then it runs the existing pipeline:** `moves::build` → tags → `store`. It is idempotent:
    re-posting a `done` game is a 200 no-op.
- **Inline refresh** (replaces the jobs), run in the same request:
  - **When:** when the deep games done reaches 20, 40, 60, 80, or all deep games are done.
  - **What:**
    - weakness profile;
    - `goals::refresh::run`;
    - `puzzles::training::run` (own-blunder puzzles and the drill pool);
    - `scenarios::extract::run`.
- **The runner:**
  - lives in the app layout and runs while any app page is open;
  - uses `navigator.locks.request('cc-analysis')` so only one tab works at a time;
  - shows a small progress pill ("Analysing 37/100").
- **Trust model:** a user can only write their own analysis, and nothing is shared between users.

## Browser engine (`apps/web/lib/engine/`)
- **Engine files:**
  - npm `stockfish` (nmrugg, GPL-3), the **lite single-threaded** flavour (no cross-origin isolation
    needed);
  - `scripts/copy-engine.mjs` (run by `predev` and `prebuild`) copies its `.js` and `.wasm` into
    `public/engine/` (git-ignored);
  - run inside a dedicated Web Worker.
- **API:**
  - `getEngine()` gives one shared instance with a serial queue;
  - `evaluate(fen, {nodes})` → `Eval {best_uci, cp, mate, pv_uci}`, side to move's view, parsed from
    the last `info … score` line before `bestmove` (port `engine/uci.rs` parsing and its tests);
  - `play(fen, {skill, movetime})` → `{uci}`. It sets `Skill Level`, and the next `evaluate` resets it
    to 20.
- **Interactive uses:**
  - **Drill move check:** `evaluate` the position before and after the user's move with 200k nodes.
    `move_ok` = win% drop < 10 (port `analysis/win.rs`).
  - **Scenario opponent:** `play` with `engine_skill`, 300 ms. The final eval uses 200k nodes.
  - **Coach position facts:** `{best_san, eval, pv_san}` for an optional FEN.
  - **Lesson quiz check:** `solution_uci[0]` must be legal, and within 5 win% of the best move.
- **Licence:** `/licenses` page with the Stockfish GPL-3 notice, the link
  https://github.com/official-stockfish/Stockfish and the stockfish.js source link.
- **CSP** (`next.config.ts` headers):
  - `default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self';
    connect-src 'self' https://api.groq.com https://openrouter.ai; img-src 'self' data:
    https://images.chesscomfiles.com; style-src 'self' 'unsafe-inline'; frame-ancestors 'none';
    base-uri 'self'; form-action 'self'`;
  - plus HSTS (`max-age=31536000`), `X-Content-Type-Options: nosniff`,
    `Referrer-Policy: strict-origin-when-cross-origin`;
  - in test, add the override origin to `connect-src`.

## BYOK AI (`apps/web/lib/ai/`)
- **Settings:** page `/settings/ai`. The user picks:
  - **Provider:**
    - Groq: `https://api.groq.com/openai/v1`, default model `openai/gpt-oss-20b`.
    - OpenRouter: `https://openrouter.ai/api/v1`, default model `openai/gpt-oss-20b:free`.
  - **Key and model.**
  - Stored in localStorage `ccai:settings` = `{provider, key, model}`.
  - **The `ccai:` prefix is never auto-cleared** (unlike `cc:` keys on 401).
  - **"Test key"** calls `GET {base}/models` with the key.
  - **"Remove key"** deletes it.
- **Calls:**
  - browser `fetch` straight to the provider with only `Authorization: Bearer <key>` and
    `Content-Type: application/json` (no SDK, no extra headers);
  - 30 s timeout;
  - `response_format` `json_schema` (strict) for structured kinds;
  - on a 400 that mentions `response_format`, retry once without it and parse the first JSON object
    from the text;
  - on any error, use the template.
- **Never:** send the key or the AI response through `/api/*`; log the key; put it in a URL.
  - A unit test asserts every AI fetch targets the provider origin (or the test override).
- **Kinds:** prompts, schemas, token limits and templates as in spec 03, ported to TypeScript:
  - **`explain_move`:** facts come from `GET /games/{id}/facts/{ply}`.
  - **`scenario_debrief`:** facts come from the finish response.
  - **`coach_chat`:** context comes from `GET /coach/context` plus optional browser engine facts.
    History is the last 50 in localStorage `ccai:chat`; the prompt uses the last 6.
  - **`lesson`:**
    - topic from `GET /lessons/{id}`;
    - legality checked with chess.js, quiz with the browser engine (rules from spec 03);
    - saved with `PUT /lessons/{id}`. The server re-checks: every FEN parses with shakmaty,
      `solution_uci[0]` is legal, sections ≤ 8, quiz ≤ 8, each string ≤ 2000 chars, body ≤ 64 KB.
- **Validation:** the SAN-token check from spec 03, ported exactly (same regex, same `+#` stripping).
- **Cache:** explanations and debriefs in localStorage `ccai:cache:<sha256(kind+canonical facts)>`,
  keeping at most 200 entries (drop the oldest).
- **No key:**
  - templates everywhere;
  - lessons show the topic outline, objectives and the free outside tutorials;
  - the coach page explains how to add a key.

## Tests
- **Rust:** existing analysis, goals, puzzles and scenario-rule tests stay. New tests:
  - sync step;
  - analysis submit (legality, count, idempotency, inline refresh thresholds);
  - shared-secret guard;
  - auth rate limit;
  - cron auth;
  - lesson PUT validation.
- **Web (vitest):**
  - UCI parsing;
  - win%;
  - SAN validator;
  - templates;
  - provider request shape (URL, headers; no key anywhere else);
  - key store;
  - analysis runner loop with a fake engine.
- **E2E:**
  - the mock LLM answers CORS preflights;
  - the web test build sets `NEXT_PUBLIC_APP_ENV=test`, the AI override to the mock, and node scale
    0.05;
  - a journey asserts no request to the app origin carries the AI key;
  - the BYOK journey sets a key in settings and sees an AI explanation; without a key it sees the
    template.
