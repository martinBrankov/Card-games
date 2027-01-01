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
node --test site/tests/site.test.mjs
node lobby/check.mjs
"$PY" lobby/shot.py --name smoke
"$PY" lobby/test_account.py
"$PY" lobby/test_password.py
"$PY" lobby/test_profile.py
"$PY" lobby/test_ads.py
"$PY" lobby/test_info.py
"$PY" lobby/test_blur.py
"$PY" lobby/test_remember.py
"$PY" lobby/test_social.py
"$PY" backoffice/test.py
node --test server/lobby-auth/test.mjs
# The platform's database and wallet need PostgreSQL's programs (PG_BIN, on Windows the usual folder) and the package pg
# (`npm ci --prefix server/platform`): CI has both. Without them those tests are left out, and the last lines say so.
if [ -z "${PG_BIN:-}" ] && [ -x "/c/Program Files/PostgreSQL/17/bin/initdb.exe" ]; then PG_BIN="C:/Program Files/PostgreSQL/17/bin"; fi
[ -z "${PG_BIN:-}" ] || [ ! -d server/platform/node_modules/pg ] || POSTGRES=1
if [ -n "${POSTGRES:-}" ]; then
    export PG_BIN
    trap 'node server/platform/postgres.mjs stop >/dev/null' EXIT
    node server/platform/postgres.mjs start >/dev/null
    node --test --test-timeout=120000 server/platform/test/*.test.mjs
else
    node --test --test-timeout=120000 server/platform/test/{supabase-admin,site-store,personas,players,policy,services,social,tables,wallet,deploy,fleet}.test.mjs
fi
node --test tools/meshy/test.mjs
node mcp/check.mjs
node ai-team/check.mjs
node server/associations/test.mjs
node server/flight/test.mjs
# The clients as the operators and the mobile apps get them: one game per build. They need Vite (`npm ci` in app/), CI has it.
if [ -f app/node_modules/vite/package.json ]; then
    WEB=1
    for game in associations flight chess belot; do node app/scripts/standalone.mjs "$game" >/dev/null; done
fi
"$PY" server/platform/test.py ${WEB:+--web} ${POSTGRES:+--casino}
[ -n "${WEB:-}" ] || echo "– left out: the clients of single games (no app/node_modules/vite)"
[ -n "${POSTGRES:-}" ] || echo "– left out: the platform's database and wallet (no PostgreSQL or no server/platform/node_modules)"
echo "✓ app + design + lobby + backoffice + ai-team + servers: all checks passed – look at app/tools/check/.shots, design/.shots, lobby/.shots and ai-team/tests/.shots"
