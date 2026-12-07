# ChessClimb: free production deploy

Target: Oracle Cloud Always Free Arm VM (2 OCPU, 12 GB, Ubuntu 24.04) running Docker Compose with
`api`, `web` and `caddy`. The database is Neon (external). The edge is Cloudflare (proxied).
Cost: $0. Replace `<ip>`, `example.com` and `ubuntu` with your own values.

## 1. Accounts and keys
1. **Groq:** create an API key at console.groq.com. Optional: an OpenRouter key.
2. **Neon:** create a project and copy its connection string. Keep `sslmode=require`.
3. **Oracle:** create a Compute instance: shape VM.Standard.A1.Flex, 2 OCPU, 12 GB, image Canonical
   Ubuntu 24.04 (Arm), a public IP, and your SSH public key.
4. **Cloudflare:** add an A record for your domain (or subdomain) pointing to `<ip>`, proxied (orange
   cloud). Set SSL/TLS mode to **Full (strict)**.
   - If the first certificate fails, switch the record to DNS only (grey cloud) until Caddy has the
     certificate, then turn the proxy back on.
5. **Oracle VCN:** Security List, Ingress Rules: add TCP 80 and TCP 443 from 0.0.0.0/0.

## 2. Bootstrap the VM (once)
The repo must be cloneable from the VM (public, or add a deploy key first).
```bash
scp deploy/bootstrap.sh ubuntu@<ip>:
ssh ubuntu@<ip> 'bash bootstrap.sh <git-repo-url>'
ssh ubuntu@<ip> 'exit'   # log in again so the docker group applies
```

## 3. Configure
```bash
ssh ubuntu@<ip>
cd ~/chessclimb
cp deploy/.env.prod.example .env
chmod 600 .env
nano .env          # fill DOMAIN, DATABASE_URL, GROQ_API_KEY, CHESSCOM_USER_AGENT
                   # set ENGINE_POOL_SIZE=2 (2-OCPU VM)
```
`AUTH_DEV_BYPASS` must not appear in `.env`. `APP_ENV=prod` makes the API refuse to start with it.

## 4. First start
```bash
cd ~/chessclimb
docker compose --env-file .env -f deploy/docker-compose.prod.yml up -d --build
```
Always pass `--env-file .env`. Caddy reads `DOMAIN` through compose interpolation, and that comes from the root `.env`.
The first build compiles Stockfish and the Rust binaries. Expect 20 to 40 minutes on 2 OCPU.

## 5. Import puzzles (once)
```bash
bash ~/chessclimb/deploy/import-puzzles.sh
```

## 6. Backups
```bash
mkdir -p ~/backups
crontab -e
# add this line:
15 3 * * * /home/ubuntu/chessclimb/deploy/backup.sh >> /home/ubuntu/backups/backup.log 2>&1
```
Backup files are written with mode 600 (`backup.sh` sets `umask 077`). Backups live on the VM. If Oracle reclaims the VM, they go with it. Copy them off the box
periodically if you need them to survive that. Neon also keeps its own restore history.

## 7. Generate lessons (once)
```bash
cd ~/chessclimb
docker compose --env-file .env -f deploy/docker-compose.prod.yml exec api api generate-lessons
```
This calls the LLM, so `GROQ_API_KEY` must be set.

## 8. Verify
```bash
curl -fsS https://example.com/api/healthz
```

## 9. Update
From your laptop, with the code pushed to the branch the VM tracks:
```bash
DOMAIN=example.com bash deploy/deploy.sh ubuntu@<ip>
```
This pulls with `--ff-only`, rebuilds, restarts, prunes old images and checks the health endpoint.

## 10. If Oracle reclaims the VM
Oracle reclaims idle VMs (under 20% CPU for 7 days). The data is safe because the DB is on Neon.
1. Create a new A1 instance as in step 1.3.
2. Point the Cloudflare A record at the new IP.
3. Repeat steps 2 to 4. Step 5 is needed only if the puzzle table is empty.

## Security checklist
- Only ports 80 and 443 are open. The API and Postgres are never published.
- `APP_ENV=prod` refuses `AUTH_DEV_BYPASS=1` and the test-only endpoints.
- `/v1/auth/*` is rate-limited per real client IP. Caddy sends `X-Forwarded-For` and
  `CF-Connecting-IP`, and the proxy list is Cloudflare's published ranges only.
- Cookies are `Secure`, `HttpOnly`, `SameSite=Lax`. Every query is scoped by `user_id`.
- No secrets in the image or the repo. `.env` is mode 600.
- Keep SSH on key-only login. Keep the Cloudflare SSL mode at Full (strict).
