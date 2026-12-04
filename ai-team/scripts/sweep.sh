#!/usr/bin/env bash
# Hourly clean-up of tasks stuck in „В работа“ (status:in-progress) when no Claude run is going:
#   - Claude left a branch with commits → open its PR (open-pr.sh) → status „Преглед“;
#   - nothing to show → status „Неуспешна“ + a comment, so the task never hangs silently.
# Tasks get stuck when a run ends without the PR step: older workflow, timeout, cancel, max turns.
#   ai-team/scripts/sweep.sh
# Needs GH_TOKEN, GH_REPO and BASE (the default branch).
set -euo pipefail
here="$(dirname "$0")"

active=$(gh run list --workflow ai-team.yml --limit 30 --json status,event \
  --jq '[.[] | select(.event == "issue_comment" and (.status == "in_progress" or .status == "queued" or .status == "waiting" or .status == "pending"))] | length')
if [ "$active" -gt 0 ]; then echo "a Claude run is going – nothing to sweep now"; exit 0; fi

gh issue list --state open --label ai-task --label status:in-progress --limit 100 --json number,title \
  --jq '.[] | [.number, .title] | @tsv' |
while IFS=$'\t' read -r n title; do
  echo "▸ #$n $title"
  TITLE="$title" bash "$here/open-pr.sh" "$n" || true
  still=$(gh issue view "$n" --json labels --jq '[.labels[].name] | index("status:in-progress") != null')
  if [ "$still" = true ]; then
    bash "$here/set-status.sh" "$n" failed
    gh issue comment "$n" --body "<!-- ai-team:error -->
⚠️ Задачата висеше „В работа“, без Claude да работи.
Причина: изпълнението свърши, без да остави branch с промени.
Натисни „Поправи и поднови“ в задачата." >/dev/null || true
  fi
done
