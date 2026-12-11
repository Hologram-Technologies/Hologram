#!/bin/sh
# Adds HfRepoHoloStreamCompiler::from_parts to R4's runtime, right after the impl line, so the engine can
# build a model from integers and a compiled tokenizer without parsing JSON. Refuses if the anchor moved.
set -eu
f="$1/crates/wasm/src/holo_geometric_runtime.rs"
grep -c '^impl HfRepoHoloStreamCompiler {$' "$f" | grep -qx 1
sed -i "/^impl HfRepoHoloStreamCompiler {\$/r $(dirname "$0")/from_parts.rs" "$f"
grep -q 'pub fn from_parts(' "$f"
