#!/usr/bin/env bash
# GPT's original pictures (ai-team/data/assets/gpt/<game>/<name>.png, ~2 MB each) are only needed once:
# app/scripts/*/import.py turns them into the small webp files the game and the lobby use. Kept in main they
# made every checkout (CI, cloud sessions) download ~2 GB. After an import they live in the branch
# `gpt-originals` instead (same paths, README.md files included); main keeps only the README.md lists.
#
#   ai-team/scripts/archive-gpt-originals.sh                     archive every original main still holds,
#                                                                then remove them from main (staged – commit it)
#   ai-team/scripts/archive-gpt-originals.sh --restore <folder>  put ai-team/data/assets/gpt/<folder> back into
#                                                                the working tree (untracked) for a re-import
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

BRANCH=gpt-originals
DIR=ai-team/data/assets/gpt
IMAGES='\.(png|webp|jpe?g)$'

if [ "${1:-}" = --restore ]; then
    folder="${2:?usage: --restore <folder under $DIR, e.g. runner or lobby>}"
    git fetch --quiet origin "$BRANCH"
    git archive "origin/$BRANCH" "$DIR/$folder" | tar -x
    echo "✓ $DIR/$folder restored from $BRANCH (untracked) – run the importer, then delete the folder's pictures again"
    exit 0
fi

images=$(git ls-tree -r --name-only HEAD -- "$DIR" | grep -E "$IMAGES" || true)
if [ -z "$images" ]; then
    echo "✓ main holds no GPT originals – nothing to archive"
    exit 0
fi

git fetch --quiet origin main
parent=""
if git fetch --quiet origin "$BRANCH" 2>/dev/null; then parent=$(git rev-parse "origin/$BRANCH"); fi

# Build the archive commit in a separate index: the branch so far + everything under $DIR in HEAD.
# Its parents are the branch so far and origin/main: with main as a parent git knows that GitHub already has every
# picture there, so the push sends only the new trees – an orphan commit would upload all ~2 GB again.
index="$(git rev-parse --git-dir)/gpt-originals.index"
trap 'rm -f "$index"' EXIT
if [ -n "$parent" ]; then GIT_INDEX_FILE="$index" git read-tree "$parent"; else GIT_INDEX_FILE="$index" git read-tree --empty; fi
git ls-tree -r HEAD -- "$DIR" | GIT_INDEX_FILE="$index" git update-index --index-info
tree=$(GIT_INDEX_FILE="$index" git write-tree)

if [ -n "$parent" ] && [ "$tree" = "$(git rev-parse "$parent^{tree}")" ]; then
    echo "✓ $BRANCH already has these originals"
else
    commit=$(git commit-tree "$tree" ${parent:+-p "$parent"} -p origin/main -m "Archive GPT originals from main $(git rev-parse --short HEAD)")
    git push --quiet origin "$commit:refs/heads/$BRANCH"
    echo "✓ $(wc -l <<<"$images") originals archived in $BRANCH ($(git rev-parse --short "$commit"))"
fi

git rm --quiet --pathspec-from-file=- <<<"$images"
echo "✓ removed from main (staged) – commit: git commit -m \"Move imported GPT originals to the $BRANCH branch\""
