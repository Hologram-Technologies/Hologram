# κ block code, placed unchanged

The block form of every revision descriptor and file (HK-74 to HK-77) is the shared κ code of Hologram-Technologies/holospace.
The hub keeps no copy of it: every module is shell's own file, placed in `storage/` before any job builds or tests the hub, so the hub and Hologram name and check blocks the same way.
`tests/containers/pack.mjs` refuses to run if any placed file differs from the SHA-256 below.

`hash.mjs` is the hub's own. It answers the modules' `blake3` and `toHex` with `web/piece-hash.wasm`, and `sha256HexSync` with Node's SHA-256 (only the hub's Node tools write bucket objects).

`kappa-bucket.mjs` and `kappa-hf.mjs` are κ buckets and the Hugging Face Hub bucket API's read side over them. holohub.io serves only bucket versions its own buckets workflow signed (HK-89, HK-90).

The modules follow the UOR Containers specification (afflom/containers, pinned at `b859324443a6e43c3d3f19560a063127d60d33aa`) for the block form:
- each block is a canonical DAG-CBOR `{data, next?}`;
- payloads are at most 262144 bytes, cut from the end;
- each block is named by its BLAKE3 dag-cbor CIDv1.

They were written from the public IPLD DAG-CBOR and CID specifications. Nothing in this repository is copied from the containers specification.

`toTreeStreaming` in `kappa-tree.mjs` builds a file's chain from its end in ranges, byte-identical to `toTree`; the packer uses it for files too large to hold.

## The storage set, in `storage/`

`storage/` holds the block code, complete in itself, with the storage modules: a person's own stores as sources of blocks (S3-compatible, pinning services, mapped and ranged stores), the order they are asked in, a proof step that a store works with the person's keys, and signed uploads to a bucket named by the signer's Prism ID with the host's admission check.

| File | holospace path | Commit | SHA-256 |
| --- | --- | --- | --- |
| `storage/kappa-cid.mjs` | `hosts/web/kappa-cid.mjs` | `e48942626aad68c7f3ff824faa97f3a0e8a377f8` (main) | `11412b8e828ba18ab06c0d73da16ad09fc83126adcd2af40dee6d50cb9a4f850` |
| `storage/kappa-blocks.mjs` | `hosts/web/kappa-blocks.mjs` | `e48942626aad68c7f3ff824faa97f3a0e8a377f8` (main) | `b6f6ad7cf6b7d193c9e31f423fadc3d23613058ed81fadee2fccead9fb9754b2` |
| `storage/kappa-tree.mjs` | `hosts/web/kappa-tree.mjs` | `3d44d0e1c3e8ee98790ed13fec2b6ab57ad7f4a1` (main) | `545982f0d938b4a08eea82f557e8af883d333bb208138ec4d29de1d37dad2f24` |
| `storage/kappa-bucket.mjs` | `hosts/web/kappa-bucket.mjs` | `e48942626aad68c7f3ff824faa97f3a0e8a377f8` (main) | `7a5051074c5301dfc57a279f615db7709218bb247f187f21c5907990809489d8` |
| `storage/kappa-hf.mjs` | `hosts/web/kappa-hf.mjs` | `e48942626aad68c7f3ff824faa97f3a0e8a377f8` (main) | `5862053b8688ac3a0bf0e71b14c49d5b8e9b84f3c88b420e29eedd9c83e7f042` |
| `storage/kappa-pointer.mjs` | `hosts/web/kappa-pointer.mjs` | `3d44d0e1c3e8ee98790ed13fec2b6ab57ad7f4a1` (main) | `1bd3a69f23444aa0d4a1ec7936ac0c36584ac5c999d8e8fef8b9ca65b4cf2c7b` |
| `storage/kappa-sources.mjs` | `hosts/web/kappa-sources.mjs` | `e48942626aad68c7f3ff824faa97f3a0e8a377f8` (main) | `01923d7b1bc7e86aecaaf0e1853d6960ce5ecf1162c4e8c94514b7aedf9b9307` |
| `storage/kappa-providers.mjs` | `hosts/web/kappa-providers.mjs` | `3d44d0e1c3e8ee98790ed13fec2b6ab57ad7f4a1` (main) | `c2baaf3ae2f18efd678f421344b9e713fddba807ab0c25df9b4813a06de98d81` |
| `storage/kappa-provider-facts.mjs` | `hosts/web/kappa-provider-facts.mjs` | `e48942626aad68c7f3ff824faa97f3a0e8a377f8` (main) | `7441dac49c47bb9d3b93d36c28b2027e37346ddbd9ee66c4d9a417e8f67913b7` |
| `storage/kappa-storage.mjs` | `hosts/web/kappa-storage.mjs` | `e48942626aad68c7f3ff824faa97f3a0e8a377f8` (main) | `f5220d934658a4273759f4dda72df219901b603f4ba22d41ffb348fe97f532be` |
| `storage/kappa-upload.mjs` | `hosts/web/kappa-upload.mjs` | `3d44d0e1c3e8ee98790ed13fec2b6ab57ad7f4a1` (main) | `8c4926c42474bff88332762a70cca40173723205e93c66321ce49847f030f652` |
| `storage/kappa-decide.mjs` | `hosts/web/kappa-decide.mjs` | `66c57169139d7d1024c2feb0ae4a1b9699fea772` (hosts/web/signed-list-take) | `1f4d300ca7c71b54a072bc64b4bfc65f9e9e9f97dbac439e1516465c7da004df` |

None of the storage set is committed: `.github/actions/hub-shell-files` places shell's bytes here before any job builds or tests holohub, and refuses a committed copy of them anywhere under `services/holohub/`. `kappa-decide.mjs` asks shell's storage rules app, so the action also places `kappa-rules/kappa-storage.holo` and shell's vendored prism-code (`vendor/prism-code/`, MIT, with its licence) beside it. That guard lets no copy stand.

Two forms of a block list exist. An index node is written wrapped in one `{data}` block; the revisions holohub.io holds were packed before that, with the node bare. `kappa-tree.mjs` reads both and writes only the first, so no revision has to be packed again. `tests/containers/pack.mjs` reads a file from blocks recorded from holohub.io (`tests/containers/held.json`), so a change that cannot read what the hub holds fails.

`storage/hash.mjs` is the hub's own and re-exports `hash.mjs`. No page or route of the hub calls the storage set yet, so the hub claims no behaviour from it.

Hologram's own tests for the blocks, CID, tree, sources, providers, storage, upload and namespace modules pass against the storage set with the hub's hasher (run outside this repository; the upload and namespace tests also need Hologram's Prism ID module, which is not copied).
