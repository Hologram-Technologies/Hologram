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
| `build` and `verify` after the split (the Holospace kernel at the root, the work kernel in `model/compute/workspace/`) | Holospace kernel: 14 modules; 61 of 61 theorems; 6 IDs; 0 contract violations; 66 of 66 vectors; 1,757,849 bytes (108,458 gzipped); address `blake3:442102f0…`. Work kernel: 17 modules; 42 of 42 theorems; 7 IDs; 0 contract violations; 99 of 99 vectors; 1,478,321 bytes (109,406 gzipped); address `blake3:62f123e0…`. Together the 103 theorems and the 150 vectors of the whole kernel, each vector in the kernel whose word it asks, and 12 more: each kernel answers one request of each of the other's words `invalid` |
| `build` and `verify` in `model/compute/workspace/` with HK-14 and HK-15 (prism-code 0.11.8) | Work kernel: 19 modules; 53 of 53 theorems; 9 IDs; 0 contract violations; 144 of 144 vectors; 1,971,781 bytes (139,363 gzipped, from 109,406); address `blake3:ab9e7698…`. It is asked for a line of at most 512 bytes (`requestMaximum` 600, from 200; `guestAllocationMaximum` 4,096, from 400: a request past the allocation maximum is not answered at all, which is how the limit was found). The eleven theorems of HK-14 and HK-15 are each one computed check of every row of a table (340 rows of reading, 17 states and the name prefix by 21 classes; 56 of grouping), proved by `reflexivity`: stated for every `s` and `c` and proved by `linear_arithmetic`, HK-14's six did not finish in ten minutes |
| `build` and `verify` at the root with HK-16 (prism-code 0.11.8) | Holospace kernel: 16 modules; 67 of 67 theorems; 7 IDs; 0 contract violations; 93 of 93 vectors; 1,926,934 bytes (118,255 gzipped, from 108,458). The six theorems of HK-16 are each one computed check of all 24 rows of its table (what was asked, the person's setting, the choice made), proved by `reflexivity` |
| `check`, `build` and `verify` of both kernels on prism-code 0.11.9 (2026-11-30, models unchanged) | Holospace kernel: 16 modules; 67 of 67 theorems; 7 IDs; 0 contract violations; 93 of 93 vectors. Work kernel: 19 modules; 53 of 53 theorems; 9 IDs; 0 contract violations; 144 of 144 vectors. The shell's toolchain and `ide.json` moved to 0.11.9 together; `npm test` 378 of 378 |
| `init`, `build` and `verify` in `model/compute/runtime/` with HK-17 and HK-18 (prism-code 0.11.9, 2026-11-30) | Runtime kernel: 7 modules; 17 of 17 theorems; 2 IDs; 0 contract violations; 61 of 61 vectors (every combination of both words' fields, plus refused and other kernels' words); 601,595 bytes; address `blake3:a6fd8735…`. HK-17 first shipped answering JSPI for a JavaScript caller, which JSPI cannot suspend; it now has a `caller` field and two more theorems |
| `build` and `verify` in `model/compute/runtime/` with HK-19 `semver` (prism-code 0.11.9, 2026-11-30) | Runtime kernel: 9 modules; 32 of 32 theorems; 3 IDs; 0 contract violations; 788 of 788 vectors (HK-19's from npm's semver 7.7.3 on 10 versions and 7 operators, and 35 refused); 1,780,988 bytes; address `blake3:30e792fb…`. The shell holds the kernel to all 1,218 comparisons and 1,100 range cases npm's semver gives (`hosts/web/test/semver.test.mjs`). 1,279 vectors were refused by LexLean (a list nests one level per element, at most 1,024). Two guarantees first written were false (tilde within caret on 0.0.z; caret within tilde above major 0) and were refused, then stated true |
| `build` and `verify` in `model/compute/runtime/` with HK-20 `resolve` (prism-code 0.11.9, 2026-11-30) | Runtime kernel: 11 modules; 41 of 41 theorems; 4 IDs; 0 contract violations; 864 of 864 vectors; 2,103,693 bytes; address `blake3:5dc1671e…`. The shell's resolver over it (`hosts/web/resolve.mjs`) answers as Node 22.21.0 does in 72 cases of `require` and `import` on one fixture tree (`hosts/web/test/resolve.test.mjs`) |
| HK-07 to HK-09 as template contract 1 built them | 11 of their 20 theorems refused by the in-process prover (`no certificate found`). Each rule ended `&& true`, and the search cannot split on that literal. Host Lean had proved them. Regenerated without it, all 20 are proved |

## Planted defects

| Gate | Planted defect | Result |
| --- | --- | --- |
| `prism-code check`, HK-09 | `ideRule3`, which refuses the store, keys and grants, made `false` | rejected, exit 1: `contract.theorem-unproved`: HK-09 names `ideInv003Holds`, which Lean's kernel did not prove. Restored; 81 of 81 proved |
| `prism-code check`, HK-17 | `blockingRule1` made to choose Atomics when the page is not isolated | rejected, exit 1: `contract.theorem-unproved` for `blockingInv001Holds`, `blockingInv002Holds`, `blockingInv005Holds` and `blockingInv006Holds`. Restored; 15 of 15 proved |
| `prism-code check`, HK-17 | `blockingRule2` made to answer JSPI whatever the caller (the defect HK-17 first shipped with) | rejected, exit 1: `contract.theorem-unproved` and `proof.rejected` for `blockingInv004Holds` and `blockingInv008Holds`. Restored; 17 of 17 proved |
| `prism-code check`, HK-19 | patch compared the wrong way round in `semverCompare` | first passed: every ordering law still held, so no theorem said which way is newer (only `build`'s vectors would have caught it). Three guarantees were added (a larger major, minor or patch is greater); then rejected, exit 1: `semverLargerPatchIsGreaterHolds`. Restored; 32 of 32 proved |
| `hosts/web/test/semver.test.mjs` | `<=1.2` read as `<=1.2.0` in `semver.mjs` | rejected: every `<=1` case differs from npm. Restored; 4 of 4 |
| `prism-code check`, HK-20 | `resolveRule1` made to answer `file` for a URL | rejected, exit 1: `resolveInv001Holds` and `resolveInv002Holds`. Restored; 41 of 41 proved. (A first run of this check on 2026-11-30 lost its report when the disk filled; it was run again.) |
| `hosts/web/test/resolve.test.mjs` | an exports-map `null` target made to resolve | rejected: `dep-b/hidden` resolved where Node answers `ERR_PACKAGE_PATH_NOT_EXPORTED`, for `require` and `import`. Restored; 2 of 2 |
| `hosts/web/test/persist.test.mjs` | the label of unchanged bytes reused for every file; a file the manifest does not list accepted; the close-time change notifications ignored | rejected: 4 of 7 tests failed; the "not trusted" test failed; "a change made just before close() is kept" failed. Restored; 8 of 8 |
| `hosts/web/test/wc-snapshot.test.mjs` | lengths not checked against what is left; `..` and `.` taken as names | rejected both: the hostile-bytes test failed. Restored; 3 of 3 |
| `hosts/web/test/wasi.test.mjs` | WASI writes handed to the workspace only at exit | rejected: the file was not in the workspace while the program ran. Restored; 19 of 19 |
| `hosts/web/test/kappa-remote.test.mjs` (with kappa-server) | the pushed object's blobs not pinned | rejected: the registry's sweep removed them. Restored; 4 of 4 |
| `hosts/web/test/wasi.browser.test.mjs` (Chromium) | the WASI worker ignoring changes others made while the program waited | rejected: the program read "before". Restored; every case passes |
| `hosts/web/test/install.test.mjs` | a conflict placed only beside its dependent; peers ignored when placing; integrity not checked | rejected all three: the layout test (and two more) failed; the layout test failed; the refusal test failed. Restored; 6 of 6 |
| `prism-code check`, HK-21 | `treeRule13` made to admit a link that leads out of the tree | rejected, exit 1: `treeInv007Holds` and `treeInv010Holds`. Restored; 54 of 54 proved, 994 of 994 vectors |
| `prism-code check`, HK-22 | `installRule7` made to fetch a tarball served without HTTPS | rejected, exit 1: `installInv004Holds`. Restored; 67 of 67 proved, 902 of 902 vectors, `verify` exits 0 |
| `hosts/web/test/workbench.test.mjs` | the workbench comparing the live tree on its clock instead of when it announces a change | rejected: no change was heard with no timer. Restored; 10 of 10 |
| `npm run test:types` | `teardown` left out of `api.d.ts` | rejected: 4 errors against @webcontainer/api 1.5.3 and 1.6.4. Restored; 0 errors |
| SDK `prismpm verify` (contract 1), HK-07 | the replace rule without `verified` | rejected: `LLV7002`, Lean rejects `HolospaceBuildLoopProofs` |
| SDK `prismpm verify` (contract 1), HK-08 | the workspace without its escape rule | rejected: `LLV7002` with counterexamples, Lean rejects `HolospaceWorkspaceProofs` |
| SDK `prismpm verify` (contract 1), HK-09 | the same `ideRule3` defect | rejected: `LLV7002`, Lean rejects `HolospaceIdeBoundaryProofs` |
| `prism-code check`, HK-11 | `processRule4`, which ignores everything after a process exits, made `false` | rejected, exit 1: `contract.theorem-unproved` for `processInv002Holds` (never delivered after exit); the search also failed `processInv004Holds` and `processInv006Holds`, which stay true. Restored; 103 of 103 proved |
| `prism-code check` in `model/compute/workspace/`, HK-11, after the split | the same `processRule4` defect, in the work kernel's own workspace | rejected, exit 1: `contract.theorem-unproved` for `processInv002Holds`, `processInv004Holds` and `processInv006Holds` (39 of 42 proved). Restored; 42 of 42 proved |
| `prism-code check` at the root, HK-16 | the start page shown even when the person turned it off (`startJudge`'s last answer made `welcome`) | rejected, exit 1: `contract.theorem-unproved` for `startInv003Holds` (with nothing named, the start page when it is shown, a project when it is hidden); 66 of 67 proved. Restored; 67 of 67 proved |
| `prism-code check` in `model/compute/workspace/`, HK-14 | inside single quotes, `\|` made an operator (`lineNext` and `lineAction` at state 2, class 6) | rejected, exit 1: `contract.theorem-unproved` for `lineInv001Holds` (inside single quotes every character is itself) and `lineInv002Holds` (an operator is read only outside quotes); 46 of 48 proved. Restored; 48 of 48 proved |
| `prism-code check` in `model/compute/workspace/`, HK-15 | `groupRole` made to call a word an assignment after the command's first word | rejected, exit 1: `contract.theorem-unproved` for `groupInv003Holds` (a word is an assignment only before the first word of its command); 52 of 53 proved. Restored; 53 of 53 proved |

With HK-09's defect planted, the in-process prover also failed `ideInv005Holds`, which stays true without that rule. Its search is incomplete when a rule is a constant. A planted defect is still caught, by the theorem it breaks, but a refusal of a true theorem is possible and is not proof that the theorem is false.

## What contract 2 does not hold

Contract 1 had a Rust test that pinned the text of each theorem's condition (`holospace.pins.tsv`). A condition weakened in a way that still proves would fail that test. Contract 2 has no Rust and no such test. The ledger now names each theorem a claim rests on, and `check` requires each to be stated and proved. Whether a theorem still says what its claim says is left to review.
