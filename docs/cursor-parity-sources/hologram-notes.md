# Hologram primitives for Holospace (browser-native, BLAKE3 κ-addressed AI IDE)

Repo: github.com/Hologram-Technologies/hologram-compute, branch main.
HEAD studied: d63cce2cd245a42eb500909e4fae847bdb637363 (merge of PR #165, 2026-11-27). Every path below is at that SHA; "@" means "at d63cce2".
Method: recursive tree via `gh api git/trees?recursive=1` (1,066 blobs, not truncated), and reads from the local checkout C:\hl\src\hologram, which is at 8d5b212 (4 commits behind). `gh api compare` shows those 4 commits change only six files in crates/hologram-emulator/src/emulator/ (pc/bios.rs, pc/dev.rs, pc/snapshot.rs, x64.rs, x64_jit.rs, x64_legacy.rs); x64_jit.rs was read from the remote at d63cce2, everything else locally is byte-equal to d63cce2. Local untracked files (holo-linux/, docs/research/local-machine-speed.md, .claude/worktrees/) are NOT in the repo and were ignored.
Nothing was compiled or run. All throughput figures are the repo's own published numbers, not re-measured.

## 1. Crate map (one line each; browser = builds for wasm32)

- uor-hologram (root, `src/lib.rs`): feature-gated facade, import as `hologram`; publish=false (Cargo.toml).
- hologram-types: dtype/shape vocabulary, hasher selection. wasm32: yes, CI `cargo check --target wasm32-unknown-unknown` (.github/workflows/ci.yml ~L200).
- hologram-ops: op catalog + reference evaluators (README says "closed 64-op catalog"). wasm32: yes (same CI job).
- hologram-graph: arena DAG IR, schedule, backward graph. wasm32: yes (same CI job).
- hologram-compiler: Graph → .holo (lowering, fusion, source frontends). wasm32: via hologram-ffi wasm driver only (sdk/typescript/wasm/driver/Cargo.toml).
- hologram-archive: .holo format, BLAKE3-deduped weights, certificates, `WeightProvider`. wasm32: via the ffi driver.
- hologram-compute: kernels, CPU SIMD (AVX-512/AVX2/NEON/wasm simd128/relaxed-simd), wasm worker pool, Metal, wgpu. wasm32: CPU path yes (scripts/wasm-conformance.sh, BENCHMARKS.md "Decode int8 GEMV ... wasm SIMD128"); wgpu backend is `std` + native wgpu, no WebGPU/browser evidence (crates/hologram-compute/src/wgpu_backend/mod.rs, Cargo.toml feature `wgpu = ["std", ...]`).
- hologram-exec: `InferenceSession`, content-addressed buffer pool, GraphMemo, lazy weights, warm-start. wasm32: via ffi driver.
- hologram-ffi: C ABI + wasm bindings (`wasm` feature); `ai` feature delegates to the separate hologram-ai repo (crates/hologram-ffi/src/ai.rs).
- hologram-space: the space contract, KappaStore/KappaSync traits, κ addressing, piece tables, realizations. no_std; wasm32 yes (ci.yml "no_std tri-target" ~L360).
- hologram-tck: conformance battery + reference `MemKappaStore`.
- hologram-store: KappaStore backends `bare`, `native` (redb), `file` (large-blob), `opfs` (browser). wasm32: `bare` and `opfs` yes.
- hologram-net: KappaSync transports: `bare` frames (no_std, wasm32 yes), `http` protocol (pure) + `live` HTTP/1.1 over std::net, `tcp` Kademlia DHT (tokio), `quic` (quinn). Only `bare` + pure `http` are browser-usable.
- hologram-runtime: container lifecycle, snapshot-as-κ, capability enforcement; engines `engine-wasmtime` (native) and `engine-wasmi` (no_std, wasm32 yes).
- hologram-emulator: deterministic RISC-V / x86-64 / aarch64 cores; x86-64 has a block compiler emitting WebAssembly (crates/hologram-emulator/src/emulator/x64_jit.rs @d63cce2).
- hologram-cli: the `hologram` binary (compile/execute/bench + store/route/serve node). Native only.
- hologram-bench, hologram-conformance: criterion benches; cucumber BDD + meta gates.
- hologram-efi: UEFI boot binary (workspace-excluded).
- spaces/holospaces: portable peer core (emulators glue, κ-disk, OCI/devcontainer import, content_net, identity, projection).
- spaces/holospaces-browser: wasm-bindgen browser peer + a VS Code web workbench with builtin extensions holospace-fs, -scm (isomorphic-git), -search, -tasks (spaces/holospaces-browser/web/builtin-extensions/*/package.json).
- spaces/holospaces-node: native edge peer (egress, ota, storage).
- sdk/typescript (+ native, wasm), sdk/python: thin SDKs over the ffi.

## 2. KappaStore / space contract

Spec: specs/refactor/02-space-contract.md. Trait: crates/hologram-space/src/substrate.rs L681-800.
- Storage is synchronous by law (02-space-contract.md L220-239): OPFS `FileSystemSyncAccessHandle` is sync inside a Worker. Network and runtime lifecycle are async, maybe-Send (`?Send` on wasm32).
- Core methods: `put(axis, bytes) -> κ` (idempotent), `get`, `contains`, `pin`, `unpin`, `iterate`, `pinned_roots`, approx count/bytes (substrate.rs L681-698).
- Axes: blake3 (canonical), sha256, sha3-256, keccak256, sha512 via `address_bytes_axis` / `verify_kappa_axis` (substrate.rs L135-207); `put_axis/get_axis` default to `UnknownAxis` (L712-724). Label widths 71..135 bytes.
- Pin: roots exempt from eviction; eviction is a separate `GarbageCollect::gc(registry)` reachability walk (substrate.rs L811-813).
- Range: `content_len`, `get_range(κ, offset, len)` with defaults that `get` the whole blob and slice (L732-756). Only `FileKappaStore` overrides them (crates/hologram-store/src/file.rs L663-694).
- Streaming writes: `put_writer(axis, expected) -> KappaWriter`; with `expected`, unverified bytes never become visible (L759-772). Default buffers in RAM; `FileKappaStore` streams (file.rs L694).
- `derive_label(domain, inputs)`: order-sensitive memo key from operand κs (substrate.rs L163-171).
- `get_with_fetch`: local, else fetch + verify + cache (substrate.rs L862-878).
- Browser store `OpfsKappaStore` (crates/hologram-store/src/opfs/sync_store.rs): one append-only pack file + in-RAM index; `pin`/`unpin` are no-ops, `pinned_roots` empty, no range/stream overrides, index not persisted (constructed over a "freshly-truncated" handle, L1-45), `get` does not re-verify. The async file-per-κ `js_api` layer + SAB/Atomics bridge does persist across reloads (opfs/js_api.rs, opfs/bridge.rs header).

## 3. Verified content primitives

- Piece tables (crates/hologram-space/src/piece.rs): 1 MiB pieces = real BLAKE3 subtrees via `blake3::hazmat`, so the table (32 B per MiB, `HPTREE01` wire form) is self-certifying against the plain `blake3:` κ; "Bao with a 1 MiB chunk group and only the bottom level kept" (L1-28). API: `PieceTree::{from_bytes, from_parts, verify_root, verify_piece, verify_range, pieces_covering, encode, decode}`, `PieceTreeBuilder` (holds ≤1 piece), `StreamVerifier::with_len` (bounded streaming verify), `PieceSink` trait, `piece_chaining_value` for parallel table builds. no_std, `wasm32_simd` enabled (crates/hologram-space/Cargo.toml). No 1 KiB-granular Bao outboard and no sub-MiB verified range: ranges are verified at piece granularity.
- Multi-source verified fetch: `hologram_net::http::fetch::{fetch_piece_tree, fetch_pieces}` (crates/hologram-net/src/http/fetch.rs L1-18, L173). Table taken from the first source whose table hashes to κ; pieces pulled with HTTP Range across sources, N workers (default 8), each piece verified before the sink; forging source dropped at once; resume via `done[]`. Native only: feature `live`, uses std::thread + std::net (http/mod.rs L174-179). Server side: `GET/HEAD /cas/{κ}` with Range, ETag, CORS, keep-alive, and `/cas/{κ}/pieces` (http/live.rs L1-6, L123, L179, L480). Resumable disk sink: `FileKappaStore::resume_partial` / `PartialBlob` re-verifies pieces on restart (crates/hologram-store/src/file.rs L16-17, L271-298, L778-926).
- GraphMemo (crates/hologram-exec/src/session.rs L40-110): LRU map from input-port κ-labels to output-port κ-labels, cap 1024; O(1) in graph size; per-node κ derivation elides identical sub-computations (CSE, common prefix) via `NodeMeta` (L111-125). Pure cache: eviction never changes results.
- Warm-start store (crates/hologram-exec/src/warm.rs L1-50): persisted κ-label → result bytes. Explicitly a TRUSTED cache: keys are derivation labels, values cannot be self-verified.
- Lazy weights: `WeightProvider { size, get_range }` (crates/hologram-archive/src/weight.rs L43-62); `BufferArena::{set_lazy_budget, pin_lazy, page_and_bind_group}` with LRU eviction under a byte budget (crates/hologram-exec/src/buffer.rs L476-680; wired at session.rs L630-675). Residency unit is the whole weight; `page_one` checks only length, not hash (buffer.rs L597-638), so the provider must verify.
- `Cpu::resume_lazy` (crates/hologram-emulator/src/emulator/x64_pager.rs L1-23, L109-130): resume an x86-64 machine with RAM as a list of 4 KiB page BLAKE3 digests; a page is fetched from a host `PageSource` on first touch and accepted only if it hashes to its name; host may push ahead (`provide_page`); disk sectors also by name over a KappaStore. Browser binding `X64Workspace.resumeLazy/providePage/names/absentPages/missingPage/suspendNamed` (spaces/holospaces-browser/src/lib.rs L2430-2520); names are 37-byte records (kind, index, digest) in a canonical order so packs need no index.
- Runtime snapshots: `Snapshot` realization binds container id, previous snapshot, storage-quota ledger and memory payload (crates/hologram-space/src/realizations.rs L318-350); suspend → κ, resume elsewhere (crates/hologram-runtime/examples/live_migration.rs). `ChainCompaction` realization exists (realizations.rs L522).

## 4. Compute / inference

- Engine: graph → .holo → `InferenceSession` over a content-addressed buffer pool (README "How it works"; crates/hologram-exec/src/buffer.rs L1-30).
- Ops relevant to local models (crates/hologram-ops/src/kind.rs): MatMul variants, Dequantize, Gather ("embedding lookup", L149-157), RotaryEmbedding (L145), Attention variants, Softmax, LayerNorm, RmsNorm, Conv2d. No TopK/ArgMax found in ops (grep). No vector-search, ANN index, cosine-similarity search, tokenizer runtime or embedding API in this repo; tokenizers travel as opaque archive `Extension` sections (exec/session.rs, archive writer).
- Decode attention without KV recopy (`DecodeAttentionCall` κ119, `DecodeAttentionValidCall` κ121; BENCHMARKS.md L120-175).
- Quantization: i8, u8, i4, E8 lattice codebook 1 bit/weight (README L145-150; crates/hologram-compute/src/quant_tier.rs L21-38). Model import of GGUF/ONNX is addressed via uor-addr (`model-formats`, crates/hologram-archive/src/address.rs L10, L118); full model lowering lives in the separate hologram-ai repo (docs/adrs/0001-hologram-ai-execution-layer.md), not studied.
- LUT materialization: f16/bf16 activations as 65,536-entry tables (~28x on bf16 GELU), quantized-domain tables (README L115-130; BENCHMARKS.md L511-560).
- Browser parallelism: embedder-provided wasm worker pool over shared memory, deterministic column partition (crates/hologram-compute/src/cpu/wasm_pool.rs L1-30). Requires COOP/COEP.
- GPU: wgpu backend native only; Metal backend. No WebGPU path verified.
- "Holographic" encoding: none found beyond the project name; `compression` feature in hologram-archive is empty (crates/hologram-archive/Cargo.toml).

## 5. Networking

- `KappaSync { fetch, announce, discover, add_peer, add_gateway }`, verify-on-receipt mandatory (substrate.rs L815-860). Spec admits string-address `add_peer/add_gateway` is a known law violation to fix (02-space-contract.md L106-111).
- `bare::BareNetSync`: no_std frame protocol `u32 len | u8 kind | payload` over a `NetworkInterface` (crates/hologram-net/src/bare.rs L1-20). Runs in the browser over `PacketLink` (spaces/holospaces/src/content_net.rs L1-22).
- WebRTC: one ordered reliable data channel between tabs; signaling out of band, no server (spaces/holospaces-browser/src/webrtc.rs L1-34).
- TCP κ-XOR Kademlia DHT: 256 buckets, K=20, no transport encryption ("No Noise handshake") (crates/hologram-net/src/tcp/mod.rs L1-25, tcp/dht.rs). Native only.
- QUIC (quinn): TLS skip-verify, integrity from κ; doc says iroh blocked by a blake3 1.5 pin (crates/hologram-net/src/quic.rs L1-20), which conflicts with hologram-space now requiring blake3 >=1.8 (crates/hologram-space/Cargo.toml) — stale doc or still-true for uor-prism-crypto; not verified.
- Version negotiation: highest common wire version, refuse otherwise (crates/hologram-net/src/protocol.rs).
- Egress relay: content-blind TCP-over-WebSocket relay for guest traffic (spaces/holospaces-browser/web/relay.mjs, src/wsnet.rs).
- No gossip/pubsub transport found; `Channel` realization and runtime channel fan-out exist (crates/hologram-runtime/tests/channel_fanout.rs). No browser DHT; browser discovery is only over directly linked peers.

## 6. Identity, signatures, capabilities, attestations

- Capabilities (substrate.rs L486-600): storage roots, quota, HTTPS fetch/announce scopes, publish/subscribe channels, memory, CPU ms per event, DRR priority weight; `admits` = delegation containment, with a fix for "0 = unbounded" widening. Enforced at spawn_child (crates/hologram-runtime/src/lib.rs L620-640); Delegation edge stored as κ for transitive revoke (realizations.rs L540-560).
- Wasmtime engine enforces fuel per event, memory limit, storage quota, storage roots (crates/hologram-runtime/src/engine_wasmtime/mod.rs L60-170, L486-585). The wasmi engine (the browser engine) has no fuel or memory limiting in its source and an empty linker (crates/hologram-runtime/src/engine_wasmi.rs L1-30; grep finds no fuel/limit code).
- Crypto seams only, no production implementations in core: `SignatureVerifier`, `PayloadCipher` (AEAD), `KeyWrapper`, `convergent_nonce` / `seal_private` (substrate.rs L603-680). ed25519, ChaCha20-Poly1305, X25519 are dev-dependencies used in tests/examples (crates/hologram-space/Cargo.toml; tests/attestation_ed25519.rs, tests/forward_secrecy_x25519.rs, examples/private_confidentiality.rs).
- Realizations: `AttestationKey`, `SessionAttestation` (app, caps, space, engine, signing key, detached signature), `RevocationEvent` chain, `KeyRotation`, `KeyEpoch`/`KeyWrap` membership epochs, `AuditEvent` append-only chain, `Network` with tier Public/Restricted/Private (realizations.rs L1195-1260, L1355-1480, L1625-1712, L1800-1860).
- `NetworkTier::admits` is only called from examples/tests, not from any transport in hologram-net (grep over crates/ and spaces/).
- Operator identity = κ of a public key; `Roster` is unsigned content (spaces/holospaces/src/identity.rs L1-110). No signed mutable pointer ("latest head" record) found anywhere.

## 7. MCP / agent / LLM / IDE code

- No MCP, agent loop, LLM client, embeddings search or completion code in this repo (grep over crates/, spaces/, specs/).
- IDE-adjacent: VS Code web workbench + builtin extensions (fs over virtio-9p, scm via isomorphic-git, search, tasks) and an LSP test (spaces/holospaces-browser/web/{build-workbench.mjs,lsp-test.mjs,builtin-extensions/}); Surface `Intent::{TerminalInput, FileEdit, FrameRegion}` with κ in, κ out (02-space-contract.md L179-211).
- LLM inference lives in the sibling public repo Hologram-Technologies/hologram-ai (last push 2026-08-28), not studied.

## 8. Published numbers (BENCHMARKS.md; method stated per section)

- Large blobs, Ryzen AI Max 390, Windows 11, `just large-blob-bench`, 1 GiB, CPU 70-77% busy, numbers are floors (BENCHMARKS.md L399-430): BLAKE3 one-shot 5.99 GB/s; StreamVerifier 5.99 GB/s; piece table build 4.96 GB/s; piece verify 6.77 GB/s (1 thread) / 48.75 GB/s (24 threads); table 32,792 B/GiB; file-store `get_range` 4 KiB random 10.3 µs; verified fetch 1 source 1.02 GB/s, 3 sources 1.38 GB/s (2.29 quieter), to disk 0.15 GB/s; loopback ceiling 0.56 GB/s per raw TCP stream.
- Memo (criterion, v0.5.0, shared CI VM): 8-op chain 584 µs cold vs 150 ns memo hit; MLP 3.00 ms vs 3.02 µs (BENCHMARKS.md L432-441). Tiered re-execute ~155-169 ns (L555-562).
- wasm SIMD128 int8 decode GEMV under wasmtime: 1x896x896 46 µs (17.4 GB/s) ... 1x3584x18944 5.9 ms (11.5 GB/s); relaxed-SIMD +26% on the 7B shape (L564-595).
- wasm pooled decode attention (wasip1-threads, wasmtime, 4 participants): L=8192 1.20-1.75 ms vs 4.7-4.9 ms serial; L=32768 7.3-8.1 ms (L140-152).
- Not measured anywhere: browser (Chromium) numbers for any of the above, OPFS throughput, WebRTC throughput, piece fetch in a browser.
- CI perf gate: interleaved PR vs base, fails on >10% and >2σ regression (BENCHMARKS.md L596-625, .github/workflows/perf-gate.yml referenced there; note perf-gate.yml is NOT in the tree at d63cce2 — the workflows present are api-gate, benchmarks, ci, deploy-site, publish*, release, semver-gate, slack-notify, version-bump).

## 9. Licence and maturity

- Licence: workspace `license = "MIT OR Apache-2.0"` (Cargo.toml L92), LICENSE-APACHE and LICENSE-MIT present; GitHub's detector reports only Apache-2.0.
- Version: workspace 0.14.0 (Cargo.toml L89); latest GitHub release v0.13.0 (2026-09-06); README install example pins v0.13.1.
- Tests: 171 integration test files under */tests/, about 1,250 `#[test]`-style attributes (local count, emulator files may differ slightly), 63 `.feature` BDD files (features/suites/s0..s7).
- CI: ci.yml passes on d63cce2 (run 2026-11-27); nightly "Release CI" fails on main for d63cce2 and the prior head (runs 2026-11-26..30). Cross-target CI builds hologram-space, hologram-net, hologram-store (bare), hologram-runtime (engine-wasmi) for wasm32-unknown-unknown and thumbv7em (ci.yml L355-370); model/compute/tensor/exec are not in the wasm cross job but are covered by the wasm-conformance job (ci.yml L256-281).

## 10. What could not be verified

- Nothing was built or run; browser performance is unmeasured in the repo.
- Whether `FileKappaStore` or piece fetch could compile to wasm32 (they rely on std::fs / std::thread / std::net; assume no).
- hologram-ai's model loaders, tokenizers and browser deployment.
- Whether the QUIC doc's "blake3 1.5 pin" is still true.
- Whether the OPFS sync store's non-persistent index is intended product behaviour or only the emulator's per-boot κ-disk.
