#!/usr/bin/env bash
# One-time setup on a fresh Ubuntu 24.04 Arm VM (Oracle Always Free).
# Usage (run as the normal ubuntu user; sudo is used internally):
#   bash bootstrap.sh <git-repo-url>
# Idempotent: re-running skips steps that are already done.
set -euo pipefail

REPO_URL="${1:?usage: bootstrap.sh <git-repo-url>}"
REPO_DIR="$HOME/chessclimb"
ENV_FILE="$REPO_DIR/.env"

log() { printf '\n==> %s\n' "$*"; }

log "Base packages"
sudo apt-get update
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y ca-certificates curl git zstd

log "Open ports 80 and 443 (Oracle images REJECT everything except 22)"
# Runs before Docker is installed: restoring the rules file would wipe Docker's chains if Docker were up.
RULES=/etc/iptables/rules.v4
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y iptables-persistent
sudo grep -q '^-A INPUT .*-j REJECT' "$RULES" \
  || { echo "No INPUT REJECT rule in $RULES; fix the firewall by hand." >&2; exit 1; }
for port in 80 443; do
  rule="-A INPUT -p tcp -m state --state NEW -m tcp --dport $port -j ACCEPT"
  if ! sudo grep -qxF -- "$rule" "$RULES"; then
    # Insert above the REJECT rule, otherwise the ACCEPT is never reached.
    sudo sed -i "/^-A INPUT .*-j REJECT/i $rule" "$RULES"
  fi
done
if ! systemctl is-active --quiet docker; then
  sudo iptables-restore < "$RULES"
fi

log "Docker Engine + compose plugin (Docker apt repo)"
if ! command -v docker >/dev/null 2>&1; then
  sudo install -m 0755 -d /etc/apt/keyrings
  sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  sudo chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
  sudo apt-get update
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y \
    docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
sudo systemctl enable --now docker
if ! id -nG "$USER" | grep -qw docker; then
  sudo usermod -aG docker "$USER"
  echo "Added $USER to the docker group. Log out and back in before running docker without sudo."
fi

log "Swap (the Rust build needs memory)"
if [ -z "$(swapon --show --noheadings)" ]; then
  if [ ! -e /swapfile ]; then
    sudo fallocate -l 2G /swapfile
    sudo chmod 600 /swapfile
    sudo mkswap /swapfile >/dev/null
  fi
  sudo swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

log "Clone repo"
if [ -d "$REPO_DIR/.git" ]; then
  echo "$REPO_DIR already exists, skipping clone."
else
  git clone "$REPO_URL" "$REPO_DIR"
fi

log "Env file"
if [ -f "$ENV_FILE" ]; then
  chmod 600 "$ENV_FILE"
  echo "Set $ENV_FILE to mode 600."
else
  echo "Next: create $ENV_FILE from deploy/.env.prod.example, then: chmod 600 $ENV_FILE"
fi

cat <<'EOF'

==> Still to do by hand (Oracle console):
    Virtual Cloud Network > Security List > Ingress Rules: add TCP 80 and TCP 443 from 0.0.0.0/0.
    Without these rules the host firewall is open but the cloud firewall still drops traffic.
EOF
