# ChessClimb — project rules

A free, ad-free chess training PWA that syncs chess.com games and coaches players up a rating ladder.
Specs live in `specs/`. **They are the source of truth: read `specs/00-overview.md` first, and the
spec for the area you touch.** `specs/api-contract.md` is the only definition of the HTTP API.

## Model roles (mandatory)
- **Opus: planning and assigning only.** The main session writes specs, task briefs and the contract,
  starts agents, merges and runs checks. Opus never writes feature code and is **never** used as a
  subagent model.
- **Haiku: all coding.** Every task that creates or edits code, config, data or fixtures runs in a
  subagent with `model: "haiku"`.
- **Sonnet: review and testing.** Every review, test-writing and test-running task runs in a subagent
  with `model: "sonnet"`. Sonnet reports findings; Haiku fixes them.
- Always set `model` explicitly on every Agent call. Never use `opus` for a subagent.
- Work in waves (specs/07-build-plan.md):
  - up to 3 Haiku tasks in parallel, each with **owned paths that don't overlap**;
  - then one Sonnet review;
  - then Haiku fixes;
  - green tests;
  - commit.

## Engineering rules
- YAGNI and KISS. Build exactly what the spec says; no extra abstractions, no stubs or TODOs left
  behind.
- One responsibility per file. Files stay at about 200 lines or less.
- Stockfish supplies every chess fact. The LLM only explains supplied facts, and its output is
  validated (specs/03).
- chess.com calls are serial, use ETag caching, and send a User-Agent. Never copy chess.com art,
  sounds or labels.
- Every DB query on user data is scoped by `user_id`. Every `/v1` route except auth and health needs
  `AuthUser`.
- No secrets in code or git. Config comes from env (`.env.example` lists every variable).
- **BYOK AI only.** The user's Groq/OpenRouter key lives in their browser (localStorage `ccai:`) and is
  sent only to the provider. It must never reach the BFF, the API or logs. ChessClimb has no AI key.
- Non-trivial logic ships with a test in the same task.

## Stack
- `apps/api`: Rust stable, Axum 0.8, sqlx 0.8 with runtime queries (`query_as::<_, T>`, no `query!`
  macros), tokio, reqwest (rustls), shakmaty. Runs on Vercel as one Rust function (`vercel_runtime`);
  no engine, no job worker on the server (spec 09).
- Stockfish runs in the browser (WASM lite single-threaded, Web Worker).
- `apps/web`: Next.js 15 App Router, TypeScript strict, Tailwind 4, react-chessboard, chess.js, pnpm. Vercel.
- `e2e`: Playwright and Node mock servers. Postgres 16 (Neon in prod). Docker Compose for local DB and E2E mocks.

## Commands
```bash
docker compose up -d db                               # dev database
cd apps/api && cargo run                              # API on :8080
cd apps/api && cargo test                             # Rust tests
cd apps/web && pnpm dev                               # web on :3000
cd apps/web && pnpm test && pnpm build                # web tests + build
docker compose --profile test up -d --build           # full test stack with mocks
cd e2e && pnpm playwright test                        # E2E (mobile + desktop)
```
