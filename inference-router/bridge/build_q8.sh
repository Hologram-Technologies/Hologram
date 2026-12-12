#!/bin/sh
# Builds the loopback test's 8-bit device and the stand-in provider's state saver on AI engine's generated crates.
# Usage: build_q8.sh <uor-forward artifact dir> <kernels-trial dir> <out dir>
# Crates: uor_resume_q8 and uor_save_q8 (Quant.Resume), from run 48966024038 (7c4cca70). The 8-bit product is
# put in by kernels-trial/bridge/patch_q8.py; device_q8.rs and save_q8.rs are appended as the hand-written edges.
set -e
art=$1; kt=$2; out=$3; here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$out"
for c in uor_save_q8 uor_resume_q8; do
  rm -rf "$out/$c"; cp -r "$art/$c" "$out/$c"
  python "$kt/bridge/patch_q8.py" "$out/$c"
  printf '\n[workspace]\n' >> "$out/$c/Cargo.toml"; mkdir -p "$out/$c/src/bin"
done
cat "$here/save_q8.rs" >> "$out/uor_save_q8/src/lib.rs"
echo 'fn main() { uor_save_q8::tool::main(std::env::args().collect()) }' > "$out/uor_save_q8/src/bin/save.rs"
cat "$here/device_q8.rs" >> "$out/uor_resume_q8/src/lib.rs"
echo 'fn main() { let a: Vec<String> = std::env::args().collect(); uor_resume_q8::device::main(a[1].clone(), a[2].parse().unwrap(), a[3].clone()) }' > "$out/uor_resume_q8/src/bin/device.rs"
for c in uor_save_q8 uor_resume_q8; do (cd "$out/$c" && cargo build --offline --release); done
