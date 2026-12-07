# The site's Linux machine

The desktop gethologram.ai draws now opens a real Linux machine. System Console is a terminal on its console,
Projects is its `/workspace`, and Linux Desktop is its own graphical desktop in a window that can go full screen. The
machine is the published Alpine Linux 3.24, named by the BLAKE3 label of its record (`shell/machine/default.json`),
fetched from the places `shell/machine/sources.json` lists, every part taken only if its bytes are its label, and
resumed in a worker.

## What decides it

Two words of the net kernel, proved by Lean's kernel and pinned by label like every other word (`net/`,
`tools/kernel-words/machine_specs.py`, specs in `shell/test/specs/`):

| Word | Asked with | Answers |
|---|---|---|
| `engine` (HK-1011) | does this browser compile WebAssembly, start module workers, unpack gzip | `tab`, or the refusal `machine.engine` (HK-10111) |
| `visit` (HK-1012) | the engine's answer, is the tab shown, did the person open the machine | `awake`, `asleep`, `none` |

The page (`shell/machine-home.mjs`) asks them and acts on each answer as it is. The labels it asks with are facts the
browser reports, read in JavaScript and unproved; what is proved is the answer for every combination of them.

**A visit opens on the machine asleep.** Nothing of it is fetched until the person opens its console, its files or
its desktop. The brief asked for the machine to resume behind the splash for every visitor. Which devices are given a
machine unasked, and which can hold the graphical desktop, is the `profile` word's to say, and the owner assigned
that word to the Compute and Kubernetes work. It is not built here, and no table in JavaScript stands in for it: so
no device is refused for its size, there is no `machine.profile` refusal, and the automatic start waits on that word.
A `profile` word with its proofs was written on this branch before the reassignment and was removed.

The word for what a visit opens on is named `visit`, not `session`: the repository ignores every `session.json`, so a
spec of that name could not be committed.

## Measured (2026-12-07, AMD Ryzen AI Max 390, Windows 11, Playwright 1.56.1)

Time from opening System Console to a shell that answers, the page already drawn:

| | Chromium | Firefox | WebKit |
|---|---|---|---|
| First visit, published gateways | 7.7 s | 11.6 s | 15.7 s |
| Return visit, published gateways | 1.4 s | 2.8 s | 5.2 s |
| First visit, a local place answering in 120 ms | 7.6 s | not run at 120 ms | not run at 120 ms |
| Return visit, the same | 1.2 s | | |
| First visit, a local place answering in 40 ms | 4.7 s | 5.4 s | 7.5 s |
| Return visit, the same | 1.8 s | 3.2 s | 7.4 s (one run; WebKit's time is the emulator's, not the network's) |

One run each; the gateway figures depend on the network that day. A first visit reads about 55 MB. The desktop is
drawn at 2.9 s with or without the machine, and `open.browser.test.mjs`'s budget holds unchanged (4,573 KB before the
first screen of a new project, budget 5,000 KB). The graphical desktop's first frame came 3.8 to 5.6 s after Start in
Chromium and 4.1 to 4.3 s in Firefox, from a local place.

## What was fixed on the way

- **A 20 s stall at the prompt in Chromium.** A pack streamed with `fetch` held the browser's HTTP cache lock while
  the machine's thread waited in a synchronous request for a piece of the same pack; Chromium waits 20 s for that
  lock. Packs are kept in the Cache API already, so they are now fetched `no-store`.
- **A return visit fetched nearly everything again.** The record and the emulator relied on the HTTP cache, and
  pieces fetched on the spot were not kept at all. Both are now kept by label in the Cache API and checked against
  their labels when taken. A return visit asks the places for nothing (0 objects, against 61 to 98 on the first).
- **Projects could undo a click.** A background refresh still in flight replaced the folder a click had just opened.
  Only the listing asked for last is shown.

## Gates, and the defect planted for each

Node (`shell/test/machine-home.test.mjs`, with the real pinned kernel), by `MACHINE_PLANT`:

| Planted | Test that failed |
|---|---|
| `fallback`: a refused engine is given the machine | a browser with no engine is refused by name |
| `unasked`: asleep, unasked, treated as awake | a visit opens on the machine asleep |
| `hidden`: a hidden tab's machine left running | the machine is paused while the tab is hidden |

Kernel: a `profile` rule changed to answer `shell` where it must refuse made `prism-code check` exit 1 with
`proof.rejected` (before that word was removed; the same generator renders `engine` and `visit`).

Browser (`shell/test/machine-home.browser.test.mjs`, Chromium), by editing the source and restoring it:

| Planted | Assertion that failed |
|---|---|
| the page starts the machine on `asleep` | unasked, no place was asked for any object of a machine |
| the engine's refusal is ignored | a browser with no engine is refused by name |
| a hidden tab's machine is not paused | no slice of the guest ran while the tab was hidden |
| nothing is kept between visits | the return visit asked for 47 objects, the first for 93 |
| the desktop presses its own Start | offered, no machine is asked for until Start is pressed |

## What the tab still cannot do

- **Native speed, or a GNOME desktop like Hyper-V's.** The machine runs in an emulator in the tab. The native engine
  is the Tauri app with `hologram-hv` (repository `hologram-compute`); its display device, input and SSH forwarding do
  not exist yet. Nothing here claims them. See `docs/NATIVE-MACHINE.md` for the measured gap.
- **Start by itself, or refuse a device that is too small.** Both wait on the `profile` word.
- **Debian by default.** The default is Alpine at its prompt. The bar set for Debian was a first visit to a shell
  within about 1.5 times Alpine's in each browser, and WebKit under 1 GB. Measured with this branch's fixes, the
  published Debian machine, a local place answering in 40 ms, one run each (memory is the working set of all the
  browser's processes at its peak, one earlier page still open):

  | | Chromium | Firefox | WebKit |
  |---|---|---|---|
  | Alpine, first visit to a shell | 5.5 s | 7.3 s | 7.1 s |
  | Debian, first visit to a shell | 7.8 s (1.4x) | 6.9 s (0.9x) | 10.9 s (1.5x) |
  | Alpine, return visit | 1.3 s | 3.8 s | 3.8 s |
  | Debian, return visit | 3.5 s | 5.7 s | 7.5 s |
  | Alpine, browser memory at peak | 1.7 GB | 2.6 GB | 2.5 GB |
  | Debian, browser memory at peak | 2.4 GB | 2.8 GB | 4.9 GB |

  Debian meets the time bar in Chromium and Firefox and is at its edge in WebKit; it misses the memory bar in WebKit
  by 4.9 times, and Alpine misses it too by this measure. The earlier 70 s first wake in Firefox was not seen again.
  The memory is the emulator's (the guest's RAM and what it holds of the disk), which this repository pins and does
  not build; it was not reduced here.
- **Be the face of the site.** The owner asked for the machine's own desktop to replace the drawn one. The bar set
  for that: the desktop visible within about 10 s of a first visit and 3 s of a return visit, a pointer that keeps
  up, and no browser where it stops after a frame. Measured on the published Alpine Xfce machine (a second machine,
  1 GiB, 1024 by 768), a local place answering range requests in 40 ms, one run each:

  | | Chromium | Firefox | WebKit |
  |---|---|---|---|
  | Desktop drawn after Start, first visit | 3.8 s | 3.6 s | 14.1 s |
  | Desktop drawn, return visit | 3.2 s | 3.3 s | 12.2 s |
  | Pointer: first answer to a move | 8.2 s | 8.6 s | 0.5 to 4.9 s |
  | Pointer: once settled | 0.2 to 0.7 s | 0.5 to 1.0 s | 0.4 to 0.6 s |
  | Read in the first 20 s | 216 MB | 205 MB | 219 MB |
  | Meets the bar | no (pointer, return) | no (pointer, return) | no (all three) |

  No browser meets it, so the drawn desktop stays the face and the window says in one line that the full Linux
  desktop at native speed needs the app. No word for the face was added: with one engine it would have one answer.
  Typing was not measured. From a place that does not answer range requests, WebKit's desktop drew one frame and
  stopped after reading 632 MB.
- **WebKit on Windows under Playwright** closed its page in about half of the runs when a place answered range
  requests; Chromium and Firefox did not, and the cause was not found. Real Safari was not measured.
- **Keep time while paused.** The guest's clock stops with it and is set again when it runs.
- **The editor's projects.** Projects shows the machine's `/workspace`; projects made in the editor are still kept by
  the browser, not in the machine.
- **Phones and tablets.** None was measured.
- **Certified Rust for these words.** The Rust projection covers the runtime kernel's seven app words only;
  projecting `engine` and `visit` is not done here.
