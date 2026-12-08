# 01 — Rust API: modules, schema, auth, sync, jobs

> **Superseded in part by [09-vercel-byok.md](09-vercel-byok.md)**: engine pool, jobs, server LLM calls, quotas and VM deploy are replaced by the browser engine, browser-driven sync/analysis and BYOK AI. Where this file and spec 09 disagree, spec 09 wins.

## Config (env, `src/config.rs`)
| Var | Default | Notes |
|---|---|---|
| `APP_ENV` | `dev` | `dev`, `test` or `prod`. In `prod`, refuse to start if `AUTH_DEV_BYPASS=1`. |
| `BIND_ADDR` | `0.0.0.0:8080` | |
| `DATABASE_URL` | — | required |
| `CHESSCOM_BASE_URL` | `https://api.chess.com` | E2E points this at the mock |
| `CHESSCOM_USER_AGENT` | `ChessClimb/0.1 (+https://github.com/; contact via site)` | |
| `STOCKFISH_PATH` | `stockfish` | |
| `ENGINE_POOL_SIZE` | `1` | number of Stockfish processes |
| `ANALYSIS_DEPTH` | `12` | E2E uses `6` |
| `LLM_BASE_URL_GROQ` | `https://api.groq.com/openai/v1` | |
| `LLM_BASE_URL_OPENROUTER` | `https://openrouter.ai/api/v1` | |
| `GROQ_API_KEY`, `OPENROUTER_API_KEY` | empty | a provider with an empty key is skipped |
| `GROQ_MODELS` | `openai/gpt-oss-20b,openai/gpt-oss-120b` | tried in order |
| `OPENROUTER_MODELS` | empty | comma list of `:free` model ids |
| `LLM_DAILY_BUDGET` | `800` | global requests per UTC day |
| `COACH_DAILY_LIMIT` | `30` | per user |
| `AUTH_DEV_BYPASS` | `0` | `1` skips the location-code check (dev only) |
| `SYNC_INTERVAL_HOURS` | `6` | |

## Module map (`apps/api/src`)
Each file stays at about 200 lines or less. One responsibility per module.
- `main.rs`: load config, connect pool, run migrations, spawn the job workers and the scheduler,
  serve the router.
- `state.rs`: `AppState { db, cfg, http, engine, llm }` (Clone, Arc inside).
- `error.rs`: `AppError` → JSON `{ "error": { "code", "message" } }` with the HTTP status.
- `routes/`: one file per area, all mounted under `/v1`. Handlers stay thin and call services.
- `auth/`: verification codes, sessions, `AuthUser` extractor (Bearer token → user).
- `chesscom/`: HTTP client (serial, ETag, backoff) and DTOs for profile, stats and month games.
- `sync/`: full-history and incremental sync job, PGN → `games` row.
- `stats/`: all-games statistics (no engine).
- `engine/`: Stockfish UCI driver and pool.
- `analysis/`: per-game analysis job, labels, tags, weakness profile.
- `goals/`: ladder, weekly goals, goal evaluation, daily plan.
- `puzzles/`: selection, attempts, SRS, puzzle rating, own-blunder puzzle creation, safety drill.
- `scenarios/`: scenario extraction, runs vs the engine.
- `openings/`: repertoire loading, drill, deviation detection.
- `lessons/`: topics, generation and validation, progress.
- `llm/`: OpenAI-compatible client, provider fallback, cache, budget.
- `coach/`: blunder explanations, debriefs, chat.
- `jobs.rs`: queue API (`enqueue`, `claim`, `complete`, `fail`) and the worker loop.
- `bin/import_puzzles.rs`: Lichess CSV (stdin) → `puzzles` table via `COPY`.

## Database schema (`migrations/0001_init.sql`)
```sql
create extension if not exists pgcrypto;

create table users (
  id uuid primary key default gen_random_uuid(),
  chesscom_player_id bigint not null unique,
  username text not null,                -- lowercase
  avatar_url text,
  game_rating int,                       -- primary time class, refreshed on sync
  primary_time_class text,               -- 'rapid' | 'blitz' | 'bullet' | 'daily'
  puzzle_rating real not null default 1000,
  created_at timestamptz not null default now(),
  last_synced_at timestamptz,
  sync_state jsonb not null default '{}'  -- {status, months_done, months_total, games_total}
);
create table sessions (
  token_hash bytea primary key,          -- sha256(token)
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null
);
create table verifications (
  id uuid primary key default gen_random_uuid(),
  username text not null, player_id bigint not null,
  code text not null, expires_at timestamptz not null, used boolean not null default false
);
create table archives (
  user_id uuid references users on delete cascade, url text,
  etag text, last_modified text, fetched_at timestamptz, complete boolean not null default false,
  primary key (user_id, url)
);
create table games (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  chesscom_uuid text not null, url text not null,
  time_class text not null, time_control text not null, rules text not null, rated boolean not null,
  end_time timestamptz not null,
  color text not null,                   -- 'white' | 'black'
  my_rating int not null, opp_rating int not null, opp_username text not null,
  result text not null,                  -- 'win' | 'loss' | 'draw'
  my_result_code text not null, opp_result_code text not null,  -- chess.com codes
  opening text,                          -- from ECOUrl slug, first 4 tokens, '-'→' '
  moves_uci text[],                      -- all plies; null once pruned (outside the newest 100)
  my_clocks real[],                      -- my remaining seconds after each of my moves; null once pruned
  my_times real[],                       -- seconds spent per my move; null once pruned
  ply_count int not null,
  analysis_status text not null default 'none',  -- none|queued|done|failed|skipped
  analysis_depth int,
  reviewed_at timestamptz,               -- user opened the review page
  unique (user_id, chesscom_uuid)
);
create index on games (user_id, end_time desc);
create table move_analysis (            -- only the user's moves
  game_id uuid references games on delete cascade, ply int,   -- 0-based ply index
  fen_before text not null, played_uci text not null, played_san text not null,
  best_uci text not null, best_san text not null, pv_san text[] not null,
  cp_before int, mate_before int, cp_after int, mate_after int,  -- user (mover) POV
  win_before real not null, win_after real not null,
  label text not null,                   -- best|good|inaccuracy|mistake|blunder
  time_spent real,
  primary key (game_id, ply)
);
create table game_tags (
  game_id uuid references games on delete cascade, tag text not null,
  ply int not null default -1,           -- -1 = whole-game tag
  detail jsonb, primary key (game_id, tag, ply)
);
create table engine_cache (
  fen text, depth int, best_uci text not null, cp int, mate int, pv_uci text[] not null,
  primary key (fen, depth)               -- fen without halfmove/fullmove counters
);
create table profiles (
  user_id uuid primary key references users on delete cascade,
  all_games jsonb not null, weakness jsonb not null, computed_at timestamptz not null
);
create table ladder (
  user_id uuid primary key references users on delete cascade,
  time_class text not null, start_rating int not null, target_rating int not null,
  started_at timestamptz not null default now()
);
create table goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  week_start date not null, kind text not null, params jsonb not null,
  title text not null, progress int not null default 0, target int not null,
  status text not null default 'active'  -- active|done|expired
);
create table puzzles (
  id text primary key,                   -- lichess id, or 'own-'||uuid
  source text not null,                  -- lichess|own
  fen text not null, moves text[] not null,  -- uci; lichess: moves[0] is the setup move
  has_setup boolean not null, rating int not null, themes text[] not null,
  popularity int not null default 0,
  user_id uuid references users on delete cascade, game_id uuid, ply int
);
create index on puzzles (rating);
create index on puzzles using gin (themes);
create index on puzzles (user_id) where user_id is not null;
create table puzzle_attempts (
  user_id uuid references users on delete cascade, puzzle_id text, solved boolean not null,
  ms int not null, rating_before real not null, rating_after real not null,
  created_at timestamptz not null default now()
);
create table srs_items (
  user_id uuid references users on delete cascade,
  kind text, item_id text,               -- kind: puzzle|opening_line|drill
  ease real not null default 2.5, interval_days real not null default 0,
  reps int not null default 0, due_at timestamptz not null,
  primary key (user_id, kind, item_id)
);
create table scenarios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade, game_id uuid not null, ply int not null,
  fen text not null, theme text not null,     -- dont_resign|convert|opening_trap|missed_win
  objective text not null,                    -- hold|convert|survive|win
  start_cp int, unique (user_id, game_id, ply)
);
create table scenario_runs (
  id uuid primary key default gen_random_uuid(),
  scenario_id uuid not null references scenarios on delete cascade,
  user_id uuid not null references users on delete cascade,
  fen text not null, moves_uci text[] not null default '{}', engine_skill int not null,
  status text not null default 'active',      -- active|passed|failed
  final_cp int, debrief jsonb, created_at timestamptz not null default now()
);
create table lessons (
  id text primary key, band text not null, topic text not null,
  content jsonb not null, model text not null, created_at timestamptz not null default now()
);
create table lesson_progress (
  user_id uuid references users on delete cascade, lesson_id text, completed_at timestamptz,
  quiz_score int, primary key (user_id, lesson_id)
);
create table llm_cache (key text primary key, kind text not null, response jsonb not null,
  created_at timestamptz not null default now());
create table llm_usage (day date, user_id uuid, kind text, count int not null default 0,
  primary key (day, user_id, kind));    -- user_id = '00000000-…' for the global row
create table coach_messages (
  id bigserial primary key, user_id uuid not null references users on delete cascade,
  role text not null, content text not null, created_at timestamptz not null default now()
);
create table jobs (
  id bigserial primary key, kind text not null, payload jsonb not null default '{}',
  user_id uuid references users on delete cascade, priority int not null default 100,
  status text not null default 'queued', attempts int not null default 0,
  run_after timestamptz not null default now(), locked_at timestamptz, error text,
  created_at timestamptz not null default now()
);
create unique index jobs_one_active on jobs (kind, user_id) where status in ('queued','running');
create index on jobs (status, priority, run_after);
```

## Auth
1. `POST /v1/auth/start {username}`
   - Fetch `/pub/player/{username}`. A 404 gives `unknown_user`.
   - Create a verification with code `climb-` + 6 random `[a-z0-9]`, expiring in 30 min.
   - Return `{verification_id, code, username, instructions}`.
2. The user pastes the code into the chess.com profile **Location** field.
3. `POST /v1/auth/verify {verification_id}`
   - Fetch the profile again with `Cache-Control: no-cache` and no ETag.
   - The code must be in `location`, unless `AUTH_DEV_BYPASS=1`.
   - On success:
     - upsert the user by `player_id` (the username may change),
     - create a session (32 random bytes, base64url; store the sha256; expires in 30 days),
     - enqueue `sync_full` if the user is new,
     - return `{token, user}`.
   - Otherwise return 400 `code_not_found`.
4. `AuthUser` extractor: `Authorization: Bearer <token>` → hash → session not expired → user.
   Otherwise 401.
5. `POST /v1/auth/logout` deletes the session. `DELETE /v1/me` deletes the user (cascade).
6. Rate limit `/v1/auth/*` per IP with `tower_governor`: 10 requests per minute. Read the IP from
   `X-Forwarded-For` (first hop) when behind the proxy.

## chess.com client (`chesscom/`)
- One `tokio::sync::Mutex` guards all outbound calls, so requests are **serial process-wide**.
  Wait at least 300 ms between requests.
- Send the `User-Agent` from config. Archive URLs come back absolute (`https://api.chess.com/...`):
  rewrite the origin to `CHESSCOM_BASE_URL`.
- Send `If-None-Match` and `If-Modified-Since` from `archives`. A 304 means skip.
- 429 or 5xx: back off 2 s, 4 s, 8 s, then fail the job (it retries later).
- DTOs: profile (`player_id, username, avatar, location, joined`), stats (`chess_rapid|blitz|bullet|daily .last.rating`,
  `tactics.highest.rating`), month games (`url, pgn, time_control, end_time, rated, uuid, time_class, rules, white{username,rating,result}, black{...}, eco`).

## Sync (`sync/`)
- **`sync_full {user_id}`:** fetch archives → for each month, oldest first:
  - fetch it,
  - upsert games (`on conflict do nothing`),
  - mark the archive `complete = true` if the month is before the current UTC month,
  - update `users.sync_state` = `{status:'syncing', months_done, months_total, games_total}`.
  - At the end:
    - refresh stats (`game_rating`, `primary_time_class` = the time class with the most games among
      the latest 100; `puzzle_rating` = tactics highest if the user has no attempts yet),
    - set `sync_state.status='done'` and `last_synced_at`,
    - enqueue `compute_stats`, then `analyze_latest`.
- **`sync_incremental`:** same, but skip archives with `complete = true`. The scheduler enqueues it
  for every user whose `last_synced_at` is older than `SYNC_INTERVAL_HOURS`. `POST /v1/sync` enqueues
  it now (the unique index blocks duplicates, so return 202 either way).
- **PGN → row:**
  - parse the movetext with SAN → shakmaty → UCI,
  - read `[%clk h:mm:ss(.f)]` comments,
  - `my_times[i] = prev_clock - clock + increment` (the time control `"600+5"` gives increment 5),
  - store the metadata row and moves for all games; the PGN text itself is not stored.
  - only the newest 100 `rules == 'chess'` games are queued for analysis; the rest get `skipped`.
  - the daily cron prunes moves, clocks and `move_analysis` outside each user's newest 100 (spec 02).
- **Opening:** `ECOUrl` slug after `/openings/` → first 4 `-`-separated tokens → joined with spaces.

## Jobs (`jobs.rs`)
- **Claim:** `update jobs set status='running', locked_at=now(), attempts=attempts+1 where id = (select id from jobs where status='queued' and run_after<=now() order by priority, id for update skip locked limit 1) returning *`.
- **Workers:** `N = ENGINE_POOL_SIZE + 1` tokio tasks loop on claim; sleep 1 s when the queue is empty.
- **Failure:** `status='queued'`, `run_after = now() + 2^attempts minutes`. After 5 attempts → `failed`.
- **Crash recovery:** on startup, requeue `running` jobs whose `locked_at` is more than 15 min old.
- **Priorities:** `sync_*` 10, `compute_stats` 20, `analyze_latest` 30, `refresh_goals` 40,
  `generate_lesson` 50, `analyze_background` 200.
- **Fairness:** `analyze_latest` analyses games one by one. Every 5 games it re-enqueues itself with
  the remaining ids, so users take turns.

## Scheduler
A tokio interval every 10 min that enqueues:
- `sync_incremental` for stale users,
- `refresh_goals` for users whose current week has no goals.
