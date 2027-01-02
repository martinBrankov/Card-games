#!/bin/sh
# Deploys the newest commit of main whose „Checks“ run is green, without interrupting anybody:
#   - the platform's games: a new instance starts in a free slot beside the one that runs (card-instance@<slot>); the hub
#     sends the players over as they finish, and the old one ends by itself;
#   - the services (card-service@<name>: gateway, auth, settings, friends, dispatcher, bots, players) start anew one by
#     one, only those whose files changed (server/platform/parts.mjs): nobody plays in them, their callers wait;
#   - the stand-alone „Съзвучия“ and „Полет“ start anew when nobody plays (server/quiet.mjs).
# Each of them only when a file it runs from changed; a change under server/deploy runs setup.sh again. Installed as
# /usr/local/bin/card-games-update and run by card-games-update.timer every 10 minutes, as root, on every machine.
#   --parts   only the steps with the services and the instance (setup.sh)
set -eu

DIR=/opt/card-games
ETC=/etc/card-games
INSTANCES=/opt/card-instances
UNIT=/etc/systemd/system/card-service@.service
API="https://api.github.com/repos/martinBrankov/Card-games/actions/workflows/checks.yml/runs?branch=main&event=push&status=success&per_page=1"
GAMES="associations flight"
SLOTS="92 93 94 95"
ROLE=hub
DOMAIN=api.gamuko.com
[ ! -f "$ETC/machine.env" ] || . "$ETC/machine.env"
[ "$ROLE" = hub ] || GAMES=""

as_games() { runuser -u games -- env HOME="$DIR" "$@"; }

new_version() {
    if systemctl is-active --quiet "$1"; then systemctl kill --kill-whom=main --signal=USR2 "$1"; else systemctl restart "$1"; fi
}

# What an instance runs from: the bundles of the games and its own scripts. When they did not change, it goes on.
instance_files() { (cd "$DIR" && cat server/platform/.build/arcade.mjs server/platform/.build/tables.mjs server/platform/instance.mjs server/platform/games.mjs server/platform/http.mjs 2>/dev/null) | sha256sum | cut -d' ' -f1; }

# Starts anew every service whose files, unit or settings changed since it was started last, and those that do not run.
# What each of them runs from is kept in $ETC/services.
new_services() {
    [ "$ROLE" = hub ] || return 0
    parts=$(as_games node "$DIR/server/platform/parts.mjs")
    around=$(cat "$UNIT" "$ETC/platform.env" 2>/dev/null | sha256sum | cut -c1-16)
    printf '%s\n' "$parts" | while read -r name hash; do
        [ -n "$name" ] || continue
        if grep -qxF "$name $hash $around" "$ETC/services" 2>/dev/null && systemctl is-active --quiet "card-service@$name"; then continue; fi
        systemctl enable --quiet "card-service@$name"
        systemctl restart "card-service@$name"
        echo "new version of the service $name"
        { grep -v "^$name " "$ETC/services" 2>/dev/null || true; echo "$name $hash $around"; } > "$ETC/services.new"
        mv "$ETC/services.new" "$ETC/services"
    done
}

# Starts an instance of the code in $DIR, unless the newest one that runs is the same. Every slot still has players: the
# next run tries again.
new_instance() {
    hash=$(instance_files)
    latest=$(cat "$ETC/instance" 2>/dev/null || true)
    if [ "${latest%% *}" = "$hash" ] && systemctl is-active --quiet "card-instance@${latest##* }"; then return 0; fi
    for slot in $SLOTS; do
        systemctl is-active --quiet "card-instance@$slot" && continue
        # the slot is free: the files of its last instance are written over
        mkdir -p "$INSTANCES/$slot/bundles"
        cp "$DIR"/server/platform/.build/*.mjs "$INSTANCES/$slot/bundles/"
        cp "$DIR/server/platform/instance.mjs" "$DIR/server/platform/games.mjs" "$DIR/server/platform/http.mjs" "$INSTANCES/$slot/"
        version=$(as_games git -C "$DIR" rev-parse --short=8 HEAD)
        printf 'SLOT=%s\nVERSION=%s\nBUNDLES=bundles\nPUBLIC_URL=https://%s/s%s/\nKEYS_FILE=/var/lib/card-platform/keys.json\n' "$slot" "$version" "$DOMAIN" "$slot" > "$ETC/slot-$slot.env"
        # after a reboot only the newest one starts
        for other in $SLOTS; do systemctl disable --quiet "card-instance@$other" 2>/dev/null || true; done
        systemctl enable --quiet "card-instance@$slot"
        systemctl reset-failed "card-instance@$slot" 2>/dev/null || true
        systemctl restart "card-instance@$slot"
        echo "$hash $slot" > "$ETC/instance"
        echo "new instance of $version in slot $slot"
        return 0
    done
    echo "no free slot: the new version waits until an old instance is empty"
}

if [ "${1:-}" = --parts ]; then
    new_services
    new_instance
    exit 0
fi

runs=$(curl -fsS --max-time 20 "$API") || exit 0
sha=$(printf '%s\n' "$runs" | grep -m1 '"head_sha"' | cut -d'"' -f4)
[ -n "$sha" ] || exit 0
cur=$(as_games git -C "$DIR" rev-parse HEAD)
if [ "$sha" = "$cur" ]; then
    new_services
    new_instance
    exit 0
fi
as_games git -C "$DIR" fetch -q origin main
if ! as_games git -C "$DIR" merge-base --is-ancestor "$cur" "$sha"; then
    echo "skip $sha: not newer than $cur"
    exit 0
fi
deploy_changed=$(as_games git -C "$DIR" diff --name-only "$cur" "$sha" -- server/deploy)
packages_changed=$(as_games git -C "$DIR" diff --name-only "$cur" "$sha" -- server/platform/package-lock.json)
as_games git -C "$DIR" reset -q --hard "$sha"
echo "now at $sha"

if [ -n "$deploy_changed" ]; then
    echo "server/deploy changed: running setup.sh"
    sh "$DIR/server/deploy/setup.sh"
    exit 0
fi

cd "$DIR"
for name in $GAMES; do
    bundle="server/$name/.build/server.mjs"
    before=$(sha256sum "$bundle" 2>/dev/null | cut -d' ' -f1 || true)
    as_games node "server/$name/start.mjs" --build-only
    after=$(sha256sum "$bundle" | cut -d' ' -f1)
    if [ "$before" != "$after" ]; then
        echo "new version of $name"
        new_version "card-game@$name"
    fi
done

if [ -n "$packages_changed" ] || [ ! -d server/platform/node_modules/pg ]; then
    as_games npm ci --prefix server/platform --omit=dev --no-audit --no-fund --update-notifier=false --loglevel=error >/dev/null
fi
as_games node server/platform/build.mjs --no-site
new_services
new_instance
