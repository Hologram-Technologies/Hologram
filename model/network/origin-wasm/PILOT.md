# Origin, source-kind, kappa-cid, mirror-block and mirror-draw, projected to WebAssembly

The product modules `hosts/web/origin.mjs`, `hosts/web/source-kind.mjs`, `hosts/web/kappa-cid.mjs` and the tag and attribute classifiers in `hosts/web/mirror-draw.mjs` call one shared WebAssembly module, `hosts/web/origin.wasm`. The handwritten code they replace remains in git at `origin/main`. `mirror-block.mjs` stays handwritten: its adapter was longer than the file it replaced.

## What runs

- `hosts/web/wasm-load.mjs` is the one hand-written loader the owner approved on 30 December 2026. It loads the module, holds the bytes to the expected blake3 address, copies bytes in and the answer out. Wrong bytes, a missing file, or a trap refuse. There is no fallback to the old code.
- Each adapter maps strings, `null`, and throws. Unicode `toLowerCase` and the browser `URL` parser stay in `origin.mjs`, so callers keep the same answers.
- `space.mjs` loads `origin.mjs` only when `origin.json` names a domain. `space-source.mjs`, `q-skills.mjs`, `ide-bridge.mjs` and `agent-branch.mjs` load their adapters when those answers are first needed, so a space open with no domain does not wait for the module.

## Certificate

Released LexLean 0.4.7 checked and verified the Origin, SourceKind, KappaCid and MirrorDrawKind models. Production build projected their roots to certified `rust-std`.

The 16 Origin theorems were proved on the unreleased snapshot `v05-snapshot-8150926`. On LexLean 0.4.7, `empty_bytes_encode_to_empty`, `rfc_f_encodes_to_my`, `rfc_fo_encodes_to_mzxq` and `rfc_foo_encodes_to_mzxw6` proved when each was its own module. `rfc_foob_encodes_to_mzxw6yq` ran out of memory as one reflexivity proof, at 15,200,592 KB. Reframed as four `encodeStep` lemmas and one `finishEncode` lemma, those five lemmas proved, each under 2.6 GB. The whole encoding theorem is not yet closed from those lemmas, so `rfc_foob_encodes_to_mzxw6yq` stays undecided on 0.4.7. The later theorems are undecided on 0.4.7.

The certificate covers the generated Rust on LexLean's declared Rust machine. It does not cover rustc, the WebAssembly, or the browser.

`production/request.json` stores no κ. A projection run adds the `rust-std` digest `blake3:d01c621eb73168a0c052c5179fd337e29d9fbe53aade1b9a780639611e7800df`.

## Rebuild

Two workspace builds with rustc 1.97.1, `wasm32-unknown-unknown`, `codegen-units = 1`, `lto = true`, `panic = abort`, `strip = true`, and `-j 1` gave the same 156266 bytes, `blake3:8f91972c9e0e9822903d5bdea5960c5d5c45c26e2333fa369e609d47d5e391b7`.
