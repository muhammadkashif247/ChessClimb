#!/usr/bin/env bash
# Deploy the latest committed code to the VM, then check the public health endpoint.
# Run on your laptop. Usage:
#   DOMAIN=example.com bash deploy/deploy.sh <ssh-host>
#   bash deploy/deploy.sh <ssh-host> example.com
set -euo pipefail

HOST="${1:?usage: deploy.sh <ssh-host> [domain]}"
DOMAIN="${DOMAIN:-${2:-}}"
: "${DOMAIN:?set DOMAIN=example.com (env var or second argument)}"

ssh "$HOST" 'cd ~/chessclimb && git pull --ff-only && docker compose --env-file .env -f deploy/docker-compose.prod.yml up -d --build && docker image prune -f'

# Caddy may need a moment after the restart, so retry briefly.
curl -fsS --retry 10 --retry-delay 3 --retry-all-errors "https://$DOMAIN/api/healthz"
echo
echo "Deploy OK: https://$DOMAIN/api/healthz"
