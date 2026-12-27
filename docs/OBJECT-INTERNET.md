# The object internet, on the internet that exists

The goal this serves is the owner's, kept with the other tracks' in the coordinating session's map (a notes file
outside the repository). His words to this session are quoted where they decide something.

This revises section 9 (the three phases) of the Internet OS brief, `docs/prompts/INTERNET-OS-PROMPT.md` (PR #159),
after the owner added four sources on 2026-12-07: the W3C Semantic Web, "The Object Internet" (NANDA and UOR),
Project NANDA, and arXiv 2610.24916, "Same Data, Different Bytes". Where this and the brief differ on the phases, this
is the later text. The brief's sections 0 to 8 stand.

Each claim below is marked: **built** (in this branch, tested), **proved** (a theorem Lean's kernel proved),
**planned** (a later phase), or **owner** (a decision that is the owner's).

## 0. The vision, in five sentences

1. Everything on the internet is an object named by what it is: κ for its bytes, a structural address for its data.
2. Everything known about an object is a binding: a statement with evidence, checked on the device, itself an object.
3. Every decision about a binding is a LexLean model proved by Lean's kernel; JavaScript only moves bytes.
4. Every outward form (JSON, JSON-LD in schema.org's terms, in-toto, and in time any format) is a translation of the
   same object, anchored to the same κ, and is called lossless only when a round trip shows it.
5. Nothing is replaced: a URL stays a URL with a digest after it, existing hosts serve the bytes, existing
   vocabularies carry the meaning, and no server of Hologram's or the person's is needed.

The owner's vision for Hologram, his words, 2026-12-07 (relayed by the coordinating session): "Hologram is
self-verifying agentic operating system powered by existing internet infrastructure. Enabling to seamlessly, quickly
and securely to run any existing open source software, natively in browser and without a need for a server, cloud or
a VPS. It just works!" and "all anchored in k addressing and 100% serverless". This document is the naming and
meaning part of that: how anything on the existing internet becomes a κ-addressed, self-verifying object.

The owner's test for all of it, 2026-12-07: "we aim to abstract complexity and deliver simplicity. it just works."
So the person sees one box, one name and one line that says whether it can be used. The addresses, the evidence and
the linked data are there for whoever opens them, and are never needed to get the answer.

### Where Hologram is going: live screens

The aim, added 2026-12-27, is that Hologram shows every app and every screen as a live picture of its model. The next
table says what exists today.

1. **Everything is an object.** An app, a screen, a saved moment: each is named by its own contents, so any device can
   check that it has the right one.
2. **Change the model and the screen follows.** By voice, by touch, or by asking Q. A change that does not hold is put
   back, and the person is told.
3. **Pick up anywhere.** The same workspace opens on any of the person's devices. They can step back through what
   happened, moment by moment.
4. **Hand it over.** Stuck on a game level or a coding task? Pass that moment to a person or an agent. They finish it
   and send it back. The person chooses who, what they may do, and until when.
5. **Yours stays yours.** Public things share one name everywhere. Personal things get a private name, and nothing goes
   to another person unless the person they belong to says yes.

The person sees four actions: step back, continue, share, hand over. Names, proofs and checks stay out of the way until
someone opens them.

**Where each part stands, 2026-12-27**

| Part | Today |
|---|---|
| Some screens stated in the model and drawn from it | On main: AI settings and the agents' panels |
| AI settings redraws when a change to its model is kept | On main. A version that lacks a needed part is put back, and the person is told |
| What a screen part may hold, carry and look like, as rules in the model | On main (pull request #678). Lean proves the rules and their lists of answers. The page's lists are compared byte for byte with the model's by a test, not by the hosts gate. How the page reads them is tested, not proved |
| The Session tab follows its model too | Planned. A draft outside this repository passes its test in Chromium, Firefox and WebKit |
| App screens and the Linux screen through one checked path | Planned |
| Step back, continue, hand over | Planned. On main, the game player already records each play's inputs; nothing plays them back yet |
| Editing by voice | Planned, not designed |

**Order of work**

| Step | What the person gets | It is done when | Waits for |
|---|---|---|---|
| The signed app | Saving, Hologram's own start, the checked screen | The app's release is signed and its written tests pass | Its own work |
| Rules for screens | Nothing visible: one source for what a screen may be | Lean proves the rules in CI, and the hand-written count falls | Done with pull request #678 |
| The Session tab follows its model | Change that tab and see it at once | The test passes in three browsers | The rules for screens, and the owner's decision on its small hand-written part, which rule G1 does not allow |
| One path to the screen | App and Linux screens look and check alike | Nothing unchecked is drawn, within one screen refresh | The checked Linux screen |
| Moments and passes | Step back, continue elsewhere, hand over | The old separate formats are gone, and no one can open more than before. Handing over is always the person's yes, each time | One path to the screen, the signed app, and a proved rule for who may open a moment |
| Editing by voice | Say a change and see it | To be set | The Session tab |

## 1. The idea

One record ties everything together, and it is the record Phase 1 already made: the **binding**.

> A binding says: *this object* (named by what it is) *stands in this relation* to *that name* (as the internet
> knows it), *and here is the evidence, checked on this device.* The binding is itself an object, so it has an
> address too.

Read four ways, that one record is each thing the sources ask for.

| Source | What it asks for | What a binding already is |
|---|---|---|
| W3C Semantic Web | statements with a subject, a predicate and an object, named by URIs, with provenance | an RDF statement (subject, relation, object) with PROV evidence; under one JSON-LD context it is RDF with no blank node (**built**) |
| The Object Internet | content addresses that verify themselves; DataFacts that are current, authentic and authorized | an object named by its address, with the check recorded, and a word that judges the three (**built**, **proved**) |
| arXiv 2610.24916 | one identifier for the same data in other bytes, published beside the checksum, with a profile | the subject's second address, kept beside κ and SHA-256, naming its profile (**built**) |
| Project NANDA | an index of agents and their facts, bridged to HTTPS, MCP and A2A, with attestation | AgentFacts are JSON: they get a structural address, a binding and the same judgement (**planned**, Phase 2) |

LexLean is what makes the judgements trustworthy rather than asserted. Every decision in the table is a word in the
names kernel (made with `npx prism-code@latest init`), written as a model and proved by Lean's kernel. JavaScript
fetches, hashes and compares; it decides nothing.

## 2. Three addresses, never confused

An object has up to three addresses. They answer different questions, and the design keeps them apart.

| Address | Names | Changes when | Form | Role |
|---|---|---|---|---|
| κ | these exact bytes | one byte changes | `blake3:<64 hex>` | Hologram's own: the store, deduplication, the kernels |
| SHA-256 | the same exact bytes | one byte changes | 64 hex; `ni:///sha-256;…` (RFC 6920); `#sha256-…` after a URL | the open web's: SRI, in-toto, OCI, npm, Git, HTTP digests |
| structural address | the data, whatever bytes it was written in | the data changes | `sha256:` of the canonical text, with its profile | the semantic web's and the object internet's: "is this the same record?" |

A κ is never called a SHA-256 and a structural address is never called a κ. All three are fields of one subject.

The structural address is the paper's method, unchanged: read the JSON exactly, put every string and member name in
Unicode NFC, write it as RFC 8785 (JCS), take the SHA-256. Member order, spacing, number spelling (`1`, `1.0`, `1e0`)
and Unicode form stop mattering; array order and types still matter. JSON that cannot be written back as the same
data (a number a double does not hold exactly, a member written twice) gets no address rather than a wrong one.

## 3. The smallest change to the web

The owner's question: can κ replace or augment the URI? **Augment. Never replace.** Replacing needs every client,
registry and browser to change; augmenting needs none.

1. **A name stays a URL.** `https://host/path#sha256-<hex>` is an ordinary URL that every client fetches as it always
   did. The fragment is never sent to the server. A client that understands it holds the bytes to it. (**built**,
   Phase 1: the `name` and `bind` words.)
2. **An address is a registered URI.** In linked data a subject is `ni:///sha-256;<base64url>` (RFC 6920, a registered
   scheme). `blake3:` is not a registered scheme and is not passed off as one: the κ rides beside as a property.
   (**built**.)
3. **Meaning is laid over, not written in.** A binding is plain canonical JSON. One JSON-LD context reads it as RDF.
   The record, its bytes and its κ do not change. (**built**.)
4. **Evidence travels in the formats that exist.** in-toto Statement v1 in a DSSE envelope. (**built**, unsigned.)
5. **Publishing needs no server.** A binding is a small JSON file; any static host serves it. (**planned**, Phase 2.)

So a site joins the object internet by adding a digest to links it already publishes. Nothing it runs changes.

## 4. What is decided by a proved word

| Word | ID | Decides | Answers | State |
|---|---|---|---|---|
| `name` | HK-1008 | what kind of name a pasted text is, read from its bytes | label, package, pinned, url, form | **proved** (judgement), tested (byte scan) |
| `kind` | HK-1007 | the kind, from the facts read off the name | the same | **proved** |
| `bind` | HK-1001 | whether a name is bound to a κ, and how | fixed, movable, ask, and five named refusals | **proved** |
| `same` | HK-1010 | whether bytes are the data a published address names | match, mismatch, invalid, unsupported, unverifiable | **proved** (new) |
| `ready` | HK-1021 | whether a binding may be used now | ready, stale, unauthentic, unauthorized | **proved** (new) |
| `say` | HK-1022 | nothing: it gives the line the page shows for a key | the line, or invalid | **proved** that each line is text; key to line tested (new) |

`same` is the paper's Algorithm 1 as a rule table. Its sharpest rule is the paper's own warning: an address that
arrived with a copy shows only that the copy is itself, so it answers `unverifiable`, never `match`. Only the owner's
reference settles it.

`ready` is the Object Internet's DataFacts triad as a rule table. Authentic: the bytes were hashed again here and are
what the binding names. Current: the name carries a digest, or was fetched within a day. Authorized: the person
granted it and has not revoked it. Any one failing refuses, in that order.

What is **not** proved, and why: that a hash was computed correctly, and that bytes were read into facts correctly.
prism-code 0.11.14 cannot put byte equality or the library's SHA-256 to Lean's kernel (recorded in
`kernel-lexlean-needs.md` and on PR #167). So each word proves "refused unless told it matched". The reading and
hashing are tested against outside references instead.

## 5. Phase 1: Bind (built in PR #167)

What a person can do at `names.html`, on real hosts, with no account and no server.

1. Paste a package, a URL, a URL with a digest, or a label. See its κ, its SHA-256, the evidence, and a binding with
   a κ of its own. Reload: answered from the device with no request. Offline: still opens.
2. A wrong digest, a host not admitted, or a text that is no name is refused by name. Nothing is kept.
3. **New.** A name that leads to JSON also shows its structural address. Bind the same record from a second host in
   other bytes: two κ, one structural address, and each is shown the other under "The same data, in other bytes".
4. **New.** Every result shows the `ready` word's answer with its three facts.
5. **New.** Every binding opens "As linked data": JSON-LD that a stock processor reads as RDF with no blank node.
6. Export gives an in-toto statement in a DSSE envelope.

Exit test: the nine steps in Chromium, Firefox and WebKit (`hosts/web/test/names.browser.test.mjs`); every word held to
its table on every request, with a planted defect in each rule caught; the structural address held to the paper's
cases, the deck's V1 to V4 and uor-addr's published SHA-256 address.

Learned while building, and now part of the plan:

- **schema.org is the schema library.** The linked form uses its types and properties wherever it has them
  (`MediaObject` with `sha256` and `contentSize`, `SoftwareApplication`, `CreativeWork`), and coins a term only where
  it has none. Every later phase describes objects in schema.org's types first.
- **Any device.** The binding logic and all five words run headless in Node, so the same code runs on a cloud or
  edge host. The page works at a phone's width in emulation; it is not yet tried on a real phone.
- **The surface as a model: the panel's lines are now the model's.** Every line the result panel shows for an
  outcome is the `say` word's (HK-1022): the page asks for a key and places the text, and holds none of it. Each
  line has its own theorem (it is text, never empty). A first attempt with one theorem over all lines found no
  proof; one theorem a line proves by evaluation, on the LexLean session's advice. That a key leads to its own line
  is held by acceptance vectors, tested and not proved. Field labels, the layout and the three lines shown before
  the kernels open are still the page's.
- **An existing package can be wrong.** uor-addr 0.4.0 parts from its own standard on `1` against `1.0`. Reuse is
  held to a test against the standard, not assumed.

One shape with the image track: a κ and a SHA-256 digest are a recorded pair, never equated, as
`docs/OCI-IMAGES-AS-MODELS.md` has it. The binding's subject is that pair, and Phase 2's image names use it as it is.

Open in Phase 1: the export is unsigned (Prism ID's signer is private to its module); a reference for `same` can only
be given through the API, since no host publishes structural addresses yet; revocation has an API and no button.

## 6. Phase 2: Reach, and the object internet's profiles

The brief's Phase 2 stands (routes, signatures, protocol faces, images). Four items are added or sharpened. Each
reuses a named standard, and each decision is a LexLean word.

1. **Publish DataFacts with no server.** A binding, and the object it names, as static files a CI job writes: the
   in-toto envelope beside the data, the structural address in the record's evidence fields beside the existing
   checksum, as the paper lays out. A DCAT or schema.org `Dataset` description is generated from the binding, never
   hand-written. Hologram's own release is the first dataset published this way.
2. **A reference a name can carry.** Extend the `name` word so a URL can be followed by a structural digest as well as
   a byte digest. Then `same` is reached from the box, and "the same data from any mirror" becomes a pasteable link.
   HTTP's own `Repr-Digest` (RFC 9530) is read as a third source of a byte digest when a host sends it.
3. **`trust`: who signed.** Bindings signed by the person's device key, and CI-published ones as Sigstore bundles,
   verified in the page offline. This is what turns "authentic" from "the bytes match" into "and the owner says so",
   and makes `same`'s `owner` fact something the device checks rather than something the caller states.
   schema.org is the schema library throughout (the owner to this session, 2026-12-07: "lets leverage existing schema library"; the coordinating session lists it as awaiting his confirmation for all tracks, so read it as a proposal there): a published object is described
   in its types (`Dataset`, `DataDownload`, `SoftwareSourceCode`, `Person`, `Organization`), so search engines and
   every existing schema.org consumer read it unchanged. A `conform` shape (item 5) is written against a schema.org
   type, not a new one.
4. **The NANDA profile.** An AgentFacts document is JSON. Resolved through the NANDA Index over HTTPS, it is bound
   like any name: κ, structural address, binding, `ready`. An agent's card, an MCP tool definition and an A2A card
   each get a κ, so a changed one is noticed and asked about again (the brief's `offer`). Hologram writes no index and
   runs none; it is a client of the one NANDA runs. A UOR kappa-registry is a route, permitted and never required.
5. **Shapes.** The first `conform` word: a SHACL-like shape for one record type (AgentFacts or a dataset description)
   written as a LexLean model, so "this record has the required fields" is proved over the facts, with the shape
   named by κ. SHACL itself is exported from the model, not the other way round.

6. **The first translator model.** The JSON reader and the RFC 8785 writer as a LexLean model in `names/`, held on
   every test case to `hosts/web/structure.mjs`, which it then replaces. Proved round trip when the prover allows; until
   then tested, and said to be tested.
7. **The rest of the panel as a projection.** The field labels and the order of fields from the model too, so the
   page is only a placer. The layout itself waits on a view prism-code generates for more than one input and output.
8. **A real phone and a headless host.** The nine steps on an iPhone and an Android phone, and the Node path on a
   host with no browser, each recorded with what failed.

Exit test, added to the brief's: a dataset published by CI on a static host is bound on a second device from a
mirror that serves other bytes, and `same` answers `match` against the owner's signed reference and `unverifiable`
against an unsigned one; an AgentFacts record resolved from the NANDA Index is bound, and a changed copy is refused.

## 7. Phase 3: Run and mean

The brief's Phase 3 stands (the `runner` word, shared derivations, storage, agents over MCP, JSON-LD in UOR's terms).
The unified reading adds one equation and three items.

The deck's equation is a binding with another relation:

> input address + function address + environment address = result address

That is a binding whose subject is the result, whose relation is `derived`, and whose object names the three inputs.
PROV already has the terms (`wasGeneratedBy`, `used`). A router that "resolves what is verified and computes only
what is missing" is a lookup of that binding before a run.

1. **Derivation bindings.** The relation `derived`, with the function a holo's κ and the environment a kernel pin.
   A LexLean word decides when a kept result may stand in for a run (only for workloads a test shows bit-exact).
2. **The loop, as words.** Delegate, attest, verify, settle, revoke. Delegate and revoke extend `ready`'s authorized
   fact from "the person asked" to a capability chain. Settle (escrow on a ledger) is **owner**: it involves money and
   an outside service, and nothing here moves value.
3. **A query face.** The binding graph answered as SPARQL or as plain triple patterns, read-only, from the store on
   the device. No endpoint is run. Whether to ship a SPARQL engine or only triple patterns is decided by its size.
4. **Vocabulary.** Hologram's few own terms published as one JSON-LD context and a small OWL/SKOS description, named
   by κ, each declared against the nearest schema.org, PROV or UOR term. Generated from the models. The aim is that
   the list of own terms shrinks.

5. **Outward forms as printers in the model.** JSON-LD, the in-toto statement, a schema.org description and a SHACL
   shape each written as one printer function over the one typed record, in the model, replacing the hand-written
   `linkedOf` and `statementOf`. Each is held to the hand-written one byte for byte before it replaces it. (LexLean's
   Generator is not this: per the LexLean session it produces small outputs from a seed, not several forms of one
   model. Nothing here waits on it.)
6. **More formats, one at a time.** YAML, TOML, CBOR and the RDF serialisations as reader and writer models, each
   bound to the same κ with the relation naming the format, each admitted with its round-trip result. A format that
   loses something is recorded as lossy for that property, by name.

Exit test, added to the brief's: a stock RDF store loads the exported bindings of Phases 1 and 2 and answers "which
names lead to the same data?" and "what was this derived from?" with the answers the page gives.

## 8. Reuse, stated

| Need | Taken from | Written here |
|---|---|---|
| canonical JSON | RFC 8785, the writer already in `hosts/web/agent-context.mjs` | nothing |
| Unicode form | the engine's own `normalize("NFC")` | nothing |
| hashes | WebCrypto SHA-256; the store's BLAKE3 | nothing |
| structural address | the method of arXiv 2610.24916; uor-addr's SHA-256 axis as the reference | an exact JSON reader (about 70 lines) |
| statements and provenance | RDF, PROV-O, JSON-LD 1.1 | one context |
| types and properties | schema.org: `MediaObject` (`sha256`, `contentSize`), `SoftwareApplication` (`name`, `softwareVersion`, `identifier`), `CreativeWork` (`url`) | nothing; a term is coined only where schema.org has none (κ, the relation, a word's answer) |
| digest URIs | RFC 6920 `ni:` | one line |
| attestation | in-toto v1, DSSE | nothing new |
| judgements | LexLean, prism-code, Lean's kernel | two rule tables |

`@uor-foundation/uor-addr` 0.4.0 was tried first for the structural address and not vendored. It agrees with this
module wherever the two were compared, with one exception: it gives `{"a":1}` and `{"a":1.0}` two addresses, where
the paper and the deck's own V1 case give one. That is worth reporting to its owners (**owner**). Once it agrees, the
exact reader here should give way to it.

## 9. LexLean as the translator

The owner's words, 2026-12-07: "lexlean can eventually be the lossless universal translator for the entire open
internet, anchored in k addressed objects".

What that means here, stated so it can be tested. A format is a pair of functions between bytes and a value: read and
write. A translation is lossless when writing what was read gives back the same value, and when two byte forms of one
value are written as the same canonical bytes. The κ of the canonical bytes is then the anchor: every format a value
can be written in is a binding from that κ, with the relation naming the format.

| Step | State |
|---|---|
| One value, several byte forms, one address | **built** for JSON (the structural address), in JavaScript, tested |
| One record, several outward forms (canonical JSON, in-toto, JSON-LD) | **built**, each written by hand in JavaScript, tested |
| The read and write functions as a LexLean model | **planned**: the `name` parser shows a byte reader can be a model today |
| A round trip proved over Bytes | **not possible on any LexLean version** (the LexLean session, 2026-12-07): equality of Bytes is not reduced in a theorem, and upstream holds its own byte scanners by test |
| A round trip proved over a list of bytes or tokens | **possible in principle on plain LexLean** (0.4.3 or later, by induction), not at prism-code 0.11.14, which refuses `cases` and so likely `induction`. Unproven territory |
| Outward forms from the model, none hand-written | **planned**: one printer function a form, in the model, each held to a reference serializer by test |
| Unicode NFC | **stays in the host**: it needs large tables, where LexLean is weakest. Said so wherever "lossless" is claimed |

So "lossless" is split honestly: the codec is a model over an inductive carrier, proved where the prover allows; the
step from that carrier to Bytes is one small function, tested; NFC is the engine's. LexLean's library already gives
canonical decimal parse and format (lossless by definition), UTF-8 decode, exact split and join, and SHA-256. It has
no JSON, JCS or NFC.

The order to do it in: JSON canonicalisation first (it is the one already built and tested, so the model can be held
to it); then JSON-LD and the in-toto statement as generated forms of the binding; then other formats one at a time
(YAML, TOML, CBOR, RDF serialisations), each admitted only with its round-trip test and, once the prover allows, its
theorem. A format that cannot round-trip (it drops comments, order or number spelling that matter to someone) is
recorded as lossy for that property, by name, and never called lossless. Asked of the LexLean session on 2026-12-07;
its answer is the table above.

## 10. Open, for the owner

1. The profile name `holospace/structure/1`. The paper asks for a named profile; if UOR publishes one, use theirs.
2. The predicate and vocabulary IRI `https://gethologram.ai/binding/v1`.
3. Whether to report the `1` against `1.0` difference to uor-addr.
4. Whether to draft an RFC 6920 registration for BLAKE3 (the brief's Phase 3, item 8). Nothing is sent.
5. Settlement on a ledger: in or out.
6. A day as the time a name with no digest stays fresh.
7. The NANDA Index as a dependency. The owner has confirmed that serverless allows existing public infrastructure
   (nothing the user must rent or run, and no Hologram-run service), so a client of the Index fits the rule. Whether
   this particular index is one to rely on is still his to say.
8. The Phase 3 query face against the brief's non-goal ("a triple store, a reasoner or a SPARQL endpoint"). As
   written here it runs no endpoint and stores nothing new: it reads the bindings already on the device. Whether
   even that is wanted is his to say before Phase 3.

## 11. What the sources were, and how they were read

Read in full by the session that wrote this, on 2026-12-07: "The Object Internet" (all 15 slides, as page images,
since the file has no text layer); arXiv 2610.24916 (the whole paper; Algorithm 1 and its five answers are taken
from it directly). Read in part: projectnanda.org (the front page only: the three phases, the Index, AgentFacts, the
bridges to A2A, MCP and HTTPS). The AgentFacts schema itself was not read, so "an AgentFacts document is JSON" is
from that page's description, not from the schema. The W3C Semantic Web pages were read as an index to the
standards; RDF, JSON-LD 1.1, PROV-O and RFC 6920 are used as tested here, the others (SHACL, OWL, SKOS, SPARQL,
DCAT) are named from general knowledge and not yet exercised.
