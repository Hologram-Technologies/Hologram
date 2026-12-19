# OCI images as κ-addressed models

Status: exploration, 2026-12-07. Documentation only; nothing here is built. Facts were read from the sources named;
what could not be confirmed is listed at the end.

The owner's vision: "Hologram is self-verifying agentic operating system powered by existing internet
infrastructure. Enabling to seamlessly, quickly and securely to run any existing open source software, natively in
browser and without a need for a server, cloud or a VPS. It just works!"

The objective this serves: "fully compatible with the entire existing Linux, CNCF, Kubernetes and OCI ecosystem ...
all anchored in k addressing and 100% serverless. delivering: Sovereign Cloud experience for users and agents alike."

The owner's rule for "serverless" (confirmed 2026-12-07): existing public infrastructure may be relied on
(registries, CDNs, static hosting, DNS, public relays, peers); a server, cloud account or VPS the user must rent or
run, and any Hologram-run service, may not.

The request: "make every OCI image a canonical κ addressed lexlean model so that [they] become unified and we
leverage existing CNCF/Docker ecosystem", "fully compatible with kappa registry".

## Recommendation

Do not convert images. Read each image as it is, and keep three things: its original manifest and config bytes
unchanged (so every existing digest and signature stays valid), its files as κ-addressed data shared across all
images, and a small LexLean record of what the image asks for, which a proved word admits or refuses. The link
between the two worlds already exists: `blake3:<hex>` is a registered digest algorithm in the OCI image
specification, and kappa-registry already treats an OCI `sha256:` digest as a κ-label, so no new identity scheme is
needed. Start with one image, `registry.k8s.io/pause`, taken through the whole round trip.

## What "an image is a model" can honestly mean

An image has megabytes of file contents and a few kilobytes of description. LexLean cannot hold the contents: its
largest checked module is 3.98 MB, and large literals exhaust the checker (LexLean issue 694; from the LexLean
session). So:

| Part | Form | Why |
|---|---|---|
| File contents, chunks, original compressed layers | data, by κ | too large for a model; identity by hash is already exact |
| Index, manifest, config | original bytes by κ, and a typed LexLean record parsed from them | the record is what theorems are about; the bytes are what signatures cover |
| The file tree of each layer (path, type, mode, owner, times, extended attributes, link target, content κ) | canonical record, by κ | this is the image's content identity, independent of compression |
| Layer application (order, whiteouts, opaque directories) | LexLean function over an abstract tree | small, pure, worth proving |
| Admission (what the config asks for against what the person granted) | LexLean rule table, a kernel word | a decision, the kind of thing Hologram proves |
| Fetching, unpacking, compressing, hashing megabytes | host code, tested | LexLean has no network or clock effects, and cannot evaluate a hash over megabytes in its kernel |

Theorems worth stating: parsing then printing the canonical form of a manifest or config gives the same bytes;
applying layers is total and a whiteout never leaves the file it removes; the admission word never admits a
privileged container, a host mount or a capability outside the grant. Every digest equality is a test, not a
theorem. The LexLean session's wording, which this document adopts: "theorems about the format and the decision,
tests about the bytes."

## 1. Identity

- OCI identifies a blob by the digest of its bytes, `sha256:` almost everywhere. The image specification registers
  three algorithms: SHA-256, SHA-512 and BLAKE3, with `blake3:<64 hex>` as the form (image-spec `descriptor.md`,
  read 2026-12-07). Hologram's κ is written `blake3:<64 hex>`. They are the same string.
- kappa-registry (origin/main `b5e2c1f`, `crates/kappa-core/src/kappa/compute.rs`) defines a κ-label as
  `<axis>:<hex>` over six axes: sha1, sha256, blake3, sha3-256, keccak256, sha512. Its default axis for stored blobs
  is SHA-256 (`kappa_from_bytes`), and for structured values SHA-256 over canonical dCBOR (`kappa_from_value`). So an
  OCI digest is already a κ-label there, and Hologram's κ is the same content on the blake3 axis.
- Therefore one image has two labels of the same bytes on two axes, and they are never equated. They are recorded
  as a pair, and each is checked against the bytes when the bytes are read.
- A third label is new and is what unification buys: the κ of the canonical file tree. Two layers with the same
  files but different gzip settings have different OCI digests and the same tree κ.
- Signatures stay valid because nothing is re-serialised. cosign signs a payload that contains the manifest's
  digest (cosign `SIGNATURE_SPEC.md`); the manifest's bytes are kept and served unchanged, so the digest is unchanged.
- Regenerating a layer byte for byte: the uncompressed tar can be rebuilt from the tree plus the tar's own headers
  and padding kept as data, which is what `tar-split` does in containers/storage (its README: reassemble "a
  validating original archive"). The compressed bytes cannot be derived from contents alone, since gzip output
  depends on the compressor. So the rule is: keep the tar recipe; for the compressed blob either keep it by κ, or
  name a holder that has it (the source registry is one). Equality with the sha256 digest is checked on every export.

## 2. Compatible with kappa-registry, as tests

What was read: kappa-registry is one content-addressed server that speaks OCI distribution 1.1 (with the referrers
API), Git, S3, Nix and AT Protocol over one store; typed edges between objects (`Owns`, `ComposedOf`, `Assertion`,
`ChunkManifest`, `DerivedFrom`, `CertifiedBy`, `EvidenceProvenance` and others); Ed25519 identity anchors with
delegation; and it answers browsers (`KAPPA_CORS_ALLOWED_ORIGINS`, default `*`).

| Test | Expected | State |
|---|---|---|
| An image's manifest, config and layers pushed with `skopeo` or `docker` to kappa-registry and pulled back have identical digests | pass: this is its documented OCI path | not run here |
| The pair (sha256 digest, blake3 κ) of one blob resolves both ways through the registry | unknown: both axes are computed by its code, but whether a blob stored under sha256 is found by its blake3 label was not established | owner or maintainer question |
| The canonical tree record is stored as a structured value and linked to the manifest by a `DerivedFrom` or `ComposedOf` edge | fits the existing edge kinds; no new format | not run |
| A Prism proof record or attestation is attached to an image as an OCI referrer and as a `CertifiedBy` edge | fits; referrers are implemented (`referrers.rs`) | not run |
| kappa-registry stands behind an OCI client as the registry | this is what the evidence favours: it already serves the OCI API over the same content | documented |

Where this proposal and kappa-registry differ: Hologram's store labels everything by BLAKE3; kappa-registry's
default axis is SHA-256. kappa-registry's rule stands: labels carry their axis, and both are valid. The open
question is only whether lookups cross axes.

## 3. Running it without unpacking a copy

The ecosystem has done this three ways, each read from its own documentation:
- eStargz: a gzip layer that stays a valid layer and adds a table of contents, so files are fetched on first read
  (containerd stargz-snapshotter).
- zstd:chunked: a zstd layer with a table of contents holding the SHA-256 and offset of each chunk, so a client
  fetches only chunks it lacks, by HTTP range request (containers/storage).
- composefs: an EROFS image that holds only metadata, with file contents in a content-addressed directory, so files
  are shared between images (composefs README).

The fit for Hologram is the composefs shape: the tree record becomes a small metadata filesystem, and file contents
come from the κ store on first read. The machine already gives the guest a shared folder (9p in `hologram-hv`), and
the tab machine already resumes memory lazily by κ. What is not established: that the pinned Debian kernel's
EROFS and overlayfs support this unchanged, that containerd in k3s can be pointed at such a snapshotter without
modifying it, and the read cost through 9p. Until measured, the fallback is ordinary unpacking into the node's
disk, where the disk's blocks are already κ-addressed, so identical files still dedupe at the block level.

First-run cost when most contents are held: the manifest, the config and the tree record (kilobytes), then only
files not yet in the store. No number is claimed; it is the first measurement of the first step.

## 4. Getting it with no server

Measured 2026-12-07 from one Windows desktop with `curl`, sending `Origin: https://gethologram.ai` and a preflight:

| Registry | Sends `Access-Control-Allow-Origin` | Other |
|---|---|---|
| Docker Hub (`registry-1.docker.io`, `auth.docker.io`) | no | anonymous token works; manifest responses carry `ratelimit-limit: 100;w=3600` per address |
| GitHub (`ghcr.io`) | no; preflight answers 405 | anonymous token works |
| Quay (`quay.io`) | no | public manifests need no token |
| Kubernetes (`registry.k8s.io`) | no; preflight answers 405 | redirects to a storage host |
| Microsoft (`mcr.microsoft.com`) | no (exposes headers, allows no origin) | |
| Amazon public (`public.ecr.aws`), Google (`gcr.io`) | no | |

So a page cannot fetch from any of the seven directly. This is a browser rule, not a registry outage, and it is
unlikely to change. The honest routes, in the order tried, each naming what it leans on:

| Route | Leans on | When absent |
|---|---|---|
| The κ store already holds it | nothing | next route |
| A peer of the person holds the chunks by κ | the person's other devices, the existing relay for signalling | next route |
| A mirror on static hosting, published by CI (decision K7) | GitHub Pages or any static host, which do answer browsers | next route |
| The desktop app fetches natively | the registry itself | next route |
| The person's router extension fetches | the registry itself | refused by name: `noroute` |
| A kappa-registry run by the UOR Foundation or anyone else | that registry; it answers browsers by default. The owner counts a UOR-run one as existing public infrastructure (answer relayed 2026-12-07) | the other routes still serve what is already held; an image held nowhere else is refused by name: `noroute` |

Docker Hub's anonymous limit applies per address, so a person pulling from a tab uses their own allowance, which
is the correct party. The `pull` word (HK-994, built) already decides among mirror, registry and extension and
refuses an unlisted registry or a tag without a digest.

## 5. The other direction

Hologram's artefacts can be pushed to any OCI 1.1 registry as artefacts with an `artifactType`, and linked to an
image by its `subject` so they appear in `/v2/<name>/referrers/<digest>` (distribution-spec, read 2026-12-07).
Candidates: a `.holo`, a model's sources, a proof record, a machine snapshot's manifest, the tree record. Because
`blake3:` is a registered algorithm, a descriptor may name a Hologram blob by its κ directly. Whether the large
public registries accept `blake3:` digests on push was not confirmed, so the safe form is a `sha256:` descriptor
with the κ in an annotation. Prism attestations then sit beside Sigstore's as referrers of the same manifest. No
settled OCI form for `.holo` or proofs exists yet (the LexLean session knows of none); `prism-code push` already
writes holos to OCI registries with attestations as referrers, and that is the form to extend, not replace.

## 6. What the unification allows, ranked by value against cost

| Rank | Idea | Value | Cost |
|---|---|---|---|
| 1 | A started workload resumed by κ. A node snapshot taken after its images are unpacked and its Pods are Running is one κ; opening it skips pull, unpack and start | highest: turns minutes into the engine's wake time (0.1 s measured natively for a bare machine) | low: sleep and wake exist; it needs only a recorded pair (image set, snapshot) |
| 2 | One record for an image: OCI digest, κ, tree κ, admission answer, proof | high: every tool keeps its digest, Hologram keeps its proof | low: a record and two tests |
| 3 | File-level sharing across every image and person, lazily read | high for download and disk | medium to high: a snapshotter or metadata filesystem, unproven on this kernel |
| 4 | Admission by proof: the config record is judged by a word before anything runs | high for security; it replaces policy text with a theorem | medium: one rule table, host labels for the config |
| 5 | Registries as κ stores: Hologram artefacts and proofs as referrers | medium | low |
| 6 | Peers serving chunks by κ | medium: pulls with no registry reachable | medium: the link exists; chunk exchange for images does not |

Rank 1 is the ingenious part: an image is the recipe, a κ snapshot is the result, and Hologram can name and share
the result. No registry offers that.

## 7. Compatibility, as tests

- Unmodified images from Docker Hub, GHCR, Quay and `registry.k8s.io` run: one from each, by digest.
- `containerd`, `kubectl` and `podman` see nothing unusual: the image's digest, config and layers are what the
  registry served.
- Round trip: pull, record, export, push to a second registry; the manifest digest and every layer digest are
  identical. A cosign signature made before the round trip verifies after it.
- The upstream conformance suite passes with images admitted through this path (Phase C of the plan).
- "It just works", named: a Helm chart (ingress-nginx), an operator (cert-manager), a database with a persistent
  volume (PostgreSQL), each installed with unmodified `helm` and `kubectl` from unmodified images.

## 8. The three places "serverless" meets the ecosystem

| Question | What Hologram does | What it refuses, by name |
|---|---|---|
| Inbound traffic to a service on the person's machine | reachable from the page, the person's own devices over the link, and loopback in the desktop app. To the public only through existing infrastructure the person already has (their own tunnel or domain) | a public address from Hologram; anything while the tab and app are both closed |
| Images and charts from registries a browser cannot reach | the routes of section 4 | `noroute` when none applies; a registry not on the list; a tag without a digest |
| Durability and availability with only the person's devices | state by κ on each device; a cluster's state replicated to the person's other devices when they are open; snapshots as the unit of recovery | availability while every device is closed; durability beyond the devices that hold the bytes |

"Sovereign", as properties that can be checked: no request leaves for a Hologram-run service (a network test with
an allowlist); keys never leave the device (the vault's tests); every artefact fetched is verified against its
label before use (already the store's rule); the list of external hosts a feature contacts is written down per
feature and tested.

## Limits

- "Every image" means every x86-64 Linux image. Images for other processors, Windows containers, and images that
  need devices the machine lacks are refused by name.
- LexLean models the description and the decision, never the contents. Calling the whole image "a LexLean model"
  would be false; "an image with a proved record and κ-addressed contents" is true.
- Byte-identical regeneration of compressed layers is not guaranteed; keeping or locating the original blob is.
- Lazy file-level reading is unproven on this kernel and engine.
- Nothing is needed from LexLean beyond 0.4.3 for the record, the parser round trip and the admission word. If the
  manifest parser's proofs do not finish, that becomes a need with a failing example, not before.

## The smallest first step

`registry.k8s.io/pause`, one image, one layer, one static binary:
1. Fetch it by digest through the desktop app or the extension; the `pull` and `outbound` words decide.
2. Record the pair for each blob, unpack to a tree record, compute the tree κ.
3. Rebuild the layer's tar from the tree and the kept headers; compare its sha256 with the manifest's diff ID.
4. Import it into the Phase A node and run it as a Pod's sandbox. This also unblocks Phase A, where no Pod has run
   because the guest has no images.
5. Sleep the node, record (image set, snapshot κ), wake it, and time `kubectl get pods` answering Running.

## The four questions, decided

The owner answered the second ("Yes, it counts") and, on 2026-12-07, asked for the best answer to all four, in
line with LexLean and Prism. Each answer below follows Prism's rules: a decision is a proved word with typed
refusals; a fact about bytes is a test at the moment the bytes are read; nothing is equated that was only observed.

1. Lookups across hash kinds: no change to kappa-registry, and no equation. The pair (sha256 digest, blake3 κ) is
   a small record kept beside the content, in Hologram's store and, where a kappa-registry is used, as a structured
   value there linked to the blob by one of its existing edge kinds. A lookup by the other label reads the record
   first. The record is never trusted: whoever reads the bytes hashes them on both axes, and a pair that does not
   hold is refused. So a false pair can cost a fetch and can never substitute content. This asks nothing of the
   registry's maintainer, works against a registry that has never heard of Hologram, and matches the LexLean
   session's line: theorems about the decision, tests about the bytes. It is also the OCI case of the general
   "external name resolves to κ" word in `docs/prompts/INTERNET-OS-PROMPT.md` (PR #159); no second word is named
   here. Which kappa-registry edge kind carries the link is a test still to run, not a decision.
2. A kappa-registry run by the UOR Foundation counts as existing public infrastructure (the owner's words). It is a
   permitted route. Nothing may require it: every test here must also pass with it unreachable.
3. Admission refuses by default. Built as the `workload` word (HK-995, fleet kernel, PR #155): a container that
   asks to run privileged, to mount the node's disk, to join the node's network, process or IPC namespace, or to add
   capabilities beyond the runtime's default set is refused, and the refusal names what was asked. Two grants admit
   it: `system`, for workloads the pinned node image itself ships (k3s's own storage provisioner mounts the node's
   disk), and `person`, for a workload the person granted by name. Proved: no such container is ever admitted with
   no grant. A privileged container reaches the node, which is one virtual machine, and not the device; the default
   protects the cluster's other workloads and its secrets, not the host. The labels are read from the Pod's own
   fields by `hosts/web/fleet.mjs`, in JavaScript, unproved and tested.
4. Snapshots are private by default. Built as the `share` word (HK-996, same kernel): a workload goes to the
   person's own devices always. To another person it goes only with the person's approval, and only as a recipe
   (image digests, file tree labels and manifests without Secret values) or as a snapshot of a machine built
   unattended from public images with no secret and no input from a person. Proved: memory of a machine a person
   used never goes to another person, approved or not. This keeps the idea ranked first above: a clean snapshot of a
   started workload can be published once by CI and resumed by anyone, while anything a person touched stays theirs.
   "Clean" is a label the snapshot's maker records; an origin nobody recorded is treated as used.

Both words: 42 of 42 theorems in the fleet kernel proved by Lean's kernel, 10 of 10 planted defects caught. Neither
is called by running code yet; no container is created through them today.

## Not confirmed

- That Docker Hub, GHCR and the other large registries accept `blake3:` digests on push or pull.
- That the pinned kernel (6.12.118) supports the composefs arrangement unchanged, and containerd's snapshotter
  interface can be met without modifying k3s.
- Registry CORS behaviour from other networks or for blob (not manifest) URLs after redirect.
- kappa-registry's cross-axis lookup, its conformance results, and anything about prism-registry, which was not read.
- Nydus, which was named in the request and not studied.
