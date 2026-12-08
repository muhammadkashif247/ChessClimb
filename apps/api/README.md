# ChessClimb API

Rust (Axum 0.8) API. Local dev serves it with `cargo run --bin api`. On Vercel it is one
catch-all function, `api/main.rs`, and `vercel.json` rewrites every path to it.

## Environment
- `DATABASE_URL`: Postgres 16 (Neon pooled URL on Vercel). Required.
- `DB_MAX_CONNECTIONS`: pool size, default 5 (use 2 on Vercel).
- `APP_ENV`: `dev`, `test` or `prod`.
- `API_SHARED_SECRET`: the BFF sends it as `X-Api-Secret`. Required when `APP_ENV=prod`.
- `CRON_SECRET`: Vercel Cron sends it as `Authorization: Bearer`. Required when `APP_ENV=prod`.
- `BIND_ADDR`, `CHESSCOM_BASE_URL`, `CHESSCOM_USER_AGENT`, `AUTH_DEV_BYPASS`, `SYNC_INTERVAL_HOURS`: see `src/config.rs`.

## Migrations
Vercel never migrates on cold start. Run the migrations by hand or in CI:

```bash
DATABASE_URL=postgres://... cargo run --bin migrate
```

It prints the versions applied by this run. `cargo run --bin api` still migrates on start.

On Neon, `cargo run --bin migrate` must use the DIRECT (non-pooled) connection string. The deployed
function uses the pooled one, with `DB_MAX_CONNECTIONS=2`.

## Checks
```bash
cargo test
cargo clippy --all-targets -- -D warnings
cargo build --bin main
```
