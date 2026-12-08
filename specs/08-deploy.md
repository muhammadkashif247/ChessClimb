# 08 — Free production deploy

> **Superseded in part by [09-vercel-byok.md](09-vercel-byok.md)**: engine pool, jobs, server LLM calls, quotas and VM deploy are replaced by the browser engine, browser-driven sync/analysis and BYOK AI. Where this file and spec 09 disagree, spec 09 wins.

## Target ($0)
- **Oracle Cloud Always Free:**
  - Ampere Arm VM (2 OCPU / 12 GB, Ubuntu 24.04);
  - runs Docker with `api` (plus Stockfish), `web` and `caddy`;
  - Oracle reclaims idle VMs (<20% CPU for 7 days). The background analysis and scheduler keep some
    load, but also keep the README note on how to re-create the VM.
- **Neon free Postgres** (1 GB): `DATABASE_URL` with `sslmode=require`. Migrations run on API start.
- **Cloudflare:** DNS for the user's domain, proxied (orange cloud), SSL mode "Full (strict)". Caddy
  gets a Let's Encrypt cert through HTTP-01 (or Cloudflare origin cert if HTTP-01 is blocked by the
  proxy: turn the proxy off for the first issue).
- **Groq key** (and optionally OpenRouter) set in the VM `.env`.

## Files (`deploy/`)
- `docker-compose.prod.yml`:
  - `api`: build `apps/api`, `env_file: .env`, restart always, healthcheck `/healthz`, no published port;
  - `web`: build `apps/web`, env `RUST_API_URL=http://api:8080`, no published port;
  - `caddy`: `caddy:2`, ports 80/443, `Caddyfile`, volumes for data/config.
- `Caddyfile`: `{$DOMAIN} { encode zstd gzip; reverse_proxy web:3000 }`. Security headers: HSTS,
  `X-Content-Type-Options`, `Referrer-Policy strict-origin-when-cross-origin`, and a CSP allowing self
  plus `images.chesscomfiles.com` for avatars.
- `.env.prod.example`: `DOMAIN, DATABASE_URL, GROQ_API_KEY, OPENROUTER_API_KEY, OPENROUTER_MODELS, CHESSCOM_USER_AGENT, APP_ENV=prod, ENGINE_POOL_SIZE=2` (2-OCPU VM; analysis leases the engine per position so interactive requests interleave).
- `deploy.sh <ssh-host>`: idempotent.
  - `ssh host 'cd ~/chessclimb && git pull && docker compose -f deploy/docker-compose.prod.yml up -d --build'`
  - Then `curl -fsS https://$DOMAIN/api/healthz`.
- `bootstrap.sh`: first-time VM setup, run by the user over ssh.
  - installs Docker;
  - opens ports 80/443 in iptables (Oracle images block them by default) and reminds the user to add
    an ingress rule in the VCN security list;
  - clones the repo.
- `import-puzzles.sh`: downloads `lichess_db_puzzle.csv.zst` on the VM and pipes it through the
  importer once.
- `backup.sh` + cron line: nightly `pg_dump $DATABASE_URL | gzip > ~/backups/$(date +%F).sql.gz`,
  keeping 7.
- The BFF also exposes `GET /api/healthz`, which proxies the Rust health check.

## Security checklist (Sonnet reviews these)
- Only ports 80 and 443 are open; the API and Postgres are never published.
- `APP_ENV=prod` refuses `AUTH_DEV_BYPASS=1` and the test-only endpoints.
- `/v1/auth/*` is rate-limited per real client IP (Caddy sends `X-Forwarded-For`; Cloudflare sends
  `CF-Connecting-IP`, so prefer it).
- Cookie `Secure`, `HttpOnly`, `SameSite=Lax`. Every query is user-scoped.
- No secrets in the image or the repo; `.env` is mode 600.
