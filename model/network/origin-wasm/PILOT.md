# Origin and source-kind, projected to WebAssembly

The product modules `hosts/web/origin.mjs` and `hosts/web/source-kind.mjs` now call one shared WebAssembly module, `hosts/web/origin.wasm`. The handwritten encoding and path classifier they replace remain in git at `origin/main`.

## What runs

- `hosts/web/wasm-load.mjs` is the one hand-written loader the owner approved on 30 December 2026. It loads the module, holds the bytes to the expected blake3 address, copies bytes in and the answer out. Wrong bytes, a missing file, or a trap refuse. There is no fallback to the old code.
- `origin.mjs` maps strings, `null`, and throws. Unicode `toLowerCase` and the browser `URL` parser stay in that file, so callers keep the same answers.
- `source-kind.mjs` maps a path and a project set to bytes.

## Certificate

Released LexLean 0.4.7 checked and verified `Origin.lex.tex` (attestation `blake3:cbb3b7a60b35d471106e3f16bec47a05bb759e66710bc09d74e32d8bb6aa6ff7`) and `SourceKind.lex.tex` (attestation `blake3:d14cf289d5d5ed9de654ec2da484567b844ea52b061586eb822a39e49fe158a1`). Production build of the six Origin roots gave bundle `blake3:a9be398d85f987021101aa609f3ca5ad4e5fa66910cfbe78f5922573e8bcc084`. SourceKind gave bundle `blake3:0203733bf58eabec1f33aeea2bcd2e335c00badfa851cee4dd394e6f429b2f6f`.

The 16 Origin theorems were proved on the unreleased snapshot `v05-snapshot-8150926` in the trial pull request. On 0.4.7, verifying `OriginProofs` ran out of memory. The certificate covers the generated Rust on LexLean's declared Rust machine. It does not cover rustc, the WebAssembly, or the browser.

`production/request.json` stores no κ. A projection run adds the `rust-std` digest `blake3:d01c621eb73168a0c052c5179fd337e29d9fbe53aade1b9a780639611e7800df`.

## Rebuild

Two workspace builds with rustc 1.97.1, `wasm32-unknown-unknown`, `codegen-units = 1`, `lto = true`, `panic = abort`, `strip = true`, and `-j 1` gave the same 95266 bytes, `blake3:84bd5e167e95cd9aa5d1b00242f3e23fbf1dadbbd85d7c7cf71c663c8e6a6896`.
