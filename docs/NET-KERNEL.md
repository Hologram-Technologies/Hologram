# The net kernel and the link: what Phase 1 built

2026-12-03. Phase 1 of `holo-build-verdant-networking-prompt.md`, in part. The study behind it is `docs/VERDANT-NETWORKING-STUDY.md`. This page says what exists, what was measured, and what Phase 1 still owes.

## Answer

One session between two of a person's tabs now carries objects asked for by BLAKE3 label and byte streams to a named port, every frame held to its label before use, and every decision about it is a word of a proved kernel. A project offered on one device opens on another by its label, each file fetched when first read. The interface for it (the button, the QR code) is not built.

## Decisions taken (the owner's, 2026-12-03)

Given by the owner in the session that built this, recorded as stated, not through the Qortara runtime.

| | Decision |
|---|---|
| Q1 | A STUN server is used only when a path on the same network did not open, with a line saying so. |
| Q3 | The words live in a new on-demand kernel, `net/`. |
| Q4 | ntfy.sh stays the default meeting point. |

Not decided, and chosen here so the work could proceed: which STUN server. `relay.mjs` names `stun:stun.cloudflare.com:3478` as `STUN_DEFAULT`. It is one constant; the owner may name another or none.

## What is proved

`net/` is a fifth template-contract workspace: four words, 38 theorems, 63 acceptance vectors, built by `prism-code@0.11.14`. Its holo is 1,238,034 bytes (94,891 gzipped), pinned in `shell/kernels/kernel.json` as an on-demand kernel and opened when one of its words is first asked.

| ID | Word | Decides | Theorems |
|---|---|---|---|
| HK-83 | `peer` | whether a session with another tab is opened | 12 |
| HK-84 | `carry` | whether frames go directly, through the relay labelled relayed, or nowhere; the only control on STUN | 10 |
| HK-85 | `serve` | what a request over a session is given | 7 |
| HK-86 | `flow` | whether an arriving frame of a stream is used, held or refused | 9 |

The rule tables are `shell/test/specs/{peer,carry,serve,flow}.json`, written by `tools/kernel-words/net_specs.py` (which checks every guarantee on every request before writing) and assembled by `net_kernel.py`. `shell/test/kernels.test.mjs` holds the built holo to each table on every request (576, 192, 144 and 64).

`flow` was not in the study. It was added for the owner's aim of streams that verify themselves: it is the word asked for every frame. `reach`, the study's HK-86, moves to HK-87 and is Phase 3's.

Two changes from the study's tables: `carry` gained the field `tried`, so "only when needed" is a theorem (`never when path is reflexive and tried is no then direct`), and `peer` gained `never when party is stranger then ask`.

### Planted defects

Each word's named rule was made to give the forbidden answer, the model rendered again with its proofs untouched, and `prism-code check` run in `net/`. All four were refused with exit 1, then restored to 38 of 38.

| Word | Rule made wrong | Refused as |
|---|---|---|
| `peer` | "when proof is none then refuse" answers `open` | `contract.theorem-unproved`, `proof.rejected`: `peerInv003Holds` and seven more |
| `carry` | "when sealed is no then refuse" answers `relayed` | `carryInv004Holds`, `carryInv005Holds` |
| `serve` | "when within is no then refuse" answers `give` | `serveInv003Holds` to `006` |
| `flow` | "when body is differs then refuse" answers `use` | `flowInv001Holds`, `005` to `008` |

For `peer`, `serve` and `flow` the prover also refused theorems the defect leaves true. Its search is incomplete, as `TEMPLATE-VERIFICATION.md` already records; the defect is still caught by the theorem it breaks.

## What runs

| File | What it is |
|---|---|
| `shell/net-kernel.mjs` | Puts facts in the kernel's order and reads its answer. An answer once given is kept, since the judge is pure, so a stream's frames cost a lookup, not a call. A kernel that cannot be asked answers `invalid`, which is a refusal. |
| `shell/kappa-stream.mjs` | A self-verifying stream, `holospace/stream/1`: frames of an 80-byte head and a body. The head names the BLAKE3 of its body and of the head before it, back to the stream's opening record. The reader computes five facts per frame and asks `flow`. |
| `shell/link.mjs` | The link: `want(label)` and `open(port)` over a pipe. Everything that crosses is a frame of a stream. It asks `serve` before answering and `flow` for every frame, and the admission kernel for every whole object. |
| `shell/device-sync.mjs` | Now asks `peer` for every signal (with what the check found as its facts), `carry` before a direct path, before a STUN server and before the relay, and `serve` before answering. It opens a second data channel for the link, and gains `want(label)` and `linkTo(device)`. With no kernel, nothing opens. |
| `shell/open-elsewhere.mjs` | Open on another device, as a library: one signed object is pushed; the file list and each file come when asked for. |

What a stream's chain does not prove is who sent a frame: anyone who saw head n can write head n+1. That is the session's to give (a data channel whose DTLS fingerprint the device signed), and it reaches the kernel as the `origin` fact.

## What was measured

One Windows desktop, 2026-12-03. Each figure is one run unless it says otherwise.

| What | Figure | Where |
|---|---|---|
| A kernel decision by `flow`, after the first | 0 new kernel asks over 1,120 frames | Node, `test/link.test.mjs` |
| Stream written | 656 MB/s | Node, 64 MB, memory |
| Stream verified by the reader | 957 MB/s | Node, 64 MB, memory |
| BLAKE3 of the same bytes in one call | 1,381 MB/s | Node |
| 4 MiB asked for by label between two tabs | 1.7 MB/s for the first object in an earlier run, which includes the first asks of the kernel; 23.4 MB/s for the second | Chromium, real WebRTC on loopback |
| The same | 5.8 then 6.6 MB/s | Firefox, real WebRTC on loopback |
| The same | not run: Playwright's WebKit on Windows has no WebRTC, so both devices use the relay | WebKit |
| Offer of a 41-file project to the first file read on the other device | 31 ms | Node, both ends in one process, stand-in for WebRTC |

So verifying is not the limit: the reader checks about forty times faster than Chromium's data channel carried on loopback. The limit is the channel. No network was involved in any figure, and none is a figure for two machines.

## Tests

- `shell/test/link.test.mjs`, 11: streams (in order, out of order, altered, off the chain, used twice, from elsewhere, over budget, not a frame), objects (given, refused by `serve` for a secret, a local object, a guest beyond the share, a party never admitted), bytes changed on the way, an object that is not its label, a port shared and not shared, a frame forged into a live stream, throughput.
- `shell/test/device-link.test.mjs`, 9: an object asked for over the direct path with nothing on the relay; a setting refused on the link and over the relay; an object over the relay; a STUN server named only on the second try and never when none is set; no kernel, relay off and a local holospace each sending nothing; a project opened by label with one file fetched of forty-one; an offer another person signed not listed.
- `shell/test/devices.browser.test.mjs`, extended: in Chromium and Firefox the second device keeps 4 MiB, the first asks for it by label and gets it over the link with no request to the relay. Passes in Chromium, Firefox and WebKit; in WebKit the link part does not run.
- `shell/test/relay.test.mjs`: one expectation changed. A stranger's signal is now refused with the kernel's answer beside the check's code.

## Cost

- A first visit: the net kernel's holo is among the files the service worker keeps at install, as every kernel's is, so 1.24 MB (95 KB gzipped) is fetched in the background. Nothing opens it until a word is asked.
- The page's own modules grew by about 3.7 KB gzipped (`device-sync.mjs` 6,790 to 9,749; `space.mjs`, `relay.mjs`, `kernel.mjs` the rest). The link, its streams and the asker (9.5 KB gzipped together) are loaded when device sync starts and are listed as later files in `precache.json`. So "zero bytes on a first visit" is not met: it is about 3.7 KB in the page and 95 KB in the background.
- The page policy: unchanged. No directive was touched.

## What Phase 1 still owes

1. The interface: the "Open on another device" button and QR code, the device list with one-click open, and the settings screen's STUN choice. The library and the status words ("direct", "relayed") are there; nothing in the IDE calls them.
2. Listening to the relay by `EventSource`, so the fixed relay host can leave the policy. Not started; the frame's client was not examined.
3. Trickle. A session description is still sent once gathering ends, capped at 3 s.
4. The fallback budget. A direct path is still given 10 s before the relay, not 4 s. With a STUN server set, the same network gets 2.5 s first.
5. Budgets measured in the page. The connect time, the first file and the fallback were not measured in a browser; `test/link-latency.browser.test.mjs` does not exist.
6. Capsules, inbox, moved sessions and index sync still push whole objects with `share(label)`. `want` exists beside it; they were not moved onto it.
7. Exactly one module constructs `RTCPeerConnection` (it is `device-sync.mjs`), but no test scans for a second.
8. Objects larger than 4 MiB over the relay, and a piece table so a large object can come from several devices in any order. A `want` over the link carries up to 256 MiB as one stream, verified per frame and admitted whole at the end.
9. Safari, and any phone. Untested.

Phases 2 and 3 are not started.
