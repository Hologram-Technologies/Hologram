# Holospace kernel verification

`VERIFICATION.md` is the universal policy. This file is the project's own evidence: what each gate was shown to reject, and how. The repository is template contract 2, so every gate below is `prism-code` 0.11.5, run with Node.js 22 and nothing else. Records of the template contract 1 gates (the SDK image, `just vv`, the Rust audits) are in the history before the move to contract 2.

## The gates

| Command | Rejects |
| --- | --- |
| `npx prism-code@0.11.5 check --json` | a module that does not check; a theorem Lean's kernel does not prove within its declared axioms; a ledger ID whose named theorem is unstated or unproved, or that has no scenario (`contract.` codes); a stale lock |
| `npx prism-code@0.11.5 build --json` | all of the above, then an acceptance vector the built holo does not answer as the model does |
| `npx prism-code@0.11.5 verify --json` | all of the above, and a holo that is not the build of the model as committed |
| `pages` workflow | the three above in CI, and a `CONFORMANCE.md` that differs from what `build` writes from `model/ids.toml` |

## The move to template contract 2

| Check | Result |
| --- | --- |
| `build`, after the move | 20 modules; 81 of 81 theorems proved; 9 IDs and 9 scenarios; 0 contract violations; 102 of 102 vectors |
| `verify`, after the move | the same, identities verified, address `blake3:9b45aefc…` |
| `build` and `verify` with HK-10 to HK-13 | 28 modules; 103 of 103 theorems; 13 IDs; 0 contract violations; 150 of 150 vectors; 3,059,764 bytes (180,666 gzipped, from 143,620); address `blake3:8c2c8109…` |
| `build` and `verify` after the split (the Holospace kernel at the root, the work kernel in `work/`) | Holospace kernel: 14 modules; 61 of 61 theorems; 6 IDs; 0 contract violations; 66 of 66 vectors; 1,757,849 bytes (108,458 gzipped); address `blake3:442102f0…`. Work kernel: 17 modules; 42 of 42 theorems; 7 IDs; 0 contract violations; 99 of 99 vectors; 1,478,321 bytes (109,406 gzipped); address `blake3:62f123e0…`. Together the 103 theorems and the 150 vectors of the whole kernel, each vector in the kernel whose word it asks, and 12 more: each kernel answers one request of each of the other's words `invalid` |
| HK-07 to HK-09 as template contract 1 built them | 11 of their 20 theorems refused by the in-process prover (`no certificate found`). Each rule ended `&& true`, and the search cannot split on that literal. Host Lean had proved them. Regenerated without it, all 20 are proved |

## Planted defects

| Gate | Planted defect | Result |
| --- | --- | --- |
| `prism-code check`, HK-09 | `ideRule3`, which refuses the store, keys and grants, made `false` | rejected, exit 1: `contract.theorem-unproved`: HK-09 names `ideInv003Holds`, which Lean's kernel did not prove. Restored; 81 of 81 proved |
| SDK `prismpm verify` (contract 1), HK-07 | the replace rule without `verified` | rejected: `LLV7002`, Lean rejects `HolospaceBuildLoopProofs` |
| SDK `prismpm verify` (contract 1), HK-08 | the workspace without its escape rule | rejected: `LLV7002` with counterexamples, Lean rejects `HolospaceWorkspaceProofs` |
| SDK `prismpm verify` (contract 1), HK-09 | the same `ideRule3` defect | rejected: `LLV7002`, Lean rejects `HolospaceIdeBoundaryProofs` |
| `prism-code check`, HK-11 | `processRule4`, which ignores everything after a process exits, made `false` | rejected, exit 1: `contract.theorem-unproved` for `processInv002Holds` (never delivered after exit); the search also failed `processInv004Holds` and `processInv006Holds`, which stay true. Restored; 103 of 103 proved |
| `prism-code check` in `work/`, HK-11, after the split | the same `processRule4` defect, in the work kernel's own workspace | rejected, exit 1: `contract.theorem-unproved` for `processInv002Holds`, `processInv004Holds` and `processInv006Holds` (39 of 42 proved). Restored; 42 of 42 proved |

With HK-09's defect planted, the in-process prover also failed `ideInv005Holds`, which stays true without that rule. Its search is incomplete when a rule is a constant. A planted defect is still caught, by the theorem it breaks, but a refusal of a true theorem is possible and is not proof that the theorem is false.

## What contract 2 does not hold

Contract 1 had a Rust test that pinned the text of each theorem's condition (`holospace.pins.tsv`). A condition weakened in a way that still proves would fail that test. Contract 2 has no Rust and no such test. The ledger now names each theorem a claim rests on, and `check` requires each to be stated and proved. Whether a theorem still says what its claim says is left to review.
