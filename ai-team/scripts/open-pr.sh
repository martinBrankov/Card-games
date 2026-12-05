#!/usr/bin/env bash
# After Claude has worked on a task (issue), opens the pull request for its branch if Claude only
# left a "Create PR" link: claude-code-action pushes `claude/issue-<n>-<time>` but cannot open PRs.
#   ai-team/scripts/open-pr.sh <issue number>
# Needs GH_TOKEN, GH_REPO and BASE (the default branch); TITLE = the issue's title (from the environment,
# never from the command line, so text written by people is never run as shell code).
# Does nothing when there is no such branch, it has no new commits, or the task already has an open PR.
set -euo pipefail
n="$1"
base="${BASE:-main}"
owner="${GH_REPO%%/*}"

# the newest branch of this task (names end with the time: claude/issue-24-20261203-1920)
branch=$(gh api "repos/$GH_REPO/branches?per_page=100" --paginate --jq '.[].name' | grep -E "^claude/(issue|AT)-$n-" | sort | tail -1 || true)
if [ -z "$branch" ]; then echo "#$n: no Claude branch"; exit 0; fi

ahead=$(gh api "repos/$GH_REPO/compare/$base...$branch" --jq '.ahead_by')
if [ "$ahead" -eq 0 ]; then echo "$branch: nothing new"; exit 0; fi

# an open PR of this task already (from this or an older branch) → Claude's push updated it, or Martin decides
existing=$(gh api "repos/$GH_REPO/pulls?state=open&per_page=100" --paginate \
  --jq '.[] | [.number, .head.ref, .title, ((.body // "") | gsub("\\s+"; " "))] | @tsv' |
  awk -F'\t' -v n="$n" '$2 ~ "^claude/(issue|AT)-" n "-" || $3 ~ "^AT-" n ":" || tolower($4) ~ "(close[sd]?|fix(e[sd])?|resolve[sd]?) +#" n "([^0-9]|$)" { print $1; exit }' || true)
if [ -n "$existing" ]; then echo "#$n already has PR #$existing"; exit 0; fi
# this branch was merged / closed as a PR before → don't open it again
done_before=$(gh api "repos/$GH_REPO/pulls?state=closed&head=$owner:$branch&per_page=1" --jq 'length')
if [ "$done_before" -gt 0 ]; then echo "$branch had a PR already"; exit 0; fi

body="Closes #$n

Отворен автоматично от workflow „AI Team“: Claude приключи задачата в branch \`$branch\`.
Нова игра се появява в платформата сама (папка \`app/src/game/<игра>/\` с \`game.json\` + \`entry.ts\`) – след сливане в \`main\` и deploy."
pr=$(gh api "repos/$GH_REPO/pulls" -f title="AT-$n: ${TITLE:-задача #$n}" -f head="$branch" -f base="$base" -f body="$body" --jq '.number') || {
  # e.g. "Allow GitHub Actions to create and approve pull requests" is off in the repo settings.
  # The work is there, only the PR is missing → Martin decides („Чака одобрение“). Leaving the task
  # „В работа“ made the hourly sweep mark it „Неуспешна … без branch с промени“ (AT-49), and repeat this comment.
  bash "$(dirname "$0")/set-status.sh" "$n" awaiting-approval || true
  gh issue comment "$n" --body "<!-- ai-team:pr -->
⚠️ Не можах да отворя PR от \`$branch\` автоматично. Отвори го оттук: https://github.com/$GH_REPO/compare/$base...$branch?expand=1 (или включи Settings → Actions → General → „Allow GitHub Actions to create and approve pull requests“)." >/dev/null || true
  exit 0
}
gh label create ai-team --color 8b949e >/dev/null 2>&1 || true
gh api "repos/$GH_REPO/issues/$pr/labels" -f "labels[]=ai-team" >/dev/null || true
bash "$(dirname "$0")/set-status.sh" "$n" review || true
gh issue comment "$n" --body "<!-- ai-team:pr -->
🔀 Отворих PR #$pr от \`$branch\` – чака одобрение (бутон „Одобри“ в панела)." >/dev/null || true
echo "#$n → PR #$pr ($branch)"
