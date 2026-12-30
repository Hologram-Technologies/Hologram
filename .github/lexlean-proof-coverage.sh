#!/usr/bin/env bash
# Every .lex.tex that states a theorem is either named by a proof step or on the exempt list below.
# The exempt list is short on purpose: tests, fixtures, prototypes, and the planted-false prototype.
set -euo pipefail
root=${1:-.}
cd "$root"

exempt() {
  case "$1" in
    hosts/web/test/*) echo "hosts/web/test is a test folder, left out of the proof steps" ;;
    hosts/web/fixtures/*) echo "hosts/web/fixtures holds an old toolchain fixture, not a shipped model" ;;
    docs/prototypes/*) echo "docs/prototypes is documentation; planted-false.lex.tex is meant to be false" ;;
    tools/engine-harness/test/*) echo "tools/engine-harness/test is a planted test model" ;;
    *) return 1 ;;
  esac
}

covered() {
  case "$1" in
    model/foundation/legal/*|model/foundation/strings/*|model/foundation/screen/*) return 0 ;;
    model/compute/tensor/std/*|model/compute/tensor/model/*) return 0 ;;
    hosts/web/messenger/model/*|hosts/web/messenger/search-rule/*) return 0 ;;
    hosts/web/shared/lexlean/*) return 0 ;;
    model/foundation/sandbox/*|model/compute/workspace/*|model/compute/runtime/*) return 0 ;;
    model/foundation/agent/*|model/foundation/voice/*|model/network/networking/*) return 0 ;;
    model/network/fleet/*|model/network/names/*|model/foundation/door/*) return 0 ;;
    model/foundation/skill/*|model/foundation/onboarding/*|model/network/browser/*) return 0 ;;
    model/foundation/home/*|model/foundation/interface/*|model/foundation/ui-kit/*) return 0 ;;
    model/foundation/entry/*|model/foundation/brand/*|model/compute/arm64/*) return 0 ;;
    model/compute/engine/*|model/compute/machine/*|model/network/hub/*) return 0 ;;
    model/storage/keep-proofs/*|model/compute/kept-proofs/*|model/storage/content-store/*) return 0 ;;
    model/foundation/integer-only/*) return 0 ;;
    *) return 1 ;;
  esac
}

missing=0
while IFS= read -r file; do
  if grep -q '^theorem{' "$file"; then
    if reason=$(exempt "$file"); then
      echo "EXEMPT $file: $reason"
    elif covered "$file"; then
      echo "COVERED $file"
    else
      echo "UNCOVERED $file"
      missing=1
    fi
  fi
done < <(find . -name '*.lex.tex' -not -path './.git/*' | sed 's|^\./||' | sort)

exit "$missing"
