#!/bin/sh
# Sets up a fresh Ubuntu server (24.04 or newer) for the real-time game servers:
# updates, swap, firewall, SSH with keys only, Node 24, Caddy (HTTPS), the code,
# the services „Съзвучия“ (associations) and „Полет“ (flight), the operator platform
# (card-service@<name>: gateway, tickets, settings, friends, dispatcher, bots, players) and the
# timer that deploys every new green commit of main. Run as root; running it again is safe.
#
#   sh setup.sh [domain]        default domain: api.gamuko.com
#
# The main machine is the hub (the services) and has an instance of the game servers (card-instance@<slot>). Another
# machine (ROLE=instance, ordered in the backoffice: server/dispatcher/hetzner.mjs) has only instances; HUB_URL and
# INSTANCE_KEY say whom they belong to and stay in /etc/card-games/machine.env.
set -eu
cd /

if [ -f /etc/card-games/machine.env ]; then . /etc/card-games/machine.env; fi
ROLE="${ROLE:-hub}"
DOMAIN="${1:-${DOMAIN:-api.gamuko.com}}"
HUB_URL="${HUB_URL:-http://127.0.0.1:9120/}"
INSTANCE_KEY="${INSTANCE_KEY:-}"
REPO="https://github.com/martinBrankov/Card-games.git"
DIR=/opt/card-games
SRC="${SRC:-$DIR/server/deploy}"   # where the unit files are (override to test uncommitted ones)
TOOLS=/opt/npm-tools
ESBUILD=0.28.2   # the version pinned in app/package-lock.json
ORIGINS="https://gamuko.com,https://www.gamuko.com,https://martinbrankov.github.io"
GAMES="associations:8787 flight:8788"
[ "$ROLE" = hub ] || GAMES=""
SITE="https://gamuko.com/"          # play.html of the platform's games
SPARSE="server bots app/src app/scripts lobby/data shared"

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
install -d -o games -g games -m 0700 /var/lib/card-platform
install -d -o games -g games -m 0755 /opt/card-instances
(umask 077; printf 'ROLE=%s\nDOMAIN=%s\nHUB_URL=%s\nINSTANCE_KEY=%s\nCLIENT_URL=%s\n' "$ROLE" "$DOMAIN" "$HUB_URL" "$INSTANCE_KEY" "$SITE" > /etc/card-games/machine.env)
[ "$ROLE" != hub ] || printf 'PLATFORM_STATE=/var/lib/card-platform\nPUBLIC_URL=https://%s/\nCLIENT_URL=%s\nBASE_PORT=9120\n' "$DOMAIN" "$SITE" > /etc/card-games/platform.env
[ "$ROLE" != hub ] || install -m 0644 "$SRC/card-game@.service" "$SRC/card-service@.service" /etc/systemd/system/
install -m 0644 "$SRC/card-instance@.service" "$SRC/card-games-update.service" "$SRC/card-games-update.timer" /etc/systemd/system/
install -m 0755 "$SRC/update.sh" /usr/local/bin/card-games-update
if [ "$ROLE" = hub ]; then sed "s/api\.gamuko\.com/$DOMAIN/" "$SRC/Caddyfile" > /etc/caddy/Caddyfile.new
else sed "s/^HOST /$DOMAIN /" "$SRC/Caddyfile.instance" > /etc/caddy/Caddyfile.new; fi
proxy_changed=$(cmp -s /etc/caddy/Caddyfile.new /etc/caddy/Caddyfile && cmp -s "$SRC/slots.caddy" /etc/caddy/slots.caddy || echo 1)
install -m 0644 "$SRC/slots.caddy" /etc/caddy/slots.caddy
mv /etc/caddy/Caddyfile.new /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1
systemctl daemon-reload
for entry in $GAMES; do
    new_version "card-game@${entry%%:*}"
done
# The bundles of the platform: the hub and the instances start from them.
as_games node "$DIR/server/platform/build.mjs" --no-site
if [ "$ROLE" = hub ]; then
    # the keys with which the services know each other, before the first of them starts
    as_games env PLATFORM_STATE=/var/lib/card-platform node "$DIR/server/platform/serve.mjs" --keys
    # (nothing is stopped before this works)
    as_games node "$DIR/server/platform/parts.mjs" >/dev/null
    # until 2.1.2027 all the services were one unit, on the same ports
    if [ -f /etc/systemd/system/card-platform.service ]; then
        systemctl disable --quiet --now card-platform || true
        rm -f /etc/systemd/system/card-platform.service /var/lib/card-platform/hub
        systemctl daemon-reload
    fi
fi
# The services whose files changed start anew (nobody plays in them), and an instance of this version starts beside the
# one that runs, if it is another one.
/usr/local/bin/card-games-update --parts
systemctl enable --quiet --now card-games-update.timer
systemctl enable --quiet caddy
# a reload without a change would still cut the connections of whoever plays
[ -z "$proxy_changed" ] && systemctl is-active --quiet caddy || systemctl reload caddy 2>/dev/null || systemctl restart caddy

echo "== done: https://$DOMAIN/associations, /flight and /platform/v1/ (once DNS points here)"
