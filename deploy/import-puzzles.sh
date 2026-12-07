#!/usr/bin/env bash
# Import the Lichess puzzle set into Postgres. Run once on the VM.
# Usage: bash ~/chessclimb/deploy/import-puzzles.sh
# IMPORT_MAX (default 300000) is passed to the importer. Export it before running to change it.
set -euo pipefail

cd "$(dirname "$0")/.."
COMPOSE=(docker compose --env-file .env -f deploy/docker-compose.prod.yml)
URL=https://database.lichess.org/lichess_db_puzzle.csv.zst
FILE=/tmp/lichess_db_puzzle.csv.zst
IMPORT_MAX="${IMPORT_MAX:-300000}"
export IMPORT_MAX

# Download to a .partial name so an interrupted curl never leaves a file that looks complete.
if [ ! -s "$FILE" ]; then
  curl -fL --retry 3 -o "$FILE.partial" "$URL"
  mv "$FILE.partial" "$FILE"
fi

# Migrations run on API start, so wait until the API is healthy before importing.
"${COMPOSE[@]}" up -d --wait api
zstd -dc "$FILE" | "${COMPOSE[@]}" run --rm -T -e IMPORT_MAX api import_puzzles

# Reached only if the import succeeded (set -o pipefail), so a failed run keeps the download for retry.
rm -f "$FILE"
echo "Puzzle import finished."
