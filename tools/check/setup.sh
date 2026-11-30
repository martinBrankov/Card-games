#!/usr/bin/env bash
# Clones the library sources the app is checked against (same versions as package.json)
# into tools/check/.vendor. Only git is needed: npm packages can't be downloaded here.
set -euo pipefail

VENDOR="${CARD_GAMES_VENDOR:-$(cd "$(dirname "$0")" && pwd)/.vendor}"
mkdir -p "$VENDOR"

clone() { # <folder> <repo> <tag>
    if [ -d "$VENDOR/$1/.git" ]; then echo "✓ $1 (already there)"; return; fi
    echo "… $1 $3"
    git -c advice.detachedHead=false clone --quiet --depth 1 --branch "$3" "https://github.com/$2" "$VENDOR/$1"
    echo "✓ $1"
}

clone pixijs pixijs/pixijs v8.22.0
clone rxjs ReactiveX/rxjs 7.8.2
clone xstate statelyai/xstate xstate@5.33.4

# eventemitter3 (used by pixi.js): only when no copy is installed anywhere
found=""
for dir in node_modules /opt/npm-tools/node_modules /opt/node-tools/node_modules; do
    [ -f "$dir/eventemitter3/index.js" ] && found="$dir"
done
if [ -z "$found" ]; then clone eventemitter3 primus/eventemitter3 5.0.1; else echo "✓ eventemitter3 ($found)"; fi

echo "Library sources in $VENDOR"
