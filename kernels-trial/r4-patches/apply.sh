#!/bin/sh
# Adds HfRepoHoloStreamCompiler::from_parts to R4's runtime, right after the impl line, so the engine can
# build a model from integers and a compiled tokenizer without parsing JSON. Refuses if the anchor moved.
set -eu
f="$1/crates/wasm/src/holo_geometric_runtime.rs"
grep -c '^impl HfRepoHoloStreamCompiler {$' "$f" | grep -qx 1
sed -i "/^impl HfRepoHoloStreamCompiler {\$/r $(dirname "$0")/from_parts.rs" "$f"
grep -q 'pub fn from_parts(' "$f"

# R4's two observer hooks (the per-token trace frame as JSON, and each text delta with its step as a JS number)
# are the engine's only floats: serde_json's writer, float printing, and a u32 cast to a JS double. The engine
# streams through its own exports, so the hooks stay off unless the "observatory" cfg is set.
n=$(grep -c '^#\[cfg(target_arch = "wasm32")\]$' "$f")
sed -i '/^#\[cfg(target_arch = "wasm32")\]$/{N;/\n\(pub(crate) \)\{0,1\}fn emit_holo_\(trace_frame\|stream_delta\)(/s/^#\[cfg(target_arch = "wasm32")\]/#[cfg(all(target_arch = "wasm32", observatory))]/}' "$f"
sed -i '/^#\[cfg(not(target_arch = "wasm32"))\]$/{N;/\n\(pub(crate) \)\{0,1\}fn emit_holo_\(trace_frame\|stream_delta\)(/s/^#\[cfg(not(target_arch = "wasm32"))\]/#[cfg(not(all(target_arch = "wasm32", observatory)))]/}' "$f"
test "$(grep -c 'observatory)))\]$' "$f")" = 2
test "$(grep -c '^#\[cfg(all(target_arch = "wasm32", observatory))\]$' "$f")" = 2
