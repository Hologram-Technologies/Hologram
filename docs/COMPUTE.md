# Compute: hologram-compute as one LexLean model

Hologram-Technologies/hologram-compute (Rust, about 210,000 lines in 20 crates) is being folded into this repository as
one canonical LexLean model, `model/compute/tensor/model`. The model is the only source of what compute means. Fast code is projected
from it as certified Rust and is never written beside it. Once Holospace no longer pins hologram-compute, that
repository is archived.

## Layout

| Path | What it is |
| --- | --- |
| `model/compute/tensor/model/src/` | The model: LexLean 1.2 modules, each with a `…Proofs` module beside it. |
| `model/compute/tensor/model/production/request.json` | The production roots projected to `rust-std`, and the source, semantic and lock identities they are built from. |
| `model/compute/tensor/std/` | LexLean's standard library at release 0.4.6, unchanged, pinned by its tree κ in `model/compute/tensor/model/lexlean.lock`. It supplies the certified BLAKE3. |
| `model/compute/tensor/differential/` | The projected κ, chunk κ and `.holo` seal, run against the shell's JavaScript. |
| `.github/workflows/compute.yml` | Checks the lock, proves every theorem, projects every root and runs the differential. |

## What the model holds today

"Proved" means Lean's kernel proved it for every input. "Pinned" means a theorem fixes exact bytes for given inputs.
"Tested" means the differential or the acceptance vectors cover it. LexLean's kernel cannot evaluate BLAKE3, byte
sorting or byte comparison, so claims that rest on those are tested and never called proved.

| Part | Module | Status | Source in hologram-compute |
| --- | --- | --- | --- |
| Identity: an object's κ is the BLAKE3 of its whole stored bytes; the BLAKE3 of the first block of its UOR Containers block chain is its head κ, a separate name, never called κ (RES-06) | `Identity/Kappa` (`headKappa`) | Block bytes pinned; head κ tested against `hosts/web/kappa-blocks.mjs` from 0 to 786,433 bytes | `hologram-archive/src/address.rs` |
| κ: the BLAKE3 of whole bytes | `Identity/Kappa` (`chunkKappa`, until a separate rename) | Tested against `hosts/web/hash.mjs` | `address.rs` `address_bytes` |
| Derived labels: the head κ of opcode, parameters and operand labels, sorted when the operation commutes | `Identity/Derive` | Descriptor bytes pinned; the commutative order is tested | `address.rs` `derive_label`, `hologram-exec/src/session.rs` |
| The `.holo` frame: header, section table, payloads, BLAKE3 footer | `Holo/Frame` | Frame bytes pinned to what hologram-compute's writer emits; version and kind ranges proved; seal tested | `hologram-archive/src/writer.rs`, `format.rs` |
| Lifecycle: provisioned, running, suspended, terminated | `Space/Lifecycle` | Proved: termination is final, only boot or resume runs a container, only suspend suspends one | `hologram-runtime/src/lifecycle.rs` |
| Capabilities: a delegated grant only narrows, with 0 meaning unbounded | `Space/Capability` | Proved: reflexive, transitive, never widens a bounded budget, priority cannot be amplified, store quota holds | `hologram-space/src/substrate.rs` `Capabilities::admits` |
| Kernels: int8, int4 and byte dot products, bf16 matrix-vector, RMS norm, softmax | `Kernel/*` in `model/compute/engine/app/src` | Held once, in the engine project, with its proofs | `hologram-compute/src/cpu/` |
| Number formats: bf16, f16, f32, f8e4m3 | `Number/*` in `model/compute/engine/app/src` | Held once, in the engine project, with its proofs | `hologram-types`, `cpu/lut.rs` |

Still to model:

- The rest of the operation set (`hologram-ops/src/kind.rs`, 84 operations).
- Materialized tables, and memo soundness. Both can only be tested, for the reason above.
- The app manifest's layer kinds.
- The store and sync laws, and XOR routing.

## What stays out of the model, and why

LexLean cannot express host code, so these parts are not ported as LexLean:

- SIMD intrinsics, GPU shaders and fused kernels. The projected kernels replace them. A host that brings its own must
  answer the model's vectors.
- The emulator (46,000 lines) and the hypervisor (16,000 lines). The hypervisor's policy is already LexLean.
- Storage and transport backends, the CLI, the C ABI and the SDKs.

As elsewhere in Holospace, the shell's JavaScript is written to the model's rules and tested against them, not proved
equal to them.

## The head κ follows the UOR Containers specification

hologram-compute named bytes by `blake3:` and the hex BLAKE3 of the raw bytes. The UOR Containers specification (RES-06)
names an object by the BLAKE3 of its first block; here that value is the head κ, and an object's κ is the BLAKE3 of its
whole stored bytes. A block is a canonical DAG-CBOR map `{data, next?}` holding at most
262,144 bytes, and blocks are cut from the end. The model computes the head κ as `hosts/web/kappa-blocks.mjs` does
(`headKappa`), and the κ as the BLAKE3 of the whole bytes (`chunkKappa`). Labels hologram-compute wrote, the BLAKE3 of
raw bytes, are κ under this rule.

## How every app benefits

LexLean workspaces cannot import one another. Apps therefore reach compute through the runtime, in three ways:

- `compute/` becomes an on-demand kernel pinned in `hosts/web/kernels/kernel.json`.
- Its projected packages replace the hologram-compute pins in `hosts/web/vectors` and `desktop-tauri`.
- A compute interface is added to the work kernel's program imports (HK-10).

## Toolchain

The decision models keep `prism-code`. The compute model is checked, proved and projected with the standalone LexLean
release 0.4.6. CI downloads it and checks it against the release's published checksums. The owner accepted this route
in `docs/qortara/governance-actions/compute-lexlean-decisions.json`.

To change the model:

1. Edit `model/compute/tensor/model/src`, then run `lexlean lock` and `lexlean check`.
2. Copy the new `source_id`, `semantic_id` and the lock's κ into `production/request.json`.
3. Run `lexlean production build --request production/request.json`. This proves every theorem and projects every root,
   and takes about 17 minutes.

## Phases

1. Done: record the decision, and promote `tools/engine-harness/lexlean-dot` into `model/compute/tensor/model`.
2. In progress: model identity, the frame, lifecycle and capabilities (done), then operations, tables, memo, store, sync
   and routing.
3. Replace the `hosts/web/vectors` and `desktop-tauri` pins with projected packages, and benchmark them against
   hologram-compute. Speed stays an open claim until it is measured.
4. Wire in the on-demand kernel and the HK-10 compute interface.
5. Archive hologram-compute, after the owner confirms.
