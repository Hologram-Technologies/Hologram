#!/usr/bin/env bash
# The part of this repository the shell's browser tests may read: HEAD's tree less the paths named here, which are the
# ones ci-plan.sh lets a pull request change without the browsers (hub_only there; the owner's decisions are beside it).
# Everything else counts until it is named.
#
#   bash .github/browsers-tree.sh              prints git's id of that tree; ci-kappa.mjs makes the browsers' κ of it
#   bash .github/browsers-tree.sh --take-away  removes the named paths from the checkout: a browser job runs this first, so
#                                              a test that comes to read one fails there, and the κ never stands for less
#                                              than what is read
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
unread=(model/network/hub services/payments services/dashboard services/holohub tools/hub model/compute/engine model/compute/machine tools/engine-harness deploy/releases .github
  ':(exclude).github/ci-plan.sh' ':(exclude).github/ci-kappa.mjs' ':(exclude).github/browsers-tree.sh'
  ':(exclude).github/workflows/shell-test.yml')
if [ "${1:-}" = --take-away ]; then
  git rm -rqf --ignore-unmatch -- "${unread[@]}"
else
  # A second index, so the checkout's own is left as it is.
  dir=$(mktemp -d); trap 'rm -rf "$dir"' EXIT
  export GIT_INDEX_FILE="$dir/index"
  git read-tree HEAD
  git rm -rqf --cached --ignore-unmatch -- "${unread[@]}"
  git write-tree
fi
