#!/usr/bin/env bash
# Foundation once: every tracked Foundation/<Name>.lex.tex of one name holds the same bytes, and where the seed project
# (model/network/hub/app) has that name, they are the seed's bytes. Each project still carries its own copy, because prism-code
# builds one project from one source folder; until one model holds them all (hologram-spec 9.1), this is what keeps
# the copies one file. Usage: foundation-once.sh [folder]   (a folder is searched as it is; with none, git's files)
set -euo pipefail
seed="model/network/hub/app/src/Foundation"
if [ -n "${1:-}" ]; then cd "$1"; files=$(find . -type f -path '*/Foundation/*.lex.tex' | sed 's#^\./##' | sort)
else cd "$(git rev-parse --show-toplevel)"; files=$(git ls-files | grep -E '(^|/)Foundation/[^/]+\.lex\.tex$' | sort); fi
declare -A ref
bad=0; seen=0
for f in $files; do
  seen=$((seen + 1)); name=$(basename "$f")
  if [ -z "${ref[$name]:-}" ]; then
    if [ -f "$seed/$name" ]; then ref[$name]="$seed/$name"; else ref[$name]="$f"; fi
  fi
  if ! cmp -s "$f" "${ref[$name]}"; then echo "DIFFERS  $f is not the bytes of ${ref[$name]}"; bad=1; fi
done
if [ "$seen" = 0 ]; then echo "Foundation: no file found"; exit 1; fi
if [ "$bad" = 0 ]; then echo "Foundation: $seen files, each name one file's bytes"; else echo "Foundation: copies differ"; fi
exit $bad
