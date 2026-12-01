#!/usr/bin/env bash
# Every check of both projects, in order; stops at the first failure.
#   ./check.sh          (once before: app/tools/check/setup.sh, or `npm install` in app/)
set -euo pipefail
cd "$(dirname "$0")"
app/tools/check/all.sh
node design/typecheck.mjs
node design/build.mjs
python3 design/shot.py --name smoke
node mcp/check.mjs
echo "✓ app + design: all checks passed – look at app/tools/check/.shots and design/.shots"
