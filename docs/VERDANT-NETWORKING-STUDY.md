# VerdantUI's networking, and how to bring it into Holo Build

2026-12-03. Status: proposed. A study, not a build. The prompt it justifies is `docs/prompts/holo-build-verdant-networking-prompt.md`. Nothing here is implemented and no model, register or `CONFORMANCE.md` was changed.

## 1. Answer

Take VerdantUI's shape, not its services. Its shape is: a link is the whole introduction, a dumb meeting point carries sealed messages until a direct path opens, and nothing is used until it matches its hash. Holospace already has most of the parts, wired for one case only (the person's own devices, whole objects). The recommended integration is **one link**: a single kernel-decided session between two tabs that carries two things, objects asked for by BLAKE3 label and numbered byte streams to a named port. Device sync, "open on another device", sharing a project, a live preview reachable from another device, background agents, pushing knowledge, an outside agent over a peer, and a Linux guest talking to another tab's guest all become uses of that one session, not subsystems.

It needs three new words in a small kernel of its own (proposed, provisional: HK-83 `peer`, HK-84 `carry`, HK-85 `serve`) and, for the last phase, one more (HK-86 `reach`). It adds zero bytes to a first visit, and it can leave the page policy as strict as on `main`.

What it does not give: a raw socket to the internet. VerdantUI has no tunnelling and no guest networking at all (section 3.9). A browser peer cannot open a socket for another browser peer. So the Verdant approach does not by itself answer the open decision about `apt` and `ssh` in a Linux guest; it answers the tab-to-tab half (a guest on one device reaching a guest or a port on another) and makes the other half a single optional piece, an exit the person runs, instead of a design of its own (section 6).

## 2. How this was made, and what it does not establish

- VerdantUI was read from source at `afflom/VerdantUI@3dd8b6dd5fe4bb7a21bae479358ce1ae4d60a6fe` (public `main`, pushed 2026-12-02, `package.json` version 0.18.29). Sixty-one files were fetched by raw URL at that commit; no clone, nothing installed, nothing run. Paths below are at that commit, written `V:path:line`.
- An earlier read at `ab90a5c` (v0.18.18, 2026-11-30) is in `docs/cursor-parity-sources/verdant-foundry-notes.md` and `docs/CURSOR-PARITY.md` section 4. This study agrees with it and adds what changed or was not covered: the peer state machine, the relay's listening path, what each third party sees, and what is wired against what is only written.
- Not read: `V:src/engine/vendor/prism-id.mjs` (the vendored `prism/identity/4`), `V:src/generated/studio/*.mjs` (key derivation, HPKE, the push engine), and every `*.test.ts`. Claims that rest on them are marked not determined. No VerdantUI test was run, so "tested" below means a test file is named in `V:package.json:35`, not that it passed here.
- The repository has no README. Its own register marks "100% client-side runtime with zero external server" (`VUI-CLIENT-01`) as `open`: measured, never asserted (`V:model/ids.toml:354-357`).
- Holospace was read on `main` at `4c68e1c`, and pull request #34's two documents on its branch. No Holospace test was run for this study.
- Every budget and byte figure in sections 5 to 7 is a target or an estimate, and says so. None was measured.

## 3. What VerdantUI does

There is no Verdant daemon and no network of its own. The network is public HTTP services used as dumb stores, optional Node programs, and one WebRTC data channel.

### 3.1 Identity and naming

| | |
|---|---|
| What | One ECDSA P-256 key per browser profile, minted on first use with no step by the person. Name: `prism:[slug-]<fp8>`, fp8 the first 8 hex of SHA-256 over the public key's `{x,y}`, so a 32-bit binding. |
| Files | `V:src/engine/stitchKernelCustody.ts:1467-1523`, `V:src/engine/verdantRootIdentity.ts:59-96,377-492` |
| Needs | WebCrypto and IndexedDB. No server, no account. |
| Trusts | The browser's storage. The private key is extractable and kept as a JWK in IndexedDB `verdant-root-custody-v1`; it is not held in a worker. |
| Content addressing | Three unrelated schemes side by side: SHA-256 hex for capsules ("kappa" there is SHA-256, not BLAKE3, `V:stitchKernelCustody.ts:632-635`), `blake3:<hex>` for envelopes and events, and IPFS CIDs (sha2-256) for gateway blocks. No function maps one to another. |

### 3.2 The link as the introduction

| | |
|---|---|
| What | Everything two parties need to meet is carried in a URL fragment, which a browser never sends to a server. Own devices: `#sync=prism-sync-<hex>&handle=…`, a shared secret topic. Another person: `#contact-invite=<base64url card>`, a signed card answered by a signed card and a signed receipt. A helper (an agent): `#helper-invite=…` carrying a one-time drop-box key. |
| Files | `V:src/engine/verdantStitchSync.ts:1182-1196,2065-2069`; `V:src/engine/verdantAccessControl.ts:288-411,528-588`; `V:src/engine/verdantHelperOnboarding.ts:233-594` |
| Needs | Nothing but the link reaching the other party by any means. |
| Trusts | The sync link trusts whoever holds it: the topic is the only secret, presence on it is unsigned, and a peer's key is pinned on first sight (`V:verdantStitchSync.ts:1947-1969`). The contact card is verified in order: no steering field, schema, the ID matches the key, expiry, digest, signature. |
| Worth taking | A card is refused if it carries a `syncTopic`, `relayUrl`, `threadId` or `spaceId` (`V:verdantAccessControl.ts:343-392`): a link may introduce a person, never point the opener at a host or a room. |
| Not finished | The `prism/identity/4` device link (QR, six digits) is in the settings page but makes a throwaway identity held only in the page's state, with the request and reply moved by copy and paste (`V:src/components/DeviceSyncSection.tsx:250-306,1253-1385`); its checklist item is unchecked. |

### 3.3 The mailbox: a store that needs only fetch

| | |
|---|---|
| What | Each identity owns an Ed25519 IPNS name (`k51…`). To send, it overwrites its own record with one signed envelope; readers poll the names they follow. It is an outbox per sender, chained backwards by `prev`. |
| Files | `V:src/engine/verdantIpnsMailbox.ts:43-674`; codecs `V:src/engine/verdantOpenTransport.ts:563-1021` |
| Needs | `fetch` only. One outside service by default: `https://delegated-ipfs.dev` (`PUT` and `GET /routing/v1/ipns/<name>`). Reads race it with `dweb.link`, `trustless-gateway.link`, `inbrowser.link` and the app's own site (`V:src/engine/verdantGatewayRegistry.ts:115-151,370-518`). |
| Limits | Inline envelope 3,000 bytes; larger ones split into 4,800-byte parts under throwaway names; record validity 48 h; polled every 10 s while the tab is visible (`V:verdantStitchSync.ts:1169-1172`). |
| Trusts | No store. Each record's Ed25519 signature is checked against its name, then the envelope's P-256 signature over the BLAKE3 digest of its canonical JSON, its nonce and expiry; parts by SHA-256; two valid records at the same sequence fail closed. |
| What the store sees | Every name read or written, the caller's address, timing, the sender's ID and public key, the thread or helper ID it is for, the recipients' IDs, and profiles in clear. Not message bodies: those are sealed per recipient with HPKE (X25519, HKDF-SHA256, ChaCha20-Poly1305). |

### 3.4 The relay: ntfy.sh

| | |
|---|---|
| What | A public publish and subscribe service used as a topic bus. `DEFAULT_RELAY = 'https://ntfy.sh'` (`V:verdantStitchSync.ts:284`). |
| Needs | `fetch` to publish and to catch up, and `EventSource` on `/<topic>/sse` to listen (`V:verdantStitchSync.ts:1661-1760`). No WebSocket. |
| State | Retired for chat (`:1627-1641`); still the carrier for presence, space policy and WebRTC session descriptions, in clear and unsigned (`:588-609,1785-1806`). Removing it is an unchecked item of `V:docs/github-removal-checklist.md`. |
| What it sees | The topic, handles, IDs, public keys, device IDs, and session descriptions with local addresses. |

### 3.5 The direct path: one WebRTC data channel

| | |
|---|---|
| What | A data channel `verdant-kernel-v1` over which two tabs trade an inventory, pins and erasure-coded shards: `have`, `want`, `pin`, `shard`, `refuse`, then binary chunks of 16 KiB, paused above 1 MiB buffered. |
| Files | `V:src/engine/verdantHostingPeer.ts:198-398`; protocol `V:src/engine/stitchKernelCustody.ts:1174-1458` |
| Needs | WebRTC. `new RTCPeerConnection()` with no ICE servers (`V:verdantHostingPeer.ts:252,269`): no STUN, no TURN anywhere in the source, so a path exists only on the same machine or network. |
| Signalling | Pasted by hand as JSON in settings, or posted unsigned to the ntfy topic and answered by any tab on it. No trickle: it waits for gathering to end or 2,000 ms. |
| Trusts | Nothing received: a shard's length, index, capsule hash and payload SHA-256 are checked, then the rebuilt capsule against its SHA-256. |
| Not wired | `PeerLinkStateMachine` (`none → mailbox → upgrading → direct`, a failed upgrade keeps the mailbox; `V:verdantOpenTransport.ts:1058-1092`) has no caller. The idea is right and unused: start on the store, move to the direct path, never lose the store. |

### 3.6 Hosting by pieces

A capsule is cut by systematic Reed-Solomon into n shards of which any k rebuild it (shipped 4 of 8), each `shard-<i>.stch` an 80-byte header and a payload, both hashes SHA-256 (`V:stitchKernelCustody.ts:183-258`). Shards are static files on GitHub Pages, jsDelivr and raw.githubusercontent, or come from peers, and are kept in OPFS. `VerdantAnchorSwarm`, the registry of peers that hold things, has no caller in the files read.

### 3.7 Programs outside the tab

`scripts/verdant-open-peer.ts` (a private gateway, IPNS router and envelope mailbox with server-sent events, on `127.0.0.1:8787`), `verdant-host.ts` (a local static host with an MCP endpoint whose verification facts default to true), `verdant-webrtc-seeder.ts` (headless Chromium, to get a WebRTC stack on a server), `verdant-stitch-bridge.ts`, `mirror-publish.ts`. Each exists because a tab cannot listen on a port, keep running when closed, or read a disk. All are optional.

### 3.8 What its kernels decide

`V:app/src/VerdantUI/Relay.lex.tex` proves a decision table (`decideRelay`: assembled, checks passed, linked, audience, nonce unseen, within 60 s, scope granted; seven theorems). `Instance.lex.tex` proves same-ID sync is allowed and cross-ID sync refused. The proofs cover the tables, not the checks: the host passes each fact in, and in `verdant-host.ts:654-663` each defaults to true. Helper and roster rules are proved in `Grants.lex.tex` but enforced in plain TypeScript with no kernel route. The decisions that matter most to networking (who may connect, what goes through a third party) are not kernel words there.

### 3.9 What it does not have

No tunnelling of TCP or HTTP for other programs, no exposing of a local server to another device beyond a Node host bound to `0.0.0.0`, no guest networking, no NAT traversal, no Content Security Policy on its page, no signed live-update manifest, and no push sender in the files read.

## 4. What a tab can do of each, and what Holospace already has

A page cannot open a raw socket, listen on a port, or run when closed. It has `fetch`, `EventSource`, WebSocket, WebRTC and, in some engines, WebTransport.

| Mechanism | In a tab | Holospace today (`main`, 4c68e1c) | Gap |
|---|---|---|---|
| Identity with no account | yes | Prism ID in the frame; devices linked by a link and six digits (`test/devices.browser.test.mjs`); keys not handed to page script | none for own devices; no identity for a guest who has no Prism ID yet |
| A link as the introduction | yes | a Prism app shared by its link and re-proved in a fresh browser in 1.8 to 4.8 s (`test/share-reprove.browser.test.mjs`); nothing for a live session with another person | an invite |
| A store reached by fetch | yes | the relay as a setting, default ntfy.sh, sealed and signed (`relay.mjs`); kappa-registry and IPFS by label, opt-in | the relay is listened to by WebSocket, so only hosts fixed in the page policy can be one |
| IPNS mailboxes | yes | refused by decision D10: no IPNS, mutable heads stay on the person's devices | stays refused unless the owner reopens it |
| Direct path | yes, WebRTC | `device-sync.mjs`: every signal sealed and signed, the signature covering the DTLS fingerprint; objects up to 4 MiB in 48 KiB parts; 10 s then fall back to the relay; no STUN unless set | own devices only, whole objects only, no streams |
| Across networks | only with STUN, and for some networks a relaying server | off by default | a default, and a word that decides it |
| Verify on arrival | yes | the admission kernel (HK-02): kept only if the bytes are their BLAKE3 label | none; Holospace is stricter than VerdantUI here |
| Have and want | yes | `share(label)` pushes; `agent-move.mjs` fetches a suspended session's objects on first touch | no general "want this label" over the channel |
| Who may connect | a decision | "No holospace kernel decides which devices may sync" (`hosts/web/README.md`, the `device-sync.mjs` entry); the Prism ID model decides who is a device | a word |
| Streams to a port | yes, over a data channel | previews relay each request from an origin's service worker to the tab (`preview-host.mjs`); a guest's connections arrive in the page as frames and are answered as HTTP on port 80 from a mirror (`machine-net.mjs`); a container's network is loopback only (`network.mjs`) | nothing carries a stream to another device |
| Tasks to another device | yes | capsules, inbox, suspended sessions (HK-34 `delegate`, proved) | rides on whole-object sync; fine |
| An outside agent over a peer | yes | HK-28 `bridge` already has `channel: peer`; only loopback is built | a stream |
| Raw sockets for a guest | no | none | needs a program outside a tab, or a relay |
| Hosting by pieces | yes | decided as an adaptation (D11), not built | not needed for the recommended option |

The pattern: Holospace is ahead of VerdantUI on what is sealed, signed, verified and policed, and behind it on reach. VerdantUI connects to other people and treats the store as the floor under the direct path; Holospace connects only the person's own devices.

## 5. Four ways to integrate it

Each word below is a proposal. IDs are provisional: `main` runs to HK-71, an unmerged voice branch uses HK-70 and HK-72 to HK-74 (with a word named `relay` and one named `turn`), and pull request #34 proposes HK-75 to HK-82 (with a word named `link`). So the names here avoid `relay`, `turn` and `link`, and numbers start at HK-83.

### Option A. Put a word over what exists

- The person sees: "Open on another device" (the existing device link, shown as a QR code and a link) and "Share" (the existing publish by label, re-proved on open). Nothing live.
- Runs where: as today. `device-sync.mjs` asks one new word before a session and before an object leaves.
- Words: HK-83 `peer` only.
- Cost: no new transport code; the word's kernel is opened on first use.
- Policy: unchanged.
- Stays impossible: another person in a live session, a preview from another device, a path across networks by default, streams of any kind.
- Worth: closes the one hole (no kernel decides who syncs) and nothing else. It is Phase 1's first step in any option.

### Option B. One link (recommended)

- The person sees four things, all in words a Cursor user knows: **Open on another device** (a QR code and a link), **Share** (a link; whoever opens it sees the project, read only, live), **Open preview on another device**, **Run in the background on another device** (exists). No peer ID, port, protocol, relay or server is named in the interface. One status word appears beside a connection: "direct" or "relayed".
- Runs where: all in the tab. One module (call it the link) owns the only `RTCPeerConnection` in the shell. A session carries two frame kinds: `want` and `have` of an object by label, and `open`, `data`, `close` of a numbered stream to a named port. Meeting: the existing relay, sealed and signed, listened to by `EventSource` over https as VerdantUI does, so any relay host is admitted by the policy's existing `https:` and the fixed host list can go. Direct path: WebRTC with trickle, on the local network first; across networks with a STUN server only when the `carry` word allows; if no direct path opens, the relay carries the same sealed frames, and the interface says "relayed".
- What falls out, with no mechanism of its own:

  | Feature | On the link |
  |---|---|
  | Device sync | `want` by label between the person's devices |
  | Open on another device | a session, then `want` of the project's root label, files fetched on first touch |
  | Share a project | the same, with the party a guest and the answers narrowed by `serve` |
  | Live preview on another device | a stream to the port; the other device's preview origin and service worker are unchanged, only the tab's answer comes over the link |
  | Background agents, inbox, moving sessions | capsules and snapshots are objects (HK-34 stays the decision) |
  | Index, memo and knowledge between devices | objects (HK-32, HK-37, HK-68 stay the decisions) |
  | An outside agent on a paired device | a stream, admitted by HK-28's existing `peer` channel |
  | A guest reaching a guest or a port on another device | a stream from `machine-net.mjs`'s frames (Phase 3) |

- Words: HK-83 `peer`, HK-84 `carry`, HK-85 `serve`; arrival stays HK-02 `admission`; HK-86 `reach` in Phase 3. Section 6 specifies them.
- Cost (estimates, to be measured): first visit, 0 bytes. On first use, a net kernel of about the size of the smallest kernel today (1.93 MB raw for the root kernel; compressed size to be measured) and a link module in the tens of kilobytes; `device-sync.mjs` and `relay.mjs` are 27 KB raw together today and are mostly replaced, not added to.
- Policy: no directive widens. One may narrow: `wss://ntfy.sh` and the fixed relay host can leave `connect-src` once listening is by `EventSource`. This rests on the frame's own relay client, which is stitch's and speaks WebSocket today; if that cannot change, the policy stays exactly as on `main` and a relay on another host stays a release. WebRTC is not governed by a meta policy, so the `carry` word and a test that only one module constructs a connection are the control.
- Stays impossible: a closed tab does nothing, so the sharer's tab must be open (a published snapshot by label is the fallback and exists); raw sockets to the internet; a direct path on networks that block UDP (the relay carries it, slowly); delivery to a device that is offline (see option C).

### Option C. Join Verdant's network as it is

- The person sees the same as B, plus messages and shares that arrive while the other side is offline, and projects kept alive by other tabs.
- Runs where: tab plus public IPFS services. Adopt `verdant/envelope/2`, IPNS mailboxes on `delegated-ipfs.dev`, STCH shards and the hosting peer protocol, so a Holospace tab is a Verdant peer.
- Words: B's, plus a word for publishing to a public mutable name and one for holding other people's shards.
- Cost: hand-written IPNS, CAR and CID codecs (VerdantUI's are 39 KB of source), a Reed-Solomon codec, a second hash (SHA-256 beside BLAKE3, by the D11 wrapper), and a 10 s poll that cannot meet a one-second budget.
- Policy: unchanged (`https:` covers the gateways), but every read and write tells a public service who talks to whom.
- Conflicts: decision D10 (no IPNS); the store sees sender, recipients and timing; its envelope check never ties the sender's ID to the key in the mailbox path (`V:verdantIpnsMailbox.ts:576`), which would have to be fixed first.
- Worth: only the offline delivery, and that only if the owner reopens D10. Left as a question, not built on.

### Option D. An exit, for raw sockets

- The person sees `apt install` and `ssh` work in the Linux guest.
- Runs where: a program outside a tab opens the socket. Either the person's own (the optional bridge program that already exists for local MCP servers, extended to dial out) or a relay somebody hosts (WebSocket to TCP).
- Words: B's plus HK-86 `reach`.
- Cost: a program to install, or a hosted relay that sees every destination and, for anything not TLS, every byte.
- Conflicts: "nothing to install" for the first, "no server of ours" for the second.
- Worth: only as an optional end of B's streams. B's stream is the tunnel; D adds a far end that is not a browser. Nothing in B waits on it.

### Recommendation

B, with A as its first step and D's far end as an optional, separately decided last step. Reasons:

1. Least machinery for most reach: one session type and two frame kinds give eight features, five of which exist today as separate code paths over whole-object sync.
2. It is VerdantUI's own unfinished design, finished: the state machine that starts on the store and upgrades to the direct path is written there and never called.
3. It keeps what Holospace already does better: signals sealed and signed with the fingerprint bound, admission by label, a relay that is a setting.
4. It closes a real hole on `main`: no kernel decides who may sync or what leaves through a third party.
5. It conflicts with no standing decision. C conflicts with D10; D with the first non-negotiable.

## 6. The words, specified

Each is a rule table in the repository's own form (`holospace/kernel-spec/1`, rendered by `tools/kernel-words/kgen.py`): the first rule that matches answers. They belong to a new kernel opened on demand, `model/network/networking/`, so a first visit pays nothing and the agent kernel, which three open pull requests rebuild, is left alone. Whether that is a new kernel or the work kernel is the owner's (Q3 of the prompt).

### HK-83 `peer`: whether a session with another tab is opened

Closes the hole named in section 4. Asked before a session is offered or answered.

| Field | Values | Means |
|---|---|---|
| party | device, guest, granted, stranger | one of the person's own devices by the Prism ID log; someone holding a live invite; an identity the person granted (D13); anyone else |
| proof | valid, invalid, none | whether the session description is signed, the signature covers its DTLS fingerprint, and it checks under the key the party is known by (the ID's log, the invite's key, the grant's full fingerprint) |
| invite | none, live, spent, expired | the state of the invite a guest presents |
| fresh | yes, no | within two minutes and never seen |
| privacy | open, private, local | the holospace's class |
| asker | person, agent | who began it |

Outcomes: `open`, `ask`, `refuse`.

1. when party is stranger then refuse
2. when proof is invalid then refuse
3. when proof is none then refuse
4. when fresh is no then refuse
5. when privacy is local then refuse
6. when party is guest and invite is spent then refuse
7. when party is guest and invite is expired then refuse
8. when party is guest and invite is none then refuse
9. when party is guest and privacy is private then refuse
10. when asker is agent then ask

Otherwise `open`.

Guarantees: never when party is stranger then open; never when proof is invalid then open; never when proof is none then open; never when fresh is no then open; never when privacy is local then open; never when party is guest and invite is spent then open; never when party is guest and privacy is private then open; never when asker is agent then open; always when party is device and proof is valid and fresh is yes and privacy is open and asker is person then open.

Planted defect: rule 3 removed, so an unsigned session opens. Body test: a session whose description's fingerprint differs from the signed one is never opened.

### HK-84 `carry`: by which path a frame travels

Asked when a path is chosen and whenever it changes. It is the only control on STUN, since the page policy does not govern WebRTC.

| Field | Values | Means |
|---|---|---|
| path | local, reflexive, store | a direct path on the same machine or network; a direct path found with a STUN server; the relay carrying the frames |
| sealed | yes, no | whether every frame is sealed to the party before it leaves |
| stun | off, on | whether the person's setting allows a STUN server |
| store | off, on | whether the person's setting allows a relay |
| pack | none, open, private, local | the most private class of what the frame carries |

Outcomes: `direct`, `relayed`, `refuse`.

1. when pack is local then refuse
2. when sealed is no then refuse
3. when path is store and store is off then refuse
4. when path is reflexive and stun is off then refuse
5. when path is store then relayed

Otherwise `direct`.

Guarantees: never when pack is local then direct; never when pack is local then relayed; never when sealed is no then relayed; never when sealed is no then direct; never when path is store and store is off then relayed; never when path is store then direct; never when path is reflexive and stun is off then direct; always when path is local and sealed is yes and pack is open then direct.

Planted defect: rule 2 removed, so an unsealed frame goes to the relay. Body test: with both settings off and no local path, nothing is sent to any host (network log empty). A relaying TURN server has no value in this table, so the body never configures one. If the owner allows one (Q2), it is added as its own `path` value answered `relayed`, never folded into `reflexive`.

### HK-85 `serve`: what a request over a session is given

Asked for every `want` and every stream `open` that arrives.

| Field | Values | Means |
|---|---|---|
| party | device, guest, granted | who asks, as `peer` admitted them |
| kind | object, stream | a label, or a stream to a port |
| within | yes, no | whether the label is reachable from a root the person shared with this party, or the port is one they shared with it |
| mode | read, write | whether the request only reads |
| privacy | open, private, local | the class of the thing asked for |
| secret | no, yes | whether it is, or names, a sealed secret or the settings blob |

Outcomes: `give`, `refuse`.

1. when secret is yes then refuse
2. when privacy is local then refuse
3. when within is no then refuse
4. when party is guest and mode is write then refuse
5. when party is guest and privacy is private then refuse
6. when party is granted and mode is write then refuse

Otherwise `give`.

Guarantees: never when secret is yes then give; never when privacy is local then give; never when within is no then give; never when party is guest and mode is write then give; never when party is guest and privacy is private then give; never when party is granted and mode is write then give; always when party is device and within is yes and privacy is open and secret is no then give.

Planted defect: rule 3 removed, so a guest is given a label outside what was shared. Body test: a guest who asks for a label it learned elsewhere, valid and present in the store, is refused; "within" is computed by walking the shared root, never taken from the request.

### HK-86 `reach` (Phase 3): where a connection from a guest or a container goes

| Field | Values | Means |
|---|---|---|
| to | loopback, mirror, peer, internet | this container; a file of the machine's pinned mirror; a port another of the person's devices shared; any other host |
| session | open, none | whether a session to that device is open |
| exit | none, own | whether the person runs and paired an exit program |
| host | granted, ungranted | whether the person granted this host |
| tls | yes, no | whether the connection is TLS from the guest's end |

Outcomes: `local`, `mirror`, `stream`, `exit`, `refuse`.

1. when to is loopback then local
2. when to is mirror then mirror
3. when to is peer and session is open then stream
4. when to is peer then refuse
5. when host is ungranted then refuse
6. when exit is none then refuse
7. when tls is no then refuse

Otherwise `exit`.

Guarantees: never when to is internet and exit is none then exit; never when host is ungranted and to is internet then exit; never when to is internet and tls is no then exit; never when to is peer and session is none then stream; always when to is loopback then local.

Planted defect: rule 5 removed, so a guest reaches an ungranted host through the exit. This word is specified so the tab-to-tab half can be built; its `exit` outcome is built only on the owner's answer to Q7.

### No new word needed

| Decision | Word that already decides it |
|---|---|
| Whether arriving bytes are kept | HK-02 `admission`: only as their BLAKE3 label |
| Whether a task goes to another device, and its result is kept | HK-34 `delegate` |
| Whether an outside agent's call over a peer is admitted | HK-28 `bridge`, `channel: peer` |
| Whether an index, memo or knowledge object goes | HK-32, HK-37, HK-68 |
| Whether an agent may use a network tool at all | HK-27 `tool`, class network |
| A fetch from the tab to a host | HK-23 `egress` |

## 7. Budgets, as targets

None is measured. Each is measured in the page with `performance.mark` at the named points, median of at least 20 runs, in Chromium, Firefox and WebKit, with the machine and network stated.

| What a person waits for | Target | From, to |
|---|---|---|
| Connect to a device on the same network, both tabs open | 1,000 ms | the click, to the channel open |
| Connect across networks with STUN | 3,000 ms | the same |
| Give up on a direct path and say "relayed" | 4,000 ms (10,000 ms today) | the click, to the first frame over the relay |
| First file of a shared project shown | 1,000 ms after the channel opens | channel open, to the first file's bytes admitted |
| A preview's first response from another device, same network | 500 ms after the channel opens; then 30 ms over the same request made locally | request sent by the service worker, to its response head |
| A kernel decision, kernel open | 1 ms (0.05 to 0.11 ms measured for other words) | ask, to answer |
| First-visit bytes added | 0 | `measure-cold.mjs` |

VerdantUI's own figures give two things to avoid: waiting 2,000 ms for gathering before sending a description, and a 10 s poll.

## 8. Risks and what is not known

1. The frame's relay client is stitch's and listens by WebSocket. Listening by `EventSource` may need a change upstream. Until it is checked, the policy narrowing in option B is a hope, not a plan; the fallback is the policy as on `main`.
2. Whether ntfy's server-sent events and message size limits carry a sealed session description within the budget was not measured.
3. Networks that block UDP leave only the relay, and a relay built for notifications is slow for a preview. A relaying TURN server would fix that and is a server somebody runs: Q2.
4. A guest has no Prism ID. An invite must carry a key the guest's tab can prove itself under without an account; the design uses a one-time key in the link's fragment. That a fragment never reaches a server is true of browsers; that it is not kept in history or by a messaging app that expands links is not.
5. The preview zone's domain is still unnamed (D2). A preview on another device needs a zone both devices can load.
6. WebKit here is Playwright's build on Windows; Safari's WebRTC on a phone, which is the device "open on another device" most often means, is untested.
7. HK numbers and the kernel the words live in depend on what lands first among #26, #34, #38 and the voice branch.

## 9. Sources

VerdantUI at `3dd8b6dd5fe4bb7a21bae479358ce1ae4d60a6fe`: `src/engine/verdantOpenTransport.ts`, `verdantStitchSync.ts`, `verdantIpnsMailbox.ts`, `verdantGatewayRegistry.ts`, `verdantAnchorSwarm.ts`, `verdantHostingPeer.ts`, `stitchKernelCustody.ts`, `verdantEnvelopeV2.ts`, `verdantEncryptedChat.ts`, `verdantAccessControl.ts`, `verdantHelperOnboarding.ts`, `verdantRootIdentity.ts`, `verdantIdentityV4.ts`, `verdantLiveChannel.ts`, `verdantLiveUpdater.ts`, `verdantPushClient.ts`, `verdantBulkTier.ts`; `src/components/DeviceSyncSection.tsx`; `src/host/verdantHoloHost.ts`; `scripts/verdant-open-peer.ts`, `verdant-host.ts`, `verdant-webrtc-seeder.ts`, `verdant-stitch-bridge.ts`, `mirror-publish.ts`; `app/src/VerdantUI/Relay.lex.tex`, `Protocol.lex.tex`, `Mirror.lex.tex`, `Instance.lex.tex`, `Grants.lex.tex`; `model/ids.toml`, `model/owner-decisions.json`, `docs/owner-decisions.md`, `docs/github-removal-checklist.md`, `docs/bootstrap-manifest.json`, `docs/generated/service-pins.json`, `package.json`, `index.html`, `vite.config.ts`.

Holospace at `4c68e1c`: `AGENTS.md`, `docs/KERNELS.md`, `docs/CURSOR-PARITY.md`, `docs/WEBCONTAINERS-PARITY.md`, `docs/cursor-parity-sources/verdant-foundry-notes.md`, `hosts/web/README.md`, `hosts/web/relay.mjs`, `hosts/web/device-sync.mjs`, `hosts/web/machine-net.mjs`, `hosts/web/space.html`, `hosts/web/test/specs/{egress,delegate,bridge,publish,isolation,capability-gate}.json`, the four `model/ids.toml`. Pull request #34's branch: `holo-build-cursor-replacement-prompt.md`, `docs/CURSOR-CAPABILITY-MAP.md`.
