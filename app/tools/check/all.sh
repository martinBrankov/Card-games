#!/usr/bin/env bash
# Every offline check, in order; stops at the first failure.
#   tools/check/all.sh            (run tools/check/setup.sh once before)
set -euo pipefail
export PYTHONUTF8=1
cd "$(dirname "$0")/../.."
node scripts/games.mjs
node scripts/check-architecture.mjs
node tools/check/typecheck.mjs
node tools/check/logic.mjs
node tools/check/unit.mjs
node tools/check/build.mjs
"${PY:-python3}" tools/check/smoke.py
echo "✓ all checks passed – now look at the screenshots in tools/check/.shots"
