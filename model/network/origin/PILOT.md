# Origin module pilot: can LexLean generate a whole browser module?

Date: 2026-12-30. Draft. The running module `hosts/web/origin.mjs` and its test `hosts/web/test/origin.test.mjs` are unchanged.

## What was chosen

`hosts/web/origin.mjs` is a complete module the product runs: `space.mjs` imports `labelOfHost` and `placeOf`, and `space-source.mjs` imports `base32`. It is mostly pure string and byte logic, and `test/origin.test.mjs` checks it. `tools/hub/hosts.py` counts **16** hand-written branches in it (10 `if`, 1 `while`, 2 `||`, 3 `??`) and 74 lines.

`machine-act` and the `mirror-*` modules were left alone.

## Builds

JavaScript output is uncertified on both builds. `production build` refuses `js-std` with `LLC0203`. LexLean 0.5 is unreleased. Hologram's pinned tools were not changed.

| Build | What it is | Binary SHA-256 |
| --- | --- | --- |
| `v05-snapshot-8150926` | prerelease tarball, kept outside the repo | tarball `875615944a4e156cf9780689e4aa07e1055230410c413824eb66aa24a085ec32`; linux binary `4e161cf1dc36b7a5e1f6b425d1c0c462b9ecd8642acb8c4372833e7a886f8616` |
| `29788d87f89510e17f502bbde0c9b03390cddb13` | `release/v0.5` after #728, built here with rustc 1.97.1 | binary `665acaa95aa916c7b8866b9fb78d1638194780c5f3f779c13f22f90d344e351c` |

Both report `lexlean 0.4.0`. The snapshot `js-std` digest is `blake3:504218b7d9bf1a0c890d56ae40005f79b1d8b3860fbeaeadbe4851976c7a5fef`. The `29788d87` digest is `blake3:86b5bfcec234512fcd7745c5e28b04856c5b561c9ceb3db70cedc8f46906a8bb`. The committed `production/request.json` names `js-std` and does not store those digests: the hosts gate refuses a rise in stored κ, and both compilers refuse a request with no digest (`LLC0201`). So the committed request cannot run as it stands: a projection run first adds the digest of the build it uses, from the two lines above. The six generated `src/index.js` files were byte-identical across the two builds.

## Theorems

The 16 theorems were proved once on an unreleased LexLean build, on the agent's machine. No check in this repository reproduces that: `main` pins a released LexLean and no workflow runs this folder.

`lexlean verify --all` on the snapshot answered **proved** for all 16 theorems in `OriginProofs`. The same command on `29788d87` succeeded and wrote attestation `blake3:98d1b12653851d954cc34d0874cf2c2353c5d151b576437f972d2ce41283deff`. That build's JSON has no `answers` list; the snapshot is the build that printed proved.

| Theorem | Verdict |
| --- | --- |
| `empty_bytes_encode_to_empty` | proved once, unreleased build |
| `rfc_f_encodes_to_my` | proved once, unreleased build |
| `rfc_fo_encodes_to_mzxq` | proved once, unreleased build |
| `rfc_foo_encodes_to_mzxw6` | proved once, unreleased build |
| `rfc_foob_encodes_to_mzxw6yq` | proved once, unreleased build |
| `rfc_fooba_encodes_to_mzxw6ytb` | proved once, unreleased build |
| `rfc_foobar_encodes_to_mzxw6ytboi` | proved once, unreleased build |
| `leftover_nonzero_bits_are_refused` | proved once, unreleased build |
| `uppercase_base32_is_refused` | proved once, unreleased build |
| `rfc_my_decodes_to_f` | proved once, unreleased build |
| `thirty_two_zero_bytes_encode_to_fifty_two_a` | proved once, unreleased build |
| `domain_is_lowercased` | proved once, unreleased build |
| `empty_domain_is_refused` | proved once, unreleased build |
| `hyphen_at_label_start_is_refused` | proved once, unreleased build |
| `a_non_blake3_label_is_refused` | proved once, unreleased build |
| `no_domain_leaves_the_page_where_it_is` | proved once, unreleased build |
| Every byte string round-trips through base32 | UNDECIDED |
| `placeOf` matches the browser `URL` parser on every input | UNDECIDED |

No theorem was REFUTED.

## Generated JavaScript

The generator printed `certified: false`. The files were not edited. They are not committed: `hosts.py` counts `.js` as hand-written, and these six files count **1255** branches against **16** in `origin.mjs`. Adding them would raise the repository total, which the hosts gate refuses. Their BLAKE3 labels:

| File | Bytes | BLAKE3 |
| --- | --- | --- |
| `base32/src/index.js` | 15439 | `blake3:c5450e0991ec4a834a3dbd45c9917659b04cace39f42df4d42e1b1a8b73b28b3` |
| `from_base32/src/index.js` | 16397 | `blake3:2b3456d596e24a4c5c69dc598a653dac2c0fb455995e6b9ebbe774239d378cea` |
| `domain_of/src/index.js` | 20774 | `blake3:72bd667ce573475a9f754bfa5d659e99131cbcbdf1a72f58ada384fe79d8dff2` |
| `host_of/src/index.js` | 38611 | `blake3:514b6217d53708a07a8c216e993642221396d5e14e673a6a2b5898ad27cd2681` |
| `label_of_host/src/index.js` | 34770 | `blake3:4e7879e0a06f5e4e51a295eb941c1a9cf02e73e4bb28bda8224f10921bf09883` |
| `place_of/src/index.js` | 46466 | `blake3:09f344f926af1bc8dc04658dc47ce2bd4a60f399631c7215c675a927d22e58f2` |

`origin.mjs` is 3568 bytes. The six generated modules together are 172457 bytes.

## Comparison

On both builds, the existing `origin.test.mjs` vectors, 200 random byte strings, and the invalid inputs that test already names agreed between `origin.mjs` and the generated modules, after a test-only wrapper that turns strings into `Uint8Array` and reads the model's tag byte (`0` answer, `1` none, `2` refused).

| Measure | Old `origin.mjs` | Generated |
| --- | --- | --- |
| Node, 2000 `base32` calls of 32 bytes | 1.65 ms | 242 ms (snapshot); 246 ms (`29788d87`) |
| Chromium, 2000 of the same calls | 2.9 ms | 226 ms |
| Chromium load | 6.6 ms for `origin.mjs` | 6.9 ms for three generated modules; 22 ms for all six in an earlier run |

The generated `run` export is not the product's export. Switching the product would need a hand-written adapter, and the existing tests import the old names. The product was left on `origin.mjs`.

## What still has to be hand-written, and why

Each generated root takes `Uint8Array` and returns `Uint8Array`. The product calls JavaScript strings, `Uint8Array`, `null`, and throws `{ code }`.

| Still hand-written | Why | Lines in `origin.mjs` |
| --- | --- | --- |
| `origin.mjs` itself, until an adapter exists | generated `run` is not `base32`, `fromBase32`, `hostOf`, `labelOfHost`, `domainOf`, `placeOf` | 1–74 |
| string and `null` conversion | `js-std` checks `Uint8Array` and refuses other values | 24, 41, 48, 58, 68 |
| `throw` with `origin.label` and `origin.domain` | the model returns a tag byte; it does not throw | 10, 41, 59 |
| `new URL` | the model parses a simple `scheme://host` form, not the browser URL parser | 69–72 |
| Unicode `toLowerCase` | the model lowercases ASCII `A–Z` only | 48, 58 |

## Missing LexLean capabilities, ranked by hand-written JavaScript they would unlock

These counts are estimates. Each tracked non-test, non-vendor `.mjs`/`.js`/`.html` file was put in one bucket by the first keyword it contains, in this order: I/O (`fetch`, `WebSocket`, `indexedDB`, `localStorage`), crypto, DOM, JSON, URL, otherwise pure-or-other. A file can use more than one of those.

| Rank | Capability | Estimated branches |
| --- | --- | --- |
`python3 -I tools/hub/hosts.py --repo` counted **47506** hand-written branches in `hosts/web` and **129699** in `services/holohub`. The buckets below are a separate keyword estimate and do not add up to those totals.

| Rank | Capability | Estimated branches |
| --- | --- | --- |
| 1 | Effects the browser runner does not carry: the known limits are that the runner supports only `post`, `accept`, `listen`, `broadcast` and `log`, and that IndexedDB, localStorage, clock and WebSocket were not found | `services/holohub` about 126428; `hosts/web` about 22932 |
| 2 | Crypto primitives inside a model (`crypto-hash`, `crypto-signatures`) | `hosts/web` about 10598; `services/holohub` about 2048 |
| 3 | DOM view (`browser-dom`) | `hosts/web` about 5331 |
| 4 | Text and JSON parsing (`text-parsing`) | `hosts/web` about 4687 |
| 5 | A certified `js-std` projection, and a JavaScript export that matches an existing module | this pilot: 16 branches stay, and 1255 generated branches would be counted if committed |
| 6 | Browser `URL` parsing | `hosts/web` about 967; `origin.mjs` lines 67–73 |

Small files with no DOM and no I/O keyword: `hosts/web` 216 files and 2320 branches; `services/holohub` 123 files and 1272 branches. That is an upper estimate of what a `js-std` pilot like this one could reach next, and it still needs the adapter above.

## The 37-times figure

No test in this repository, and no file found while searching it, records generated Rust as 37 times slower. That measurement is not named here because it was not found.

## Checks

Run: snapshot checksum; `lexlean check` and `verify` on both builds; `production project` on both builds; `production build` refused with `LLC0203` on both builds; `node --test hosts/web/test/origin.test.mjs hosts/web/test/origin-model.test.mjs` (6 of 6); `python3 -I tools/hub/hosts.py --base origin/main` (ok; outside branches 180357 before and after); the comparison above. A planted rename of `leftover_nonzero_bits_are_refused` made `origin-model.test.mjs` fail, and the restored file passed.

Not run: `qortara check` (the tool is not installed); `prism-code check` and `build` of this new project (it is `lexlean/project/2`, and Hologram's pinned prism-code was not changed); the full `hosts/web` suite; Firefox and WebKit.

## A second trial: Rust compiled to WebAssembly

Measured in pull request 700, which was not merged. **Not reproducible from this commit:** its project is not here, its theorems ran out of memory under the LexLean its own lock names, and nothing certified was committed.

The same model with its six roots named `rust-std`, with LexLean 0.4.7: `rust-core` refused it (`LLT4005`), `check` passed, verifying the proofs was stopped at 14.7 GiB (`LLV7002`), and a build of the six roots without the proofs was certified for the generated Rust only, not for rustc, the WebAssembly or the browser. The 16 theorems were proved on the unreleased snapshot above.

Its measurements, eight alternating runs, median time in milliseconds for one `base32` of 32 bytes:

| Engine | Hand-written | Generated JavaScript | WebAssembly |
| --- | --- | --- | --- |
| Chromium 131 | 0.00040 | 0.121 | 0.0075 |
| Firefox 132 | 0.00050 | 0.137 | 0.054 |
| WebKit 18.2 | 0.0010 | 0.310 | 0.011 |

Sizes: `origin.mjs` 3568 bytes; the six generated `index.js` 172457; the measured WebAssembly 80617, plus a 54-line shared loader of 2122 bytes. Each product module would still need a hand-written adapter unless the product calls the byte form. The product stays on `origin.mjs`.
