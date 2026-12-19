# Hologram HCI: the seven sockets

Status: a specification, not a measurement. Nothing here is built or tested against a running cluster. Every fact about another project was read from that project's own source and documents and is summarised here in our own words; the items we could not confirm are listed at the end.

Targets: Harvester v1.9.1, which ships Longhorn 1.12.2, CDI 1.65.0, KubeVirt 1.8.4 and RKE2 v1.36.6. Harvester, Rancher, KubeVirt, CDI and Longhorn are other projects' names. Hologram HCI is described as compatible with them and is none of them.

What each socket serves and refuses is stated as LexLean in `model/network/hub/app/src/Hci/`, and its theorems are proved by Lean's kernel. `model/network/hub/CONFORMANCE.md` lists each claim with its theorems; some claims rest on examples, not on every case. The modules: the backup target in `Hci.BackupTarget` (HCI-01 to HCI-09), the other six in `Hci.Sockets` (HCI-53 to HCI-59). Those modules are decisions over facts a host supplies. No host is written; under GOVERNANCE.md rule G1 the capabilities a host would need are named in `model/network/hub/model/hosts.toml`.

A socket is a place where the unchanged stack already asks an outside party for bytes or a decision. Each one below binds an existing protocol's name to a κ, the BLAKE3 address of the bytes.

## The seven sockets at a glance

| # | Socket | Harvester switch | Who calls us | When to build |
| --- | --- | --- | --- | --- |
| 1 | Backup target (S3) | setting `backup-target` | Longhorn, and Harvester's own controller | first slice |
| 2 | Container registry | setting `containerd-registry` | containerd on every node | second |
| 3 | Machine image source | `url` of a VirtualMachineImage | Longhorn's image fetcher, or CDI | second |
| 4 | Admission | a policy or hook object | the Kubernetes API server | third |
| 5 | Add-on | an `Addon` object | Harvester's add-on controller | packaging |
| 6 | Storage driver | a StorageClass and `csi-driver-config` | Kubernetes, CDI | late |
| 7 | Installer configuration | kernel parameter `harvester.install.config_url` | Harvester's installer | node stage |

## 1. Backup target (S3)

Switch: `backup-target` holds `{type:"s3", endpoint, accessKeyId, secretAccessKey, bucketName, bucketRegion, cert, virtualHostedStyle}`. Harvester saves it only after a live listing succeeds within 8 seconds.

Two different clients use the bucket, so both must be served:
- Longhorn 1.12.2: list (version 2, prefix and `/` delimiter, paged), head, get of whole objects, single put, delete one key at a time after listing a prefix. Multipart only for a system backup archive.
- Harvester's own controller: an older client that lists with version 1.

Must answer: both list forms with common prefixes; head with length and last-modified; whole-object get; put; delete; multipart; path-style addressing (what Harvester sends by default); request signing; an empty 200 listing for prefix `/`.

What Longhorn stores:
- Small JSON records: one per volume, one per backup (a list of offset and block name), under `backupstore/volumes/..`.
- Data blocks of 2 MiB (16 MiB optional), each named by the first 64 hex digits of the SHA-512 of the uncompressed block, stored plain, gzip or lz4.
- Lock files, refreshed every 60 seconds.
- Harvester adds machine and image records under `harvester/vmbackups/` and `harvester/vmimages/`.

How it becomes κ:
- Every put is cut into κ blocks (at most 262,144 bytes), so one 2 MiB Longhorn block is eight or more. The key is a second name bound to the κ of the chain.
- Longhorn's block name is already a content name. On put, the endpoint decompresses and checks it; a block whose bytes do not match its own name is refused. That is a check Longhorn itself makes only at restore.
- A backup record is the natural head: when one is put, the endpoint checks that every block it lists is held, then signs a head. A backup is signed only when every block it lists is held and at least as many storage backends as asked for hold it (HCI-03).
- Blocks from a sealed volume arrive already encrypted (stated in Longhorn's documents; mechanism unverified), so they do not deduplicate.

Three properties Longhorn's lock protocol depends on, and what they force:
- A put is visible to get and list within 2 seconds. So the local node answers from its own store first; spreading to other storage backends happens after.
- Last-modified must advance when a lock is overwritten, and is compared with the client's wall clock (150 second expiry). So this socket needs a real clock from the host. Lock files are not κ history: they are working state and stay out of the signed chain.
- Second-level time precision.

Must refuse:
- A block whose content does not match its name.
- A get of any object with a damaged block: an error, never wrong bytes.
- A delete, when a retention rule keeps the head that reaches those blocks. Longhorn deletes by prefix, so the answer must be an S3 error Longhorn reports, not silence.
- A placement whose terms do not pass, or that needs payment the person has not approved (HCI-07).

LexLean needs: `io-http-server`, `io-clock`, `crypto-hash` with SHA-256 keyed (request signing) and SHA-512, gzip and lz4 readers (not on the list), an XML writer for listings (not on the list), `io-files` (exists), plain BLAKE3 (exists), JSON (exists).

## 2. Container registry

Switch: `containerd-registry` holds `{Mirrors:{<registry>:{Endpoints:[..]}}, Configs:{<host>:{Auth, TLS}}}`. Harvester passes it to Rancher, which writes each node's registry file.

Must answer, per the OCI distribution specification's pull category and what containerd sends:
- `GET /v2/` with 200.
- `HEAD` and `GET` of a manifest by tag and by digest, with correct content type, length and `Docker-Content-Digest`.
- `GET` (and `HEAD`) of a blob by digest; ranges optional.
- The `?ns=` parameter naming the original registry.
- No sign-in needed if anonymous inside the cluster.

How it becomes κ: a digest (SHA-256) is a second name bound to a κ. A tag is a head. The site's revision lists every allowed component digest.

Must refuse: any digest not in the site's pinned set; any blob whose bytes do not match both its κ and its digest.

Three hazards found:
- containerd falls back to the original registry when the mirror fails. Then unchecked bytes reach the node. The fallback is turned off by an RKE2 node option that Harvester does not expose. Until that is settled, the registry socket improves supply but does not guarantee it.
- Changing the setting makes Rancher restart RKE2 on every node (read on Rancher's main branch; effect on running machines unverified). Set it at install, not on a busy cluster.
- Only "skip TLS verification" is carried to the nodes, not a private CA. The endpoint needs a certificate the nodes already trust.

LexLean needs: `io-http-server`, SHA-256 (exists), JSON (exists).

## 3. Machine image source

Switch: the `url` and `checksum` of a VirtualMachineImage. Any URL is admitted, including plain HTTP to an in-cluster service.

Two fetchers, depending on the image's backend:
- Longhorn's (default): `HEAD` then `GET`, each must return exactly 200; gives up if no byte arrives for 30 seconds; checks SHA-512 of the stored bytes against `checksum`; no decompression. It fetches the URL again if all copies are lost, so the URL must serve the same bytes forever.
- CDI's: requires `Content-Length`, reads the first 128 bytes with a range request, prefers a server that honours ranges. Harvester does not pass it the checksum.

Must answer: `HEAD` and `GET` with 200, exact length, `Accept-Ranges: bytes`, ranges honoured, never stalling 30 seconds.

How it becomes κ: the URL is the κ itself, for example `/image/<κ>`. "Same bytes forever" is then true by construction. The generated image record carries the SHA-512 bound to that κ, so Longhorn's own check agrees. For the CDI backend our check is the only one, which makes this socket a real gain there.

Must refuse: a κ not in the image catalogue; a range of an image with a damaged block.

A discrepancy to settle by test: Harvester's documents show a 64-digit checksum, the code computes SHA-512 (128 digits).

LexLean needs: `io-http-server`, SHA-512.

## 4. Admission

The finding that changes the design: Kubernetes has had in-process admission policies since 1.30 (rules written in its CEL expression language, evaluated inside the API server, no network call). So most of the checker need not be a hook at all.

Split:
- Static rules (address ranges do not overlap, a machine names a catalogued image, a private machine's placement, a component digest is in the pinned set) are generated from the model as `ValidatingAdmissionPolicy` objects. No hop, no outage risk, no host code. They are a projection target like any resource file.
- Rules that need a signature check cannot be written in that language. Only these use a hook, scoped to the checker's own objects (the policies, their bindings, the hook configuration, the Hci records). Fail closed there, nowhere else.
- Observations of foreign writes come from watching the API, not from admission. The audit stream is not usable as shipped: Harvester's audit policy records metadata only and enabling the audit hook on it is unverified.

Hook contract when used: HTTPS POST of an `AdmissionReview` (version v1); reply with the same `uid` and `allowed`; timeout 1 to 30 seconds, default 10; certificate valid for the service name.

Names to avoid: `harvester-validator`, `harvester-mutator`, the sibling components' configurations, and any name ending `.harvesterhci.io`. Harvester's own validator is fail closed on storage classes, volume claims, nodes and namespaces, so objects we generate pass through it too and must satisfy it.

Must refuse: a change to one of the checker's own objects without the person's signed step; a rule step signed by anyone but the person (HCI-56).

LexLean needs: a CEL writer as a projection target (new); for the hook, `io-http-server`, `crypto-signatures`, JSON (exists).

## 5. Add-on

Switch: an `Addon` object with `repo`, `chart`, `version`, `enabled`, `valuesContent`. Harvester turns it into a Helm chart install and tracks it.

Must provide: a classic HTTP Helm repository (an index and a chart archive). A private CA or sign-in cannot be expressed in the Addon, so serve the chart from the store over in-cluster HTTP, with the chart's κ in the site revision.

Known behaviour: a second Addon with the same chart is refused; the chart name cannot change; a disabled add-on keeps its settings. Harvester's upgrade neither upgrades nor removes a third-party add-on (inferred from its script; survival across an upgrade is unverified).

This is the attach stage's one action: apply one Addon.

## 6. Storage driver (late)

Harvester requires of a third-party driver: online expansion, snapshots, clones, and shared access for live migration. Machine backup does not work on third-party drivers at all, only on Longhorn V1.

Must provide: a StorageClass carrying the annotation `cdi.harvesterhci.io/storageProfileVolumeModeAccessModes` (an unknown driver is refused without it), an entry in `csi-driver-config` naming its snapshot class, and the driver itself.

Consequence for the design: a κ disk class would lose Harvester's own backup feature. That is acceptable only because snapshots of a κ disk are already heads in the store. It must be said plainly to anyone choosing the class.

## 7. Installer configuration

Switch: boot with `harvester.install.config_url=<url>` and automatic install. The file's `system_settings` may preset `backup-target`, `containerd-registry`, `additional-ca`, `http-proxy`, `csi-driver-config` and the default storage class. Values are JSON written as strings. It applies when creating a cluster, not when a node joins.

How it becomes κ: the configuration file is a projected object served at its κ. So sockets 1 and 2 are on from the first boot, which also avoids the registry restart hazard.

Open: `backup-target` is saved only after a live listing, so the store must already answer at first boot (unverified what happens if it does not).

## What follows for the design

1. Admission becomes mostly generated policy objects, not a hook. The fail-closed risk in the design's speed table shrinks to the checker's own objects.
2. The registry socket has a bypass (fallback) and a restart cost. It moves behind the image socket in order, and is set at install.
3. The backup socket needs a clock in its host and holds working state (locks) outside the signed chain. The model takes a lock's age as counted ticks, never as two clock readings (HCI-09).
4. A Longhorn block is larger than one κ block, so a block list is needed from the first slice.
5. New LexLean needs not on the capability list: SHA-512, keyed SHA-256 for request signing, gzip and lz4 readers, an XML writer. Admission policy text, manifests and YAML are not new compiler targets; they are ordinary functions in HCI's own model returning text. Signing stays with whoever holds the key; the model verifies.

## Unverified, to settle by test or further reading

- How backups of sealed volumes are encrypted.
- Whether request signing version 4 is the only form used.
- Image checksum length: 64 or 128 digits.
- Whether the CDI backend checks `checksum` anywhere.
- How a private CA and proxy settings reach Longhorn's image fetcher and containerd.
- A supported way to turn off registry fallback on Harvester.
- Whether a registry setting change disturbs running machines.
- The exact containerd version in RKE2 v1.36.6.
- Sibling components' hook names at the exact v1.9.1 tags; hook names of KubeVirt, CDI, Longhorn, Rancher.
- Third-party add-ons across a Harvester upgrade; charts from an OCI source.
- Install-time `backup-target` when the store is not yet reachable.
- That unchanged Longhorn accepts this endpoint at all. Only a first running slice answers it.
