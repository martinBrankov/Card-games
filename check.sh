#!/usr/bin/env bash
# Every check of the repo, in order; stops at the first failure. CI runs the same script (.github/workflows/checks.yml).
# Not here because it is long: app/tools/check/play.py plays the games in a browser. After a change in a game run
# `play.py <id>`; CI plays all of them (.github/workflows/play.yml).
#   ./check.sh          (once before: app/tools/check/setup.sh, or `npm ci` in app/)
set -euo pipefail
cd "$(dirname "$0")"

# python3, or `python` where python3 is only the Windows Store alias; UTF-8 output for the ✓ / ✗ lines.
PY=python3
"$PY" -c '' 2>/dev/null || PY=python
export PY PYTHONUTF8=1
# The browser tests use the installed Chrome (Playwright's own Chromium is not downloaded anywhere).
if [ -z "${CHROME:-}" ]; then
    for c in /usr/bin/google-chrome "/c/Program Files/Google/Chrome/Application/chrome.exe"; do [ -x "$c" ] && export CHROME="$c" && break; done
fi

app/tools/check/all.sh
node design/typecheck.mjs
node design/build.mjs
"$PY" design/shot.py --name smoke
node lobby/check.mjs
"$PY" lobby/shot.py --name smoke
"$PY" lobby/test_account.py
"$PY" lobby/test_password.py
"$PY" lobby/test_remember.py
"$PY" backoffice/test.py
node --test server/lobby-auth/test.mjs
# (finance.test.mjs needs two PostgreSQL clusters: `npm run db:start` in server/platform)
node --test --test-timeout=120000 server/platform/test/{supabase-admin,site-store,personas,players,services,wallet,deploy}.test.mjs
node --test tools/meshy/test.mjs
node mcp/check.mjs
node ai-team/check.mjs
node server/associations/test.mjs
node server/flight/test.mjs
"$PY" server/platform/test.py
echo "✓ app + design + lobby + backoffice + ai-team + servers: all checks passed – look at app/tools/check/.shots, design/.shots, lobby/.shots and ai-team/tests/.shots"
