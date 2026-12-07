# Prompt: Hologram as an internet operating system: every name on the internet bound to a κ, every meaning a LexLean model, every device a processor

Written 2026-12-07 against `origin/main` at `75463389`. Sibling repositories were read at: kappa-registry `b5e2c1f8`, prism-registry `c5c7930f`, PrismPM `25c5b38f`, LexLean main `8d3ab0a5` and `release/v0.5` `6816de87`, hologram-compute `784404fc`, holo-linux `6a25f224`. Standards were checked on the web the same day; section 15 lists what was not confirmed. This brief is for a later session to execute. It is a map and a plan, not an implementation.

Terms used here:
- **κ**: in Hologram, `blake3:` and 64 lowercase hex digits, the plain BLAKE3 of some exact bytes (`shell/store.mjs:4-5`). Section 4.1 says which bytes, because there are several kinds.
- **External name**: any identifier the rest of the internet uses for a thing: a URL, a SHA-256 digest, an IPFS CID, a package and version, a Git commit, a tag.
- **Binding**: a recorded, checkable statement that relates a κ to something else. This brief's central object (section 0).
- **Word**: one decision of a proved LexLean kernel, pinned by κ in `shell/kernels/kernel.json`.
- **Route**: one place bytes can be fetched from: the local store, one of the person's devices, a registry, a mirror, the origin.
- **Tab**: Hologram in a browser. **App**: Hologram's desktop app (Tauri).
- **Projection**: an output generated from a model, never edited by hand.
- `VERIFY` marks a statement this brief could not check. Check it before relying on it.

## 0. The unifying idea

**One graph of κ. Names come in as bindings, proofs run across it, standards come out as projections.**

Every thing Hologram touches is a κ. Everything Hologram knows about a thing is a binding: a small record of the form *subject κ, relation, object, evidence*, itself named by κ. There are three relations, and they cover the whole request:

1. **Name binding**: "this external name led to these bytes, whose κ is this". It is how a URL, a digest, a CID or a package version enters. The name is a claim; κ is the fact; the binding records which check tied them.
2. **Derivation binding**: "this word, or this deterministic program, on these inputs gave this output". It is how work is done once and looked up after. hologram-compute already names it (`derive_label`).
3. **Meaning binding**: "these bytes are a valid value of this LexLean model". It is how a thing gets a type, and how a description of it can be printed as JSON-LD for the rest of the web.

A binding is the triple the semantic web wanted, with the two layers that web never standardised attached to it: **proof** (the relation is a LexLean word whose guarantees Lean's kernel checked) and **trust** (the evidence says whether this device recomputed it, or who signed it). The person's devices are the processors, public infrastructure is the disk and the wire, κ is the address, and the set of bindings is the memory of everything already fetched, checked and computed.

The rest of this brief is evidence for that idea, its limits, and the order to build it in. Nothing in it needs a server the user rents, and nothing in it needs LexLean 0.5.

## 1. The vision, in the owner's words

"Hologram is self-verifying agentic operating system powered by existing internet infrastructure. Enabling to seamlessly, quickly and securely to run any existing open source software, natively in browser and without a need for a server, cloud or a VPS. It just works!"

"fully compatible with the entire existing Linux, CNCF, Kubernetes and OCI ecosystem... all anchored in k addressing and 100% serverless. delivering: Sovereign Cloud experience for users and agents alike"

This request: "research and map existing open standards and internet infrastructure as well as W3C vision for open semantic web to help me shape and deliver this vision for Hologram. i want to leverage existing internet infrastructure making Hologram a true internet compute and intelligence operating system. explore the most ingenious solution to unify it all together by leveraging k addressing and lexlean"

Added the same day: "hologram will make the most of user local machine capabilities, internet standards and infra and all open source code and applications to deliver this unified vision and experience", and "it will be lean, blazing fast and secure".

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

- A new identifier scheme for the internet. κ stays what it is. Other identifiers are bound to it, never replaced by it and never equated with it.
- A triple store, a reasoner or a SPARQL endpoint in Hologram. Section 5.4 says why.
- A Hologram-run service of any kind: no resolver, no index, no gateway, no proxy for cross-origin reads.
- Re-deciding what another track decides. OCI images are PR #156's, machines are PR #148's, clusters are PR #150's, the desktop app is `docs/TAURI-GPUI.md`'s. This brief gives them one shared record and one shared word for names, and cites them.
- Standards work in public (registrations, drafts, comments to a standards body). Section 12 lists it as the owner's to authorise.
- Any credential entered by a session.

## 3. What cannot hold as stated

Each has its evidence in section 5 and its closest reachable form here.

1. **"Run any existing open source software, natively in browser."** A tab cannot open a raw socket, accept a connection, use hardware virtualisation or run when closed (section 5.6, 5.7). Software that needs those runs in the tab only through the emulated machine, 100 to 500 times slower than hardware (PR #148), or not at all. *Closest form:* any software runs by the same κ in the tab where the tab can carry it, and in the app where it cannot, and the refusal names which.
2. **"Powered by existing internet infrastructure" does not mean a tab can read it.** A page reads another site's bytes only with that site's consent (CORS, cross-origin resource sharing). The Kubernetes session measured that none of Docker Hub, GHCR, Quay, registry.k8s.io, MCR, public ECR or GCR gives it (PR #156). Debian and Alpine mirrors mostly do not (`VERIFY` per mirror). *Closest form:* every name has at least two routes, and the routes a tab can use are the κ store, the person's devices, a kappa-registry, a static mirror published by CI, and those origins that do consent (npm, jsDelivr, unpkg, Hugging Face, raw.githubusercontent.com, PyPI). The app reaches the rest.
3. **"100% serverless" is not true of Hologram today.** `relay.gethologram.ai` (a Cloudflare Worker, the default meeting point since 2026-12-06, `shell/relay.mjs:18`) and `gethologram.ai/mcp` (a headless Chromium container on Cloudflare, `deploy/mcp/Dockerfile`) are services Hologram runs. The owner's own note says "use cloudflare for now only". *Closest form:* section 5.7 gives the route with no Hologram-run part (public relays chosen by a word, or a code shown on one device and read by the other), and section 12 asks the owner whether "for now" has an end.
4. **"Look up forever by κ" holds for bytes, not for names or for availability.** A κ always names the same bytes. A URL, a tag or a package range can point somewhere else tomorrow, so a binding of a movable name carries its time and is never called permanent. And a κ nobody keeps cannot be fetched: content addressing gives integrity, not storage. Browser storage is evictable, and Safari deletes a site's storage after seven days of browser use without a visit (WebKit storage policy; home-screen apps are exempt). *Closest form:* a pinned κ is kept on at least two of: this device (with `navigator.storage.persist()`), another of the person's devices, a registry.
5. **"The same work gives the same κ on a phone and a workstation" holds only for bit-exact work.** The emulated machine is deterministic by construction. Integer and proved words are. Floating-point work on a GPU is not the same bit for bit across devices. *Closest form:* the derivation's own name (word, parameters, input κ) is the same everywhere; the output's κ is shared as a fact only for workloads a test shows bit-exact, and otherwise the binding records which device produced it and is not shared.
6. **A digest equality is never a theorem.** LexLean has no hash primitive, and a proof over real data would not check at size (the LexLean coordinator's answer, 2026-12-07). *Closest form:* the host hashes; the word decides on what the host found; the theorems are about the decision and the record's format; the equality is a test on every read, as guarantee 13 and PR #156 already have it.
7. **κ has almost no standard spelling outside Hologram.** No IANA registry lists BLAKE3 (RFC 6920 names, HTTP digest fields), Subresource Integrity allows SHA-2 only, WebCrypto has no BLAKE3, and BLAKE3 has no RFC (section 5.2). *Closest form:* every κ that leaves Hologram travels with a SHA-256 of the same bytes beside it, as Prism's attestations already do (PrismPM ADR-015).
8. **The semantic web's open world and LexLean's closed models cannot be merged.** Section 5.4 and 6.2 say what each gives up. *Closest form:* Hologram reads the open web's data as untrusted input through a proved parser and validator, and writes its own facts out as standard linked data. It does not reason over other people's graphs.

## 4. What exists today, as read

### 4.1 κ, and the kinds of κ

**In Hologram** κ is unkeyed BLAKE3-256 over raw bytes, written `blake3:<64 hex>`; no other algorithm is accepted (`shell/kappa.mjs:30`, `AXES = ["blake3"]`; any other is refused `kappa.axis`). PrismPM agrees (`docs/adr/018-blake3-content-address.md:17`), and so does LexLean's main specification (SPEC.md section 21.1: "default hash mode, no key, no context").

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

**The owner's repositories do not agree on what κ is.** kappa-registry labels are `<algorithm>:<hex>` over six algorithms with "the default axis for blob storage is SHA-256" (`crates/kappa-core/src/kappa/compute.rs:136-152`). LexLean's `release/v0.5` carries a `kappa/` package whose label is `sha256:` over RFC 8785 canonical JSON (its CONFORMANCE.md, KA-02). hologram-compute calls BLAKE3 one axis of `uor-addr`. This brief takes Hologram's rule (κ is the BLAKE3 label; every other algorithm's label is an external name bound to it) and puts the difference to the owner as question Q1.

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
- **Semantic web.** Nothing. No RDF, JSON-LD, schema.org, SHACL, OWL or PROV anywhere in code or documents.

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

**Which capability runs a piece of work is a word.** `shell/device.mjs` only reports facts (cores, memory, graphics adapter); it chooses nothing. The one proved choice today is the voice kernel's `place` (HK-74): the GPU where it is present and answers a test run, WebAssembly with threads elsewhere (`shell/voice-local.mjs:2-3`). The measured rule so far: a GPU wins for batched or heavy work and loses on single calls, about 3 ms per submit (PR #148, line 364). This brief asks for `place` to be generalised (section 8), with the device's facts as inputs, so that no engine choice lives in JavaScript.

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

**The rule this table gives.** Outside Hologram a κ is always accompanied by the SHA-256 of the same bytes. Inside, any other identifier is an external name, and the only thing that connects it to a κ is a binding that says what was checked.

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
| JSON-LD 1.1 | W3C Recommendation 2020 | RDF as ordinary JSON | nothing | project: the one outward syntax |
| schema.org | steering group of search companies, with a W3C community group | the vocabulary the web actually uses | nothing | project: describe apps, software, datasets and models with its types |
| PROV | W3C Recommendations 2013 | who made what from what | nothing | project: a derivation binding is a PROV activity |
| SHACL | W3C Recommendation 2017 (1.2 a Working Draft) | closed validation of a given graph | nothing | bridge: a LexLean validator can be printed as a shape, and a simple shape read as a validator to prove things about |
| RDF canonicalisation; JSON canonicalisation | RDFC-1.0, W3C Recommendation 2024; RFC 8785 | one byte form for a graph or a JSON value, so it can be hashed | LexLean `release/v0.5` uses RFC 8785 | adopt RFC 8785 for a binding's bytes. Leave RDFC-1.0 (costly cases; SHA-256 inside) |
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
| Iroh | n0, 1.0 | relay-only in a tab; blobs by plain BLAKE3 | hole-punch from a tab | n0's public relays: free, limited, "can change at any time" | nothing | bridge, to measure in Phase 2. Its blob hash is a blob κ |
| libp2p, IPFS in the tab | community | connect out over WebSocket, WebTransport, WebRTC | listen; relays are time- and volume-limited | bootstrap and relay volunteers | IPFS only through a person's own node or gateways | leave in the tab; keep IPFS as a route by gateway |
| BitTorrent, WebTorrent | BEP 3, BEP 52 | talk to other browsers only, through WebSocket trackers | reach ordinary torrent peers | about two live public trackers, one reported unreliable | nothing | leave |
| AT Protocol | an IETF working group since 2026, no RFC | read and write a hosted repository over HTTPS | host one without a server | Bluesky runs the free host, the relay and the directory | kappa-registry module only | leave |
| Matrix | Matrix.org Foundation, v1.19 | talk to a homeserver | exist without a homeserver account | homeserver operators | nothing | leave |
| ActivityPub | W3C Recommendation 2018 | nothing without a server inbox | | instance operators | nothing | leave |

**The meeting point.** Two devices behind home routers cannot find each other without a third party both can reach. Today that is Hologram's own relay. The route that meets the owner's rule is a word that picks from a list of public relays (Nostr is the only open network a tab can use directly, with nothing to register) and falls back to a scanned code. It is slower and less dependable than Hologram's relay, and the brief says so rather than hide it. The owner decides (Q2).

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
| Inference in the tab | wllama, onnxruntime-web, WebLLM, transformers.js | models of roughly 1 to 8 billion parameters; one measurement: 41 tokens a second for an 8-billion model on a high-end laptop (arXiv 2412.15803) | memory; download size | wllama and onnxruntime-web | adopt; the runner is `place`'s choice |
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
| Source repository | URL and commit id | not bound today | nothing | this brief, Phase 1 |

Seven kinds, seven private ways of recording "this name gave this κ". That is the duplication the binding removes.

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

Its bytes are canonical JSON (RFC 8785), so the binding has a κ of its own and can be the subject of another binding. Signed, it is an in-toto Statement v1 whose subjects carry `sha256` and `blake3`, in a Sigstore bundle, as Prism's attestations are. Distributed, it is an OCI referrer of its subject, which kappa-registry already serves. Printed for the web, it is JSON-LD in PROV and schema.org terms.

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
| A scheduler | `place`: which capability of which device runs this work |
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

**What must be true of κ for it to hold.** One definition in Hologram (Q1). A stated kind on every κ, so a blob κ is never compared with an object κ. A SHA-256 beside every κ that leaves. A rule for movable names. A second copy for anything pinned.

**What must be true of LexLean.** That a rule-table word of at most 12 rules over enums builds on 0.4.3 (it does, for other words). That a record with byte fields can be parsed and printed with a round-trip theorem on `rust-std` (not yet tried; Phase 0 tries it and files the first failure). Nothing about hashes, networks or clocks, which LexLean does not have and this design does not ask of it.

## 7. Lean, fast and secure, as numbers and tests

The owner's words: "it will be lean, blazing fast and secure". Each is a property with a number and a test. Where another track has set or measured a figure, it is reused and cited; this brief adds only the rows marked *new*. Every figure is filled for a phone and a workstation, in Chromium, Firefox and WebKit, before a phase closes.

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

The LexLean coordinator's rule binds this section: no capability list. Each need is written first as a small real model on the pinned LexLean 0.4.3, built with the pinned prism-code 0.11.14, and the first failure is recorded with its file, command and output in `kernel-lexlean-needs.md`. Nothing here is agreed by LexLean's maintainer, and nothing here waits on 0.5.

**How the work divides** (from the coordinator's answer of 2026-12-07): on the kernel-word path a word sees fixed-width fields and enums only. So the host parses, fetches and hashes; it puts what it found to the word as facts; the word decides. Text and bytes inside a model need `rust-std`.

The words live in one new on-demand kernel, proposed name `names` (refusals `name.*`), as `net/` was added. Proposed, to be checked against the flat word list (taken names include `resolve`, `admission`, `install`, `pull`, `profile`, `quota`, `outbound`, `egress`, `place`, `reach`):

| Word | Decides | Facts the host supplies | Answers | Guarantees to prove |
|---|---|---|---|---|
| `bind` | whether an external name may be bound to a κ | name kind; whether the name carries a digest; whether that digest matched; whether κ was computed here; κ kind; grant | fixed, movable, ask, refuse | never bound when the digest differs; never bound without a κ computed here or an accepted signature; a name without a digest is never fixed; kinds never cross |
| `locate` | which route to try next for a κ | which routes are known; which failed; device online; in tab or app; whether the route consents to cross-origin reads | store, peer, registry, mirror, origin, app only, refuse | the store first; never the origin when a nearer route has it; never a route outside the grant; refuse names every route tried |
| `trust` | what grade a binding from elsewhere is given | signature present and valid; signer in the person's accepted set; whether recomputed | recomputed, proved, attested, refuse | never proved on a signature alone; never attested by an unaccepted signer |
| `conform` | whether a parsed record is a value of a model | per model, the validator's result | yes, or the first rule broken | the validator accepts exactly what the model's invariants allow, for the first model |
| `offer` (agent kernel) | whether a tool may be offered or called | the κ of its definition; the κ accepted earlier; grant | offer, ask, refuse | a changed definition is never called without asking |
| `place` (generalised from HK-74) | which capability runs a workload | workload class; cores; isolated; graphics adapter present and passing its test run; in tab or app | graphics, threads, single, native, refuse | never graphics for a single call; never threads when not isolated; a failed test run is never chosen |

The OCI case sits under `bind` and `locate` (the Kubernetes session has no objection and names no word of its own for the relation; its `pull` keeps deciding an image's route and should ask `locate` rather than repeat it; settle with that session before registering).

**The first three models**, smallest first:

1. **`bind` as a rule table**, 12 rules or fewer, on the kernel-word path, with `tools/kernel-words` (`kgen.py`, `add_word.py`, `check.py`). This is the same shape as `peer` and `carry`, so it should build. It is the brief's first deliverable because everything else rests on it.
2. **The binding record**, on `rust-std`: a structure with a kind, a 71-byte label, a name as bytes and two optional digests; a printer to canonical JSON and a parser; the theorem that parsing what was printed returns the record. Expected trouble, as the coordinator judged it: equality on records must be written field by field; invariants are theorems about a validator, not part of the type. Record what actually fails.
3. **One schema as a model**: a small subset of schema.org's `SoftwareApplication` (name, version, licence, and the κ) as a structure, a validator and theorems, with a JSON-LD printer. This is the experiment that answers whether "an ontology becomes a model with theorems" is practical on 0.4.3. If it fails, the failing file is the request to LexLean, in the order the owner set (Kubernetes, OCI images, kernel) and after them.

Where a word's request space is finite, hold the host's dispatch equal to the word on every request, as `tools/kernel-words/app_specs.py` does.

## 9. Phases

Smallest useful first. Each phase has one exit test and ends in its own PR. Phases 0 to 4 need nothing from LexLean 0.5.

### Phase 0: measure, write κ down, try the models
- One test that asks every source in 5.7 and 5.9 from a page and records whether it consents to cross-origin reads, with the date. This replaces every `VERIFY` on consent.
- One page, `docs/KAPPA.md`: the kinds of κ (4.1), the rule for outside identifiers (5.2), and the three evidence grades. It cites PR #156 for images.
- Settle whether the page checks Sigstore bundles today (4.3).
- Build the three models of section 8 on 0.4.3 and record each first failure.
- **Exit:** the consent table is committed with its test; `docs/KAPPA.md` is merged; each model either builds or has a failing example filed in `kernel-lexlean-needs.md`.

### Phase 1: one binding, four names
- The `names` kernel with `bind`. The binding record. `shell/install.mjs`'s tag becomes a binding without changing what it admits.
- Four name kinds: an npm package, a Hugging Face file, an image layer from the mirror (under PR #156's rules), a file by IPFS route.
- **Exit:** steps 1, 2 and 5 of the demonstration (6.4) pass in three browsers, with the planted defect recorded.

### Phase 2: two routes for every name
- `locate`. Bindings and bytes carried over the link (`serve` decides, as today) and to and from a kappa-registry as OCI referrers.
- Measure a public-relay meeting point and Iroh as routes, against the relay Hologram runs; report, do not switch.
- **Exit:** step 3 of the demonstration: with the four origins blocked, device two opens all four from device one, and separately from a registry; with the registry blocked, from device one.

### Phase 3: evidence that travels
- `trust`. A binding signed as an in-toto statement with both digests; verified in the page offline against the pinned trust root.
- **Exit:** a stock in-toto or Sigstore verifier outside Hologram accepts an exported binding; a binding with an unaccepted signer is refused by name; an attested binding is never shown as proved (a test reads the screen).

### Phase 4: meaning out, and agents in
- `conform` and the first schema model. Bindings and app descriptions printed as JSON-LD (schema.org, PROV), generated, never hand-written.
- `offer`: every MCP tool definition named by κ; the agent tools `names.bind`, `names.lookup`, `names.export` under the existing delegation.
- **Exit:** steps 4 and 6 of the demonstration: an agent over MCP revision 2026-07-28 gets the same κ and the same refusals as the person; a stock JSON-LD processor expands the export; a tool whose definition changes is asked about again.

### Phase 5: the device as processor
- `place` generalised; thread and engine choices removed from JavaScript.
- Derivation bindings shared between the person's devices for workloads a test shows bit-exact.
- Installed-app path for storage that survives eviction.
- **Exit:** the tables of section 7 filled for a phone and a workstation in three browsers; one workload computed on the workstation and looked up, not recomputed, on the phone; one floating-point workload shown *not* shared, by test.

### Phase 6: outward, only as the owner authorises
- Candidates: ask IANA to register BLAKE3 for RFC 6920 names; support the OCI release that carries `blake3`; publish the binding's JSON-LD context at a stable address.
- **Exit:** whatever the owner authorises is done and recorded; nothing is sent to any standards body without it.

## 10. Dependencies and coordination

- **LexLean.** Pinned at 0.4.3 through prism-code 0.11.14. A 0.5 release does not exist and has no date (issue 695, the maintainer's). Nothing in Phases 0 to 4 needs it. Real-time projection of a changed model into a running tab does, and is out of scope here. Do not promise, on LexLean's behalf: certified TypeScript; proofs about hashes of real data; any network, clock or concurrency effect; anything "agreed with LexLean". Requests go to the coordinator's file with a failing example, after the Kubernetes, OCI and kernel tracks.
- **OCI images** (PR #156, `docs/OCI-IMAGES-AS-MODELS.md`, the Kubernetes session). Owns the image case: the pair of digests, the κ of the file tree, the routes. This brief's `bind` and `locate` are the general form; agree the boundary with `pull` before registering either.
- **Compute and Kubernetes** (PR #150, PR #155), **Linux desktop** (PR #148), **Linux kernel** (PR #149). They own machines, clusters and the kernel. They gain one record for "this name gave this κ" and lose nothing.
- **The desktop app** (`docs/TAURI-GPUI.md`). The app is the route for everything a tab cannot reach. Its commands sit under the one grant (PR #145).
- **kappa-registry.** Lookup across algorithms is not established (PR #156 lists it as open). This brief needs: fetch by `blake3:` label, and referrers. `VERIFY` both against the running registry in Phase 0.
- **prism-registry.** A working example of no-server publication (a scheduled GitHub Action, mirrors on `ghcr.io` and GitHub Pages). Reuse its pattern for the image mirror and for published bindings.
- **Prism ID** (stitch, UORust). The signer of a person's bindings. No change asked.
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
- **No Hologram-run service is added.** If a step seems to need one, stop and list it for the owner.
- **Other repositories are requests.** kappa-registry, PrismPM, LexLean and hologram-compute have their own owners. Open an issue or a PR there.
- **CI cost** (`docs/CI.md`): open PRs as drafts, stack on the branch below.
- Branch first; never commit to `main`. End every commit and PR with the attribution lines the session is given.
- Owner decisions are listed as questions (section 12), never assumed.

## 12. Questions only the owner can answer

| ID | Question | This brief assumes, until answered |
|---|---|---|
| Q1 | Is κ in Hologram the BLAKE3 label only, with SHA-256 and every other algorithm an external name bound to it? kappa-registry and LexLean's 0.5 `kappa` package make SHA-256 the default label | Yes: BLAKE3 only, as Hologram, PrismPM ADR-018 and LexLean's main specification say |
| Q2 | `relay.gethologram.ai` and `gethologram.ai/mcp` are services Hologram runs. Does "for now" end, and at which phase? Is a slower meeting point over public relays acceptable as the default, or only as the fallback? | They stay as they are; Phase 2 measures the alternative and changes no default |
| Q3 | Free public services run by one company (npm, GitHub Pages, Hugging Face, Cloudflare's STUN) carry no promise. Is the rule "none may be the only route to anything Hologram needs to start" the right one? | Yes |
| Q4 | Whose signatures does a new person trust by default? | Their own devices, and Hologram's CI for Hologram's own files; nobody else until they accept a signer |
| Q5 | Are a person's bindings private by default, published only one at a time by their choice? | Yes |
| Q6 | May Hologram print a Prism ID as `did:key` for systems that ask for a DID, and nothing more? | Yes, as a projection |
| Q7 | Outward standards work (an IANA registration for BLAKE3 in RFC 6920's registry, a published JSON-LD context at gethologram.ai, comments on OCI's `blake3` release): authorised, and in whose name? | Not authorised; Phase 6 waits |
| Q8 | Does `place` stay in the voice kernel and grow, or move to a kernel of its own? | Grow where it is, if its owners agree |
| Q9 | The name of the kernel and its refusals | `names`, `name.*` |

## 13. Done

The work is done when:
- a person pastes any of the name kinds in section 5.9 and it opens, held to its name, with its κ, its bindings, its grants and its evidence grade on screen;
- the same name opens on their second device with every origin blocked, and with the registry blocked;
- an agent does the same over a standard protocol, under the same grants and the same refusals, and every tool it used has a κ;
- every decision about a name, a route, a signer, a shape, a tool and a runner is a proved word with a named refusal, and none lives in JavaScript;
- every binding exports to an in-toto statement and to JSON-LD that stock outside tools accept;
- no step uses a server the user rents or a service Hologram runs, or the place where it does is listed with the owner's decision;
- every figure in section 7 is filled for a phone and a workstation in three browsers, and every limit in section 3 is marked with what was found.

## 14. Limits and risks, with what would falsify the plan

- **The record does not fit LexLean 0.4.3.** If model 2 of section 8 cannot be built on `rust-std`, the binding's format stays a tested host format, `bind` stays proved, and the failing file goes to LexLean. The plan survives; the claim "the record is a projection" does not, and must not be made.
- **A schema as a model proves impractical.** Then Phase 4's outward JSON-LD is a tested printer over a hand-kept mapping, and candidate B shrinks to "decisions are proved; descriptions are tested". Say so.
- **Too few origins consent.** If Phase 0 shows fewer origins readable from a tab than assumed, the tab's first route for most names is a mirror or a registry, and the demonstration's step 1 moves to those. The idea is unchanged; the "from wherever it lives" sentence must be narrowed to "from wherever a page may read it, and otherwise through the app".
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
- The agent kernel's 36 word names, so `offer` may be taken.
- PR #156, PR #148 and PR #150 beyond what their sessions and one reading reported; cite them at their merged text.
- Standards statuses not re-checked on the web today, taken from memory: RFC numbers and dates for URI, HTTP/3, STUN, TURN; W3C dates for RDF 1.1, JSON-LD 1.1, SHACL, PROV, OWL 2, Web Annotation, Verifiable Credentials 2.0; browser quota figures.
- The Qortara checks were not run for this document: it was written without a checkout, as instructed.

## 16. Sources

Checked on the web on 2026-12-07 unless section 15 says otherwise.

- Naming: IANA Named Information Hash Algorithm Registry and HTTP Digest hash registry (iana.org); W3C SRI Level 2 (w3.org/TR/sri-2); IPFS Trustless Gateway specification (specs.ipfs.tech); draft-multiformats-multihash (datatracker.ietf.org); OCI image-spec pull request 1240; draft-aumasson-blake3; C2SP BLAKE3; Iroh blobs documentation (docs.iroh.computer); Git `BreakingChanges`; ISO/IEC 18670:2025.
- Identity: WebAuthn Level 3 Recommendation notice (w3.org/news, 2026-08-25); DID 1.1 and DID Resolution (w3.org/TR); draft-ietf-oauth-v2-1; draft-ietf-webbotauth-httpsig-protocol; UCAN specification (github.com/ucan-wg).
- Semantic web: RDF 1.2 Concepts, SPARQL 1.2, SHACL 1.2 Core, Linked Web Storage (w3.org/TR and w3.org/groups/wg/lws); HTTP Archive Web Almanac 2024, structured data; Buil-Aranda and others, "SPARQL Web-Querying Infrastructure: Ready for Action?", ISWC 2013; Berners-Lee, Hendler, Lassila, "The Semantic Web", Scientific American, May 2001; NLWeb announcement (news.microsoft.com).
- Trust: Rekor v2 (blog.sigstore.dev); Sigstore public-good operations (github.com/sigstore/sig-public-good-operations); in-toto attestation `digest_set.md`; SLSA 1.2 (slsa.dev); RFC 9942 and RFC 9943; C2PA 2.3; APNIC on DNSSEC validation (2026-10).
- Browser: WebAssembly 3.0 announcement (webassembly.org); WASI 0.3 (wasi.dev); WebGPU and WebTransport and Service Workers (w3.org/TR); WebNN Candidate Recommendation notice; WebKit storage policy (webkit.org/blog/14403); Isolated Web Apps status (blink-dev); GitHub Pages limits (docs.github.com); Docker Hub policy (docker.com/blog); Hugging Face storage limits; Cloudflare's IPFS gateway notice.
- Agents: MCP specification 2026-07-28 changelog and registry (modelcontextprotocol.io); Agentic AI Foundation announcement (linuxfoundation.org); A2A in AAIF (aaif.io); IETF agentproto and aipref groups; OWASP MCP security cheat sheet; ModelPack (cncf.io); safetensors in the PyTorch Foundation (huggingface.co/blog); Cedar's Lean model (arXiv 2407.01688); WebLLM measurements (arXiv 2412.15803); Ahrefs `llms.txt` study.
- Hologram and its siblings: files and lines as cited inline, at the commits in the header.
