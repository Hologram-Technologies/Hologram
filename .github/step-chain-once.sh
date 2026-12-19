#!/usr/bin/env bash
# One step chain (hologram-spec Phase 1): the step chain's rules (which step is accepted, which kinds and signers a
# step may have, and why one is refused) are defined once, in Kappa.Session (model/network/hub/app/src/Kappa/Session.lex.tex), and
# every other model imports them (Kappa.Improve does). A model that defines any of them again is a second chain, and
# this check refuses it. Usage: step-chain-once.sh [folder]   (a folder is searched as it is; with none, git's files)
set -euo pipefail
home="model/network/hub/app/src/Kappa/Session.lex.tex"
names="stepAccept stepFits stepWhy stepAnswer kindSkill kindRule signerPerson signerQ signerVerifier kindAnswer stepKindAnswer"
pattern="name: ($(echo $names | tr ' ' '|'))[,}]"
if [ -n "${1:-}" ]; then cd "$1"; files=$(find . -type f -name '*.lex.tex' | sed 's#^\./##' | sort)
else cd "$(git rev-parse --show-toplevel)"; files=$(git ls-files '*.lex.tex' | sort); fi
if [ ! -f "$home" ]; then echo "step chain: $home is missing"; exit 1; fi
bad=0
for n in $names; do
  if ! grep -qE "name: $n[,}]" "$home"; then echo "MISSING  $home no longer defines $n"; bad=1; fi
done
for f in $files; do
  [ "$f" = "$home" ] && continue
  found=$(grep -oE "$pattern" "$f" | sed -E 's/name: //; s/[,}]$//' | sort -u | tr '\n' ' ' || true)
  if [ -n "$found" ]; then echo "AGAIN    $f defines ${found% }, which only $home may define"; bad=1; fi
done
if [ "$bad" = 0 ]; then echo "step chain: defined once, in $home"; else echo "step chain: not one"; fi
exit $bad
