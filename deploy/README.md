# ChessClimb: deploy on Vercel + Neon

Two Vercel projects from one repo, plus a Neon Postgres database. Cost: $0 on the free tiers.
Design: [specs/09-vercel-byok.md](../specs/09-vercel-byok.md). Replace `<api>` with your API project's
domain prefix and `you@example.com` with your contact.

## 1. Accounts you create
- **Vercel** (Hobby plan): sign in with GitHub, or log in with the Vercel CLI.
- **Neon** (free plan).
- **GitHub repo** holding this code (or deploy with the Vercel CLI).
- No AI key is needed. BYOK: each user adds their own Groq or OpenRouter key in Settings → AI key.

## 2. Neon database
1. Create a project and a database.
2. Copy **both** connection strings:
   - **pooled** (host contains `-pooler`): for the deployed API;
   - **direct** (no `-pooler`): for migrations and imports.
3. Keep `sslmode=require` in both.

## 3. Migrate (once per release that adds a migration)
```bash
cd apps/api && DATABASE_URL=<direct> cargo run --release --bin migrate
```
It prints the versions applied by this run. Migrations never run on cold start.

On a database that already holds games, run `VACUUM FULL games;` once after migration 0007. It reclaims the
dropped PGN space; Neon storage does not shrink otherwise.

## 4. Import puzzles (once; safe to re-run)
Keep the **direct** (non-pooled) Neon string in a shell variable, then stream the Lichess file. Nothing is
saved to disk:
```bash
read -rs DIRECT_URL   # paste the direct string, then Enter; it is not echoed
curl -sL https://database.lichess.org/lichess_db_puzzle.csv.zst | zstd -dc | DATABASE_URL="$DIRECT_URL" cargo run --release --bin import_puzzles
```
- `IMPORT_PER_BAND` (default 5000) caps puzzles per 100-point rating band (400-499 through 2300-2400).
  At the default that is about 100k rows, roughly 30 MB on Neon. Set it higher only if you have room.
- `IMPORT_MAX` (default 300000) is a hard ceiling on total rows.
- Re-running is safe: rows already present are skipped by `on conflict do nothing`.

## 5. Vercel project 1: `chessclimb-api`
1. Add New → Project, import the repo.
2. Root Directory: `apps/api`. Framework Preset: Other.
3. Environment variables (Production):

| Name | Value |
|---|---|
| `DATABASE_URL` | Neon **pooled** string |
| `DB_MAX_CONNECTIONS` | `2` |
| `APP_ENV` | `prod` |
| `API_SHARED_SECRET` | output of `openssl rand -hex 32` |
| `CRON_SECRET` | another `openssl rand -hex 32` value |
| `CHESSCOM_USER_AGENT` | `ChessClimb/1.0 (contact: you@example.com)` |

4. Deploy. Smoke test:
```bash
curl https://<api>.vercel.app/healthz
```

## 6. Vercel project 2: `chessclimb-web`
1. Add New → Project, import the same repo.
2. Root Directory: `apps/web`. Framework Preset: Next.js.
3. Environment variables (Production):

| Name | Value |
|---|---|
| `RUST_API_URL` | `https://<api>.vercel.app` |
| `API_SHARED_SECRET` | the same value as the API project |

Do **not** set `NEXT_PUBLIC_AI_BASE_URL_OVERRIDE` or `NEXT_PUBLIC_APP_ENV` in prod.

## 7. Access rules
- Do not link the API project from any public page. It rejects calls without `X-Api-Secret`
  (401 `bad_secret`), except `/healthz` and the cron route.
- The browser never calls the API. Only the web project's server code does.

## 8. Cron
`apps/api/vercel.json` defines `/v1/cron/daily` at 03:00 UTC. It deletes expired sessions and
verifications, and old rate-limit rows. Vercel sends `CRON_SECRET` automatically.

## 9. Updates
- Push to `main`: Vercel redeploys both projects.
- If the release adds a migration, run step 3 against the **direct** Neon string **before** the push
  lands in production.

## 10. Backups
- Neon free plan: check the point-in-time restore window on Neon's plan page.
- Optional manual dump: `pg_dump "<direct url>" | gzip > chessclimb-$(date +%F).sql.gz`. Keep the file
  private and out of the repo, since it contains user data.

## 11. Security checklist
- Secrets live only in Vercel environment variables, never in git or code.
- No AI key exists server-side. The key stays in the user's browser; never log it or put it in a URL.
- `AUTH_DEV_BYPASS` is never set in prod. The API refuses to boot with it when `APP_ENV=prod`.
- Verify isolation: sign up a second account and confirm it cannot see the first account's games,
  lessons or coach data.
- Only the `API_SHARED_SECRET` pair links the two projects. Rotate both values together if either leaks.

## 12. Troubleshooting
- **Rust runtime is beta.** If the API build fails, read the Vercel build log for `chessclimb-api`.
- **`/healthz` returns 404:** the rewrite in `apps/api/vercel.json` did not apply. Check that Root
  Directory is `apps/api` and that the file is committed.
- **401 `bad_secret` from the web app:** `API_SHARED_SECRET` differs between the two projects.
- **Startup error about `CRON_SECRET` or `API_SHARED_SECRET`:** a required prod variable is missing.
