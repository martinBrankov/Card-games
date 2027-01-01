#!/bin/sh
# Vercel build of gamuko.com: the same site as the GitHub Pages job in .github/workflows/deploy.yml
# (the app at the root, the design tool under /design/, the lobby under /lobby/, the pages about the games under /igri/, the AI Team panel
# under /team/). Settings in vercel.json; Vercel builds only the branch main (its production branch).
set -eu
export GITHUB_SHA="${VERCEL_GIT_COMMIT_SHA:-local}"   # the builds take the version from GITHUB_SHA
(cd app && npm run build)
node design/build.mjs app/dist/design
PLATFORM_API=/v1/ node lobby/build.mjs app/dist/lobby
node site/build.mjs app/dist
node app/scripts/keep-old.mjs app/dist https://gamuko.com/   # the code of the earlier deploys, for the games that are open now
rm -rf app/dist/team
cp -r ai-team/web app/dist/team
sed -i "s/__VERSION__/$(printf '%.12s' "$GITHUB_SHA")/" app/dist/team/sw.js
