#!/usr/bin/env bash
# 把工作区里的 readable/ 作为一次提交接到 unified 分支后面；内容没变就不提交。
set -euo pipefail
export GIT_AUTHOR_NAME='github-actions[bot]' GIT_AUTHOR_EMAIL='41898282+github-actions[bot]@users.noreply.github.com'
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"

GIT_INDEX_FILE="$(mktemp -u)"; export GIT_INDEX_FILE
git add readable
tree="$(git write-tree)"

parent=()
if git fetch -q --depth 1 origin unified 2>/dev/null; then
  if [ "$(git rev-parse 'FETCH_HEAD^{tree}')" = "$tree" ]; then echo '内容没有变化。'; exit 0; fi
  parent=(-p "$(git rev-parse FETCH_HEAD)")
fi
commit="$(git log -1 --format='%s%n%n统一格式，来自 main 的 %H' | git commit-tree "$tree" "${parent[@]}")"
git push -q origin "$commit:refs/heads/unified"
echo "unified 已更新到 $commit"
