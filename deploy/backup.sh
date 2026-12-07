#!/usr/bin/env bash
# Nightly Postgres dump to ~/backups, keeping the newest 7. Reads DATABASE_URL from the repo .env.
# Usage: bash ~/chessclimb/deploy/backup.sh   (cron line is in deploy/README.md)
set -euo pipefail
umask 077

ENV_FILE="$HOME/chessclimb/.env"
BACKUP_DIR="$HOME/backups"
# pg_dump 17 can dump both 16 and 17 servers, and Neon defaults to 17. Override PG_IMAGE if Neon differs.
PG_IMAGE="${PG_IMAGE:-postgres:17}"

# grep finds nothing -> pipeline fails under pipefail; `|| true` lets the emptiness test below report it.
DATABASE_URL="$(grep -m1 '^DATABASE_URL=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- | tr -d "\"'" || true)"
if [ -z "$DATABASE_URL" ]; then
  echo "ERROR: DATABASE_URL not found in $ENV_FILE" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
OUT="$BACKUP_DIR/$(date +%F).sql.gz"
TMP="$OUT.partial"
# Remove the partial dump on any failure. After a successful mv it no longer exists, so this is a no-op.
trap 'rm -f -- "$TMP"' ERR EXIT

if command -v pg_dump >/dev/null 2>&1; then
  pg_dump "$DATABASE_URL" | gzip > "$TMP"
else
  # The URL goes through the environment, not the command line, so it stays out of ps output.
  export PGURL="$DATABASE_URL"
  docker run --rm -i -e PGURL "$PG_IMAGE" sh -c 'pg_dump "$PGURL"' | gzip > "$TMP"
fi
mv "$TMP" "$OUT"

# Keep the newest 7 dumps (names sort by date).
ls -1 "$BACKUP_DIR"/*.sql.gz | sort | head -n -7 | xargs -r rm -f
echo "Backup written: $OUT"
