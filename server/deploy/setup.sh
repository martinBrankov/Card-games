#!/bin/sh
# Sets up a fresh Ubuntu server (24.04 or newer) for the real-time game servers:
# updates, swap, firewall, SSH with keys only, Node 24, Caddy (HTTPS), the code,
# the services „Съзвучия“ (associations) and „Полет“ (flight), the operator platform
# (card-platform: the backoffice's operator API, tickets, game servers, bots) and the
# timer that deploys every new green commit of main. Run as root; running it again is safe.
#
#   sh setup.sh [domain]        default domain: api.gamuko.com
set -eu
cd /

DOMAIN="${1:-api.gamuko.com}"
REPO="https://github.com/martinBrankov/Card-games.git"
DIR=/opt/card-games
SRC="${SRC:-$DIR/server/deploy}"   # where the unit files are (override to test uncommitted ones)
TOOLS=/opt/npm-tools
ESBUILD=0.28.2   # the version pinned in app/package-lock.json
ORIGINS="https://gamuko.com,https://www.gamuko.com,https://martinbrankov.github.io"
GAMES="associations:8787 flight:8788"
SITE="https://gamuko.com/"          # play.html of the platform's games
SPARSE="server app/src app/scripts lobby/data shared"

export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_SUSPEND=1   # new system packages restart none of our services here
APT="apt-get -y -qq -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold"

# A running service gets its new version when nobody plays (server/quiet.mjs).
new_version() {
    systemctl enable --quiet "$1"
    if systemctl is-active --quiet "$1"; then systemctl kill --kill-whom=main --signal=USR2 "$1"; else systemctl restart "$1"; fi
}
as_games() { runuser -u games -- env HOME="$DIR" "$@"; }

echo "== packages (Node 24 from NodeSource, Caddy from its own repository)"
install -d -m 0755 /etc/apt/keyrings
[ -f /etc/apt/keyrings/nodesource.gpg ] || curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg
echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_24.x nodistro main" > /etc/apt/sources.list.d/nodesource.list
[ -f /etc/apt/keyrings/caddy.gpg ] || curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /etc/apt/keyrings/caddy.gpg
echo "deb [signed-by=/etc/apt/keyrings/caddy.gpg] https://dl.cloudsmith.io/public/caddy/stable/deb/debian any-version main" > /etc/apt/sources.list.d/caddy-stable.list
apt-get update -qq
$APT upgrade
$APT install nodejs caddy git ufw unattended-upgrades curl ca-certificates gnupg

echo "== automatic updates (also Node and Caddy), reboot at 04:30 when a kernel update needs it"
cat > /etc/apt/apt.conf.d/52card-games <<'EOF'
Unattended-Upgrade::Origins-Pattern { "site=deb.nodesource.com"; "site=dl.cloudsmith.io"; };
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:30";
EOF

echo "== swap 2 GB"
if [ ! -f /swapfile ]; then
    fallocate -l 2G /swapfile
    chmod 600 /swapfile
    mkswap /swapfile >/dev/null
    swapon /swapfile
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== SSH: keys only"
cat > /etc/ssh/sshd_config.d/10-card-games.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
EOF
sshd -t
systemctl reload ssh 2>/dev/null || systemctl restart ssh

echo "== firewall: SSH, HTTP, HTTPS"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw allow 443/udp >/dev/null
ufw --force enable >/dev/null

echo "== code in $DIR (only the folders the servers need)"
id games >/dev/null 2>&1 || useradd --system --home-dir "$DIR" --shell /usr/sbin/nologin games
if [ ! -d "$DIR/.git" ]; then
    install -d -o games -g games "$DIR"
    as_games git clone -q --filter=blob:none --no-checkout --single-branch --branch main "$REPO" "$DIR"
    as_games git -C "$DIR" sparse-checkout set $SPARSE
    as_games git -C "$DIR" checkout -q main
fi
# The platform needs the game rules and the catalog too (an older clone had only the two servers).
as_games git -C "$DIR" sparse-checkout set $SPARSE
npm install --prefix "$TOOLS" --no-audit --no-fund --update-notifier=false --loglevel=error "esbuild@$ESBUILD" >/dev/null
# The platform's own packages (pg: the database), from its package-lock.json.
as_games npm ci --prefix "$DIR/server/platform" --omit=dev --no-audit --no-fund --update-notifier=false --loglevel=error >/dev/null

echo "== services"
install -d -m 0755 /etc/card-games
for entry in $GAMES; do
    name=${entry%%:*}
    printf 'PORT=%s\nHOST=127.0.0.1\nALLOWED_ORIGINS=%s\n' "${entry##*:}" "$ORIGINS" > "/etc/card-games/$name.env"
done
printf 'PLATFORM_STATE=/var/lib/card-platform\nPUBLIC_URL=https://%s/\nCLIENT_URL=%s\nBASE_PORT=9120\n' "$DOMAIN" "$SITE" > /etc/card-games/platform.env
install -m 0644 "$SRC/card-game@.service" "$SRC/card-platform.service" "$SRC/card-games-update.service" "$SRC/card-games-update.timer" /etc/systemd/system/
install -m 0755 "$SRC/update.sh" /usr/local/bin/card-games-update
sed "s/api\.gamuko\.com/$DOMAIN/" "$SRC/Caddyfile" > /etc/caddy/Caddyfile.new
proxy_changed=$(cmp -s /etc/caddy/Caddyfile.new /etc/caddy/Caddyfile || echo 1)
mv /etc/caddy/Caddyfile.new /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1
systemctl daemon-reload
for entry in $GAMES; do
    new_version "card-game@${entry%%:*}"
done
new_version card-platform
systemctl enable --quiet --now card-games-update.timer
systemctl enable --quiet caddy
# a reload without a change would still cut the connections of whoever plays
[ -z "$proxy_changed" ] && systemctl is-active --quiet caddy || systemctl reload caddy 2>/dev/null || systemctl restart caddy

echo "== done: https://$DOMAIN/associations, /flight and /platform/v1/ (once DNS points here)"
