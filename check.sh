#!/usr/bin/env bash
# Every check of both projects, in order; stops at the first failure.
#   ./check.sh          (once before: app/tools/check/setup.sh, or `npm install` in app/)
set -euo pipefail
cd "$(dirname "$0")"
app/tools/check/all.sh
node server/associations/test.mjs | tail -3
node design/typecheck.mjs
node design/build.mjs
python3 design/shot.py --name smoke
node mcp/check.mjs
node ai-team/check.mjs
echo "✓ app + design + ai-team: all checks passed – look at app/tools/check/.shots, design/.shots and ai-team/tests/.shots"
