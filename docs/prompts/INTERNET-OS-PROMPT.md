# Prompt: Hologram as an internet operating system: every name on the internet bound to a κ, every meaning a LexLean model, every device a processor

Written 2026-12-07 against `origin/main` at `75463389`. Sibling repositories were read at: kappa-registry `b5e2c1f8`, prism-registry `c5c7930f`, PrismPM `25c5b38f`, LexLean main `8d3ab0a5` and `release/v0.5` `6816de87`, hologram-compute `784404fc`, holo-linux `6a25f224`, uor-addr `41feae59`, UOR-Framework `7f755c86`, UORust `f4332bf0`. Standards were checked on the web the same day; section 15 lists what was not confirmed. This brief is for a later session to execute. It is a map and a plan, not an implementation.

Terms used here:
- **κ**: a uor-addr label, `<algorithm>:<hex>`. There is one κ, and it has kinds (owner decision, 2026-12-07; decision D1). The store's κ is the BLAKE3 label of the raw bytes: `blake3:` and 64 lowercase hex digits (`shell/store.mjs:4-5`). The κ of a record's data is the SHA-256 label of its canonical JSON, which earlier text called the structural address. Every κ is shown with its kind named, labels of different kinds are never treated as equal, and each is checked by recomputing it. An OCI or npm digest of raw bytes is an external name, not a κ. Section 4.1 says which bytes are hashed for each kind.
- **Axis**: uor-addr's word for the hash algorithm of a label. BLAKE3 is the primary axis, SHA-256 the secondary.
- **Face**: a translator that answers a standard protocol (npm, OCI, Git) from the κ store (section 6.5).
- **External name**: any identifier the rest of the internet uses for a thing: a URL, a SHA-256 digest, an IPFS CID, a package and version, a Git commit, a tag.
- **Binding**: a recorded, checkable statement that relates a κ to something else. This brief's central object (section 0).
- **Word**: one decision of a proved LexLean kernel, pinned by κ in `shell/kernels/kernel.json`.
- **Route**: one place bytes can be fetched from: the local store, one of the person's devices, a registry, a mirror, the origin.
- **Tab**: Hologram in a browser. **App**: Hologram's desktop app (Tauri).
- **Projection**: an output generated from a model, never edited by hand.
- `VERIFY` marks a statement this brief could not check. Check it before relying on it.

## 0. The unifying idea

The owner's sentence for the whole work: "bridging the full capabalities of user hardware device and the entire open internet infra seamlessly, quickly and securely".

**Hologram is that bridge, and the bridge is one graph of κ. Names come in from the internet as bindings, proofs run across it, the device's best capability does the work, and standards come out as projections.**

Every thing Hologram touches is a κ. Everything Hologram knows about a thing is a binding: a small record of the form *subject κ, relation, object, evidence*, itself named by κ. There are three relations, and they cover the whole request:

1. **Name binding**: "this external name led to these bytes, whose κ is this". It is how a URL, a digest, a CID or a package version enters. The name is a claim; κ is the fact; the binding records which check tied them.
2. **Derivation binding**: "this word, or this deterministic program, on these inputs gave this output". It is how work is done once and looked up after. hologram-compute already names it (`derive_label`).
3. **Meaning binding**: "these bytes are a valid value of this LexLean model". It is how a thing gets a type, and how a description of it can be printed as JSON-LD for the rest of the web.

A binding is the triple the semantic web wanted, with the two layers that web never standardised attached to it: **proof** (the relation is a LexLean word whose guarantees Lean's kernel checked) and **trust** (the evidence says whether this device recomputed it, or who signed it). The person's devices are the processors, public infrastructure is the disk and the wire, κ is the address, and the set of bindings is the memory of everything already fetched, checked and computed.

Two things make it practical. On the way in, the store answers software inside Hologram in that software's own protocol (a *face*: npm, OCI, Git, a package mirror), so unmodified programs find their registries on the device. On the way down, a proved word picks the best capability the device has for each piece of work, and the work's name does not change. A stable name in the middle; a choice of route on one side and of runner on the other.

It is built in three phases (section 9): **Bind** (a working page in a local browser: paste a name, get a κ, a binding and a reason to believe it), **Reach** (every κ by two routes, in every protocol), **Run and mean** (every device a runner, every agent a user, every fact readable by the web).

Everything is reached from one place, **gethologram.ai** (section 6.7), and every new kernel begins with `npx prism-code@latest init` and is built, proved and verified by the Prism SDK (section 8.0).

One rule governs all three (section 6.6): **reuse before build.** Hologram writes only decisions (words) and glue. Formats, protocols, registries, verifiers, vocabularies and the software itself are taken from what already exists: Hologram's own modules, the owner's other repositories, open standards' own implementations, and the unmodified applications.

The rest of this brief is evidence for that idea, its limits, and the order to build it in. Nothing in it needs a server the user rents, and nothing in it needs LexLean 0.5.

## 1. The vision, in the owner's words

"Hologram is self-verifying agentic operating system powered by existing internet infrastructure. Enabling to seamlessly, quickly and securely to run any existing open source software, natively in browser and without a need for a server, cloud or a VPS. It just works!"

"fully compatible with the entire existing Linux, CNCF, Kubernetes and OCI ecosystem... all anchored in k addressing and 100% serverless. delivering: Sovereign Cloud experience for users and agents alike"

This request: "research and map existing open standards and internet infrastructure as well as W3C vision for open semantic web to help me shape and deliver this vision for Hologram. i want to leverage existing internet infrastructure making Hologram a true internet compute and intelligence operating system. explore the most ingenious solution to unify it all together by leveraging k addressing and lexlean"

Added the same day: "hologram will make the most of user local machine capabilities, internet standards and infra and all open source code and applications to deliver this unified vision and experience", and "it will be lean, blazing fast and secure".

And the sentence that names the whole: "bridging the full capabalities of user hardware device and the entire open internet infra seamlessly, quickly and securely". The bridge has two ends and one middle: the open internet on one side (sections 5.2 to 5.9), the person's device on the other (5.1), and a stable name between them, with a proved choice of route at one end and of runner at the other. *Seamlessly, quickly, securely* are section 7's three tests.

And on what it must not depend: "this will make Hologram a true internet native compaute and intellegence operaing system that does not require AI to operate. it will be fast, lean and secure, seamlessly making the use of the internet exiting infrastructure and all open source softwrae, unified seamlessly in Hologram browser native serverless runtime".

**What "does not require AI to operate" means here.** Intelligence is something Hologram *runs*, never something it *needs*. Every decision Hologram makes (what a name is, where its bytes come from, whose signature counts, which part of the device runs it, what an agent may be offered) is a proved rule table: the same facts give the same answer on every device, with no model asked. A model is a workload like any other, fetched by name, held to its κ and run on the person's device; an agent is a user like any other, under the same words. So with no model downloaded, no agent connected and no AI service reachable, every function in this brief works. Section 7.0 holds a test for it and section 13 a line.

And on its breadth: "it must also be compatible with every html webpage and online arifacat and media type, unifying it all togethers seamlkessly. as always we aim to abstarct all complexity and deliver simplcity". Section 5.11 maps this, limit 9 in section 3 says where it stops, and the rule it sets is simple: a web page, a document, an image, a film and a data file are names like any other, opened from the same box, and the person never chooses a viewer.

The principle every track shares: "LexLean is the canonical model from which every Hologram experience is projected", and "compute once, prove once, look up forever by κ".

**What "serverless" means** (the owner's rule, as relayed by the coordinating session on 2026-12-07): existing public infrastructure may be relied on (registries, CDNs, static hosting, DNS, public relays, peers). A server, cloud account or VPS the user must rent or run may not. A service Hologram itself runs may not. Asked whether a kappa-registry run by the UOR Foundation counts as existing public infrastructure, the owner's words: "Yes, it counts". This brief records that as the rule and still requires a fallback when that registry cannot be reached.

So the vision stands on three pillars, with one name space (κ) and one source of decisions (LexLean) across them:

| Pillar | What it supplies | Section |
|---|---|---|
| The person's own machine | processors, memory, storage, graphics, hardware keys | 5.1 |
| Internet standards and infrastructure | names, wire, storage, trust, meaning | 5.2 to 5.8 |
| All open source software | the things to run, unmodified | 5.9 |

**The experience for a person.** They open a link. They paste or click any name the internet uses: a package, a container image, a model, a repository, a Linux distribution, an app. Hologram finds it wherever it lives, checks it against its name, and runs it on their own device, at the best speed that device has. The second time, and on every other device they own, it opens at once and without the place it came from. They can see, for anything on screen, what it is (its κ), where it came from (its bindings), what it may do (its grants) and why Hologram believes that (recomputed here, proved, or signed by whom). No account beyond their passkey, no bill, and nobody who can switch it off.

**The experience for an agent.** It connects through a standard protocol (the Model Context Protocol today). It sees the same things by the same κ, asks the same words, and is refused by the same names as a person. Every tool it is offered has a κ, so a tool cannot change under it unnoticed. Everything it fetches, runs or produces leaves a binding, so its work can be checked afterwards by a person, by another agent, or by itself tomorrow, without being run again.

## 2. Non-goals

- New software where existing software will do (section 6.6).
- A new identifier scheme for the internet. κ stays what it is. Other identifiers are bound to it, never replaced by it and never equated with it.
- A triple store, a reasoner or a SPARQL endpoint in Hologram. Section 5.4 says why. (`docs/OBJECT-INTERNET.md` later proposes a read-only query over the binding graph on the device, with no endpoint; see the note at the head of section 9. Nothing is served to others in either text.)
- A Hologram-run service of any kind: no resolver, no index, no gateway, no proxy for cross-origin reads.
- Re-deciding what another track decides. OCI images are PR #156's, machines are PR #148's, clusters are PR #150's, the desktop app is `docs/TAURI-GPUI.md`'s. This brief gives them one shared record and one shared word for names, and cites them.
- Standards work in public (registrations, drafts, comments to a standards body). Decision D7: drafts only; sending is the owner's.
- Any credential entered by a session.

## 3. What cannot hold as stated

Each has its evidence in section 5 and its closest reachable form here.

1. **"Run any existing open source software, natively in browser."** A tab cannot open a raw socket, accept a connection, use hardware virtualisation or run when closed (section 5.6, 5.7). Software that needs those runs in the tab only through the emulated machine, 100 to 500 times slower than hardware (PR #148), or not at all. *Closest form:* any software runs by the same κ in the tab where the tab can carry it, and in the app where it cannot, and the refusal names which.
2. **"Powered by existing internet infrastructure" does not mean a tab can read it.** A page reads another site's bytes only with that site's consent (CORS, cross-origin resource sharing). The Kubernetes session measured that none of Docker Hub, GHCR, Quay, registry.k8s.io, MCR, public ECR or GCR gives it (PR #156). Debian and Alpine mirrors mostly do not (`VERIFY` per mirror). *Closest form:* every name has at least two routes, and the routes a tab can use are the κ store, the person's devices, a kappa-registry, a static mirror published by CI, and those origins that do consent (npm, jsDelivr, unpkg, Hugging Face, raw.githubusercontent.com, PyPI). The app reaches the rest.
3. **"100% serverless" is not true of Hologram today.** `relay.gethologram.ai` (a Cloudflare Worker, the default meeting point since 2026-12-06, `shell/relay.mjs:18`) and `gethologram.ai/mcp` (a headless Chromium container on Cloudflare, `deploy/mcp/Dockerfile`) are services Hologram runs. The owner's own note says "use cloudflare for now only". *Closest form:* section 5.7 gives the route with no Hologram-run part (public relays chosen by a word, or a code shown on one device and read by the other), and decision D2 sets the measured bar at which "for now" ends.
4. **"Look up forever by κ" holds for bytes, not for names or for availability.** A κ always names the same bytes. A URL, a tag or a package range can point somewhere else tomorrow, so a binding of a movable name carries its time and is never called permanent. And a κ nobody keeps cannot be fetched: content addressing gives integrity, not storage. Browser storage is evictable, and Safari deletes a site's storage after seven days of browser use without a visit (WebKit storage policy; home-screen apps are exempt). *Closest form:* a pinned κ is kept on at least two of: this device (with `navigator.storage.persist()`), another of the person's devices, a registry.
5. **"The same work gives the same κ on a phone and a workstation" holds only for bit-exact work.** The emulated machine is deterministic by construction. Integer and proved words are. Floating-point work on a GPU is not the same bit for bit across devices. *Closest form:* the derivation's own name (word, parameters, input κ) is the same everywhere; the output's κ is shared as a fact only for workloads a test shows bit-exact, and otherwise the binding records which device produced it and is not shared.
6. **A digest equality is never a theorem.** LexLean has no hash primitive. Its standard library does have a `Sha256` module (`sha256`, `sha256Hex`; FIPS 180-4, held by the FIPS examples as theorems), but prism-code 0.11.14 does not ship that library, and with the module copied in the build fails ("primitive checked_convert over uint32 is not covered yet"; tested in PR #167). So through the pin a model cannot hash. This is a limit of prism-code 0.11.14's lowering to Lean's kernel, not of LexLean; there is also no SHA-512 or BLAKE3 module. A theorem that reaches equality over Bytes is not provable in any version, and a proof over real data would not check at size (the LexLean coordinator's answer, 2026-12-07). *Closest form:* the host hashes; the word decides on what the host found; the theorems are about the decision and the record's format; the equality is a test on every read, as guarantee 13 and PR #156 already have it.
7. **κ has almost no standard spelling outside Hologram.** No IANA registry lists BLAKE3 (RFC 6920 names, HTTP digest fields), Subresource Integrity allows SHA-2 only, WebCrypto has no BLAKE3, and BLAKE3 has no RFC (section 5.2). *Closest form:* every κ that leaves Hologram travels with a SHA-256 of the same bytes beside it, as Prism's attestations already do (PrismPM ADR-015).
8. **The semantic web's open world and LexLean's closed models cannot be merged.** Section 5.4 and 6.2 say what each gives up. *Closest form:* Hologram reads the open web's data as untrusted input through a proved parser and validator, and writes its own facts out as standard linked data. It does not reason over other people's graphs.
9. **"Compatible with every HTML webpage and media type" stops at four walls.** (a) A page reads another site's page only with consent (limit 2), and a site may forbid being shown inside another (`X-Frame-Options`, `frame-ancestors`); many large sites do (not measured here). (b) A live page is not a fixed thing: it differs by visitor, time and login, so its κ names one capture, never "the page". (c) Media protected by Widevine, PlayReady or FairPlay (through Encrypted Media Extensions) is decrypted inside a closed module; a page's script never sees the plain bytes, so it cannot be kept by κ. (d) A browser plays only the formats it ships. No video format is guaranteed on every device: H.264 is the practical one and in Firefox depends on the operating system's codecs; Safari plays AV1 only on devices with a hardware decoder. Proprietary document formats need a converter. *Closest form:* any page or file whose bytes Hologram can lawfully get is bound, kept and shown from its κ by the browser's own engine or an existing open-source viewer; a page that refuses a tab is reached through the app or opened as a plain link; protected media is linked, never captured; and every refusal says which wall it met.

## 4. What exists today, as read

### 4.1 κ, and the kinds of κ

**The definition is uor-addr's.** A κ-label is `<algorithm>:<lowercase hex>` on a selectable axis: "blake3 (default), sha256, sha3-256, keccak256" (uor-addr CONFORMANCE.md:110), with BLAKE3 "the primary `u:digestAlgorithm` of the UOR foundation ontology" (`label.rs:105`) and SHA-256 secondary. uor-addr labels a *canonical form* of typed data (for JSON, RFC 8785 with Unicode normalisation), never raw bytes; labelling raw bytes is LexLean's and Hologram's use of the same function.

**In Hologram** κ is unkeyed BLAKE3-256, written `blake3:<64 hex>`; no other axis is accepted (`shell/kappa.mjs:16`: "Only the blake3 axis"; any other is refused `kappa.axis`). PrismPM agrees (`docs/adr/018-blake3-content-address.md:17`; ADR-019: "κ is plain BLAKE3, and SHA-256 is used only at the boundary"), and so does LexLean's main specification (SPEC.md section 21.1: "a UOR κ-label on the BLAKE3 σ-axis").

**But "the κ of a thing" is not always the BLAKE3 of the thing's bytes.** These kinds exist, and a mapping to any outside identifier must say which one it means:

| Kind | Bytes hashed | Where |
|---|---|---|
| Blob κ | the raw bytes | `shell/store.mjs:27` |
| Object κ of anything large | the bytes of an OCI image manifest that lists the object's 256 KiB chunks by κ; not the object's own bytes | `shell/store.mjs:6-8, 21-22` |
| Piece-table κ of a model's weights | canonical JSON listing 1 MiB pieces by κ | `shell/agent-pieces.mjs:12-23` |
| Machine κ | a manifest of the κ of each 4 KiB page and block | hologram-compute `crates/hologram-hv/src/kappa.rs` |
| Application κ | the canonical application manifest; the file's own κ is "a transport name only" | PrismPM ADR-019 |
| Source, semantic, build identities | a domain string, then length-framed parts | LexLean SPEC.md section 21 |
| Derivation label | operation, parameters and input labels; the output is not hashed | hologram-compute `crates/hologram-archive/src/address.rs:108` |

**Three places disagree with that, none of them in Hologram.** kappa-registry defaults blob storage to SHA-256 (`crates/kappa-core/src/kappa/compute.rs:136-152`). LexLean's `release/v0.5` carries a `kappa/` package whose label is `sha256:` (its CONFORMANCE.md, KA-02), beside the BLAKE3 rule on the same branch. One line of uor-addr (`lib.rs:35`) still says "sha256 (default)". Decision D1 settles Hologram's side: the BLAKE3 axis is the identity; a SHA-256 label of the same content is the secondary axis, admitted at a boundary and kept as a checked field.

**No specification relates two axes.** uor-addr has no function or record that ties a content's SHA-256 label to its BLAKE3 label, and its compositions reject operands on different axes (CONFORMANCE.md:181). The pair is kept in practice (PrismPM ADR-018, HK-02, `shell/kernels/kernel.json`) and defined nowhere. The binding is that missing relation.

**A CID is already treated as a location, not as κ.** `shell/prism-ipfs.mjs:5`: "The directory's CID is where the app is kept; its label is what it is", written `holo://blake3:<hex>?from=ipfs:<cid>`. kappa-registry keeps an AT Protocol CID as a tag that points at a κ (`crates/kappa-module-atproto/src/xrpc.rs:1045`). The settled rule (a CID is never equated with κ) is therefore already how the code behaves.

### 4.2 The pieces of a binding already exist, in four places, unnamed

| Piece | Where | What it is, in this brief's terms |
|---|---|---|
| npm tarball stored by κ and tagged `npm/tarball:<sha512 hex>` | `shell/install.mjs:17-18` | a name binding, kept as a tag |
| "Content named by SHA-256 is accepted only at import, and is stored under its BLAKE3 hash" | `docs/GUARANTEES.md`, line 13 | the rule for a name binding |
| CID kept as a bridge tag to κ; typed edges between labels | kappa-registry README, `xrpc.rs:1045` | name bindings, and the graph's edges |
| Attestation subjects carrying both `sha256` and `blake3` | PrismPM ADR-015, SPEC.md HO-26 | a signed binding in standard form (in-toto Statement v1, DSSE, Sigstore bundle v0.3) |
| `derive_label`, `GraphMemo` | hologram-compute | a derivation binding |
| Kernel answers kept by κ of guest and request | `shell/net-kernel.mjs` | a derivation binding for a word |
| OCI digest and κ as "a recorded pair, never equated" | PR #156, section 1 | a name binding; "kept beside the content; store not yet chosen" |

The work is to make these one record and one word, not to invent them.

### 4.3 The rest of Hologram this stands on

- **Store.** `shell/store.mjs` (blobs at `blobs/blake3/…`, kappa-registry's own layout; every read re-hashed and put to the admission word), `shell/kappa-remote.mjs` (any kappa-registry; mismatch refused `kappa.mismatch`), `shell/kappa-stream.mjs` (self-verifying streams).
- **Reach.** WebRTC data channels between a person's devices, signalling over a relay that speaks ntfy's API, STUN at `stun.cloudflare.com` only after a local path fails, no TURN (`docs/NET-KERNEL.md`). Words `peer`, `carry`, `serve`, `flow` (HK-83 to HK-86, 38 theorems); `reach` (HK-87) planned.
- **Identity.** Prism ID: non-extractable WebCrypto keys (P-256; ML-KEM-768 and ML-DSA-65 where available), a signed device log, passkeys per device, a recovery kit sealed with the WebAuthn PRF output (`shell/account.mjs`, PR #121). Specified as `prism/identity/1` in `UOR-Foundation/UORust identity/PROTOCOL.md`; records at `registry.uor.foundation/passkey/`. No DID, no Verifiable Credential. An agent's account is a Prism ID with no passkey (`docs/AGENTS-MCP.md:35`).
- **Agents.** MCP answering revision 2026-07-28 and accepting three older ones; transports stdio, loopback HTTP, `hologram.mcp()` in the page, the link between devices (`shell/mcp-peer.mjs`), and `gethologram.ai/mcp`. An agent acts by `delegate` (scope, effect class, at most 8 days) or the person's yes. `shell/llms.txt` and `shell/.well-known/mcp.json` use the project's own schema. Local inference: wllama (llama.cpp in WebAssembly) and onnxruntime-web, weights from Hugging Face and npm CDNs, held to κ piece by piece (`shell/agent-pieces.mjs`).
- **Trust.** CI signs build provenance for the kernel holos (`actions/attest-build-provenance`). `shell/signatures.mjs` checks Sigstore bundles in the page against a pinned trust root; `docs/CURSOR-PARITY.md:615` says a page does not check them. `VERIFY` which is true today before building on either.
- **Platform.** Service worker precaching the shell (`shell/sw.js`); OPFS, IndexedDB, Cache or memory as the store's backing (`shell/backing.mjs`); WASI 0.2 components through jco; hosted on GitHub Pages at gethologram.ai; cross-origin isolation decided as headers from Cloudflare (PR #148, L5), not on main.
- **Semantic web.** Nothing in Hologram: no RDF, JSON-LD, schema.org, SHACL, OWL or PROV in code or documents. Outside it, the UOR Foundation publishes its ontology as JSON-LD (`UOR-Framework`, `public/uor.foundation.jsonld`) and uor-addr gives each label an IRI.

### 4.4 The architecture as a whole, and what to lever

Read as one system, Hologram is five layers. Each already works, and each is the lever for one part of the vision.

| Layer | What exists | What it is the lever for |
|---|---|---|
| Decisions | six kernels pinned in `shell/kernels/kernel.json` (main, `work`, `runtime`, `agent`, `voice`, `net`), plus `fleet` (PR #155) and `hologram-hv`'s policy; hosts hold no rules | every new choice (a name, a route, a signer, a runner) is one more word, not new host logic |
| Names and store | κ on the BLAKE3 axis; one store layout shared with kappa-registry; every read re-hashed | one address for anything from anywhere |
| Engines | in-tab Node, the x86-64 emulator, WASI components, local models; `hologram-hv` natively | unmodified software runs; the engine is a choice, not a rewrite |
| Reach | service worker, the link between a person's devices, kappa-registry, the desktop app | the routes |
| People and agents | Prism ID, grants, `delegate`, MCP | one set of rules for both |

Four patterns in that system are worth more than anything this brief could add. The plan in section 9 is these four, applied everywhere.

1. **One face, two engines.** The machine has one interface and runs on the emulator in the tab or on hardware in the app, by the same κ (`docs/NATIVE-MACHINE.md`). That is the general answer to "use the device fully": every capability gets a tab route and an app route, a word chooses, and the name of the work does not change. Today only the machine and voice work this way.
2. **Name, check, κ, word.** Every kind of software already arrives the same way (5.9): an outside name, a check against it, a κ, a word that admits it. It is implemented seven times. Once is the binding.
3. **One store, many protocols.** kappa-registry serves one content store through OCI distribution, Git, S3, Nix and AT Protocol (its README). The tab's store has the same layout. So the same move is open inside the tab: software running in Hologram asks for what it needs in its own protocol, and Hologram's store answers. Section 6.5 develops this; it is the strongest interoperability lever in the codebase.
4. **Resume, never start.** The original architecture found that "resume is the product": a machine is booted once and afterwards resumed from a κ (`docs/ARCHITECTURE.md`). The same holds for a fetch (a binding), a build, a proof and a decision. Anything done once should be a lookup the second time, on any of the person's devices.

Three weights the architecture carries, which any addition must not worsen:
- **A first visit is heavy:** 26.6 MB before the first screen, most of it kernels, and most of a kernel is proof (2.8 MB of the runtime kernel's 3.5 MB). A new kernel must be opened on demand and fetched in the background.
- **Projected code is slow** (measured 37 times slower than hand-written). So words decide and hosts move bytes; nothing in this brief asks a model to hash, parse at volume or copy.
- **The tab cannot reach everything** (`docs/ARCHITECTURE.md`, truth 2: pulling an image and any guest TCP are "not serverless"). The routes that close that gap are a mirror, a registry, a peer and the app; none is a proxy.

One thing outside Hologram that it does not yet use: **the UOR Foundation already publishes its ontology as JSON-LD** (`UOR-Framework`, `public/uor.foundation.jsonld`), and uor-addr already gives every label an IRI (`https://uor.foundation/addr/AddressLabel/<axis>`). Hologram's outward linked data should be written in those terms. The semantic layer does not need inventing; it needs connecting.

## 5. The map

One table per layer. *Relation* is one of: **adopt** (use as it is), **bridge** (read or write it at the edge, through a binding), **project** (generate it from a LexLean model), **leave** (do not use; reason given). Status is as found on 2026-12-07.

### 5.1 The person's own machine

| Capability | Standard and status | What it gives | Hologram today | Relation |
|---|---|---|---|---|
| Cores and workers | HTML workers (WHATWG, living) | parallel work | thread count chosen in plain JavaScript (`shell/agent-local.mjs:124`) | project: the count becomes a fact put to a word |
| Shared memory and threads | SharedArrayBuffer; needs cross-origin isolation (COOP and COEP headers). Document-Isolation-Policy is Chrome only | threads in WebAssembly | adapts if present (`shell/blocking.mjs:31`); headers decided, not live | adopt; keep the single-thread path |
| WebAssembly | Wasm 3.0, live standard 2025-09-17 (W3C, rolling candidate drafts). 4 GB per 32-bit memory; 64-bit memories not in Safari | every engine Hologram ships | emulator, kernels, hashing, local models | adopt |
| WebGPU | W3C Candidate Recommendation Draft, 2026-11-16. Chrome, Safari 26, Firefox on Windows and macOS; Firefox on Linux and Android not released (`VERIFY`) | graphics and batched computation | display and probing (`shell/machine-display.mjs`, `shell/device.mjs:30`) | adopt, for the work a measurement favours (below) |
| WebNN | W3C Candidate Recommendation Snapshot, 2026-01-22. Not in stable Chrome or Edge; nothing from Safari | the device's neural accelerator | nothing | leave until two engines ship it |
| Browser's built-in model | Chrome Prompt API, shipped to pages in Chrome 148; desktop only; community-group drafts | a small model at no download | nothing | bridge, as one optional runner; never required |
| Storage | OPFS (WHATWG File System), IndexedDB, quotas (WHATWG Storage). Evictable; Safari's seven-day rule | the κ store on the device | `shell/backing.mjs`, `navigator.storage.persist()` asked | adopt; pair with a second copy (limit 4) |
| Camera, microphone, sensors | Media Capture (W3C) | input | microphone only (`shell/voice-audio.mjs:49`) | adopt behind a grant; what is captured gets a κ at once |
| Hardware keys | WebAuthn Level 3, W3C Recommendation 2026-08-25; PRF extension uneven across browsers and authenticators | keys that cannot be copied; a secret to seal with | passkeys per device, PRF-sealed kit | adopt |
| Only the app reaches | hardware virtualisation (`hologram-hv`), raw and listening sockets, the file system, a loopback port | hardware speed; the rest of the network | `docs/NATIVE-MACHINE.md`, `docs/TAURI-GPUI.md` | adopt; same κ and same words as the tab |

**Which capability runs a piece of work is a word.** `shell/device.mjs` only reports facts (cores, memory, graphics adapter); it chooses nothing. The one proved choice today is the voice kernel's `place` (HK-74): the GPU where it is present and answers a test run, WebAssembly with threads elsewhere (`shell/voice-local.mjs:2-3`). The measured rule so far: a GPU wins for batched or heavy work and loses on single calls, about 3 ms per submit (PR #148, line 364). `place` takes voice engines only, so this brief adds a general word, `runner` (section 8, decision D8), with the device's facts as inputs, so that no engine choice lives in JavaScript. `place` stays and is held equal to it.

### 5.2 Naming content

For each: what is hashed, and exactly how κ relates. "Same bytes" means the 32 bytes of the hash are κ's own.

| Identifier | Body, status | What is hashed | Relation to κ | Hologram today | Proposed |
|---|---|---|---|---|---|
| URI, IRI, URL | RFC 3986 (STD 66), RFC 3987, WHATWG URL (living) | nothing; a name or a location | none. `blake3:<hex>` parses as a URI but `blake3` is not a registered scheme | `holo://blake3:…?from=…` | bridge: a URL is a movable name; its binding carries a time |
| `ni:` names | RFC 6920, Proposed Standard, 2013 | raw bytes | BLAKE3 is not in IANA's registry (checked; last updated 2025-10-14), so κ has no `ni:` form. `ni:///sha-256;…` is the standard spelling of the paired SHA-256 | nothing | adopt as the spelling of the paired digest. Adoption is marginal; cost is nil |
| HTTP digest fields | RFC 9530, Proposed Standard, 2024 | the content or the representation | not registered for BLAKE3. Servers rarely send them (`VERIFY`) | nothing | bridge: read when present, as a claim to check |
| Subresource Integrity | W3C Recommendation 2016; Level 2 Working Draft 2026-03-20 | response body, SHA-256, 384 or 512 only | none; a second hash of the same bytes | npm integrity held (`shell/install.mjs`); service worker precache by SHA-256 | adopt for what the browser itself loads; the browser enforces it before any Hologram code runs |
| IPFS CID | multiformats; the multihash draft at the IETF expired, no working group; `ipfs://` provisional at IANA | usually a tree of chunks (UnixFS), not the file | **same bytes only** for a single raw block of at most 2 MiB with the BLAKE3 multihash (code 0x1e). Otherwise a different hash of a different structure | CID is a location (`shell/prism-ipfs.mjs`) | bridge, as a route. Never a name for the thing |
| Iroh blob hash | n0, version 1.0 | raw bytes, BLAKE3 | same bytes as a blob κ. Not the same as an object κ of a large thing (4.1) | nothing | bridge, as a route worth measuring (5.7) |
| Git object id | Git; SHA-1, with SHA-256 repositories supported and no date for the default to change | a type-and-length header, then content | different bytes and function | nothing found | bridge: a commit id is a name; the fetched tree gets a κ |
| OCI digest | OCI image and distribution specifications 1.1.1 | the blob's exact bytes; SHA-256 in practice | `blake3` was merged into the image specification's main branch on 2025-04-24 and is in no tagged release; registries accept SHA-256 only in practice. Where a registry does take it, same bytes | chunk manifests in OCI form; kappa-registry speaks distribution 1.1 | adopt, per PR #156: a recorded pair |
| Nix store path | Nix; content-addressed derivations still experimental | a description of the build, or an archive form | none | nothing | leave; revisit if a Nix cache becomes a wanted route |
| Software Heritage id | ISO/IEC 18670:2025 | Git-style hashes | none | nothing | bridge later: the one archive that keeps source by content |
| BitTorrent infohash | BEP 3 (SHA-1), BEP 52 (SHA-256 trees) | the torrent's description | none | nothing | leave (5.7) |
| Hugging Face Xet hash | Hugging Face; an individual IETF draft | keyed BLAKE3 over content-defined chunks | not κ, though the function's name is the same | nothing | leave; bind the file's SHA-256 instead |
| BLAKE3 | no RFC (the individual draft expired); the citable text is C2SP BLAKE3 v1.0.0; not approved by NIST; not in WebCrypto | | κ itself | WebAssembly module pinned by its own label, JavaScript fallback (`shell/hash.mjs`) | adopt; cite C2SP as the definition |
| Package URL (`pkg:npm/…`) | Ecma standard ECMA-427 (`VERIFY` number and date) | nothing; a name for a package and version | none | nothing | adopt as the written form of a package name inside a binding |

**The rule this table gives.** Outside Hologram a κ is always accompanied by the SHA-256 of the same bytes. Inside, a SHA-256 label of the same content is the secondary axis, kept as a checked field (decision D1); every other identifier is an external name. In both cases the only thing that connects it to the BLAKE3 κ is a binding that says what was checked.

### 5.3 Identity of people, agents and devices

| Standard | Body, status | What it gives | Limit | Hologram today | Relation |
|---|---|---|---|---|---|
| WebAuthn, passkeys | W3C Recommendation, Level 3, 2026-08-25 | a key that never leaves the device; with PRF, a secret to seal data | a credential belongs to a domain; lose the domain, lose the passkeys. Synced passkeys trust the sync provider | Prism ID | adopt |
| DID Core | W3C Recommendation 2022, over formal objections from Google, Apple and Mozilla; 1.1 is a Candidate Recommendation | one syntax for many identifier methods | methods do not interoperate. Only `did:key` and `did:peer` need nobody's infrastructure, and they cannot rotate or recover | nothing | project: print a Prism ID's public key as `did:key` when another system asks. Adopt no other method |
| `did:web`, `did:webvh` | community and DIF specifications | identity at a domain, the second with a checkable history | needs DNS and a host | nothing | leave, unless the owner wants identities at gethologram.ai |
| `did:plc` | Bluesky | AT Protocol identity | one directory | kappa-registry's AT Protocol module only | leave |
| Verifiable Credentials 2.0 | W3C Recommendations, 2025-05-15 | a signed claim about a subject | issuer lists and revocation live on issuers' servers | nothing | bridge later: a credential is a signed meaning binding. Not first |
| OpenID Connect, OAuth | OIDC final 2014; OAuth 2.1 still a draft | sign-in through a provider | needs a provider someone runs | not used; MCP's OAuth is not used | leave for people. Bridge only where a remote MCP server demands it |
| WebID, Solid sign-in | community drafts; never Recommendations | identity as a web page | little adoption | nothing | leave |
| UCAN, Biscuit | community; Eclipse | delegation that verifies offline | no standards body; revocation needs a reachable list | `delegate` (scope, class, expiry) is Hologram's own | leave the formats; keep the model. Revisit if two outside systems need one |
| Agent identity | IETF drafts only (WIMSE, Web Bot Auth on RFC 9421) | a way for an agent to say who it is | nothing is final | an agent is a Prism ID with no passkey | leave; watch Web Bot Auth |
| Prism ID | `prism/identity/1` | passkey account, device log, recovery | records at `registry.uor.foundation`; the identity page at `id.uor.foundation` | in use | adopt; it is the one identity for a person and an agent |

**The limit that matters.** Every deployed identity standard for people is anchored in a domain or an operator. A passkey for Hologram is bound to Hologram's domain. That is a dependency on DNS and on whoever holds the domain, and no standard removes it. The fallback is what Prism ID already has: several devices in a signed log, and a recovery kit.

### 5.4 The semantic web

**What it set out to do.** Data on the web that machines can read and reason over across sites, so that software agents could act for people (Berners-Lee, Hendler and Lassila, Scientific American, May 2001). Its plan was a stack: identifiers (URI), statements (RDF), vocabularies (RDFS, OWL), queries (SPARQL), rules, and above them a unifying logic, **proof** and **trust**.

**What was adopted.** schema.org written as JSON-LD inside web pages, for search engines: 41% of pages in 2024 (HTTP Archive Web Almanac). Knowledge graphs inside companies. Wikidata, about 120 million items. Ontologies in the life sciences. Shape validation (SHACL) inside enterprises. PROV, widely reused for provenance. Verifiable Credentials and ActivityPub are built on the same base.

**What was not.** Agents reasoning over the open web. OWL reasoning at web scale. Dependable public query endpoints: of 427 studied over 27 months, 32% were up 99% of the time (Buil-Aranda and others, 2013). WebID. Solid at consumer scale (its successor, the Linked Web Storage protocol, is a Working Draft and missed its September 2026 date). The rule language RIF. And the top of the stack: logic, proof and trust were never standardised at all.

**Why, as commonly given.** Complexity. No reward for publishing. Open-world reasoning is costly. Nobody could say whose statement to believe. Platforms kept data inside. Links rot. And a URI could not say whether it named a page or a thing.

**Since 2023.** Language models now do the "agent" part, and the part of the semantic web they reuse is schema.org, not OWL: Microsoft's NLWeb (2025) answers in schema.org JSON and presents each site as an MCP server.

| Standard | Body, status | What it gives | Hologram today | Relation |
|---|---|---|---|---|
| RDF 1.1 | W3C Recommendation 2014 (1.2 is a Candidate Recommendation Draft) | statements as subject, relation, object | nothing | project: a binding prints as RDF |
| JSON-LD 1.1 | W3C Recommendation 2020 | RDF as ordinary JSON | nothing in Hologram; the UOR ontology is published in it | project: the one outward syntax, in the UOR ontology's terms first |
| schema.org | steering group of search companies, with a W3C community group | the vocabulary the web actually uses | nothing | project: describe apps, software, datasets and models with its types |
| PROV | W3C Recommendations 2013 | who made what from what | nothing | project: a derivation binding is a PROV activity |
| SHACL | W3C Recommendation 2017 (1.2 a Working Draft) | closed validation of a given graph | nothing | bridge: a LexLean validator can be printed as a shape, and a simple shape read as a validator to prove things about |
| RDF canonicalisation; JSON canonicalisation | RDFC-1.0, W3C Recommendation 2024; RFC 8785 | one byte form for a graph or a JSON value, so it can be hashed | uor-addr's JSON realization is RFC 8785 with Unicode normalisation | adopt uor-addr's JSON realization for a binding's bytes. Leave RDFC-1.0 (costly cases; SHA-256 inside) |
| RDFS, OWL 2 | W3C Recommendations | classes, properties, inference | nothing | leave. Hologram proves; it does not infer over open data |
| SPARQL | W3C Recommendation 2013 | queries over graphs | nothing | leave. Publish static files others can query |
| Linked Data principles | Berners-Lee, 2006 | name things with links that can be followed | nothing | adopt in spirit: every κ link can be followed to bytes and to its bindings |
| Web Annotation | W3C Recommendation 2017 | a note attached to a part of a document | nothing | bridge later; a κ plus a range is a stable target |
| Solid, Linked Web Storage | community draft; W3C Working Draft | a personal data store on a server | nothing | leave; it needs a server. Hologram's store is the same promise without one |
| Croissant | MLCommons | dataset descriptions in schema.org JSON-LD | nothing | project, when datasets matter |

### 5.5 Trust and provenance

| Standard | Body, status | What it gives | Limit | Hologram today | Relation |
|---|---|---|---|---|---|
| Sigstore | OpenSSF. Rekor v2 general since 2025-10 | signatures without long-lived keys, in a public log | the public service has a 99.5% target and no contract; run by volunteers from member companies. The official JavaScript client does not support browsers | CI attests kernel holos; in-page checking unclear (4.3) | adopt as the form of a signed binding. A bundle verifies offline against a cached trust root, so the log need not be reachable at use |
| in-toto, DSSE | CNCF graduated 2025 | a signed statement about subjects named by digests | `blake3` is not a predefined digest name; verifiers ignore names they do not know | Prism's attestations carry `sha256` and `blake3` | adopt: a signed binding is an in-toto Statement v1 with both |
| SLSA | OpenSSF, v1.2 | a ladder of claims about how something was built | claims, not proofs | provenance predicate in CI | adopt as one predicate |
| SCITT | IETF, RFC 9943 and RFC 9942, 2026 | signed statements with receipts from a transparency log | few public services | nothing | bridge later: the standard shape for a receipt of an agent's act |
| Transparency logs as static tiles | C2SP tlog-tiles; Static CT; Go's checksum database | an append-only log readable as plain files | cross-origin headers on each not confirmed (`VERIFY`) | nothing | bridge: a tab can check inclusion with no service |
| TUF | CNCF graduated | signed metadata for updates | | pinned trust root in `shell/trust/` | adopt, as today |
| C2PA | C2PA 2.3; ISO standard not yet published | provenance embedded in media | the embedded record changes the file's bytes, so its hash is not κ | nothing | bridge later, for media a person makes |
| DNSSEC | RFC 4033 to 4035, RFC 9364 | signed DNS answers | about 5% of names are signed; a tab would have to validate the chain itself over DNS-over-HTTPS | nothing | leave as a trust source. DNS stays a convenience, never evidence |
| OpenSSF Model Signing | v1.0, 2025 | signatures on model files | adoption partial | nothing | bridge: read where present |

**Three grades of evidence, never mixed.** A binding says which it has:
- **Recomputed here**: this device fetched the bytes and hashed them, or ran the work. Needs no trust.
- **Proved**: the relation is a LexLean word and Lean's kernel checked its guarantees. This is about the rule, never about one run's bytes.
- **Attested**: a named key signed it. Worth exactly what that signer is worth to this person.

"Compute once, look up forever" across people is the third grade unless the receiver recomputes. The brief must never present an attested binding as a proved one.

### 5.6 Compute in the browser

| Standard | Body, status | What a tab gets | Limit | Hologram today | Relation |
|---|---|---|---|---|---|
| WebAssembly | as 5.1 | near-native code | 4 GB; no JIT of its own inside | everything | adopt |
| WASI and components | WASI 0.3.0, 2026-06-11; no browser runs components natively; 1.0 has no date | portable programs with typed imports | needs a translator (jco); its 0.3 support is experimental | WASI 0.2 through jco; imports decided by HK-10 | adopt 0.2; move to 0.3 when jco's browser path is stable. A component's world (its typed imports) maps directly onto grants |
| JS Promise Integration | Chrome 137; Firefox announced; Safari `VERIFY` | blocking calls without threads | not everywhere | one branch of `blocking` (HK-17) | adopt, as today |
| WebGPU, WebNN | as 5.1 | | | | as 5.1 |
| Service worker | W3C Candidate Recommendation Draft | offline; a local origin server | killed when idle; nothing runs with the browser closed | `shell/sw.js` | adopt |
| Web Bundles, Signed Exchanges | Chromium only; rejected by Mozilla and WebKit | a site as one signed file | abandoned in practice | nothing | leave. A holo is already that |
| Isolated Web Apps, Direct Sockets | Chrome; enterprise-managed ChromeOS only | raw sockets in a web app | not available to ordinary people | nothing | leave. The app gives the same reach |
| Web Install, home-screen apps | origin trial; iOS installs any site as an app | storage kept past Safari's seven days | no install prompt on iOS | nothing found | adopt: an installed Hologram is the cheapest fix for eviction |
| WebCrypto | W3C | SHA-2, Ed25519 and X25519 in all three engines | no BLAKE3 | keys, signatures | adopt |

### 5.7 Transport and reach, with no server of the user's own

*Who runs it* is the dependency. *Fallback* is what Hologram does when it is withdrawn.

| Infrastructure | Standard | What a tab can do | Cannot | Who runs it; what can be withdrawn | Hologram today | Relation and fallback |
|---|---|---|---|---|---|---|
| HTTP | HTTP/3, RFC 9114 | fetch | read another origin without its consent; listen; raw TCP or UDP | | everywhere | adopt |
| Static hosting | | serve Hologram itself | set headers on GitHub Pages; 1 GB site, 100 GB a month, soft | GitHub. Precedents of withdrawal elsewhere: Glitch 2025, Cloudflare's IPFS gateway 2024 | gethologram.ai on GitHub Pages | adopt. Fallback: the site is a set of κ; any static host or a peer can serve it, and the service worker keeps it |
| npm registry and CDNs | | fetch packages and files (they consent to cross-origin reads) | | npm (GitHub), jsDelivr, unpkg; free, no contract | `shell/install.mjs` and others | adopt as routes. Fallback: the κ store, peers, a registry |
| Container registries | OCI distribution 1.1 | nothing directly: none measured consents (PR #156) | pull | Docker (100 anonymous pulls per six hours), GitHub, Red Hat, Google, Amazon, Microsoft | nothing in the tab | bridge, per PR #156: a static mirror published by CI, a kappa-registry, the app |
| kappa-registry | the owner's; speaks OCI 1.1, Git, S3, Nix, AT Protocol | fetch by label | | the UOR Foundation at `registry.uor.foundation`. The owner's rule: it counts as public infrastructure | `shell/kappa-remote.mjs`; Prism registry | adopt. Fallback when unreachable: the store, a peer, the origin, prism-registry's mirrors on `ghcr.io` and GitHub Pages |
| Hugging Face | | fetch model files (`VERIFY` cross-origin consent per path) | gated models without a token | Hugging Face; public storage became "best-effort" | model weights, held to κ | adopt as a route. Fallback: as above |
| Linux mirrors | | mostly nothing (`VERIFY`) | | distributions and volunteers | pinned by SHA-256 through IPFS gateways (`shell/machine/base.json`) | bridge through a mirror by κ |
| DNS over HTTPS | RFC 8484 | resolve names from a page (Cloudflare and Google consent) | trust the answer | Cloudflare, Google; no contract | nothing found | bridge, for convenience only |
| WebRTC | W3C Recommendation; STUN RFC 8489; TURN RFC 8656 | direct encrypted channels between devices | connect without a meeting point; about one pair in five needs a relay (figures from 2016; nothing recent found) | STUN: Cloudflare, free. Free TURN needs an account, so it fails the rule | the link (`shell/link.mjs`) | adopt. The meeting point is the open question below |
| WebTransport | W3C Candidate Recommendation Snapshot 2026-07-30; the IETF protocol is still a draft; in all three engines since Safari 26.4 | streams and datagrams to a server | reach a peer without a server-side certificate | | nothing | leave until a route needs it |
| Nostr relays | community specifications (NIPs); blobs by SHA-256 (Blossom) | connect by WebSocket; publish and read small signed notes | rely on any one relay keeping anything | volunteers; most relays do not cover their costs | nothing | bridge: the meeting point with no Hologram-run part. Fallback: a code shown on one device and read by the other, which Hologram already has |
| Iroh | n0, 1.0 | relay-only in a tab; blobs by plain BLAKE3 | hole-punch from a tab | n0's public relays: free, limited, "can change at any time" | nothing | bridge, to measure in Phase 2. Its blob hash is a blob κ on the BLAKE3 axis |
| libp2p, IPFS in the tab | community | connect out over WebSocket, WebTransport, WebRTC | listen; relays are time- and volume-limited | bootstrap and relay volunteers | IPFS only through a person's own node or gateways | leave in the tab; keep IPFS as a route by gateway |
| BitTorrent, WebTorrent | BEP 3, BEP 52 | talk to other browsers only, through WebSocket trackers | reach ordinary torrent peers | about two live public trackers, one reported unreliable | nothing | leave |
| AT Protocol | an IETF working group since 2026, no RFC | read and write a hosted repository over HTTPS | host one without a server | Bluesky runs the free host, the relay and the directory | kappa-registry module only | leave |
| Matrix | Matrix.org Foundation, v1.19 | talk to a homeserver | exist without a homeserver account | homeserver operators | nothing | leave |
| ActivityPub | W3C Recommendation 2018 | nothing without a server inbox | | instance operators | nothing | leave |

**The meeting point.** Two devices behind home routers cannot find each other without a third party both can reach. Today that is Hologram's own relay. The route that meets the owner's rule is a word that picks from a list of public relays (Nostr is the only open network a tab can use directly, with nothing to register) and falls back to a scanned code. It is slower and less dependable than Hologram's relay, and the brief says so rather than hide it. Decision D2 sets the bar at which it becomes the default.

**The five limits no infrastructure removes:** no inbound connections or raw sockets; cross-origin reads only by consent; evictable storage; a tab's work stops when it is closed or frozen; threads need headers a static host may not set.

### 5.8 Agents and intelligence

| Standard | Body, status | What it gives | Limit | Hologram today | Relation |
|---|---|---|---|---|---|
| Model Context Protocol | Agentic AI Foundation (Linux Foundation). Revision 2026-07-28 is a stateless rewrite; sessions, sampling, roots and dynamic registration are gone or deprecated | tools, resources and prompts for any agent | changes every six months; its registry is a preview. **Nothing in it gives a tool definition a content name** | answers 2026-07-28 | adopt the core. Add the κ of every tool definition (section 8, `offer`) |
| WebMCP | W3C community group; Chrome origin trial | a page offers tools to the browser's agent | one engine | nothing | leave; revisit when shipped |
| A2A | Linux Foundation, v1.0, March 2026; agent cards signed with JWS over canonical JSON | one agent finds and calls another | enterprise use; needs an HTTP endpoint | nothing | bridge later: an agent card for a Hologram agent is a projection |
| IETF agent protocols | working group formed 2026; first documents due December 2026 | | nothing yet | | watch |
| OpenAPI, JSON Schema | OpenAPI 3.2.0 (Linux Foundation); JSON Schema 2020-12 (IETF group chartered 2026) | descriptions of interfaces and data | | MCP tool schemas | adopt JSON Schema; project it from the model of a word's request |
| `llms.txt` | a proposal, not a standard; one study found 97% of such files were never requested | a plain guide for agents | crawlers do not read it | `shell/llms.txt` | keep; it costs nothing. Do not build on it |
| Model formats | ONNX (LF AI and Data); safetensors (PyTorch Foundation since 2026-04); GGUF (llama.cpp, no body) | weights a browser runtime can load | GGUF can change at one project's will | GGUF and ONNX, by piece table | adopt ONNX and safetensors as the neutral forms; bridge GGUF |
| Models as OCI artefacts | CNCF ModelPack, sandbox, before 1.0 | models in registries | early | nothing | bridge under PR #156's rules when stable |
| Inference in the tab | wllama, onnxruntime-web, WebLLM, transformers.js | models of roughly 1 to 8 billion parameters; one measurement: 41 tokens a second for an 8-billion model on a high-end laptop (arXiv 2412.15803) | memory; download size | wllama and onnxruntime-web | adopt; which one runs is `runner`'s choice |
| Policy with proofs | Cedar (modelled in Lean) | a precedent: authorisation rules proved in Lean | | Hologram's own words | note: Hologram's approach has a respected precedent |

### 5.9 Open source software: how it arrives

Unmodified software is the third pillar. Each kind already has a name outside, a check, a κ inside and a word. The other tracks own the details; this table only shows that one binding covers all of them.

| Kind | Outside name and check | Inside | Admitted by | Detail in |
|---|---|---|---|---|
| npm package | name and range; SHA-512 integrity | κ, tagged with the SHA-512 | `install` (HK-22), `semver`, `tree` | `shell/install.mjs` |
| Container image | reference; SHA-256 manifest and layer digests | κ of bytes and κ of the file tree | `pull` (HK-994), an admission word to come | PR #156, PR #155 |
| Linux distribution | mirror URL; SHA-256 | κ per package and per disk | the store's admission word | `shell/machine/base.json`, PR #148 |
| Cluster software | image bundle | as images | `fleet` words | PR #150 |
| Electron and Tauri apps | registry entry | one κ | `app` words (HK-984 to 990) | `docs/ELECTRON.md`, `docs/TAURI-GPUI.md` |
| WebAssembly component | package; its world | κ | `imports` (HK-10) | `shell/wasi.mjs` |
| Model | hub path at a commit; SHA-256 | κ of a piece table | weights word (HK-63) | `shell/agent-pieces.mjs` |
| Linux kernel | upstream tag by commit | κ of image and modules | planned | PR #149 |
| Source repository | URL and commit id | not bound today | nothing | this brief, Phase 2 (the Git face) |

Seven kinds, seven private ways of recording "this name gave this κ". That is the duplication the binding removes.

### 5.10 Two projects studied at the owner's request

The owner's words: "also study below https://internetcomputer.org/ http://bgilabs.ai/ and apply core insights to Hologram". Both were read on 2026-12-07. Pages were read through a summarising tool, so short quotations may not be letter-exact.

#### Internet Computer (DFINITY)

**What it is, as documented.** A network of about 110 subnets (its dashboard API; another source says 37, unresolved). Each subnet is typically 13 to 40 machines run by node providers admitted by a vote of token holders; onboarding has been closed since December 2023. Programs are *canisters*: WebAssembly code and its own persistent memory as one unit, one message at a time, state committed per message and rolled back on a fault. Each subnet holds one threshold key, so anyone can check a subnet's answer with one signature. A canister can serve web pages, call HTTPS servers (every machine fetches, a transform function normalises the answer, two thirds must agree), and be paid for by its developer in *cycles* (about 13.7 US dollars per GiB a year on 13 machines). Identity is passkeys, with a different derived identity per site and short-lived delegation to a session key.

**Where the documents and the home page part.**
- "Verified in the browser" is not what an ordinary visitor gets. The in-page verifier was withdrawn on 2023-12-07; the gateway now verifies, and the documentation says that "picking the gateway is the trust decision". Verification in the client holds only for an app that ships its own verifier and a pinned root key.
- "Unstoppable", "no kill switch": governance has a proposal type that removes a canister; a canister without cycles is frozen; subnets stalled three times in 2026, the longest for over nine hours (an independent status page).
- "Sovereign": the machines are approved providers on prescribed hardware.
- "Runs AI": one 8-billion-parameter model, ten messages, one thousand output tokens.
- Fast reads (under 100 ms) are answered by one machine and are unverified unless the canister certifies the data; verified writes take one to two seconds.
- Independent picture: about 1.17 million running canisters by its own API; token near its all-time low; a peer-reviewed consensus paper by its own authors; no independent audit found.

| Core insight | Does Hologram have it | Fits the owner's rules | Proposal |
|---|---|---|---|
| A response the client can check against one pinned key | Stronger for content: every byte is checked against its κ in the page. Weaker for answers that are not content: there is no signed, checkable answer to "what does this name point to now" | yes | **Adapt.** A signed binding is that answer. Ship the verifier in the page, which Internet Computer no longer does |
| A program and its memory as one named, resumable unit, committed per step | Yes: a holospace's lifecycle records a snapshot hash on suspend and resumes from the latest (guarantees 4 and 5); a machine is one κ | yes | **Adopt the vocabulary.** A process is (program κ, state κ); each step yields a new state κ or leaves the old one |
| Passkey identity with a separate derived identity per site, and short delegation | Passkeys and delegation, yes. A separate identity per app: not found (`VERIFY` in stitch) | yes | **Adapt:** derive a per-holospace key so two apps cannot link one person. A request to Prism ID's owners, not built here |
| The publisher pays; the visitor needs no account or token | In Hologram nobody pays: the person's device does the work | yes | **Keep Hologram's.** Take one idea: a stated budget per run, which `quota` and the agent's `budget` already are |
| Normalise, then compare independent copies, before believing fetched data | Partly: a κ is compared, but a movable name is believed from one origin | yes | **Adapt:** uor-addr's canonical forms are the transform; a movable name seen the same on two independent routes is better evidence than one. Record the count in the binding |
| A threshold key no single party holds | No | no: it needs the dedicated network | **Reject.** Hologram's "certified" means "signed by a named party" or "recomputed here", and must say which |
| Always-on hosting, shared global state, a public address | No | no | **Reject the mechanism.** Closest forms below |
| Token governance | No | no | **Reject.** Hologram's rules are proofs, the owner, and the repository's governance |

**The contrast that matters.** Internet Computer removes the user's server by building a new, dedicated network with its own operators, consensus and token. Hologram's rule is the opposite: nothing new is run by anyone; what already exists, and the person's own devices, must be enough.

What Hologram gives up by that choice, and the closest thing it has:
- **Always-on hosting.** A tab stops when it is closed. Closest: the desktop app left running (PR #150's decision K13), or another of the person's devices.
- **One shared state that strangers agree on.** There is no consensus among people who do not trust each other. Closest: signed, append-only records (the device log, bindings) that anyone can check and nobody can quietly rewrite. That is agreement on *what was said*, not on *what is true*.
- **A public address others can call.** Closest: a port shared over the link (`shell/port-share.mjs`), reachable while the device is on and labelled as relayed.
- **A key nobody holds.** Not available.

What it gains: no token, no fee and no operator's permission; unmodified Linux, containers and Node, which a canister cannot run; work at the device's own speed, without a per-message instruction limit; privacy by default, since nothing is replicated to anyone; use without a network; and verification that really happens on the person's device.

The ideas that survive without a blockchain are the four in the table's first rows: answers checked in the page, programs resumed by name, identity on passkeys with per-app separation, and one name for code and state.

#### BGI Labs

**What is published.** `bgilabs.ai` is the site of BGILabs.ai, Inc., a Delaware company that describes itself as founded in 2026 by Ben Goertzel (also chief executive of SingularityNET) to commercialise OpenCog Hyperon. The site is thin: six pages, all created on 2026-10-30, no documentation, no paper, no posts. It names a product line, Omega, and lists ideas: one shared knowledge graph; reasoning by several methods over it; language models as components, not the core; code the system can read and rewrite; changes to itself tested before they take effect; decisions that can be inspected, with approval gates; "decentralized hosting", unspecified.

**Evidence beyond the site.** Three press releases through a paid wire. One public repository (`BGI-Foundry/Omega`, Apache-2.0, release 0.2.0 of 2026-11-27, about 180 stars), a fork of an earlier agent, which its own README calls experimental and warns can run shell commands and is open to prompt injection. It is a language-model agent whose control loop is written in MeTTa (Hyperon's language), with a vector store for memory. No independent coverage, benchmark or paper was found. The wider Hyperon projects are small and early; the related chain is a development network. This is a research lineage with a new company around it, not a deployed system.

| Core insight | Evidence | Does Hologram have it | Proposal |
|---|---|---|---|
| One shared, typed graph as the system's memory, with language models as components | stated; the repository uses a vector store | The binding graph is that memory, and its relations are typed by proved models | **Adopt the framing**: the agent's long-term memory is the κ graph, not a separate store. `VERIFY` how `shell/agent-graph.mjs` and the knowledge kernels fit |
| The system's own rules are readable and rewritable by the agent | shown: the loop is MeTTa the agent can read | Yes, and stricter: the rules are LexLean models an agent edits | **Already held** |
| A change to itself is tested before it takes effect, behind approval | stated, not shown | Yes, and stronger: a changed model must pass Lean's kernel and its acceptance vectors before it replaces anything, and a person's yes is a grant | **Already held.** Say so plainly: this is the one place Hologram is ahead of the field |
| Neural proposes, symbolic checks | the general design | Yes: an agent writes a model; Lean checks it | **Already held** |
| Several kinds of uncertain reasoning over the graph | library files exist; use not verified | No | **Leave.** A decision in Hologram is exact and proved; uncertain reasoning belongs to the model that proposes, not the word that decides |
| Decentralised hosting | marketing | n/a | **Reject**: unspecified, and tied to a token network |

**What both studies add to the idea.** From Internet Computer: an answer, not only a file, should be checkable in the page, and a process is a name for code and state together. From BGI Labs: the graph of bindings is also the agent's memory, and self-change behind a proof is Hologram's distinctive strength. Neither changes the rule that nothing new is run.

### 5.11 Web pages, online artifacts and media types

The owner's words: "compatible with every html webpage and online arifacat and media type". The browser is already the most complete viewer ever built, so the reuse rule (6.6) decides almost everything here: Hologram adds a name and a check, and the browser or an existing viewer does the showing. Its facts were checked against primary sources on 2026-12-07; section 15 lists the few that were not.

| Thing | Standard and steward | What it gives | Where it is weak | Hologram today | Verdict |
|---|---|---|---|---|---|
| What kind of bytes these are | IANA media types registry (RFC 6838); WHATWG MIME Sniffing for bytes with no or a wrong label | one public name per format, about 2,400 of them (2,394 rows counted on 2026-12-07) | the label a server sends can be wrong; sniffing rules are browser behaviour | the runtime kernel's `format` word (PR #166, owned by the Phase 3 starters session) | adopt: the media type is a field of the binding, decided by that one word from the label and the first bytes; write no second detector |
| A web page | HTML, CSS, DOM, Fetch (WHATWG, W3C) | the browser renders it natively | a page is many files and changes; cross-origin reads and framing need consent (limit 9) | the shell is itself a page; a sandboxed frame shows app content | adopt: show a page in a sandboxed frame from the κ store, never with Hologram's own origin or grants |
| A page kept as one thing | WARC (ISO 28500:2017) and WACZ 1.1.1 (Webrecorder; the specification states no licence); replayed in the tab by Webrecorder's ReplayWeb.page and its engine wabac.js, which work in a service worker and need only static hosting | a whole page, with every file it loaded, as one archive that replays offline | **ReplayWeb.page and wabac.js are AGPL-3.0; Hologram is Apache-2.0 or MIT.** Captures of logged-in pages hold private data; replay of heavy scripted sites is imperfect | none | adopt the formats. The replayer is the right existing software, but shipping AGPL code inside Hologram's shell is a licence decision for the owner (open question O5). Until then it is never bundled: it is fetched by κ as a separate, unmodified work and run in its own sandboxed frame, or not used. Hologram writes no crawler and no replayer |
| A page signed by its origin | Signed Exchanges and Web Bundles (IETF WPACK drafts) | bytes a third party can serve as if from the origin | Signed Exchanges are in Chromium browsers only; the IETF group closed on 2023-02-02 and Chrome removed opening a bundle as a page that month | none | do not build on it |
| Capturing a page | Webrecorder's ArchiveWeb.page (an extension for Chromium browsers, and a desktop app) and browsertrix-crawler, all AGPL-3.0 | makes WACZ files | a tab cannot capture another origin's page by itself; the tools are separate programs a person runs | none | bridge: captures are made by those tools, or by the app, and opened by κ; a tab captures only what consents |
| Images, sound, film | PNG, JPEG, WebP, AVIF, SVG; Opus, AAC, FLAC; AV1, VP9, H.264; containers WebM and MP4; the WebCodecs and Media Source browser interfaces | native playback and decoding, with hardware where the device has it | support differs by browser and device (limit 9): AV1 in Safari only with a hardware decoder; Opus in Safari on macOS still partial; WebCodecs is absent in Firefox for Android, and its sound part reached Safari only in version 26; protected media is closed | media opens inside apps only | adopt: the browser's own elements play it from a κ; `runner` picks hardware decoding; an unsupported codec is refused by name, and an open-source decoder built for WebAssembly is fetched by κ only if a test shows the need |
| Large media | HTTP range requests; the object κ's 256 KiB chunks (4.1) | play from the middle without the whole file | a range must still be held to a digest; feeding chunks to a player needs Media Source in Chrome, Firefox and desktop Safari but ManagedMediaSource on iPhone (from iOS 17.1), so two paths | chunked objects by κ | adopt: play from chunks, each checked on read |
| Documents | PDF (ISO 32000-2:2020) through Mozilla's pdf.js (Apache-2.0); EPUB 3.3 (W3C Recommendation); Markdown, plain text, CSV, JSON | reading in the tab | office formats are large specifications | none as a viewer | adopt existing viewers, each pinned by κ and licence; office formats through an existing open-source converter run as a workload, in a later phase |
| Machine-readable meaning in a page | JSON-LD, Microdata and RDFa inside HTML; schema.org (5.4); Open Graph | title, author, licence, what the thing is | optional and often wrong | none | bridge: read as untrusted input into the binding's description, through `conform`; never trusted as a fact |
| An application on the web | Web App Manifest (W3C, still a Working Draft), service workers | an installable app from a page | tied to its origin | Hologram is one | bridge: bound and shown like a page; it runs with its own origin's powers only as a plain link |

**The unifying rule.** Every one of these is the same three steps the rest of the brief already has: a name (a URL), a check (a digest where the name carries one, otherwise the time of capture), a κ. Then one decision more, by one word: *what shows it*. That word takes the media type and the device's facts and answers with a viewer that already exists (the browser's own element, a pinned open-source viewer, the replayer, a workload) or a named refusal. It belongs with `format` in the runtime kernel; agree its name and owner with that session before writing it, and do not add a second word that decides format.

**Simplicity, as a rule for the screen.** One box. Whatever is pasted, the person sees the thing itself, and one line under it: what it is, where it came from, and why Hologram believes it. No viewer menu, no format setting, no "open with". Every complexity in this section is a row in a rule table, not a choice put to the person.

## 6. The unifying idea, argued

### 6.1 The candidates

**A. κ as the one name under every other name.** Necessary, and already half built (4.2). Not sufficient: it says what a thing is and nothing about what it means or what was done with it. It also needs care: section 5.2 shows only three outside identifiers ever carry κ's own bytes, so "resolves to" must always mean a recorded check and never a conversion.

**B. LexLean models as the typed meaning the semantic web wanted.** Right about the gap: proof and trust are exactly the layers that web never got. Wrong if taken as "replace RDF". The open world and a closed model give up different things:
- RDF's open world gives up **refusal**. An unstated fact is unknown, two names may mean one thing, and a broken rule yields a new inference instead of an error. So anyone can add statements about anything, and nothing can be rejected as wrong.
- A closed LexLean model gives up **extension by strangers**. Its fields are fixed and its theorems hold for every value, but a fact it has no field for cannot be said, and LexLean 0.4.3 has no model whose value is a schema (the coordinator's answer; a shape would be a validator function with theorems, split at 12 rules).

The honest bridge has two directions and one rule. Inward: outside data is bytes; a proved parser and validator either accepts it as a value of a model or refuses it by name; nothing is inferred. Outward: Hologram's own values and bindings are printed as JSON-LD with schema.org and PROV terms, with a round-trip theorem for the printer, so the open web can read, link and extend them. The rule: what was proved and what was merely said travel in separate fields, and the outward form always carries the evidence grade.

**C. The internet as the computer.** The right picture, and section 5.7 is its bill of materials. On its own it is a metaphor; the limits in section 3 are where it stops being true. It becomes exact once the parts are named (6.3).

**D. Agents as first-class users.** Already Hologram's direction (`docs/AGENTS-MCP.md`). It needs one addition that no standard has: a content name for the tools themselves.

### 6.2 The favoured idea, and why

**The binding graph** (section 0) is not a fifth candidate. It is the one structure in which A, B, C and D are the same thing seen from four sides:
- A is its **name bindings**.
- B is its **meaning bindings**, and its outward projection.
- C is its **derivation bindings** plus the routes: storage, wire and processor are public infrastructure and the person's devices, and the graph is the memory.
- D is that a person and an agent read and write the **same** graph under the same grants.

The evidence that favours it over picking one candidate:
1. The pieces exist in four repositories under four names (4.2). One record replaces seven private ones (5.9).
2. Nothing outside carries BLAKE3 (5.2), so a mapping layer is unavoidable. A mapping layer that also carries derivations and meaning costs one more field.
3. The semantic web's adopted part is small typed descriptions and provenance (5.4). A binding is that, and prints as that.
4. The three evidence grades (5.5) need a place to be written down. Without one, "attested" silently becomes "proved".
5. Agents need receipts (5.8). A binding is one, in a form (an in-toto statement) the wider world already verifies.

A binding, concretely:

| Field | Content |
|---|---|
| subject | a κ, with its kind (4.1) |
| relation | `named`, `derived` or `conforms`; the word that decided it, by the κ of its kernel |
| object | for `named`: the external name, its kind, and the digest it claimed. For `derived`: the word or program κ, parameters, input κ. For `conforms`: the model's κ |
| evidence | grade (recomputed, proved, attested); what was checked; for attested, the signature |
| when and where | a time for movable names; the routes the bytes were seen on |

Its bytes are canonical JSON as uor-addr's JSON realization defines it (RFC 8785 with Unicode normalisation), labelled on the BLAKE3 axis. So a binding's κ is a uor-addr address in the strict sense, and the binding can be the subject of another binding. It also supplies what uor-addr leaves undefined: the relation between one content's labels on two axes (4.1). Signed, it is an in-toto Statement v1 whose subjects carry `sha256` and `blake3`, in a Sigstore bundle, as Prism's attestations are. Distributed, it is an OCI referrer of its subject, which kappa-registry already serves. Printed for the web, it is JSON-LD in the UOR ontology's terms, with PROV and schema.org beside them.

### 6.3 What "operating system" then means

| An operating system has | In Hologram |
|---|---|
| A memory address | a κ |
| A file | a blob or object named by κ. A path is a movable name bound to it |
| A file system | the store on this device, the person's other devices, registries and mirrors, as routes to the same κ |
| A program | anything admitted: a holo, a package, an image, a component, a model |
| A process | one run of a program under a grant, named by its derivation: program κ, inputs, grant |
| A system call | a request to a word. The kernel is the set of proved words; hosts hold no rules |
| A permission | a grant, checked by `gate` (HK-04); the same for a person and an agent |
| A scheduler | `runner`: which capability of which device runs this work |
| A system library | a face: the store answering in a standard protocol |
| A device driver | the host code that moves bytes and decides nothing |
| The network stack | `peer`, `carry`, `serve`, `flow`, `reach` |
| A package manager | name bindings, with `bind` and `locate` (section 8) |
| A cache | derivation bindings: work done once |
| A user | a Prism ID, of a person or an agent |
| A log | the bindings themselves |

### 6.4 The smallest demonstration, on real infrastructure

**"Open by any name."** One screen, four names for four kinds of thing, each from real public infrastructure, on two devices and with one agent:

1. On device one, a person pastes a package name (`pkg:npm/…@version`). Hologram fetches the tarball from registry.npmjs.org, holds it to the registry's SHA-512, computes κ, writes one binding, and shows: the κ, the name, "checked against the registry's integrity, recomputed here".
2. The same for a model file from Hugging Face (SHA-256), a container image layer from the CI-published mirror (SHA-256, per PR #156), and a file from an IPFS gateway (the CID as a route; the bytes held to a κ that came with the link).
3. On device two, the person pastes the same four names. Nothing is fetched from the four origins: the bindings and the bytes come from device one over the link, or from a kappa-registry. The test blocks the four origins at the network and the screen is the same.
4. An agent, over MCP, asks for the same four names. It receives the same four κ and the same four bindings, and is refused where the person would be.
5. One byte of one tarball is changed on the way. The refusal is by name, nothing is stored, and no binding is written.
6. Each binding is exported: as an in-toto statement that a stock verifier accepts (reading the `sha256` subject), and as JSON-LD that a stock JSON-LD processor expands without error.

It uses npm, Hugging Face, GitHub Pages, an IPFS gateway, a kappa-registry and the person's own two devices. It needs no new infrastructure and no LexLean beyond 0.4.3. Most of step 1 exists in `shell/install.mjs`.

**What must be true of κ for it to hold.** One definition in Hologram (decision D1). A stated kind on every κ, so a blob κ is never compared with an object κ. A SHA-256 beside every κ that leaves. A rule for movable names. A second copy for anything pinned.

**What must be true of LexLean.** That a rule-table word of at most 12 rules over enums builds on 0.4.3 (it does, for other words). That a record with byte fields can be parsed and printed with a round-trip theorem on `rust-std` (not yet tried; Phase 1 tries it and files the first failure). Nothing about hashes, networks or clocks, which LexLean does not have and this design does not ask of it.

### 6.5 Interoperability: the store answers in every protocol

The owner's words: "interoprability and seamless use of existing internet infratsructure is key for Hologram while alsways making the most of user hardware device capabilities".

The binding makes outside names usable by Hologram. Interoperability also has to run the other way: unmodified software inside Hologram speaks the internet's protocols, not Hologram's. `npm` asks an npm registry. `containerd` asks an OCI registry. `apt` and `apk` ask a mirror. `git` asks a Git server. A model runtime asks a hub. None of them knows what a κ is, and most of their servers refuse a page's request (section 3, limit 2).

**The move: a protocol face.** A face is a small, stateless translator in front of the one κ store. It receives a request in a standard protocol from software running inside Hologram, turns the name in it into a κ through a binding, and answers with bytes from the store in that protocol's own format. The request never leaves the device, so cross-origin consent does not arise. If the binding or the bytes are missing, `locate` chooses a route to get them, and the face answers when they arrive or refuses by name.

| Face | Speaks | For | Exists today |
|---|---|---|---|
| npm | registry metadata and tarballs | the in-tab Node | in effect: `shell/install.mjs` fetches and stores by κ. Make it a face over bindings |
| OCI | distribution 1.1 (`/v2/…`) | `containerd` in a guest | PR #156's subject; kappa-registry speaks it server-side |
| Linux packages | an `apt` or `apk` repository | a guest's package manager | a mirror by κ is pinned in `shell/machine/base.json`; no face |
| Git | smart HTTP | `git` in a guest or the IDE | kappa-registry speaks it server-side; nothing in the tab (`VERIFY`) |
| Model hub | file by repository and revision | local inference | piece tables by κ (`shell/agent-pieces.mjs`); no face |
| HTTP by κ | `GET` of a κ, with ranges | anything | the service worker and `shell/kappa-remote.mjs` |

Three properties make this the right lever:
- **It is kappa-registry's own design, moved to the device.** One store, many protocols is already how the registry is built; the tab's store shares its layout. Nothing new is invented, and a face in the tab and the registry's module can be held to the same test vectors.
- **It decides nothing.** A face translates. Whether a name may be bound is `bind`'s; where bytes come from is `locate`'s; whether the guest may ask at all is `egress`'s. So a face is host code that moves bytes, which the architecture allows, and its request parser and response printer are the round-trip proofs LexLean can give.
- **It is where "it just works" is won or lost.** Software that finds its registry answering, at device speed and without a network, has no reason to know it is in a browser.

Limits, stated: a face serves only what has been bound and fetched, so the first use of anything still needs a route that reaches it. A protocol with server-side state or authentication (a private registry, a push) is refused by name in the tab and goes through the app. Each face is real work per protocol; section 9 orders them by what unblocks the most software.

**The device side of the same idea.** A face answers *what* is needed by name. `runner` (section 8) answers *where it runs*: the same work, named the same, on the best capability this device has. Interoperability with the internet and full use of the device are one design seen from outside and from inside: a stable name in the middle, a choice of route on one side and a choice of runner on the other, both made by proved words.

### 6.6 Reuse before build

The owner's words: "i want to avoid rebuilding software and leverage existing internet infra and open source standrads, systems and appications".

This is a rule for the whole plan, and it has a test: **a PR adds a new file only when it states what existing thing was considered and why it could not be used as it is.** Hologram writes two things and nothing else: *words* (the decisions, as models) and *glue* (the few lines that put facts to a word and move bytes between existing parts). Everything else is taken, in this order of preference:

1. a module already in Hologram;
2. a component of the owner's other repositories (kappa-registry, PrismPM, hologram-compute, uor-addr);
3. an open standard's own reference implementation or a widely used open-source component, pinned by κ and by licence;
4. the real application itself, unmodified, run inside Hologram.

| Need | Do not write | Use instead | What Hologram adds |
|---|---|---|---|
| A canonical byte form for a record | a serialiser | uor-addr's JSON realization (RFC 8785); the writer `shell/agent-pieces.mjs` already has, if it conforms | nothing |
| A name for a package | a name syntax | Package URL (`pkg:`) and each ecosystem's own reference | a parser only as far as `bind` needs its kind |
| A signed statement | an attestation format or verifier | in-toto Statement v1 and DSSE, as PrismPM already writes them; `shell/signatures.mjs` and the pinned trust root to verify | the predicate that carries a binding |
| Distribution of blobs and their records | a sync protocol | OCI distribution 1.1 with referrers, as kappa-registry serves it; the link's existing streams between devices | nothing |
| A registry that answers `npm`, `containerd`, `git` | registries in JavaScript | **kappa-registry's own protocol modules**, which already speak OCI, Git, S3 and Nix over a κ store, built for WebAssembly and placed behind the service worker (`VERIFY` that its core builds without its server and database; ask its owners). For npm, what `shell/install.mjs` already does | the adapter from the tab's store to the module, and `locate` |
| A Linux package source | a package manager or index format | the distribution's own repository format and its own tools, run in CI to publish a static mirror by κ; the guest's unmodified `apt` and `apk` | the mirror's binding |
| Package installation, resolution, version order | any of it | `shell/install.mjs` with the `install`, `semver` and `tree` words | a binding per tarball |
| A meeting point for two devices | a relay | existing public relays and an existing open client library for them; the scanned code Hologram already has | the word that chooses, and the measurement |
| A vocabulary for meaning | an ontology | the UOR Foundation's published JSON-LD ontology and uor-addr's IRIs, with schema.org and PROV | a context file for Hologram's few own terms |
| Checking that the outward form is valid | a validator | the standard's own processor, in tests only (a JSON-LD processor, an in-toto verifier), never shipped in the page | nothing |
| A door for agents | a protocol | the Model Context Protocol, as `docs/AGENTS-MCP.md` has it | three tools and the `offer` word |
| Remembering work done | a cache | hologram-compute's `derive_label` and `GraphMemo`; kernel answers already kept by κ | the binding that records it |
| Choosing where work runs | a scheduler | the voice kernel's `place` pattern and `shell/device.mjs`'s facts | the `runner` word |
| Running software | ports or rewrites of it | the software itself: in-tab Node, the Linux machine, WASI components, Electron and Tauri apps, as the other tracks deliver them | admission by word |
| A screen to try it | a new interface | `shell/console.html`'s page and policy, and Hologram's existing design | one page |

Where the preferred component cannot be used (kappa-registry's modules may not build for the tab; a library may be too large for the first-visit budget), the PR says so with the measurement, and only then is the smallest replacement written. The measure of this plan's success is how little new code it needs.

### 6.7 gethologram.ai is the front door

The owner's words: "also use below as acanonical access and user experience point for Hologram gethologram.ai".

So there is one place a person or an agent goes, and everything in this plan is reached from it:

| What | At gethologram.ai | Exists today |
|---|---|---|
| Hologram itself | the site root boots the desktop | yes (`shell/index.html`, `shell/home.mjs`) |
| Opening a thing by name | a link whose part after `#` is the name: a κ today, any external name after Phase 1. The part after `#` is never sent to a server, so what a person opens is not disclosed to the host | `#blake3:<hex>` and `#sha256:<hex>@https://…` already work (`CONSOLE_LINK` in `shell/home.mjs`); Phase 1 widens the same link, and adds no second form |
| The Phase 1 page | `gethologram.ai/names.html`, and from the desktop | new, Phase 1 |
| The door for agents | `gethologram.ai/.well-known/mcp.json` and `llms.txt` describe it; the in-page door is `hologram.mcp()` | yes (`shell/.well-known/mcp.json`, `shell/llms.txt`) |
| A person's identity | the passkey belongs to this domain | yes (Prism ID) |
| Hologram's own outward terms | one JSON-LD context file, named by κ | new, Phase 3 |
| The desktop app | shows the same site, by the same κ | yes (`docs/TAURI-GPUI.md`) |

Three consequences, each stated so it is not found later by surprise:
- **One origin is one store and one passkey.** Everything a person keeps is under this domain in their browser. A copy of the site on another host is a different origin with empty storage and no passkeys. So mirrors (decision D3) are a way to *fetch Hologram's files* by κ, never a second place to *use* Hologram.
- **The domain is the one dependency no design removes.** Whoever controls gethologram.ai and its DNS controls the front door. The protections are what Hologram already has: the service worker keeps the last verified release, every file is held to its κ, and a release is one root label. A visitor who has been once does not need the host again to start.
- **Local testing is the same site.** `names.html` on loopback is the page that ships at gethologram.ai, unchanged; the phase is done only when the same eight steps pass at the public address after the merge.

## 7. Lean, fast and secure, as numbers and tests

The owner's words: "it will be lean, blazing fast and secure", and "seamlessly, quickly and securely". Each is a property with a number and a test. Where another track has set or measured a figure, it is reused and cited; this brief adds only the rows marked *new*. Every figure is filled for a phone and a workstation, in Chromium, Firefox and WebKit, before a phase closes.

### 7.0 Seamless

Seamless means the person never has to know where a thing lives, which protocol fetches it or which part of their device runs it. As tests:

| Property | Test |
|---|---|
| One way in | every kind of name in 5.9 opens from the same box and the same link form at gethologram.ai; no kind has its own screen or setting |
| Nothing to configure | from a first visit to an opened thing: no account beyond the passkey, no token, no registry address, no engine choice asked of the person |
| The same everywhere | the same link gives the same κ in the tab and in the app, on a phone and a workstation; where a device cannot run it, the refusal names what would |
| No dead ends | every refusal is by name and says the next route or the missing grant; none is a blank page or a console error |
| Unmodified software | software inside Hologram is the upstream release, byte for byte, and finds its registries through a face without a setting changed |
| Invisible when it works | a name already bound opens with no network request and no prompt |
| Any media type (*new*) | a page capture, an image, a film, a sound file, a PDF and a data file each open from the same box with no viewer chosen by the person; an unsupported format is refused by name and says what would open it |
| No AI needed (*new*) | each phase's exit test passes with no model in the store, no agent connected and every model host blocked; no kernel word, face or page in this brief calls a model to reach an answer; an agent's suggestion is only ever a request, decided by the same word as a person's |

### 7.1 Lean

| Property | Figure | Kind | Source |
|---|---|---|---|
| Bytes before the first screen, first visit | 26.6 MB measured today; 0.5 MB on return | measured | `docs/OPENING-SEQUENCE.md:35-58` |
| What this work may add to a first visit | 0 bytes in the page; the names kernel is fetched in the background and opened on first use | *new*, budget | as the net kernel did (95 KB compressed, `docs/NET-KERNEL.md`) |
| A binding | at most 1 KiB of canonical JSON | *new*, budget | |
| Tab memory | 1 GB target; Debian peaks measured at 2.3 to 4.7 GB | budget, measured | PR #148, lines 190 and 100 |
| App installer | under 15 MB | budget | `docs/prompts/TAURI-GPUI-PROMPT.md:802` |
| Dependencies | none added without a named reason in the PR; no JSON-LD or RDF library in the page (the printer is a projection) | *new*, rule | R6 |

### 7.2 Fast

| Property | Figure | Kind | Source |
|---|---|---|---|
| Home drawn on a return visit | 2 s | budget | `docs/OPENING-SEQUENCE.md:58` |
| Interactive Linux shell in the tab | 2 s on return, 9 s first visit | budget | PR #148, line 187 |
| An edit reaching the screen | p95 under 50 ms in Chromium, 100 ms in Firefox and WebKit | budget | `docs/prompts/TAURI-GPUI-PROMPT.md:793` |
| A word already answered | under 5 µs; a new answer under 200 µs | budget | same, lines 795-796 |
| A name already bound: paste to open | under 100 ms, with no network request | *new*, budget | |
| A κ lookup against recomputation | lookup at least 100 times faster than the fetch and hash it replaces, measured per kind | *new*, budget | compare README.md:117 (0.12 s against 4.8 s) |
| Hashing | not the limit: 1,381 MB/s in one call | measured | `docs/NET-KERNEL.md` |
| Second device, origins blocked | first byte within 1 s on a local network | *new*, budget | |

### 7.3 Secure

**Boundaries.** The tab is the outer wall. Within it: one holospace cannot read another's state (`isolation`, HK-03); nothing reaches the network without a grant (`gate`, HK-04; guarantee 19); nothing is used until its bytes match its κ (`admission`, HK-02); nothing runs unverified (`verdict`, HK-01). The names kernel adds: no external name is taken on trust.

**Threats, each with its refusal.** Names are proposals; register them through `tools/kernel-words` and check them against the shell's flat word list.

| Threat | Decided by | Refusal |
|---|---|---|
| Bytes altered between the origin and the device | `bind` | `name.mismatch` |
| A name with no digest presented as permanent | `bind` | bound as movable, with a time; never `name.fixed` |
| A CID, or any other hash, offered as if it were a κ | `bind` | `name.kind` |
| A blob κ compared with an object κ | `bind` | `name.kind` |
| A binding signed by a key the person never accepted | `trust` | `name.signer` |
| An attested binding presented as proved | `trust` | `name.grade` |
| A route that returns different bytes for the same κ | `admission` (exists) | `kappa.mismatch` (exists) |
| A tool whose definition changed since it was accepted | `offer` | `agent.tool-changed`: ask again |
| An agent asking for a name outside its delegation | `gate` (exists) | as today |
| Outside data that does not fit its model | `conform` | `name.shape` |
| A list of bindings revealing what a person uses | host rule | bindings are private to the person's devices unless they publish one |
| The only route withdrawn | `locate` | `name.route`, naming the routes tried |

Every row needs a rejecting scenario, a refused vector and a planted defect, as R5 and the gate rule require.

**Conflicts between the tracks' figures**, to settle before any is quoted: native first paint, under 1 s (PR #148, line 186) against under 500 ms (`TAURI-GPUI-PROMPT.md:803`); installer, under 6 MB (PR #148, line 438) against under 15 MB (`TAURI-GPUI-PROMPT.md:802`); tab memory budget, 1 GB against "was 1.5 GB" (PR #148, lines 190 and 100); Debian cold boot in the tab, 39 s (`docs/NATIVE-MACHINE.md:15`) against 9.0 s (PR #148, line 98). This brief sets none of them.

## 8. The words, and the first models

### 8.0 Made with LexLean and the Prism SDK

The owner's words: "make the most of lexlean and prism sdk to deliver this", "npx prism-code@latest init".

This section is binding. It follows `AGENTS.md` (the template contract), `tools/kernel-words/README.md`, and the Compute and Kubernetes brief's sections 6.11 and 6.13, which the executing session reads first. The Prism skill (`prism`) is loaded before any model is written.

- **Every new kernel begins with the one command.** `names/` is created by `npx prism-code@latest init` in an empty folder, which gives the template-contract workspace: `app/src/` for the model, `model/` for IDs, claims and ledger, `features/suites/` for scenarios, `template.lock`. Nothing is copied by hand from another kernel. On 2026-12-07 `prism-code@latest` is 0.11.14, the version `shell/toolchain/listing.json` pins; if the two ever differ, scaffold with `@latest`, build with the pin, and raise the pin only as its own PR.
- **The workflow is the contract's, in its order.** A capability starts as a registered ID and a scenario (R3). The model is written as LexLean definitions and its guarantees as theorems the ID names. A defect is planted and the gate is seen to refuse it. Then `prism-code check`, `prism-code build` (which regenerates `CONFORMANCE.md` and replays every vector) and `prism-code verify`. No reduced path.
- **Reuse Prism's own models before writing one.** PrismPM's standard library already models content identity: `Foundation.Holo.V1.Identity` has `HashAlgorithm` (`Blake3`, `Sha256`), a `Digest` structure (algorithm and bytes) and an `IdentityRole` that already distinguishes content, capability, model, application and archive labels. The binding record is built from those types, not from new ones (`VERIFY` that the standard library is importable from a kernel workspace at the pin; if not, that is the first failing example).
- **The page is a Prism app wherever it can be.** A Prism holo carries a generated View. The result panel of `names.html` (a κ, a name, a grade, a list of bindings) is state and a View, with no rule of its own, so it is modelled and generated; the host fetches and hashes, because a verified guest has no imports. If the generated View cannot yet carry it, the hand-written part is listed in the PR as a gap, with the reason.
- **Signing uses the SDK.** A binding is attested the way a holo is: PrismPM's attestation form (HO-26: a DSSE envelope over an in-toto Statement v1, subjects with `sha256` and `blake3`) and its `prism/proof/v1` predicate family. `VERIFY` which `prism-code` subcommand writes one; do not write a second signer.
- **Publishing uses the registry that exists.** The `names` kernel's holo is pinned by `tools/derive.mjs` like every kernel, and published as kernels are. Anything meant for others (a kernel, later a binding set) goes through prism-registry's existing pipeline, which builds, verifies, replays and mirrors with no server.
- **What LexLean is not asked to do** is unchanged: hash, fetch, keep time, or prove anything about one run's bytes.

**What LexLean gives beyond rule tables, and how this plan uses it** (the LexLean coordinator's answer, 2026-12-07; it vouches that these exist, not for each one's behaviour through prism-code 0.11.14, so try each on the first model before relying on it).

| Capability | State | Use here |
|---|---|---|
| String and Bytes in a model: equal, compare, split, join, slice, UTF-8 decode, canonical decimal parse and format | usable today on rust-std | **the parser and validator for a pasted name is a model, not JavaScript**: Package URL, a URL with a digest, a κ label. Phase 1's `bind` takes the parsed kind from it |
| `Sha256` in the standard library (SPEC.md at v0.4.3) | in LexLean; **refused through prism-code 0.11.14** (not shipped, and it does not build when copied in; PR #167) | none through the pin: every digest is a host test (limit 6). Usable only by a model built with LexLean itself |
| The `cases` proof kind, for Bool, naturals and inductive types | in LexLean; **refused by prism-code 0.11.14's prover** ("the proof kind cases is not covered here yet"; PR #167) | none through the pin: small finite judgements are split and proved by `linear_arithmetic`, as Phase 1 did |
| Lexicon packages (SPEC.md section 13 at v0.4.3) | in the specification | Hologram's few shared terms (binding, relation, evidence grade) as one lexicon the `names` models import, so every word uses the same definitions |
| Text components (tokenizer, context window, text generator as ordinary definitions with generated theorems) | in the specification | none in this plan; noted for the agent track |
| Tool surfaces: check, verify, build, export, format, explain, snapshot, attestation, present, profiles, lexicon read and search, drafts | present in the LexLean tooling | `verify` and `attestation` for every kernel; `explain` text behind each named refusal; `export` and `present` tried for the binding's outward form before any hand-written printer |
| Certified Rust crates for words and a generated Rust binding | in Hologram (PR #133; `tools/projections/bind.mjs`) | the same word runs in the app with no second implementation |
| **Generator**: a model root that takes a seed and returns bytes with a media type (the reference project returns SVG), served as a "generated facet" | LexLean 0.5 line, draft PR 693, last in a stack of open PRs; measured there at about 15 ms per small output in a kept process and 14 s for a first 1 MiB output. **Not known to exist in 0.4.3 or prism-code 0.11.14** | none before it ships. When it does: the result panel, a binding's picture and its JSON-LD become bytes *generated from the model*, each with a κ and looked up thereafter. It runs on the interpreter, so it suits small outputs only. Listed under "what comes after" |

A session also named "Generator" is the LexLean coordinator's own; its work (reusing proof certificates so an unchanged model is not proved again, about 102 s down to about 35 s) is on a local branch awaiting the maintainer and is not something this plan can use.

**The plan waits on nothing from LexLean.** The coordinator's answer to this plan's needs (2026-12-07): it adds no language features, no 0.5 release exists, and this track has no place in the owner's order for LexLean's attention (Kubernetes, then OCI images, then the kernel). So each need is met by writing a model today:

| Need | Phase | State | What the builder does |
|---|---|---|---|
| A name parser as a model | 1 | the primitives are in the language at v0.4.3; untested through prism-code 0.11.14 | try it first; a failure is the first entry in `kernel-lexlean-needs.md`, and the fallback is the smallest JavaScript parser |
| More than 12 rules; `check` agreeing with `verify` | 1 | not planned by anyone (request 1; prism-code issue 85 open) | split the word or use a default rule; always run `verify` |
| One shared definition of binding, relation and evidence across kernels | 2 | lexicon packages are in the specification; whether one is importable across Hologram's kernels is a question of Hologram's pinning and prism-code | settle it with the coordinating session before `locate`; until then each kernel repeats the definition and a test holds them equal |
| A rule for when a model's κ changes | 2 | unknown; κ is the BLAKE3 label of the lowered program | read the specification for it before Phase 2; if it is silent, file a request with two sources expected to share a κ that did not |
| A shape given as data | 3 | not available, not planned | `conform` is one validator function per shape, with theorems |
| A record printed as JSON-LD | 3 | `export` and `present` exist; their output forms are unknown | write the printer as a model function over String with a round-trip theorem; that is model, not hand-written code |
| Generator | after 3 | draft, no version | on no critical path |

### 8.1 The words

The LexLean coordinator's rule binds this section: no capability list. Each need is written first as a small real model on the pinned LexLean 0.4.3, built with the pinned prism-code 0.11.14, and the first failure is recorded with its file, command and output in `kernel-lexlean-needs.md`. Nothing here is agreed by LexLean's maintainer, and nothing here waits on 0.5.

**How the work divides** (from the coordinator's answer of 2026-12-07): on the kernel-word path a word sees fixed-width fields and enums only. So the host parses, fetches and hashes; it puts what it found to the word as facts; the word decides. Text and bytes inside a model need `rust-std`.

Four words live in one new on-demand kernel, `names` (refusals `name.*`), added as `net/` was; `offer` joins the agent kernel and `runner` the work kernel (decisions D8 and D9). None collides with a word in `shell/kernels/kernel.json` at `75463389`; taken names to avoid include `resolve`, `admission`, `install`, `pull`, `profile`, `quota`, `outbound`, `egress`, `place`, `reach`, `source`, `relay`, `tool`. Check again when registering:

| Word | Decides | Facts the host supplies | Answers | Guarantees to prove |
|---|---|---|---|---|
| `bind` | whether an external name may be bound to a κ | name kind; whether the name carries a digest; whether that digest matched; whether κ was computed here; κ kind; grant | fixed, movable, ask, refuse | never bound when the digest differs; never bound without a κ computed here or an accepted signature; a name without a digest is never fixed; kinds never cross |
| `locate` | which route to try next for a κ | which routes are known; which failed; device online; in tab or app; whether the route consents to cross-origin reads | store, peer, registry, mirror, origin, app only, refuse | the store first; never the origin when a nearer route has it; never a route outside the grant; refuse names every route tried |
| `trust` | what grade a binding from elsewhere is given | signature present and valid; signer in the person's accepted set; whether recomputed | recomputed, proved, attested, refuse | never proved on a signature alone; never attested by an unaccepted signer |
| `conform` | whether a parsed record is a value of a model | per model, the validator's result | yes, or the first rule broken | the validator accepts exactly what the model's invariants allow, for the first model |
| `offer` (agent kernel) | whether a tool may be offered or called | the κ of its definition; the κ accepted earlier; grant | offer, ask, refuse | a changed definition is never called without asking |
| `runner` (work kernel) | which capability runs a workload | workload class; cores; isolated; graphics adapter present and passing its test run; in tab or app | graphics, threads, single, native, refuse | never graphics for a single call; never threads when not isolated; a failed test run is never chosen; the voice kernel's `place` (HK-74) gives the same answer on its own requests |

The OCI case sits under `bind` and `locate` (the Kubernetes session has no objection and names no word of its own for the relation; its `pull` keeps deciding an image's route and should ask `locate` rather than repeat it; settle with that session before registering).

**`runner` and `engine` decide different things.** PR #148's `engine` (in `hologram-hv`'s model) decides which machine engine carries a *machine*: the emulator in the tab or hardware virtualisation in the app. `runner` decides which capability of the device carries a *workload that is not a machine*: local inference, hashing, a compiled kernel, a batch computation; its answers are graphics, threads, single thread, or refuse. `runner` never answers for a machine and never chooses between tab and app for one; given a machine it answers `invalid`, and the caller asks `engine`. Its one overlap is the answer "native": for a non-machine workload in the app, `runner` may say the app's native path, and effects there stay certified-only, as the Tauri track has it. The Linux desktop session accepted this split on 2026-12-07, with two conditions: `runner` never starts, wakes or selects a machine; and a "native" answer in the app runs only under the app's one certified grant, never a second permission path. Its planned `session` word chooses nothing about workloads; it only ties one person's machine to one window. Check a new word's name against every kernel before registering it: the guest network word is `outbound` in the shell because the agent kernel already holds `egress`.

**A judge proved with `linear_arithmetic` stops at 12 rules** on LexLean 0.4.3: at 13 the proof fails in Lean while `prism-code check` passes (request 1 in `kernel-lexlean-needs.md`; prism-code issue 85; the LexLean coordinator, 2026-12-07). It is a limit of that proof method, not of tables as such. The two workarounds in use are to split the word, or to give it a default rule that answers the rest (Hologram PR #145). Run `prism-code verify`, not only `check`.

**The first three models**, smallest first:

1. **`bind` as a rule table**, 12 rules or fewer, on the kernel-word path, with `tools/kernel-words` (`kgen.py`, `add_word.py`, `check.py`). This is the same shape as `peer` and `carry`, so it should build. It is the brief's first deliverable because everything else rests on it.
2. **The binding record**, on `rust-std`: a structure with a kind, a 71-byte label, a name as bytes and two optional digests; a printer to canonical JSON and a parser; the theorem that parsing what was printed returns the record. Expected trouble, as the coordinator judged it: equality on records must be written field by field; invariants are theorems about a validator, not part of the type. Record what actually fails.
3. **One schema as a model**: a small subset of schema.org's `SoftwareApplication` (name, version, licence, and the κ) as a structure, a validator and theorems, with a JSON-LD printer. This is the experiment that answers whether "an ontology becomes a model with theorems" is practical on 0.4.3. If it fails, the failing file is the request to LexLean, in the order the owner set (Kubernetes, OCI images, kernel) and after them.

Where a word's request space is finite, hold the host's dispatch equal to the word on every request, as `tools/kernel-words/app_specs.py` does.

## 9. The build plan: three phases

> **Later text exists for the phases.** Phase 1 is built (PR #167). While building it, at the owner's direct request, its session wrote `docs/OBJECT-INTERNET.md` on that PR's branch, which revises this section after four sources the owner added on 2026-12-07 (the W3C Semantic Web, "The Object Internet" deck, Project NANDA, and arXiv 2610.24916) and the owner's direction that schema.org is the schema library. **Where that document and this section differ on the phases, that document is the later text.** Sections 0 to 8 and 10 to 16 of this brief stand. What it adds, in short: a third address beside κ and SHA-256, the *structural address* (the SHA-256 of a record's canonical JSON, so the same data in other bytes has one name), never called a κ; the words `same`, `ready` and `say` in `names/`; "augment the URL, never replace it" as the rule for joining the web; Phase 2 additions (publishing records as static files, NANDA AgentFacts bound like any name, the first `conform` shape against a schema.org type, the JSON reader and writer as a model); Phase 3 additions (derivation bindings, a read-only query over the binding graph on the device, generated outward forms, more formats one at a time). Three things in it are to be reconciled with this brief before Phase 2 starts: its query face against the non-goal in section 2 (no endpoint is run in either text; whether a SPARQL engine ships at all is undecided); whether the NANDA Index counts as existing public infrastructure under the owner's serverless rule, which is the owner's to say; and settlement on a ledger, which involves money and is the owner's. This session has not read the deck, the NANDA material or the paper; it has read only that document's account of them.

The owner's words: "reflect on entire Hologram architectuire to explore the best way to leverage what we already have then create 3 Phase buuild plan to deliver this vision", and then: "making sure that Phase 1 delivers real implemntion that we can test in local browser making the most of existing Hologram tech stack".

Each phase applies one of the architecture's own patterns (section 4.4) everywhere, ends in one exit test, and is useful on its own. None needs LexLean 0.5. Each lands as a short stack of draft PRs, merged only when green.

| Phase | In one line | Pattern it generalises | What a person can do when it is done |
|---|---|---|---|
| 1. Bind | a working page: paste a name, get a κ, a binding and a reason to believe it | name, check, κ, word | open the page on their own computer and try it, online and offline |
| 2. Reach | every κ by two routes, and the store answers in every protocol | one store, many protocols | open the same things on a second device with their origins unreachable; install packages in a guest with no network |
| 3. Run and mean | every device a runner, every agent a user, every fact readable by the web | one face, two engines; resume, never start | see work done on one device looked up on another; let an agent do all of it under the same rules |

### Phase 1: Bind, as a real page in a local browser

**The rule for this phase:** it ships running code, reached from a page, that the owner can try by hand. No document counts as its result. It adds no dependency and no engine: every part below is an existing Hologram piece, used as it is or copied in shape.

**What is built, and what each part is made from**

| New piece | What it is | Made from, already on main |
|---|---|---|
| `shell/test/specs/bind.json` | the `bind` word as a rule table, 12 rules or fewer | the spec format `holospace/kernel-spec/1` of `peer.json`, `carry.json` |
| the name parser, in `names/` | reads a pasted name and gives its kind and parts (Package URL, URL with a digest, bare URL, κ label), with a named refusal for anything else: a model, not JavaScript | LexLean's String and Bytes operations on rust-std (section 8.0); try it first, as the smallest model, and file the first failure |
| `names/` | a new on-demand kernel workspace holding `bind` | created by `npx prism-code@latest init` (section 8.0); `tools/kernel-words/kgen.py` renders the model and proofs; a `names_specs.py` and `names_kernel.py` beside `net_specs.py` and `net_kernel.py`; `prism-code check`, `build`, `verify` at the pin |
| pin in `shell/kernels/kernel.json` | the kernel's holo, by κ | written only by `node tools/derive.mjs` |
| `shell/names-kernel.mjs` | puts facts in the word's order, reads its answer, keeps answers | `shell/net-kernel.mjs`, the same shape (`FIELDS`, `lineOf`, `ask`, `demand`) |
| `shell/names.mjs` | the binding: make, canonical bytes, κ, store, look up, export; its record built from PrismPM's `Foundation.Holo.V1.Identity` types | `shell/store.mjs` (blobs and tags), `shell/hash.mjs` (BLAKE3), `integrityOf` in `shell/install.mjs` (SHA-256, SHA-512), the canonical-JSON writer `shell/agent-pieces.mjs` already uses for piece tables (`VERIFY` it is RFC 8785 with Unicode normalisation; make it so if not) |
| `shell/names.html` | one page: a box to paste a name, and the result; reached at `gethologram.ai/names.html` and by the existing link form `gethologram.ai/#<name>` (section 6.7) | the look and policy of `shell/console.html`; `shell/kernel.mjs` to open kernels; the store's existing backing; the result panel as a generated Prism View where it can be (section 8.0); `home()` in `shell/home.mjs` widened to carry any name |
| a change to `shell/install.mjs` | an npm tarball's tag is written as a binding as well | the tag it writes today; nothing it admits changes |
| `shell/test/names.test.mjs`, `shell/test/names.browser.test.mjs` | the tests | `shell/test/kernels.test.mjs` (word held to its table on every request), `shell/test/devices.browser.test.mjs` (three browsers) |

**The four kinds of name this phase handles**

| Pasted | Example | The check | Bound as |
|---|---|---|---|
| a package and version | `pkg:npm/left-pad@1.3.0` | the registry's SHA-512 integrity, from `registry.npmjs.org` | fixed |
| a URL with a digest | a Hugging Face or CDN file, followed by `#sha256-<hex>` | SHA-256 of the fetched bytes | fixed |
| a bare URL | any URL whose host consents to cross-origin reads | none | movable, with the time |
| a κ | `blake3:<hex>` | the store's own admission | already a κ; shown with its bindings |

A host must be in the page's content-security policy before the page may ask it (`shell/console.html` allows only itself). Phase 1 admits exactly the hosts it tests: `registry.npmjs.org`, one CDN, `huggingface.co`. Anything else is refused `name.host`, by name, until a later phase adds a route.

**Landing order** (the coordinating session's, checked against open PRs on 2026-12-07). Four open PRs change `shell/kernels/kernel.json`, and each one that lands makes the others re-derive: #158 (kernel addresses move to gethologram.ai), #145 (the one grant), #155 (the fleet kernel), #108 (stale). The order, as the coordinating session's map has it on 2026-12-07 (`side-session-noteshologram-coordination.md`, section 5; #158 has merged): #145, then #155, then #166 (the runtime kernel's `format` word), then #160 (`engine`, `visit`), then #167 (the `names/` kernel, Phase 1 as built). Read that map before starting any new piece; it holds who owns which word, file and PR. Phase 1 is developed in parallel and re-derived at the end with `node tools/derive.mjs --base origin/main`; a new on-demand kernel only adds a pin, so its conflict is in derived files alone. No open PR touches `shell/install.mjs`, and nothing else owns `names/`, `shell/names*` or `shell/test/specs/bind.json`. A `format` word is coming to the runtime kernel from another session; it does not collide.

**The front door has one owner per part.** No open PR touches `shell/home.mjs` today. One conflict is coming: the Linux machine track (PR #148 and its build session) plans to change what the home page shows and which machine is the default, in `shell/home.mjs`, `shell/desk.mjs`, `shell/boot.mjs` and `shell/machine-app.mjs`; #143 and #108 already touch `machine-app.mjs`, and #153 touches `shell/index.html`. Phase 1's change to `home()` is therefore the `#<name>` link alone: widening what `CONSOLE_LINK` accepts so a name opens `names.html`. It changes nothing about what the home page shows, the default machine, or any of the other files named here. The Linux desktop session owns those and has been told this.

**What is deliberately not in Phase 1:** signatures from anyone else (`trust`), routes (`locate`), images and IPFS, faces, agents. The exported statement is signed with the person's own Prism ID device key in a DSSE envelope; Sigstore's keyless signing needs a service and belongs to CI-published bindings in Phase 2.

**How the owner tests it, by hand.** The executing session writes the exact commands into the PR; in outline, from `shell/`: `npm run precache`, then serve `shell/` on loopback the way the browser tests do, and open `names.html`.

1. Paste `pkg:npm/left-pad@1.3.0`. *Expect:* its κ, the name, the registry's integrity, the line "recomputed on this device", and a binding with a κ of its own.
2. Reload and paste it again. *Expect:* the same κ at once, and the page's own count of network requests for it: zero.
3. Turn the network off in the browser's tools and paste it again. *Expect:* it still opens.
4. Paste the same package with a wrong digest after it. *Expect:* refused `name.mismatch`; nothing stored; no binding.
5. Paste a bare URL. *Expect:* bound as movable, with the time, and the words "this name can change".
6. Paste a URL to a host not admitted. *Expect:* refused `name.host`.
7. Press Export. *Expect:* a file that standard in-toto tooling reads, with `sha256` and `blake3` subjects.
8. Open a project in Hologram and install a package. Go back to `names.html` and paste that package's name. *Expect:* it is already bound.

**Exit test.** All eight steps pass by hand on the owner's computer in a local Chromium, as an automated test in Chromium, Firefox and WebKit, and again at `https://gethologram.ai/names.html` once merged. `bind` is proved, held to its table on every request, and a planted defect in one rule is refused by `prism-code check` and recorded. `npm test` and `npm run test:browser` are green. The page's first-visit bytes for the rest of Hologram are unchanged. Alongside, and not blocking the page: `docs/KAPPA.md` (decision D1, the kinds of κ, the evidence grades), the cross-origin consent test for every source in 5.7 and 5.9, and the second and third models of section 8 tried on LexLean 0.4.3 with any first failure filed.

### Phase 2: Reach

**Uses what exists:** the link and its words (`serve`, `flow`); `shell/kappa-remote.mjs`; kappa-registry's OCI referrers; prism-registry's pattern of a scheduled action that publishes to mirrors with no server; the service worker; `shell/machine-pieces.mjs`; `shell/signatures.mjs` and the pinned trust root; the desktop app; PR #156's routes for images.

**Build:**
1. `locate` (section 8): the store first, then a device, a registry, a mirror, the origin, the app.
2. Bindings and bytes carried over the link, and to and from a kappa-registry as referrers of their subject.
3. `trust`, and bindings signed in CI as Sigstore bundles, verified in the page offline. Settle first whether the page verifies such bundles today (4.3).
4. Two more kinds of name: an image layer (with and under PR #156) and a file by IPFS route.
5. Protocol faces (section 6.5), in this order: npm (a refactor of what exists); OCI; Linux packages for the pinned Debian and Alpine; then Git and the model hub if time allows. Each face is held to the real client: real `npm`, real `containerd`, real `apt` and `apk`.
6. Hologram itself by two routes: the release as a κ root in a registry and on a second static host.
7. The meeting point: measure pairing over public relays against Hologram's relay, to the bar in decision D2. Measure Iroh's relays as a route for blobs.
8. The app as the route for every origin that refuses a page. **This does not exist yet** (the Tauri session, 2026-12-07): PR #145's one grant decides an app's own requests; the Tauri core has no fetch command and no page can call the core at all. So this step is a new core command, agreed with the Tauri track: callable only from the release's own origin (`hologram://localhost`, PR #162), decided by the same words under Hologram's own window grant, never a second permission path. The app only fetches; the tab still checks the bytes against the name. Until it lands, every exit test that names the app as a route is run with the other routes, and says so.
9. Open by media type (section 5.11): the media type as a field of the binding, decided by the runtime kernel's `format`; the word that picks what shows it; the browser's own elements for pages, images, sound and film from the κ store in a sandboxed frame; pdf.js pinned by κ for PDFs; Webrecorder's replayer for page captures only as open question O5 allows; film and sound from chunks by two paths, Media Source and, on iPhone, ManagedMediaSource. No viewer is written.
10. One test per operator: block npm, GitHub, Hugging Face, Cloudflare and the UOR registry in turn, and show what still opens.

**Images, as agreed with the Kubernetes session (2026-12-07; PR #156 is merged).**
- *One record.* PR #156 calls it a "recorded pair" (the `sha256:` digest and the κ, never equated, both hashed when the bytes are read) and names it the OCI case of this plan's binding. Nothing in code writes it yet, so the binding is that record and no second one is written. A layer also has a third label, the κ of its canonical file tree: that is a second binding with its own relation (layer to tree), not a field of the first.
- *The face is the "mirror" answer.* A node gets its images through the `pull` word (HK-994, fleet kernel, PR #155), which answers mirror, registry, extension or no route. k3s points `containerd` at the face with its own `registries.yaml`, unmodified. Two conditions: `pull` refuses an image asked for by tag alone and `containerd` asks by tag first, so the face answers a tag only from a binding that pins it to a digest, or refuses; and the face is asked by `sha256:` digest, so it resolves through the binding to κ.
- *Routes, in #156's order:* the κ store; the person's other devices; a CI-published mirror on static hosting; the app fetching natively; the person's router extension; a kappa-registry, which is permitted and never required. `locate` uses the same order.
- *Two words must not decide one thing.* `pull` already chooses a route for an image; `locate` chooses a route for any κ. For an image `locate` does not decide again: it asks `pull`, or `pull` becomes its OCI case. Settle which with that session before `locate` is registered. Today `pull` has no answer of its own for a device or a kappa-registry (both would be labelled "mirror"); `locate` is where those answers belong.
- *Names taken:* `pull`, `workload` (HK-995), `share` (HK-996), `profile`, `quota`, `outbound`, `egress`, `engine`, `visit`, `catalogue`, `face`, `forward`, `format`. Use none of them. In particular `face` is the Linux desktop track's word (what a person's screen shows); a "protocol face" in this brief is a description, never a word's name, and no word here is to be called `face`.

**Exit test.** On a second device, `names.html` opens the names of Phase 1 with their origins blocked, once from the first device and once from a registry; and with the registry blocked, from the first device. A binding signed by an unaccepted signer is refused by name. A guest installs a package with its own package manager and the network blocked, served by a face. With each single operator blocked in turn, a returning visitor's Hologram starts and opens something already bound. The pairing measurement is published with its verdict against the bar.

### Phase 3: Run and mean

**Uses what exists:** the voice kernel's `place` and its test-run idea; the facts in `shell/device.mjs`; `derive_label` and `GraphMemo` in hologram-compute; kernel answers kept by κ; `hologram-hv`; `navigator.storage.persist()`; the MCP door and `delegate`; the UOR Foundation's JSON-LD ontology and uor-addr's IRIs.

**Build:**
1. `runner` (section 8) in the work kernel. Thread counts and engine choices leave JavaScript. The voice kernel's `place` is held equal to it on its own request space by a test. Its "native" answer has nothing to run on yet (the Tauri session, 2026-12-07): native work goes only through the app's machine plugin, with refusals named `machine.*`, under Hologram's own window grant, and that waits on the hologram-compute crates reaching crates.io. Until then `runner` never answers "native".
1a. The same word in the tab and the app is not automatic. Each new word needs its own production target in its model and a CI job that holds the committed Rust crate to LexLean's output (as the window-judge job in `projections.yml` does); `tools/projections/bind.mjs` generates a binding for one judge with a single-record input today and must be widened; the app words' crates from PR #133 are proved but not yet linked into the desktop core. Budget that work for `names/` here, with the Tauri track. No second implementation is written.
2. Derivation bindings shared between a person's devices, for workloads a test shows bit-exact; a workload that is not is recorded with its device and never shared.
3. Storage that lasts: persistence asked for and shown; the installed-app path; a second copy of anything pinned.
4. Agents: `offer`, so every tool definition has a κ and a changed one is asked about again; the agent tools `names.bind`, `names.lookup` and `names.export` under the existing delegation; the binding graph offered as the agent's memory.
5. Meaning: `conform` and the first schema model; bindings and app descriptions printed as JSON-LD in the UOR ontology's terms with schema.org and PROV beside them, generated, never hand-written.
6. A request to Prism ID's owners for a per-holospace derived identity (5.10).
7. Every figure in section 7 filled, on a phone and a workstation, in three browsers.
8. Drafts only, for the owner: the text of an IANA registration for BLAKE3 under RFC 6920, and a note on OCI's `blake3` release (decision D7). Nothing is sent.

**Exit test.** An agent over MCP revision 2026-07-28 opens the names of Phase 1 and receives the same κ, the same bindings and the same refusals as the person; a tool whose definition changed is asked about again. A workload run on the workstation is a lookup on the phone, and a floating-point workload is shown not shared. A stock JSON-LD processor expands an exported binding without error. Section 7's tables are complete, and section 13 holds.

### What comes after, and is not in this plan
Sending anything to a standards body. Real-time projection of a changed model into a running tab, and screens and outward forms produced by LexLean's Generator (section 8.0), both of which wait on LexLean 0.5. Credentials, annotation, C2PA and A2A, each marked "later" in the map.

## 10. Dependencies and coordination

- **LexLean.** Pinned at 0.4.3 through prism-code 0.11.14. A 0.5 release does not exist and has no date (issue 695, the maintainer's). Nothing in the three phases needs it. Real-time projection of a changed model into a running tab does, and is out of scope here. Do not promise, on LexLean's behalf: certified TypeScript; proofs about hashes of real data; any network, clock or concurrency effect; anything "agreed with LexLean". Requests go to the coordinator's file with a failing example, after the Kubernetes, OCI and kernel tracks.
- **OCI images** (PR #156, `docs/OCI-IMAGES-AS-MODELS.md`, the Kubernetes session). Owns the image case: the pair of digests, the κ of the file tree, the routes. This brief's `bind` and `locate` are the general form; agree the boundary with `pull` before registering either.
- **Compute and Kubernetes** (PR #150, PR #155), **Linux desktop** (PR #148), **Linux kernel** (PR #149). They own machines, clusters and the kernel. They gain one record for "this name gave this κ" and lose nothing.
- **The desktop app** (`docs/TAURI-GPUI.md`). The app is the route for everything a tab cannot reach. Its commands sit under the one grant (PR #145).
- **kappa-registry.** Lookup across algorithms is not established (PR #156 lists it as open). This brief needs: fetch by `blake3:` label, and referrers. `VERIFY` both against the running registry in Phase 1.
- **prism-registry.** A working example of no-server publication (a scheduled GitHub Action, mirrors on `ghcr.io` and GitHub Pages). Reuse its pattern for the image mirror and for published bindings.
- **Prism ID** (stitch, UORust). The signer of a person's bindings. One request in Phase 3: a per-holospace derived identity (5.10).
- **uor-addr and UOR-Framework.** The definition of κ, the canonical forms and the ontology this brief writes outward in. Reuse their IRIs unchanged. The three disagreements in decision D1 are reports to their owners, on the owner's word (O3).
- **The net kernel's owners.** Bindings travel as objects over the link; ask before adding a stream kind.

## 11. Repository rules (binding)

- Read `AGENTS.md`, `GOVERNANCE.md`, `SECURITY.md` and `ARCHITECTURE_INDEX.md` first. Run the Qortara checks they name before protected work. Do not edit `.qortara/` by hand, and do not claim owner approval. Record any NOT_ESTABLISHED policy as an open owner action and continue only work that does not depend on it.
- R1 to R6 apply in full. The model is the single source. A capability begins as a registered ID and a scenario. Nothing is stubbed or hidden behind a flag. Every refusal is registered with a rejecting scenario and a refused vector. Shipped outputs use only locked production dependencies.
- **Merge only when every check is green.** Re-run a flaky check; never merge past a red one.
- **Derived files only through `node tools/derive.mjs`**: kernel holos, their pins in `shell/kernels/kernel.json`, `CONFORMANCE.md`, `shell/kernel-modules.json`, the committed bundles.
- **Kernel words only through `tools/kernel-words`.** No decision in a JavaScript table.
- **Projections are generated.** The JSON-LD printer, the JSON Schema of a request and any agent card come from a model; none is written by hand.
- **Tests hold behaviour to the real thing.** A test of a standard uses that standard's own verifier or processor. A gate is evidence only after a planted defect shows it can fail.
- **Never enter credentials.** No registry login, token or account, in a page, a guest or a workflow.
- **Reuse before build** (section 6.6). A PR adds a new file only when it states what existing module, component or standard implementation was considered and why it could not be used. Hologram writes words and glue.
- **No Hologram-run service is added.** If a step seems to need one, stop and list it for the owner.
- **Other repositories are requests.** kappa-registry, PrismPM, LexLean and hologram-compute have their own owners. Open an issue or a PR there.
- **CI cost** (`docs/CI.md`): open PRs as drafts, stack on the branch below.
- Branch first; never commit to `main`. End every commit and PR with the attribution lines the session is given.
- Owner decisions are recorded as delegated (section 12) or listed as open; none is assumed.

## 12. Decisions

On 2026-12-07 the owner was given nine questions and answered: "proceed with optimal solution to below", "check against prism and lexlean spec", "also check against uor-addr". The answers below are therefore delegated choices, made by the session that wrote this brief, each checked against PrismPM (`25c5b38f`), LexLean (main `8d3ab0a5`, `release/v0.5` `6816de87`) and uor-addr (`41feae59`), with the reason and what the specifications say. The executing session records them through Qortara's governance actions, quoting those words. This brief is not itself the approval, and the owner may overturn any of them.

| ID | Question | Decided (delegated, 2026-12-07) | What the specifications say |
|---|---|---|---|
| D1 | Is κ in Hologram BLAKE3 only? | **κ is the uor-addr label on a σ-axis (a named hash algorithm). Hologram's identity and store use the BLAKE3 axis only. A SHA-256 label of the same content is that content on the secondary axis: admitted only at a boundary or an import, checked against the bytes, and kept as a field beside the BLAKE3 κ. It is never Hologram's name for the thing.** **Owner decision, 2026-12-07 ("Yes, one κ"), which replaces earlier wording here and in PR #167's documents:** there is one κ with kinds. The BLAKE3 label of raw bytes is the store's κ. The SHA-256 label of a record's canonical JSON (uor-addr's JSON address, earlier called the structural address) is also a κ. Each is shown with its kind named; kinds are never treated as equal; an OCI or npm digest of raw bytes is not a κ. | **Agree.** uor-addr: "blake3 (default)", and BLAKE3 is "the primary `u:digestAlgorithm`" of the UOR ontology, SHA-256 "secondary". PrismPM ADR-018: every address is `blake3:`, "SHA-256 only at the boundary"; ADR-019: "κ is plain BLAKE3". LexLean main, section 21.1: "a UOR κ-label on the BLAKE3 σ-axis … exactly the κ-label `uor-addr` writes"; rule AR-15 refuses SHA-256 anywhere a foreign format does not require it. Hologram HK-02 already re-keys at import. **Disagreements, all outside Hologram:** LexLean `release/v0.5` KA-02 makes its package's label `sha256:` beside the BLAKE3 rule on the same branch; one stale line in uor-addr (`lib.rs:35`) says "sha256 (default)"; kappa-registry defaults blob storage to SHA-256. Report each to its owner |
| D2 | Do the Hologram-run relay and `/mcp` stay? | **The relay stays the default until Phase 2 measures the alternative. The bar: over public relays, two of a person's devices pair within 5 seconds in at least 95 of 100 trials, in three browsers, on two different networks. If met, the default becomes a list of public relays chosen by a word, and Hologram's relay is off unless a person turns it on. If not met, it stays, as an exception the owner has accepted, and the screen says "through Hologram's relay". `gethologram.ai/mcp` is never the only door for an agent and is labelled not serverless; the doors that count are in the page, in the app and over the link.** | **Silent.** No specification requires or forbids a project-run relay. The owner's decision of 2026-12-06 stands ("for now"); its "vendor-free step" moves the relay to Hologram's own host and does not remove it. `shell/relay.mjs` already lets a person name another relay or turn relaying off |
| D3 | Is "no single company's free service may be the only route to anything Hologram needs to start" the rule? | **Yes, as a test: block each operator in turn; a returning visitor's Hologram starts.** One honest exception: a first visit by typing the address depends on DNS and on the host behind the domain. | **Agree** in spirit: PrismPM admits network reads only through one boundary of named static hosts and gateways (its rule DK-45); Hologram's architecture lists what static hosting alone can do |
| D4 | Whose signatures does a new person trust by default? | **None, by signature alone. A new person's Hologram believes what it recomputes, and their own devices through Prism ID's chain. Hologram's own files are held by κ, not by signature. Hologram's CI is listed as one named signer, by its exact certificate identity and issuer, for Hologram's own published bindings only; it is shown and can be removed. Every other signer is added by the person, by name.** | **Agree.** PrismPM: trust "only the signer named"; "without a signer even signed holos are P0"; a policy that lets any signer pass is refused (PP1001); identity and issuer are checked exactly against a pinned root (HO-28). `shell/signatures.mjs`: "no identity is required of anyone: that would be a policy" |
| D5 | Are a person's bindings private unless they publish one? | **Yes. A binding leaves a person's devices only by an explicit act, one binding or one set at a time. Publishing to a registry is public and is said to be.** | **Agree.** "Everything is denied unless granted" (guarantees); `serve` never gives a secret or a local object. Note: Prism identity records are public by protocol, and kappa-registry does not require authentication by default |
| D6 | May a Prism ID be printed as `did:key`, and nothing more? | **Yes, as a projection only: printed on request from the public key, for P-256 and Ed25519 keys, never stored as the identity and never accepted as input. Any other key type is refused by name. A Prism key's identifier stays what the protocol defines.** | **Silent**, with one boundary: PrismPM says its identity component "is not DID, VC, JOSE, COSE", so the printer lives in Hologram's shell, outside that component. `VERIFY` the multicodec codes before building |
| D7 | Is outward standards work authorised? | **No session sends anything. Existing UOR IRIs are reused unchanged and none is minted under `uor.foundation`. Hologram's own terms live in one context file on Hologram's own site, named by κ: a static file, not standards work. Phase 3 writes two drafts for the owner (a BLAKE3 registration under RFC 6920; a note on OCI's `blake3` release). Whether to send them, and in whose name, stays the owner's.** | **Silent on governance.** The UOR Foundation already publishes a JSON-LD ontology and IRIs; its maintainer appointment is recorded as NOT_ESTABLISHED, so who may publish under that namespace is an open owner action |
| D8 | Where does the runner choice live? | **A new word, `runner`, in the work kernel, for workloads that are not machines. The voice kernel's `place` stays as it is and is held equal to `runner` on its own requests by a test. PR #148's `engine` keeps deciding a machine's engine (section 8.1); that session accepted the boundary on 2026-12-07, on the two conditions in section 8.1.** | **Consistent.** `place` (HK-74) takes voice engines (`vad`, `stt`, `tts`, `llm`) and answers `gpu`, `try` or `cpu`; it cannot carry a machine or a model without changing its meaning. The work kernel "decides the work inside a running holospace". The word list is flat, so the name `place` cannot be reused |
| D9 | Are `names` and `name.*` acceptable? | **Yes: kernel `names` in directory `names/`; refusals `name.<reason>`; words `bind`, `locate`, `trust`, `conform`; `offer` in the agent kernel; `runner` in the work kernel.** | **No collision** in `shell/kernels/kernel.json` at `75463389`. Refusals already take the form `<area>.<reason>` (`kappa.axis`, `install.integrity`). The template's only naming rule is that each definition carries its kernel's word as a prefix. Check again when registering |

Still the owner's, and not decided here:

| ID | Question |
|---|---|
| O1 | Sending either draft of D7, and in whose name |
| O2 | The conflicting budgets between tracks (section 7.3) |
| O3 | Whether to raise the three disagreements of D1 with the maintainers of LexLean, uor-addr and kappa-registry, and who does |
| O4 | If D2's bar is not met: accept the relay as a standing exception, or accept slower pairing |
| O5 | Page captures: Webrecorder's replayer is AGPL-3.0 and Hologram is Apache-2.0 or MIT. Use it as a separate work fetched by κ, ask Webrecorder for other terms, or leave page captures out. A legal question; this brief recommends the first and decides nothing |

## 13. Done

The work is done when:
- a person pastes any of the name kinds in section 5.9 and it opens, held to its name, with its κ, its bindings, its grants and its evidence grade on screen;
- the same name opens on their second device with every origin blocked, and with the registry blocked;
- an agent does the same over a standard protocol, under the same grants and the same refusals, and every tool it used has a κ;
- every decision about a name, a route, a signer, a shape, a tool and a runner is a proved word with a named refusal, and none lives in JavaScript;
- every binding exports to an in-toto statement and to JSON-LD that stock outside tools accept;
- a page capture, an image, a film, a document and a data file open from that same box, shown by the browser or an existing viewer, and each wall in limit 9 is met with a named refusal;
- all of the above holds with no model present and no agent connected: AI is a workload and a user of Hologram, never a part it needs to operate;
- no step uses a server the user rents or a service Hologram runs, or the place where it does is listed with the owner's decision;
- every figure in section 7 is filled for a phone and a workstation in three browsers, and every limit in section 3 is marked with what was found.

## 14. Limits and risks, with what would falsify the plan

- **The record does not fit LexLean 0.4.3.** If model 2 of section 8 cannot be built on `rust-std`, the binding's format stays a tested host format, `bind` stays proved, and the failing file goes to LexLean. The plan survives; the claim "the record is a projection" does not, and must not be made.
- **A schema as a model proves impractical.** Then Phase 3's outward JSON-LD is a tested printer over a hand-kept mapping, and candidate B shrinks to "decisions are proved; descriptions are tested". Say so.
- **Too few origins consent.** If Phase 1's test shows fewer origins readable from a tab than assumed, the tab's first route for most names is a mirror or a registry, and the demonstration's step 1 moves to those. The idea is unchanged; the "from wherever it lives" sentence must be narrowed to "from wherever a page may read it, and otherwise through the app".
- **The public meeting point is too unreliable.** Then Hologram's relay remains, and limit 3 of section 3 stands as an owner-accepted exception.
- **Bindings leak.** A registry that serves a person's bindings learns what they use. If private-by-default cannot be held on the link and the registry, published bindings are limited to Hologram's own.
- **A standard moves.** MCP changes twice a year; RDF 1.2, SHACL 1.2 and DID 1.1 are unfinished. Each projection names the revision it targets, and a moved revision is a regenerated projection, not a rewrite.

## 15. Not verified by this brief

- Cross-origin consent of any origin except as PR #156 measured; every `VERIFY` in section 5.
- That Ecma published the Package URL standard as ECMA-427, and its date.
- Safari's support for JS Promise Integration and for WebTransport's certificate-hash option; Firefox's WebGPU on Linux and Android.
- The share of device pairs that need a relay: the figures found are from 2016.
- Whether the page verifies Sigstore bundles today (`shell/signatures.mjs` against `docs/CURSOR-PARITY.md:615`).
- Whether main requires a check: `docs/CI.md:23` says none is required; the Kubernetes brief says `qualification` is.
- That kappa-registry at `registry.uor.foundation` serves `blake3:` lookups and referrers to a page today.
- LexLean's stability rules for a model's κ in 0.4.3 (the coordinator has not verified them), and whether the 12-rule limit is documented upstream (it is in local notes only).
- Internet Computer and BGI Labs beyond what section 5.10 cites: pages were read through a summarising tool; Internet Computer's node, provider and subnet counts conflict between sources; who operates its public gateways was not found; no independent audit of either was found.
- Whether Prism ID already derives a separate identity per app.
- Which protocol faces, if any, already exist in the tab beyond npm; whether kappa-registry's protocol modules can share test vectors with a face in the tab.
- prism-registry's README lines on mirrors, read by one reader and not found by a second.
- The multicodec codes for a `did:key` of a P-256 or Ed25519 key.
- PR #156, PR #148 and PR #150 beyond what their sessions and one reading reported; cite them at their merged text.
- Standards statuses not re-checked on the web today, taken from memory: RFC numbers and dates for URI, HTTP/3, STUN, TURN; W3C dates for RDF 1.1, JSON-LD 1.1, SHACL, PROV, OWL 2, Web Annotation, Verifiable Credentials 2.0; browser quota figures.
- In section 5.11, not fetched: the WHATWG MIME Sniffing standard's status, how many large sites forbid framing, WebP support, range-based seeking, and whether Chrome still loads parts of a page from a Web Bundle. ISO's own page for ISO 28500 refused the reader; its edition rests on search results. Also unknown: what the coming `format` word decides and who owns it.
- Whether LexLean's Generator, lexicon packages or `export` and `present` work through prism-code 0.11.14 (section 8.0): the LexLean coordinator vouches only that they exist.
- The Qortara checks were not run for this document: it was written without a checkout, as instructed.

## 16. Sources

Checked on the web on 2026-12-07 unless section 15 says otherwise.

- Naming: IANA Named Information Hash Algorithm Registry and HTTP Digest hash registry (iana.org); W3C SRI Level 2 (w3.org/TR/sri-2); IPFS Trustless Gateway specification (specs.ipfs.tech); draft-multiformats-multihash (datatracker.ietf.org); OCI image-spec pull request 1240; draft-aumasson-blake3; C2SP BLAKE3; Iroh blobs documentation (docs.iroh.computer); Git `BreakingChanges`; ISO/IEC 18670:2025.
- Identity: WebAuthn Level 3 Recommendation notice (w3.org/news, 2026-08-25); DID 1.1 and DID Resolution (w3.org/TR); draft-ietf-oauth-v2-1; draft-ietf-webbotauth-httpsig-protocol; UCAN specification (github.com/ucan-wg).
- Semantic web: RDF 1.2 Concepts, SPARQL 1.2, SHACL 1.2 Core, Linked Web Storage (w3.org/TR and w3.org/groups/wg/lws); HTTP Archive Web Almanac 2024, structured data; Buil-Aranda and others, "SPARQL Web-Querying Infrastructure: Ready for Action?", ISWC 2013; Berners-Lee, Hendler, Lassila, "The Semantic Web", Scientific American, May 2001; NLWeb announcement (news.microsoft.com).
- Trust: Rekor v2 (blog.sigstore.dev); Sigstore public-good operations (github.com/sigstore/sig-public-good-operations); in-toto attestation `digest_set.md`; SLSA 1.2 (slsa.dev); RFC 9942 and RFC 9943; C2PA 2.3; APNIC on DNSSEC validation (2026-10).
- Browser: WebAssembly 3.0 announcement (webassembly.org); WASI 0.3 (wasi.dev); WebGPU and WebTransport and Service Workers (w3.org/TR); WebNN Candidate Recommendation notice; WebKit storage policy (webkit.org/blog/14403); Isolated Web Apps status (blink-dev); GitHub Pages limits (docs.github.com); Docker Hub policy (docker.com/blog); Hugging Face storage limits; Cloudflare's IPFS gateway notice.
- Agents: MCP specification 2026-07-28 changelog and registry (modelcontextprotocol.io); Agentic AI Foundation announcement (linuxfoundation.org); A2A in AAIF (aaif.io); IETF agentproto and aipref groups; OWASP MCP security cheat sheet; ModelPack (cncf.io); safetensors in the PyTorch Foundation (huggingface.co/blog); Cedar's Lean model (arXiv 2407.01688); WebLLM measurements (arXiv 2412.15803); Ahrefs `llms.txt` study.
- Internet Computer: docs.internetcomputer.org (canisters, resource limits, network overview, HTTP certification and gateways, HTTPS outcalls, Internet Identity specification, cycles costs, governance); forum.dfinity.org on the service worker's deprecation (2023-12-07); its dashboard API; openstatus.dev status history; coingecko.com.
- BGI Labs: bgilabs.ai (home, technology, team, terms); github.com/BGI-Foundry/Omega; three EIN Presswire releases (2026-11-23, 12-01, 12-04); hyperon.dev; superintelligence.io.
- uor-addr: CONFORMANCE.md, STANDARDS.md, `label.rs`, `lib.rs`; UOR-Framework `spec/src/namespaces/u.rs` and `public/uor.foundation.jsonld`.
- Hologram and its siblings: files and lines as cited inline, at the commits in the header.
