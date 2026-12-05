#!/usr/bin/env bash
# „Оправи конфликтите“ (panel → a `<!-- ai-team:conflicts -->` comment on a pull request): brings the PR's base
# (main) into its branch. Job `claude-conflicts` of .github/workflows/ai-team.yml.
#   ai-team/scripts/update-branch.sh start  – checks out the PR's branch and merges origin/<base>:
#       clean → pushed at once, a note on the PR, output conflicts=false;
#       conflicts → the merge stays open for Claude, outputs conflicts=true, branch, base, files.
#   ai-team/scripts/update-branch.sh check  – after Claude: the branch on GitHub contains the base and the
#       conflicted files (FILES) keep no conflict marker; otherwise an error comment with the reason.
# Needs GH_TOKEN, GH_REPO, PR (and RUN_URL, GITHUB_OUTPUT in Actions). Text written by people never reaches the shell.
set -euo pipefail
mode="${1:-start}"
out() { echo "$1" >> "${GITHUB_OUTPUT:-/dev/null}"; }
note() { gh pr comment "$PR" --body "$1" >/dev/null; }
fail() {
  note "<!-- ai-team:error -->
❌ Конфликтите не са оправени.
Причина: $1
${RUN_URL:-}"
  echo "$1" >&2
  exit 1
}

IFS=$'\t' read -r state cross head base < <(gh pr view "$PR" --json state,isCrossRepository,headRefName,baseRefName \
  --jq '[.state, (.isCrossRepository | tostring), .headRefName, .baseRefName] | @tsv')
[ -n "${head:-}" ] && [ -n "${base:-}" ] || { echo "cannot read PR #$PR" >&2; exit 1; }

case "$mode" in
start)
  [ "$state" = OPEN ] || fail "PR #$PR не е отворен."
  [ "$cross" = false ] || fail "PR #$PR е от fork – workflow-ът не може да push-не в него."
  git config user.name 'github-actions[bot]'
  git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
  git fetch -q origin "$head" "$base"
  git checkout -q -B "$head" "origin/$head"
  out "branch=$head"
  out "base=$base"
  if git merge --no-edit -q "origin/$base"; then
    out "conflicts=false"
    if [ "$(git rev-parse HEAD)" = "$(git rev-parse "origin/$head")" ]; then
      note "<!-- ai-team:result -->
🔀 \`$head\` вече съдържа \`$base\` – няма какво да се слива."
    else
      git push -q origin "HEAD:$head" || fail "\`$base\` се слива чисто, но push-ът в \`$head\` не мина (ако \`$base\` е променял .github/workflows, GitHub не дава на workflow-а да пише там)."
      note "<!-- ai-team:result -->
🔀 \`$base\` е слят в \`$head\` без конфликти."
    fi
    exit 0
  fi
  files=$(git diff --name-only --diff-filter=U)
  [ -n "$files" ] || fail "git merge спря без конфликтни файлове (виж изпълнението)."
  out "conflicts=true"
  { echo "files<<EOF_FILES"; echo "$files"; echo "EOF_FILES"; } >> "${GITHUB_OUTPUT:-/dev/null}"
  echo "conflicts in:"; echo "$files"
  ;;
check)
  # what GitHub has now, not what Claude says
  behind=$(gh api "repos/$GH_REPO/compare/$base...$head" --jq '.behind_by')
  remote=$(gh api "repos/$GH_REPO/branches/$head" --jq '.commit.sha')
  if [ "$behind" != 0 ]; then
    if [ "$remote" != "$(git rev-parse HEAD)" ]; then
      fail "Claude не push-на сливането в \`$head\` (още $behind commit-а от \`$base\` липсват)."
    fi
    fail "\`$head\` още не съдържа $behind commit-а от \`$base\`."
  fi
  left=""
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    if gh api "repos/$GH_REPO/contents/$f?ref=$remote" -H 'Accept: application/vnd.github.raw' 2>/dev/null | grep -qE '^(<<<<<<<|>>>>>>>)( |$)'; then
      left="$left \`$f\`"
    fi
  done <<<"${FILES:-}"
  [ -z "$left" ] || fail "останаха маркери за конфликт в:$left"
  echo "$head contains $base, no conflict markers left"
  ;;
*)
  echo "usage: $0 start|check" >&2
  exit 2
  ;;
esac
