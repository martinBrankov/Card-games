#!/usr/bin/env bash
# Clones the library sources the app is checked against into tools/check/.vendor.
# The versions come from app/package.json (exact pins, the same as package-lock.json and CI),
# so the checks never test against another release than the one that is deployed.
# Only git and node are needed: npm packages can't be downloaded in a cloud session.
set -euo pipefail

CHECK="$(cd "$(dirname "$0")" && pwd)"
VENDOR="${CARD_GAMES_VENDOR:-$CHECK/.vendor}"
mkdir -p "$VENDOR"

# Exact version of a dependency in app/package.json.
version() {
    node -e 'const p = require(process.argv[1]); console.log(p.dependencies[process.argv[2]] ?? p.devDependencies[process.argv[2]])' "$CHECK/../../package.json" "$1"
}

clone() { # <folder> <repo> <tag>
    local dir="$VENDOR/$1"
    if [ -d "$dir/.git" ]; then
        if [ "$(git -C "$dir" describe --tags --exact-match 2>/dev/null)" = "$3" ]; then echo "✓ $1 $3 (already there)"; return; fi
        # A clone of an older release: move it to the pinned tag in place.
        echo "… $1 → $3"
        git -C "$dir" fetch --quiet --depth 1 origin tag "$3"
        git -c advice.detachedHead=false -C "$dir" checkout --quiet "$3"
        echo "✓ $1 $3"
        return
    fi
    echo "… $1 $3"
    git -c advice.detachedHead=false clone --quiet --depth 1 --branch "$3" "https://github.com/$2" "$dir"
    echo "✓ $1 $3"
}

clone pixijs pixijs/pixijs "v$(version pixi.js)"
clone rxjs ReactiveX/rxjs "$(version rxjs)"
clone xstate statelyai/xstate "xstate@$(version xstate)"

# eventemitter3 (used by pixi.js): only when no copy is installed anywhere
found=""
for dir in node_modules /opt/npm-tools/node_modules /opt/node-tools/node_modules; do
    [ -f "$dir/eventemitter3/index.js" ] && found="$dir"
done
if [ -z "$found" ]; then clone eventemitter3 primus/eventemitter3 5.0.1; else echo "✓ eventemitter3 ($found)"; fi

echo "Library sources in $VENDOR"
