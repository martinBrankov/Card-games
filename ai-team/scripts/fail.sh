#!/usr/bin/env bash
# After a Claude run on a task failed or was cancelled: finds the reason, writes it on the task and
# starts Claude again by itself (workflow_dispatch → job `claude-retry`) until `maxRetries` (config) is used up;
# then the task becomes „Неуспешна“ with the reason, and Martin presses „Поправи и поднови“ in the panel.
#   ai-team/scripts/fail.sh <issue number> <failure|cancelled>
# Needs GH_TOKEN, GH_REPO, RUN_URL, GITHUB_RUN_ID; EXEC_FILE = claude-code-action's execution file (optional).
# Retries are counted after the last start by Martin (<!-- ai-team:start -->), so his start resets them.
set -euo pipefail
n="$1"
kind="$2"
here="$(dirname "$0")"
max=$(jq -r '.maxRetries // 2' "$here/../config.json" 2>/dev/null || echo 2)

reason=""
if [ "$kind" = cancelled ]; then
  reason="Изпълнението беше прекъснато (лимитът от време на GitHub Actions или ръчен отказ)."
else
  sub=""
  if [ -n "${EXEC_FILE:-}" ] && [ -f "$EXEC_FILE" ]; then
    sub=$(jq -r '[.[]? | select(.type == "result")] | last | .subtype // empty' "$EXEC_FILE" 2>/dev/null || true)
  fi
  case "$sub" in
    error_max_turns) reason="Claude стигна лимита от ходове, преди да завърши." ;;
    error_during_execution) reason="Грешка по време на работата на Claude (виж лога)." ;;
    *)
      step=$(gh api "repos/$GH_REPO/actions/runs/$GITHUB_RUN_ID/jobs" \
        --jq '[.jobs[] | select(.name | startswith("claude")) | .steps[]? | select(.conclusion == "failure") | .name] | first // empty' 2>/dev/null || true)
      reason="Стъпка „${step:-неизвестна}“ се провали."
      ;;
  esac
fi

# retries since Martin's last start
tries=$(gh api "repos/$GH_REPO/issues/$n/comments?per_page=100" --paginate \
  --jq '.[] | select(.body | test("^<!-- ai-team:(start|retry) -->")) | (.body | capture("^<!-- ai-team:(?<k>[a-z]+)").k)' |
  awk '$1 == "start" { c = 0; next } $1 == "retry" { c++ } END { print c + 0 }')

if [ "$tries" -lt "$max" ]; then
  gh issue comment "$n" --body "<!-- ai-team:retry -->
🔁 Опит $((tries + 2)): Claude продължава сам от мястото, където спря.
Причина за спирането: $reason
$RUN_URL" >/dev/null
  bash "$here/set-status.sh" "$n" in-progress
  gh workflow run ai-team.yml -f issue="$n" -f reason="$reason"
  echo "#$n → retry $((tries + 1))/$max"
else
  bash "$here/set-status.sh" "$n" failed
  gh issue comment "$n" --body "<!-- ai-team:error -->
❌ Неуспешна след $((max + 1)) опита.
Причина: $reason
$RUN_URL
Натисни „Поправи и поднови“ в задачата – Claude продължава от последния си branch и първо оправя причината." >/dev/null
  echo "#$n → failed: $reason"
fi
