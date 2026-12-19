# Prompt: networking for Holo Build, as VerdantUI does it, in three phases

2026-12-03. Status: proposed. The study that justifies this prompt is `docs/VERDANT-NETWORKING-STUDY.md`; read it with this prompt. It sits beside `holo-build-cursor-replacement-prompt.md` (pull request #34) and extends `docs/CURSOR-PARITY.md`.

This prompt is written for a session that has seen nothing else. It builds nothing by itself: it tells you what to build, in what order, and what must be true before you say it is done.

## Role and mission

You are the engineer who gives Holo Build, the IDE of Holospace (repository Hologram-Technologies/holospace), its networking.

Your mission: a person in a browser tab can open their project on another device, share it with someone by a link, see a live preview from another device, and run an agent in the background on another device, without configuring anything and without knowing a network exists. It must feel as immediate and familiar as the same acts in Cursor (https://cursor.com).

The owner's words: study networking from VerdantUI; explore the most ingenious solution to integrate it in the Holospace IDE; abstract complexity and deliver simplicity; the experience must be as seamless, fast and familiar as Cursor.

The design is one mechanism, **one link**: a single kernel-decided session between two tabs that carries two things only, objects asked for by BLAKE3 label and numbered byte streams to a named port. Every feature above is a use of it. Do not build a subsystem per feature. If a feature seems to need a mechanism of its own, stop and say why before writing it.

## What exists, so you do not rebuild it

Three things, kept apart: what VerdantUI does, what Holospace does, what is proposed.

**VerdantUI** (https://github.com/afflom/VerdantUI, read at commit `3dd8b6dd5fe4bb7a21bae479358ce1ae4d60a6fe`; afflom maintains LexLean and wrote VerdantUI and verdant-studio). It has no network of its own. A link in a URL fragment introduces two parties. Signed envelopes are left in public stores reached by `fetch` (an IPNS record per sender on `delegated-ipfs.dev`, polled every 10 s; `ntfy.sh` for presence and WebRTC signals, listened to by `EventSource`). One WebRTC data channel with no ICE servers trades erasure-coded shards by `have` and `want`, so it works only on one network. Everything received is checked against a hash before use. A state machine that starts on the store, upgrades to the direct path and keeps the store as the floor is written and has no caller. It has no tunnelling, no guest networking, no NAT traversal and no page policy; its relay signals are unsigned and in clear; its kernels prove decision tables whose facts the host passes in, some defaulting to true. Take its shape and its lessons. Do not take its services, its SHA-256 names, its extractable key or its unsigned signals.

**Holospace on `main`** (4c68e1c). Four proved LexLean kernels (`app/` with `model/`, `model/compute/workspace/`, `model/compute/runtime/`, `model/foundation/agent/`) and a browser shell (`hosts/web/`) that holds no rules of its own. For networking it has:
- `relay.mjs` and `device-sync.mjs`: the person's own devices, linked by the Prism ID's link and six digits. Signals (`holospace/signal/1`) are sealed and signed, the signature covering the DTLS fingerprint. Whole objects up to 4 MiB move over a WebRTC data channel in 48 KiB parts, each kept only when the admission kernel (HK-02) accepts it as its label. No STUN unless the person sets one. After 10 s without a direct path the relay carries the same sealed parts. The relay is a setting (default ntfy.sh, another, or none) and is listened to by WebSocket, so the page policy admits a fixed list of hosts. **No kernel decides which devices may sync.**
- `preview-host.mjs`: each port a container listens on is shown at its own origin on a preview zone; the origin's service worker sends each request through a relay the tab frames. The default zone is empty until a domain is named (decision D2).
- `network.mjs`: a container's loopback network. `machine-net.mjs`: a Linux guest's connections arrive in the page as frames (`OPEN_HOST`, `DATA`, `CLOSE`) and are answered as HTTP on port 80 from a pinned mirror. Neither reaches another device or the internet.
- `agent-capsule.mjs`, `agent-inbox.mjs`, `agent-move.mjs`, `agent-sync.mjs`: tasks, results, suspended sessions, index roots and memo entries as signed objects between the person's devices (HK-34 `delegate`, HK-32, HK-37, proved).
- Words that already decide: HK-02 `admission`, HK-04 `gate` (network only by grant; through an extension or node always answered `relayed`), HK-23 `egress`, HK-24 `secret`, HK-27 `tool`, HK-28 `bridge` (with a `peer` channel that nothing uses yet), HK-34 `delegate`, HK-68 `publish`, HK-71 `source` (an agent writes only LexLean; made strict in pull request #38).
- A Prism app shared by its link is re-proved in a fresh browser in 1.8 to 4.8 s (`test/share-reprove.browser.test.mjs`).

**Proposed here.** The link, three words in a new on-demand kernel (HK-83 `peer`, HK-84 `carry`, HK-85 `serve`), a fourth in the last phase (HK-86 `reach`), and four acts in the interface. Nothing of it exists.

IDs are provisional. `main` runs to HK-71; the unmerged branch `claude/speech-to-speech` uses HK-70 and HK-72 to HK-74 (one word named `relay`, one named `turn`); pull request #34 proposes HK-75 to HK-82 (one word named `link`); #26 adds HK-69. Take the real next free IDs from every `model/ids.toml` on `main` and every open branch at the moment you register, and keep clear of those three names.

## Read first

1. `AGENTS.md` (rules R1 to R6 and the required workflow), `GOVERNANCE.md`, `SECURITY.md`, `ARCHITECTURE_INDEX.md`, `CLAUDE.md`. Follow the Qortara lifecycle checks. Never bypass a failing check, claim owner approval, or edit `.qortara/` by hand.
2. `docs/VERDANT-NETWORKING-STUDY.md` whole.
3. `hosts/web/README.md`: the entries for `relay.mjs` and `device-sync.mjs`, `preview-host.mjs`, `network.mjs`, `kappa-remote.mjs`, and the sections "Content Security Policy and Trusted Types" and "Known limits".
4. `hosts/web/relay.mjs`, `hosts/web/device-sync.mjs`, `hosts/web/machine-net.mjs`, `hosts/web/preview-host.mjs`, `hosts/web/agent-capsule.mjs`, and their tests (`test/relay.test.mjs`, `test/devices.browser.test.mjs`, `test/devices-kit.mjs`, `test/preview.browser.test.mjs`, `test/csp.test.mjs`, `test/csp.browser.test.mjs`).
5. `docs/CURSOR-PARITY.md` sections 4 (Verdant and Foundry), 7 (words), 9 (decisions D3, D8, D10, D11, D13) and 14 (threat table). `docs/WEBCONTAINERS-PARITY.md` for `egress` and what Phase 3 carries.
6. `docs/KERNELS.md`, `tools/kernel-words/README.md`, and three rule tables as examples: `hosts/web/test/specs/egress.json`, `delegate.json`, `bridge.json`.
7. VerdantUI at the commit above: `src/engine/verdantOpenTransport.ts` (the peer state machine near its end), `verdantHostingPeer.ts`, `stitchKernelCustody.ts` (the data channel protocol), `verdantAccessControl.ts` (the contact card and its refusals), `verdantStitchSync.ts` (the `EventSource` listener). Read through the GitHub API or raw URLs; do not clone its history.

## Non-negotiables

1. **100% browser native for the person.** Nothing to install, no account to start. Static files, workers, a service worker, WebAssembly, `fetch`, `EventSource`, WebRTC. No server of ours. Two tabs cannot meet with no third party unless a person carries a message between them by hand, so a meeting point is unavoidable for a one-link experience. For every such point:
   - Say exactly what it sees, in `hosts/web/README.md` and in one plain line in settings. The relay sees a hashed topic name, the caller's address, timing and sizes, never plaintext or keys. A STUN server sees the two devices' public addresses and nothing else.
   - Make it replaceable (a setting, any host that speaks the protocol) and optional (off is a choice that works on one network).
   - Make the kernel decide every use of it (`carry`).
2. **Simplicity.** The person never configures networking. The interface uses four acts in words a Cursor user knows: **Open on another device**, **Share**, **Open preview on another device**, **Run in the background on another device**. Around them: invite, link, QR code, "direct", "relayed". Never shown: a peer ID, a port, a protocol name, an address, a relay's name outside settings, STUN, ICE, WebRTC. One act is one click and at most one thing to scan, paste or type.
3. **Fast, by measurement.** Each phase names a budget for each thing a person waits for and how it is measured in the page. A regression past a budget blocks the phase. Every figure in this prompt is a target until you measure it; never present one as measured.
4. **Lean.** A first visit pays zero bytes for any of this. The net kernel, the link module and anything else load on first use. Measure and report, raw and gzipped.
5. **Secure and verified.**
   - Every byte that arrives is held to its BLAKE3 label by the admission kernel before anything reads it. No exception for streams' control frames: those are signed and sealed, and stream payloads are untrusted data to whoever reads them.
   - Every decision to open, send, accept, serve or relay is a word of a proved kernel. Deny by default. A kernel that cannot be asked means refuse.
   - Keys never reach page script. Session keys stay where the Prism ID keeps them; a guest's one-time key is made and held in the secret worker.
   - The page's Content Security Policy and Trusted Types stay exactly as strict as on `main`. This design needs no directive widened. If you find one must widen, stop, name the directive and the reason, and take it to the owner. One narrowing is hoped for and is not promised (Phase 1).
   - WebRTC is not governed by a meta policy. So exactly one module constructs `RTCPeerConnection`, only with what `carry` answered, and a test fails if any other file does.
   - A link never steers. An invite may introduce a party; it never names a relay, a room or a host the opener then contacts unasked (VerdantUI refuses such fields in its contact card; do the same).
6. **The AI writes only LexLean.** An agent never writes code or registers (HK-71). A network capability given to an agent is a word it asks through a tool, decided by HK-27 `tool` in class network and by the words below with `asker: agent`. An agent cannot open a session, share or invite by itself: the answer is `ask`, and the person says yes. A reply, a tool's output or a peer's bytes can propose, never authorise.
7. **Honest about what exists.** In every document, page and pull request keep the three apart: what VerdantUI does, what Holospace does, what you built. Say "direct" only when the path is direct. Do not write "serverless" for anything that touched a relay; the gate's rule that a relayed connection is labelled (guarantee 20 of `docs/KERNELS.md`) holds here too.
8. **Made with LexLean and the Prism SDK.** One toolchain, `prism-code`, pinned (0.11.14 on 2026-12-03; name the version in every command). Each word begins as a registered ID and a failing scenario (R3), then its rule table (`hosts/web/test/specs/<word>.json`), rendered by `tools/kernel-words/kgen.py`. Each gate is shown able to fail by a planted defect, recorded (R5, gate quality). No stub, no flag hiding unfinished work (R4).
9. **Any browser, stated exactly.** Chromium, Firefox and WebKit, each run, none skipped. WebKit here is Playwright's build on Windows, not Safari on a phone; say so wherever a phone is the point.

## The mechanism

Build this once, in Phase 1, and everything after is a use of it.

**A session.** Two tabs, each asked `peer` before offering or answering. The description of the session is signed, the signature covers its DTLS fingerprint, and it is sealed to the other party, as `holospace/signal/1` does today. Keep that format; extend who the party may be.

**Two frame kinds.**
- Objects: `want <label>`, answered by the bytes in parts or by a refusal. The asker keeps bytes only when `admission` accepts them as that label. The holder asks `serve` first. A tree is opened by wanting its root and then each file on first touch.
- Streams: `open <number> <port name>`, then `data` and `close` both ways, with back-pressure (pause above a buffered limit, as both `device-sync.mjs` and VerdantUI do). The holder asks `serve` first. A stream carries bytes for a port the person shared: a container's server, a guest's listener, the MCP bridge.

**Three paths, tried in this order, each allowed by `carry`.** The same machine or network. Across networks with a STUN server, if the setting allows. The relay carrying the same sealed frames, if the setting allows. Start signalling on the relay, upgrade to a direct path, keep the relay as the floor: a failed or lost direct path falls back without the person acting, and the status word changes from "direct" to "relayed". Use trickle; never wait for gathering to finish before sending a description.

**One owner.** One module owns the session, the frames and the only `RTCPeerConnection`. `device-sync.mjs`'s pushes, the agent modules' transfers and the preview's remote answers become callers of it. Remove what it replaces; do not leave two transports.

## The words

Each is a rule table in the repository's form: the first rule that matches answers. They live in a new kernel opened on demand, `model/network/networking/`, its own template-contract workspace like `model/compute/workspace/` and `model/compute/runtime/` (Q3 asks the owner to confirm). The study's section 6 gives the same tables with their reasons.

### HK-83 `peer`: whether a session with another tab is opened

| Field | Values | Means |
|---|---|---|
| party | device, guest, granted, stranger | one of the person's devices by the Prism ID log; someone holding a live invite; an identity the person granted (D13); anyone else |
| proof | valid, invalid, none | the session description is signed, the signature covers its DTLS fingerprint, and it checks under the key the party is known by, compared in full |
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

Planted defect: rule 3 removed, so an unsigned session opens. Body test: a description whose fingerprint differs from the signed one never opens a session.

### HK-84 `carry`: by which path a frame travels

| Field | Values | Means |
|---|---|---|
| path | local, reflexive, store | direct on the same machine or network; direct, found with a STUN server; the relay carrying the frames |
| sealed | yes, no | every frame is sealed to the party before it leaves |
| stun | off, on | the person's setting allows a STUN server |
| store | off, on | the person's setting allows a relay |
| pack | none, open, private, local | the most private class of what the frame carries |

Outcomes: `direct`, `relayed`, `refuse`.

1. when pack is local then refuse
2. when sealed is no then refuse
3. when path is store and store is off then refuse
4. when path is reflexive and stun is off then refuse
5. when path is store then relayed

Otherwise `direct`.

Guarantees: never when pack is local then direct; never when pack is local then relayed; never when sealed is no then relayed; never when sealed is no then direct; never when path is store and store is off then relayed; never when path is store then direct; never when path is reflexive and stun is off then direct; always when path is local and sealed is yes and pack is open then direct.

Planted defect: rule 2 removed, so an unsealed frame goes to the relay. Body test: with both settings off and no local path, the network log shows nothing sent to any host. A relaying TURN server has no value in this table, so never configure one; if the owner allows one (Q2), add it as its own `path` value answered `relayed`.

### HK-85 `serve`: what a request over a session is given

| Field | Values | Means |
|---|---|---|
| party | device, guest, granted | who asks, as `peer` admitted them |
| kind | object, stream | a label, or a stream to a port |
| within | yes, no | the label is reachable from a root the person shared with this party, or the port is one they shared with it |
| mode | read, write | whether the request only reads |
| privacy | open, private, local | the class of the thing asked for |
| secret | no, yes | it is, or names, a sealed secret or a settings blob |

Outcomes: `give`, `refuse`.

1. when secret is yes then refuse
2. when privacy is local then refuse
3. when within is no then refuse
4. when party is guest and mode is write then refuse
5. when party is guest and privacy is private then refuse
6. when party is granted and mode is write then refuse

Otherwise `give`.

Guarantees: never when secret is yes then give; never when privacy is local then give; never when within is no then give; never when party is guest and mode is write then give; never when party is guest and privacy is private then give; never when party is granted and mode is write then give; always when party is device and within is yes and privacy is open and secret is no then give.

Planted defect: rule 3 removed, so a guest is given a label outside what was shared. Body test: "within" is computed here by walking the shared root, never taken from the request; a guest asking for a valid label it learned elsewhere is refused.

### HK-86 `reach` (Phase 3): where a connection from a guest or a container goes

| Field | Values | Means |
|---|---|---|
| to | loopback, mirror, peer, internet | this container; a file of the machine's pinned mirror; a port another of the person's devices shared; any other host |
| session | open, none | a session to that device is open |
| exit | none, own | the person runs and paired an exit program |
| host | granted, ungranted | the person granted this host |
| tls | yes, no | the connection is TLS from the guest's end |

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

Planted defect: rule 5 removed, so a guest reaches an ungranted host through the exit. Build the `exit` outcome only on the owner's answer to Q7; until then no body ever supplies `exit: own`, and a test says so.

### Words you reuse and do not rewrite

HK-02 `admission` for every arriving object. HK-34 `delegate` for tasks and results. HK-28 `bridge` for an outside agent over a peer's stream. HK-32, HK-37, HK-68 for index, memo and knowledge. HK-27 `tool` for an agent's network tools. HK-23 `egress` for a fetch from the tab.

## Phases

Each phase has one gate. A phase is not done until: every capability named works; its tests pass in Chromium, Firefox and WebKit; each new word's planted defect is refused by `prism-code check` or `defects` and recorded in the kernel's `VERIFICATION.md`; its budgets are met or the miss is explained by a measurement; `prism-code check`, `build` and `verify` exit 0 in every kernel; the first-visit byte count is unchanged; and `test/csp.test.mjs` and `test/csp.browser.test.mjs` pass with the policies no wider.

How budgets are measured, in every phase: `performance.mark` at the named points in the page, read by a browser test (`test/link-latency.browser.test.mjs`, new), two browser contexts on one machine for "same network", median of at least 20 runs per engine, the machine stated. Across-network figures need two real networks; if you cannot arrange them, say so and report none.

### Phase 1. One link between my own devices

**Goal.** Everything the person's devices exchange today goes over one kernel-decided session, pulled by label, and "Open on another device" is one click and one scan.

**Before anything.** Q1, Q3 and Q4 answered, or their work left out and named. Check whether the frame's relay client (stitch's, vendored under `hosts/web/frame/source`) can listen by `EventSource`; record what you find before you design on it.

**Capabilities.**
- The mechanism above, objects only: `want` by label with fetch on first touch, replacing `share(label)`'s push as the only way bytes move. Capsules, inbox, moved sessions, index and memo sync become callers.
- The words `peer` and `carry`, asked before every session and every change of path; `serve` asked before every answer (party is always `device` in this phase).
- Open on another device: one command and one button. It shows a QR code and a link (the Prism ID's existing link and six digits behind it). The other device opens the same project at the same root label, files arriving as they are touched. A second device already linked needs no code: it appears by name and one click opens there.
- The relay listened to by `EventSource` over https if the frame allows it, so any relay host is admitted by the policy's existing `https:` and `wss://ntfy.sh` with the fixed host can leave `connect-src`. If the frame cannot, change nothing in the policy and record why.
- The path and its status word, "direct" or "relayed", from `carry`'s answer and from nowhere else.
- Settings, one screen, plain lines: the relay (default, another, none) and what it sees; "connect across networks" (the STUN setting, Q1) and what that server sees.

**Specs.** HK-83, HK-84, HK-85 as above, registered at `build` with their scenarios committed failing first. One gap row at `open` for the measured connect times.

**Tests, each in three engines.** Two linked devices: a project opened on the second by label, the first file shown before the whole tree has arrived. An unsigned description, a stale one and a replayed one each refused with the kernel's answer shown. A description with a swapped fingerprint refused. A forged part refused by admission and asked for again from the same party. Relay off and no local path: nothing sent anywhere. STUN off: no request to any STUN server (assert on the constructed configuration and on the network log). A `local` holospace: no session. Direct path cut mid-transfer: it finishes over the relay and the word reads "relayed". A source scan: exactly one file constructs `RTCPeerConnection`. Every existing device, capsule, inbox, move and sync test still passes over the new transport.

**Budgets (targets).** Connect to a linked device on the same network, both tabs open: 1,000 ms from the click to the channel open. Fall back and say "relayed": 4,000 ms (10,000 ms today). First file of the project shown: 1,000 ms after the channel opens. A kernel decision, kernel open: 1 ms. The net kernel opened from the store: measure it per engine and set the budget from the figure; open it when the share menu or the devices list is first shown, never on a first visit. First-visit bytes added: 0.

**Security rule.** No host is contacted that `carry` did not answer for; no bytes are read that `admission` did not accept; no session exists that `peer` did not open.

**Gate 1.** A recorded run in each engine: two devices, "Open on another device", the project open on the second within the budgets, with the network log listing only the relay the setting names and, where allowed, the STUN server.

### Phase 2. Streams: a preview and an agent on another device

**Goal.** A server running in one tab is usable from the person's other device as if it ran there.

**Before anything.** D2's preview domain named, or a zone both test devices can load arranged for the tests and the limit stated. Q5 answered.

**Capabilities.**
- Streams on the mechanism: `open`, `data`, `close`, back-pressure, a limit on streams per session and bytes per stream, each refusal typed.
- Open preview on another device: the second device shows the preview at the same per-port origin through the same pinned preview site and service worker; only the tab's answer changes, from its own container to a stream over the session. Hot reload's WebSocket is a stream too.
- The person shares a port by the act itself; `serve`'s `within` is that fact. Closing the preview, the project or the tab ends the share.
- An outside agent on a paired device: the MCP bridge's frames over a stream, admitted by HK-28 with `channel: peer`, then by HK-27. Nothing in HK-28 changes.
- An agent's network tools, as words it asks: `net.devices` (which of the person's devices are reachable), `net.preview` (ask to open a preview on a device), `net.share` (ask to share). Each is class network under HK-27 and `asker: agent` under `peer`, so each ends in the person's yes.

**Specs.** No new word. Gap rows at `open` for the preview figures.

**Tests, each in three engines.** A page with a stylesheet and a script from another device, a POST, a streamed response whose first part arrives before its end, hot reload after an edit, 503 once the server ends: the cases of `test/preview.browser.test.mjs`, across two contexts. A stream to a port not shared refused. A stream after the share ended refused. A slow reader does not grow memory without bound. An agent's `net.share` answered `ask` and doing nothing without a yes. A tool's output that asks for a share starting nothing (the planted-page test of `test/agent-injection.test.mjs`, with these tools present).

**Budgets (targets).** A preview's first response from another device on the same network: 500 ms after the channel opens. Each later request: 30 ms over the same request made locally (21 to 123 ms for a page with a stylesheet and a script, measured locally on `main`). Hot reload round trip: 50 ms over local. Every Phase 1 budget held.

**Security rule.** A stream reaches only a port the person shared with that party, for as long as they share it. A stream's bytes are data to whoever reads them, never instructions.

**Gate 2.** A recorded run in each engine: a dev server in one context, its preview used from the other, an edit hot-reloading there within the budgets.

### Phase 3. Other people, and the guest's network

**Goal.** Share a project with someone by a link, and let a guest or container reach another device's, with the limits said plainly.

**Before anything.** Q2, Q6 and Q7 answered, or their work left out and named.

**Capabilities.**
- Share: one click makes a link. Its fragment carries the root label, the sharer's key fingerprint in full, a one-time secret and an expiry. Whoever opens it gets a guest key made in their secret worker, proves the secret, and is asked for nothing else: no account, no install. They see the project read only, live while the sharer's tab is open, with "direct" or "relayed" shown. When the sharer's tab is closed, the link says so and offers the last published snapshot by label if one was published (the existing share and re-prove path).
- Live follow: when the sharer's tree changes, a signed head naming the new root is sent; the guest wants what changed. No co-editing: a guest writes nothing (`serve` rules 4 and 6).
- Invite a person the sharer trusts further (a granted identity, D13): the same link, kept as a grant by full fingerprint, revocable from one list. Revoking ends the session at once.
- A guest's or a container's connection to a port another of the person's devices shared: a stream, decided by HK-86 `reach`. `machine-net.mjs`'s frames and `network.mjs`'s non-loopback connect both ask it. So a shell in one device's guest reaches a listener in another's.
- The internet from a guest: only what Q7 allows. Without an answer, `reach` never answers `exit`, and the terminal says in one line why `ssh` to a public host does not connect and that packages come from the pinned mirror.
- The evidence: a security review against the threat table of `docs/CURSOR-PARITY.md` section 14 with each new word's control and test added; what every third party sees, measured from a capture, beside what settings says it sees.

**Specs.** HK-86. The share link's format as a versioned record with its own refusals, each registered (R5). Gap rows at `open` for across-network figures.

**Tests, each in three engines.** A link opened in a fresh profile: the project shown, a write refused. A link opened twice: the second refused. An expired link refused. A link edited to name a relay or a host: refused before any request. A guest asking for a label outside the shared root refused. A `private` holospace: no link is made. Revoke during a session: the next `want` refused. A forged head ignored. Two guests in two contexts, a listener in one reached from the other. `reach` with no exit: a connection to a public host fails with the registered refusal and no request leaves the tab.

**Budgets (targets).** Link opened to first file shown, same network, shell already loaded: 2,000 ms. Across networks with STUN: 4,000 ms, only if measured on two real networks. A change at the sharer to the guest's view: 500 ms. Every earlier budget held.

**Security rule.** A guest holds nothing the link did not grant, reads nothing outside the shared root, writes nothing, and loses everything on revoke or expiry. No connection from a guest leaves the person's devices without `reach` answering for it.

**Gate 3.** A recorded run in each engine: Share, the link opened in a fresh profile, the project and its live preview seen read only, a change followed, the link revoked; and the capture showing what the relay saw.

## Out of scope, and why

- **Raw sockets to the internet from a tab.** A page cannot open one and neither can the peer it talks to. VerdantUI does not do it either. It is possible only through a program or a server outside a tab, which is Q7.
- **A relay or signalling server of ours.** Non-negotiable 1. The relay is a setting and anyone's to run.
- **Delivery while the other side is offline.** A closed tab does nothing. VerdantUI's answer is a public IPNS mailbox, which decision D10 refuses and which shows a public service who talks to whom. Reopening it is Q6.
- **Hosting by strangers and erasure-coded shards.** VerdantUI's 4-of-8 scheme keeps a capsule alive across peers. Nothing here needs it; it stays the adaptation D11 describes.
- **Co-editing.** Two people typing in one file needs a merge model nothing here proves. Share is read only and live.
- **Compatibility with VerdantUI's wire formats.** Its names are SHA-256, its signals unsigned, its fingerprint 32 bits. Being a Verdant peer is a separate piece of work for after its owner and Holospace's agree on labels (D11).
- **Push notifications to wake a device.** VerdantUI has a receiver and no sender in the source read. A push service is a server.

## Decisions that are the owner's

Listed as questions. None is assumed, and each blocks only the work named. The accountable owner is the one `GOVERNANCE.md` names. Record each answer under `docs/qortara/governance-actions/` and continue only work that serves every answer.

1. **Q1.** Across networks, a direct path needs a STUN server, which learns both devices' public addresses and nothing else. Is it on by default, off by default, or tried only after a same-network attempt fails with a line saying so? And which server: a public one, or none until the person names one? Blocks: Phase 1's default and its across-network budget.
2. **Q2.** Some networks block the direct path entirely; then only the relay carries frames, slowly. May a relaying TURN server be offered as a setting the person fills in, labelled "relayed"? Never one of ours. Blocks: a `path` value in HK-84.
3. **Q3.** The words in a new on-demand kernel `model/network/networking/` (about the size of the smallest kernel today, paid on first use, independent of the agent kernel's open pull requests), or in the work kernel? And who allocates HK ids across #26, #34, #38, the voice branch and this work? Blocks: registering HK-83.
4. **Q4.** Keep ntfy.sh as the default meeting point, name another, or ship with none so that only same-network works until the person chooses? Blocks: Phase 1's default.
5. **Q5.** Sharing a port with another device: one click, or a yes each time a new device asks? Blocks: Phase 2's interface.
6. **Q6.** Does decision D10 (no IPNS) stand for offline delivery too, so a share needs the sharer's tab open? Blocks: nothing built here; it settles whether offline delivery is ever in scope.
7. **Q7.** The guest's internet. (a) None: the pinned mirror only, said plainly. (b) An exit the person runs, by extending the optional bridge program they may already run for local MCP servers; it is a program to install, so it can never be required. (c) A relay somebody hosts, which sees every destination. Which, if any? Note what the Verdant approach does and does not give: tab-to-tab streams, yes; a socket to the internet, no. Blocks: HK-86's `exit` outcome only.
8. **Q8.** May a guest with no Prism ID open a shared project at all, or must they have one first? This prompt assumes a one-time guest key so that nothing is required to start. Blocks: Phase 3's share.
9. **Q9.** Is a project shared by link ever `private`, sealed to the invited identity, or is sharing for `open` holospaces only as the tables say? Blocks: rule 9 of HK-83 and rule 5 of HK-85.
10. **Q10.** Does "any browser" put Safari on a phone in the gate? "Open on another device" most often means a phone, and nothing here was tested on one. Blocks: what Gate 1 may claim.
11. **Q11.** Is a kernel word's `refuse` a public failure under R5, registered with `failure`, `negative` and a `@rejects` scenario? The same question is open in pull request #34 (its Q18); take one answer for both.

## Done means

One module owns every connection. Every session, path, answer and arriving byte was decided by a proved word, and a planted defect in each word was refused and recorded. The four acts work in three engines within their budgets, or each miss is explained by a measurement. The policies are no wider than on `main`. A first visit pays nothing. Settings says what each third party sees and a capture agrees. Nothing anywhere says "direct" for a relayed path, or claims of VerdantUI or of Holospace what was not read or measured.
