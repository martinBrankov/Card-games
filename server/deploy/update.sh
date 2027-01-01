#!/bin/sh
# Deploys the newest commit of main whose „Checks“ run is green. A game server gets the new version
# only when its built bundle changed, the platform only when its bundles or its own scripts changed, and both
# only when nobody plays: a restart ends the tables, so the server itself waits for that moment (server/quiet.mjs); a change under server/deploy runs
# setup.sh again. Installed as /usr/local/bin/card-games-update and
# run by card-games-update.timer every 10 minutes, as root.
set -eu

DIR=/opt/card-games
API="https://api.github.com/repos/martinBrankov/Card-games/actions/workflows/checks.yml/runs?branch=main&event=push&status=success&per_page=1"
GAMES="associations flight"

as_games() { runuser -u games -- env HOME="$DIR" "$@"; }

new_version() {
    if systemctl is-active --quiet "$1"; then systemctl kill --kill-whom=main --signal=USR2 "$1"; else systemctl restart "$1"; fi
}

runs=$(curl -fsS --max-time 20 "$API") || exit 0
sha=$(printf '%s\n' "$runs" | grep -m1 '"head_sha"' | cut -d'"' -f4)
[ -n "$sha" ] || exit 0
cur=$(as_games git -C "$DIR" rev-parse HEAD)
[ "$sha" = "$cur" ] && exit 0
as_games git -C "$DIR" fetch -q origin main
if ! as_games git -C "$DIR" merge-base --is-ancestor "$cur" "$sha"; then
    echo "skip $sha: not newer than $cur"
    exit 0
fi
# What the platform runs from: its bundles, its scripts (they run as they are) and the files those read at the start.
# Asked before the new files come and after the build: a service whose files did not change goes on.
platform() { (cd "$DIR" && cat server/platform/.build/*.mjs server/platform/*.mjs server/platform/bots/*.mjs server/platform/package-lock.json server/platform/supabase-ca.crt server/quiet.mjs app/scripts/games.mjs app/scripts/picture-sizes.mjs app/src/game/*/game.json shared/supabase.json shared/flags.ts shared/siteRules.ts shared/houseAds.ts 2>/dev/null) | sha256sum | cut -d' ' -f1; }
platform_before=$(platform)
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
if [ "$platform_before" != "$(platform)" ]; then
    echo "new version of the platform"
    new_version card-platform
fi
