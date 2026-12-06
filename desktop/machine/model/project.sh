#!/bin/bash
# Checks the machine model, has Lean's kernel prove its theorems and LexLean's certificates, and projects the root
# HoloMachine.Machine.machineDecide to the certified rust-core crate desktop/machine/policy/holo_machine_policy.
# Needs lexlean (0.4.6) and elan with Lean 4.32.2 on PATH, and node (for the lock's BLAKE3 label, shell/store.mjs).
# Usage: project.sh [WORK]   WORK: a scratch folder (default: a temporary one), the project is copied there.
#        project.sh --check  projects again and fails if the committed crate differs.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
check=false
if [ "${1:-}" = "--check" ]; then check=true; shift; fi
work=${1:-$(mktemp -d)}
rm -rf "$work" && mkdir -p "$work"
(cd "$here" && tar --exclude=.lexlean --exclude=.lake -cf - .) | tar -C "$work" -xf -
cd "$work"
python3 gen-proofs.py /tmp/holo-machine-proofs.lex.tex >/dev/null
cmp -s /tmp/holo-machine-proofs.lex.tex src/MachineProofs.lex.tex || { echo "src/MachineProofs.lex.tex is not gen-proofs.py's output" >&2; exit 1; }
lexlean --color never check 2>&1 | tee check.txt | tail -3
read -r source semantic < <(sed -n 's/.*source \([a-z0-9:]*\), semantic \([a-z0-9:]*\).*/\1 \2/p' check.txt)
lock=$(cd "$repo" && node --input-type=module -e 'const {readFile}=await import("node:fs/promises"); const {labelOf}=await import("./shell/store.mjs"); console.log(labelOf(new Uint8Array(await readFile(process.argv[1]))))' "$work/lexlean.lock")
core=$(lexlean production targets | python3 -c 'import json,sys; print({t["id"]: t["digest"] for t in json.load(sys.stdin)["targets"]}["rust-core"])')
printf '{"expect":{"lock_kappa":"%s","semantic_id":"%s","source_id":"%s"},"roots":[{"package":{"name":"holo_machine_policy","version":"0.1.0"},"root":"HoloMachine.Machine.machineDecide","targets":[{"digest":"%s","id":"rust-core"}]}],"spec":"lexlean/production-request/2"}' "$lock" "$semantic" "$source" "$core" > request.json
lexlean --color never production build --request request.json 2>&1 | tail -3
package=$(find .lexlean/production -mindepth 4 -maxdepth 4 -type d -path '*/packages/rust-core/holo_machine_policy' | head -1)
test -n "$package"
dest="$here/../policy"
if $check; then
  diff -r "$package" "$dest/holo_machine_policy" && cmp request.json "$dest/request.json" && echo "the committed crate is the model's projection"
else
  rm -rf "$dest" && mkdir -p "$dest" && cp -r "$package" "$dest/" && cp request.json "$dest/request.json"
  echo "projected to $dest/holo_machine_policy"
fi
