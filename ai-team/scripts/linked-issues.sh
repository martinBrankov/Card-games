#!/usr/bin/env bash
# Prints the issue numbers a pull request belongs to, one per line:
#   "Closes #12" / "Fixes #12" / "Resolves #12" in the body, "AT-12" or "issue-12" in the branch or title.
# Reads PR_BODY, PR_BRANCH and PR_TITLE from the environment (never from the command line,
# so text written by people or agents is never run as shell code).
set -euo pipefail
{
  grep -oiE '(close[sd]?|fix(e[sd])?|resolve[sd]?) +#[0-9]+' <<<"${PR_BODY:-}" | grep -oE '[0-9]+' || true
  grep -oiE '(AT|issue)-[0-9]+' <<<"${PR_BRANCH:-} ${PR_TITLE:-}" | grep -oE '[0-9]+' || true
} | sort -un
