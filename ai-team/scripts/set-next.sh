#!/usr/bin/env bash
# Sets the single `next:*` label of an AI Team task from the handoff block in a comment (see ai-team/AGENTS.md → „Предаване“).
#   BODY="<comment text>" ai-team/scripts/set-next.sh <issue number>
# Needs GH_TOKEN and GH_REPO. The comment text comes only through the environment (never as shell code).
# Issues that are not AI Team tasks, and comments without a readable handoff, are left alone.
set -euo pipefail
n="$1"
here="$(cd "$(dirname "$0")" && pwd)"
next=$(node --input-type=module -e "
import { parseHandoff } from '$here/../web/src/model.js';
const h = parseHandoff(process.env.BODY ?? '');
process.stdout.write(h?.next ?? '');
")
if [ -z "$next" ]; then
  echo "#$n: no handoff with a known next step – label not changed"
  exit 0
fi
labels=$(gh issue view "$n" --json labels --jq '.labels[].name')
if ! grep -qx 'ai-task' <<<"$labels"; then
  echo "#$n is not an ai-task – next not changed"
  exit 0
fi
l="next:$next"
for old in $(grep '^next:' <<<"$labels" || true); do
  [ "$old" = "$l" ] || gh issue edit "$n" --remove-label "$old" >/dev/null
done
gh label create "$l" --color 8b949e >/dev/null 2>&1 || true
gh issue edit "$n" --add-label "$l" >/dev/null
echo "#$n → $l"
