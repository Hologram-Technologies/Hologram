# Origin wasm trial: certified Rust to WebAssembly

Date: 2026-12-30. Draft. The running module `hosts/web/origin.mjs` and its test are unchanged. Pull requests 696 and 699 were read and not modified.

## Isolated trial

`model/network/origin/` is not on `main`. This folder copies that model from pull request 696. LexLean 0.4.7 refuses the copied production lists because they name `js-std` (`LLT4001`). The six production roots here name `rust-std`. The definitions and the 16 theorems are otherwise the bytes from pull request 696.

The certificate covers the generated Rust on LexLean's declared Rust machine. It does not cover rustc, the WebAssembly, or the browser.

The committed `production/request.json` names `rust-std` and stores no κ. The hosts gate refuses a rise in stored κ, and LexLean 0.4.7 refuses a request with no digest (`LLC0201`). A projection run adds the `rust-std` digest from `lexlean production targets`: `blake3:d01c621eb73168a0c052c5179fd337e29d9fbe53aade1b9a780639611e7800df`. The full project's lock, semantic and source ids were `blake3:6a7f10dc993fe7c5bddda8cb58beaf4941f291d29789bf8aa7fbd71bc71d8910`, `blake3:ad7867bc847d7fe072de91842c940954e0d74157b6d3b4b0f095e3fe294e9dc6` and `blake3:253c9ffc677524541f32489fa94d863bf83c70a1c51e27b1d89e2d3dcf745113`.

## Projection

| Step | Result |
| --- | --- |
| LexLean 0.4.7 tarball SHA-256 | `7b13245ab3ea6f4f30734e67aa062017d388028a902cb04d6b138ec7154dd90d` |
| `rust-core` | refused: `term.bytes` needs heap allocation (`LLT4005`) |
| `check` of Origin and OriginProofs | passed |
| `verify` of Origin alone | attestation `blake3:7b819b5c13350b546e2a7574eb5623abc5a82d5819ef2b42ca5d16c0bcdfcc6f` |
| `verify` of OriginProofs on 0.4.7 | Lean was killed at 14.7 GiB (`LLV7002`) |
| The same 16 theorems on snapshot `v05-snapshot-8150926` | 16 of 16 proved |
| `production build` of the six roots, Origin only, proofs left out of the entrypoints because verify OOMs | certified `rust-std`, bundle `blake3:a9be398d85f987021101aa609f3ca5ad4e5fa66910cfbe78f5922573e8bcc084` |
| `production verify-artifact` | passed |
| A second projection of the same Origin-only project | identical package bytes and the same bundle id |

Generated crates are not committed: `hosts.py` counts `.rs` unless a generated ledger row names them, and this trial does not add those rows.

## Wasm

Pinned toolchain: rustc 1.97.1, target `wasm32-unknown-unknown`. The generated crates compiled. A harness outside the tree wrapped the six `run` exports. The certificate does not cover that harness, rustc, or the `.wasm`.

The `.holo` route already used by the kernels ships a guest evaluator. The smallest kernel guest in this repository is 36874 bytes; the holos themselves are 0.36 MB to 21 MB. Origin is not a Prism application project, so `prism-code build` has no origin `.holo` to reuse. Compiling the generated Rust is the leaner route for this workload.

## Answers

Generated JavaScript from the pull request 696 snapshot matched the committed BLAKE3 labels of that pull request. Wasm answers matched that generated JavaScript on 729 generated inputs, including malformed ones.

Against handwritten `origin.mjs`, the existing `origin.test.mjs` vectors agreed after a harness that maps tag bytes to the product's strings, `null`, and `{ code }` throws. The same harness agreed on the generated ASCII inputs. Known model limits from pull request 696 remain: Unicode `toLowerCase`, and the browser `URL` parser.

## Measurements

Eight alternating runs. Times are milliseconds. Call is time per `base32` of 32 bytes. Start is load or compile. Marshal is `hostOf` including the conversion the generated path needs.

| Engine | Path | Start median (min–max) | Call median (min–max) | Marshal median (min–max) |
| --- | --- | --- | --- | --- |
| Chromium 131 | handwritten | 0.30 (0–9.3) | 0.00040 (0.00035–0.0022) | 0.0049 (0.0045–0.0058) |
| Chromium 131 | generated JS | 0.30 (0.10–12.8) | 0.121 (0.119–0.144) | 0.617 (0.610–0.666) |
| Chromium 131 | wasm | 3.8 (2.8–51.4) | 0.0075 (0.0066–0.0093) | 0.019 (0.017–0.021) |
| Firefox 132 | handwritten | 0 (0–14) | 0.00050 (0.00050–0.0025) | 0.0030 (0.0025–0.0060) |
| Firefox 132 | generated JS | 1 (0–70) | 0.137 (0.131–0.139) | 0.594 (0.582–0.659) |
| Firefox 132 | wasm | 15 (6–68) | 0.054 (0.053–0.069) | 0.112 (0.110–0.116) |
| WebKit 18.2 | handwritten | 0 (0–2) | 0.0010 (0.00050–0.0030) | 0.0030 (0.0025–0.0070) |
| WebKit 18.2 | generated JS | 0 (0–15) | 0.310 (0.304–0.343) | 1.030 (1.017–1.039) |
| WebKit 18.2 | wasm | 11 (4–61) | 0.011 (0.0105–0.013) | 0.019 (0.018–0.020) |

| File | Bytes | gzip |
| --- | --- | --- |
| `origin.mjs` | 3568 | 1603 |
| six generated `index.js` | 172457 | 38539 |
| measured wasm | 80617 | 19773 |
| shared loader | 2122 | 858 |

Pull request 696 measured Chromium 2000 `base32` calls at 2.9 ms handwritten and 226 ms generated. This run's generated call time is in the same range.

## Rebuild identity

Two LexLean projections of the generated Rust were identical.

Two Cargo builds of the combined wasm, without a workspace profile, were not identical. Two workspace builds with profile at the workspace root were identical: 80497 bytes, `blake3:99422e9a14a23b09fe5f2c54a6a82a65b91f3c19d7af299b8e25e50f3298f346`. A one-crate wasm rebuild was also identical.

## Loader

The shared loader is 54 lines, 2122 bytes. It instantiates a module, copies bytes in, and copies the packed answer out. One loader can serve every module that uses that ABI. Each product module still needs a thin adapter from strings, `null`, and throws to bytes and tags, unless the product starts calling the byte ABI.

Keyword count of `hosts/web` `.mjs`/`.js` outside `vendor`, `test`, and `fixtures`: 216 files with no browser keyword, 368 with one. That is an upper estimate of pure logic. HTML files: 33, all need the page.

## Checks

Run: LexLean 0.4.7 checksum; `check`; Origin `verify`; OriginProofs `verify` OOM; snapshot verify of the 16 theorems; Origin-only `production build` and `verify-artifact`; rustc 1.97.1 wasm32; `node --test hosts/web/test/origin.test.mjs` (3 of 3); equivalence harness; three-browser bench; two projections; two workspace wasm rebuilds.

Not run: `qortara check` (the tool is not installed); `prism-code check` of this project; a switch of the running page.
