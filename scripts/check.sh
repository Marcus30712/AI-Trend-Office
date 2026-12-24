#!/usr/bin/env bash
# Stop hook: run the full test suite before Claude finishes, but only when
# Claude changed something. Exit 2 tells Claude the tests failed.
set -u
input="$(cat 2>/dev/null || true)"
case "$input" in *'"stop_hook_active":true'*|*'"stop_hook_active": true'*) exit 0;; esac

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root" || exit 0

dirty="$(git status --porcelain 2>/dev/null)"
ahead=0
if git rev-parse --verify -q origin/main >/dev/null; then
  git diff --quiet origin/main...HEAD -- 2>/dev/null || ahead=1
fi
if [ -z "$dirty" ] && [ "$ahead" = 0 ]; then
  exit 0
fi

if ! out="$( { npm test && node tools/validate.mjs; } 2>&1)"; then
  {
    echo "전체 시험 또는 데이터 검사가 실패했습니다 (scripts/check.sh). 실패한 시험을 고치거나, 고칠 수 없으면 사용자에게 그대로 알리세요."
    echo "$out" | grep -E '^not ok' | head -20
    echo "$out" | tail -15
  } >&2
  exit 2
fi
exit 0
