#!/usr/bin/env bash
# Sets the single `status:*` label of an AI Team task (an issue labelled `ai-task`).
#   ai-team/scripts/set-status.sh <issue number> <status slug>      e.g. 12 in-progress
# Needs GH_TOKEN and GH_REPO (GitHub Actions: github.token / github.repository).
# Issues that are not AI Team tasks are left alone.
set -euo pipefail
n="$1"
s="status:$2"
labels=$(gh issue view "$n" --json labels --jq '.labels[].name')
if ! grep -qx 'ai-task' <<<"$labels"; then
  echo "#$n is not an ai-task – status not changed"
  exit 0
fi
for l in $(grep '^status:' <<<"$labels" || true); do
  [ "$l" = "$s" ] || gh issue edit "$n" --remove-label "$l" >/dev/null
done
gh label create "$s" --color 6e7681 >/dev/null 2>&1 || true
gh issue edit "$n" --add-label "$s" >/dev/null
echo "#$n → $s"
