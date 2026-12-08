# 00 — Overview: ChessClimb

> **Superseded in part by [09-vercel-byok.md](09-vercel-byok.md)**: engine pool, jobs, server LLM calls, quotas and VM deploy are replaced by the browser engine, browser-driven sync/analysis and BYOK AI. Where this file and spec 09 disagree, spec 09 wins.

A free, ad-free, AI-assisted chess training site. It syncs a chess.com account, finds *why* the
player loses, and walks them up a rating ladder in small, measurable goals. Multi-user, public.

The approved plan is in `/Users/kashif/.claude/plans/brooo-first-do-and-parallel-squid.md`.
These specs are the source of truth for building it.

## First user (fixture source and acceptance target)
chess.com `kashifrb`: 972 games since 2023-01. Rapid rating is 488; the best real rating was 620 (2025-07).
All rapid games are 10-minute games. Tactics (puzzle) rating is 1316.
Known weaknesses: losing pieces early (31 of the last 97 losses ended by move 20), playing fast
(half of losses end with more than 5 of the 10 minutes unused), early resignations (47 of 97 losses),
no fixed openings.

## Data rule: all games first, the latest 100 deep
- The **first sync downloads every game** the user has ever played (every monthly archive).
- **All games:** cheap statistics with no engine (rating history, opening records, loss methods,
  clock habits, tilt).
- **Latest 100 standard-chess games:** full Stockfish analysis at depth 12. These drive the weakness
  profile, goals, daily plan, own-blunder puzzles, scenarios, drills and tutorial picks.
- **Older games:** stay as metadata rows only (date, opponent, ratings, result, opening, url, tags). They are
  never analysed, and their moves and clocks are dropped (spec 02). The PGN is not stored.

## Feature list (by wave)
| # | Feature | Spec | Wave |
|---|---|---|---|
| 1 | Login via chess.com username + profile-location code | 01 | W1 |
| 2 | Full-history sync, then incremental every 6 h | 01 | W1 |
| 3 | Engine analysis, move labels, game tags | 02 | W2 |
| 4 | All-games stats + weakness profile + dashboard | 02, 04 | W2 |
| 5 | Rating ladder + weekly goals (auto-checked) | 05 | W2 |
| 6 | Daily plan | 05 | W2 |
| 7 | Game review with AI blunder explanations | 03, 04 | W2/W3 |
| 8 | Puzzles: Lichess + own blunders, spaced repetition, puzzle rating | 05 | W3 |
| 9 | Safety-check drill | 05 | W3 |
| 10 | Game scenarios: play on vs Stockfish from your key moments | 05 | W3 |
| 11 | Your openings: what you play and where you go wrong (replaced the band repertoire) | 14 | W3 |
| 12 | Lessons (AI-written, engine-verified) + free tutorial links | 03, 05 | W3 |
| 13 | AI coach chat | 03 | W3 |
| 14 | PWA, offline puzzles, mobile-first + desktop | 04 | W1–W3 |
| 15 | Free deploy: Oracle Arm VM + Neon + Caddy | 08 | W5 |

Out of scope: full bot games, Lichess sync, browser extension, payments, ads.

## Architecture
```
Browser (Next.js 15 PWA)
  └─> Next.js server: server components + /api/* BFF route handlers; owns the session cookie
        └─> Rust API (Axum 0.8)  ──> Postgres 16 (Neon in prod)
              ├─ Stockfish process pool (UCI over tokio::process)
              ├─ chess.com client (serial requests, ETag, rate limiter)
              ├─ LLM client (Groq → OpenRouter, json_schema, cache, budget, template fallback)
              └─ Job runner (Postgres `jobs` table, SKIP LOCKED)
```
- The browser never talks to the Rust API, chess.com or an LLM directly.
- Keys live only in the Rust API's env.
- Stockfish supplies every chess fact. The LLM only turns those facts into words, and its output
  is validated (spec 03).

## Stack (pinned)
- **Rust:** stable, `axum 0.8`, `tokio`, `sqlx 0.8` (runtime queries `query_as::<_, T>`; no
  compile-time macros, so the build needs no DB), `reqwest` (rustls), `serde`, `uuid`, `chrono`,
  `sha2`, `rand`, `shakmaty`, `pgn-reader` (or a small own SAN tokenizer + shakmaty), `tower-http`,
  `tower_governor`, `tracing`, `thiserror`, `anyhow`. Dev: `testcontainers`, `testcontainers-modules`
  (postgres).
- **Engine:** Stockfish 19 (latest release, Dec 2026; local dev uses `brew install stockfish`) built from source in the API Docker image (tag `sf_19`; if the tag
  doesn't exist, use the latest `sf_*` tag).
- **Web:** Next.js 15 App Router, TypeScript strict, Tailwind CSS 4, `react-chessboard` 5, `chess.js` 1.4,
  pnpm, Vitest, Playwright.
- **Licences:** never use chess.com art, sounds or move-label glyphs. Use only our own board colours
  and labels.

## Repo layout
```
CLAUDE.md
specs/                     00–08 + api-contract.md
apps/api/                  Rust crate "api" (bins: api, import_puzzles)
  migrations/              sqlx migrations (0001_init.sql …)
  src/main.rs config.rs db.rs error.rs jobs.rs state.rs
  src/auth/ chesscom/ sync/ stats/ analysis/ engine/ goals/ puzzles/ scenarios/ openings/ lessons/ coach/ llm/ routes/
  tests/                   integration tests (testcontainers)
apps/web/                  Next.js app
data/                      lesson-topics.json, band-benchmarks.json
e2e/                       playwright.config.ts, tests/, mock-chesscom/, mock-llm/, fixtures/
deploy/                    docker-compose.prod.yml, Caddyfile, deploy.sh, backup.sh
docker-compose.yml         dev + test profile
.env.example
```

## Spec index
- 01-backend-api.md: modules, DB schema, auth, chess.com sync, jobs
- 02-analysis-engine.md: Stockfish driver, labels, tags, all-games stats, weakness profile
- 03-ai-coach.md: LLM client, prompts, schemas, validation, cache, quotas
- 04-frontend.md: routes, BFF, UI and PWA rules
- 05-goals-and-training.md: ladder, goals, daily plan, puzzles, drill, scenarios, openings, lessons
- 06-testing-e2e.md: test strategy, mocks, fixtures, Playwright journeys
- 07-build-plan.md: agent team, waves, tasks, file ownership, acceptance
- 08-deploy.md: free production deploy
- api-contract.md: every HTTP endpoint (Rust API, mirrored 1:1 by the BFF)
