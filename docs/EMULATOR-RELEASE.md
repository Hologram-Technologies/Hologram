# Holo Linux release of 2026-12-06: a new emulator, developer tools, an apt mirror

What changed for Holo Linux (Debian 13, `debian` in `shell/machine/base.json`), and what was measured before and
after. It carries out `docs/LINUX-VM-SPEED.md` steps 1, 2, 4, 7 and 8. The owner's go-ahead, in their words: "i am
the owner lets update it".

## What is in it

| Part | Where | State |
| --- | --- | --- |
| Named suspend of held pieces: `suspendNamedTo(emit, has)` | hologram-compute #186 | open, CI green, not merged |
| Lazy flags across a block, TLB-checked dispatch (tail calls off) | hologram-compute #189 | open, CI green, not merged |
| 9p copies a descriptor at a time; a running byte total for the quota | hologram-compute #190 | open, CI green, not merged |
| The disk holds written blocks raw and hashes each once | hologram-compute #191 (contains #186) | open, CI green, not merged |
| A block host that refuses a module no longer panics the machine; panics reach the console | hologram-compute #192 | open |
| The emulator built from all of them | hologram-compute `release/holo-linux-2026-12` (8cf32ec) | wasm-pack, no `+simd128`; on Storj by BLAKE3 |
| Sleep passes `has`: what the store holds or the release publishes; no disk prefetch | `shell/machine-worker.mjs` | an older emulator still prefetches |
| Packs cut by a wake as the page makes it | `shell/machine/build-x64.mjs`, base.json `tasks` | the clock's line with the task runner started, then two agent tasks |
| Developer tools in the image | `shell/machine/debian/root.sh` | build-essential, python3 (pip, venv), git, curl, wget, vim, htop, jq, sqlite3, unzip, zip, file, man-db |
| An apt mirror for the guest | `shell/machine/debian/apt-mirror.sh`, `.mjs` | 713 packages, 447 MB, the record's `mirror` |
| The catalog | `shell/machine/sources.json` | `blake3:962b859a…`; only `debian` changed (record `f2f4a8d4…`) |
| Holo Linux names it | holo-linux #11, `shell/fixtures/holo-linux.holo` | open; prism-code 0.11.14: 49 of 49 theorems, 72 of 72 vectors |

The machine is built by CI (`.github/workflows/debian.yml` with `build`, run 47667132463): the root made twice to the
same bytes, the apt mirror gathered, the machine booted in 706 s, both agent tasks run through the runner (`uname`:
exit 7; the script: `script-ran-42`). Hot pack 6,679 pieces (27.4 MB), warm 1,182 (4.8 MB), 226 cold packs. Every
new object is in the owner's Storj folder and answers 200 there.

## The journey in three engines

`shell/test/q-computer.browser.test.mjs`, one run per engine, on the branch rebased onto Phase 2's tip. Before: the
same test with the old catalog (`4c897b82`, emulator a06b0f9, 109k pieces) on this branch in Chromium, in the same
conditions (the machine shared with other sessions); and docs/Q-BOT-PHASE2.md section 4 for all three.

| Measure | Before, Q-BOT-PHASE2 §4 (C / F / W) | Before, same conditions (C) | After (C / F / W) |
| --- | --- | --- | --- |
| Journey | pass / pass / pass | pass | pass / pass / machine steps pass, one IDE error* |
| Cold wake to a shell Q can use | 39.6 / 38.6 / 39.6 s | 76.2 s | 55.5 / 77.1 / 70.5 s |
| First command, including that wake | 63.3 / 65.4 / 65.4 s | 87.7 s | 60.6 / 92.1 / 79.2 s |
| First command alone | 23.5 / 26.4 / 25.2 s | 11.3 s | 4.9 / 14.7 / 8.2 s |
| Sleep, all of it | 387 / 177 / 866 s | 483 s | 32.6 / 8.6 / 51.1 s |
| of which fetching unread disk blocks | 151 / 153 / 152 s | 154 s | 0 / 0 / 0 s |
| of which the emulator's suspend | 218 / 20 / 705 s | 329 s | 26.8 / 8.3 / 50.8 s |
| Pieces named by the sleep / stored new | 108,796 / 1,184 | 108,900 / 1,462 | 238,898 / 1,399 (C) |
| Wake from the person's sleep | 10.2 / 9.1 / 9.0 s | 24.2 s | 23.4 / 33.2 / 42.7 s |
| Pieces held before and fetched again on it | 0 | 0 | 0 / 0 / 0 (1 to 65 never held were fetched) |
| Stored in the browser | 110,000 pieces | 110,233 | 37,284 / 37,308 / 37,296 |
| IPFS gateways asked | 0 | 0 | 0 |

\* WebKit: `ide: SecurityError: Service Worker is disabled because the context is sandboxed and lacks the
'allow-same-origin' flag`, from the IDE frame; the Phase 2 session owns it.

Reading it. In the same conditions Chromium's cold wake is 27% shorter (76 → 55 s), the first command alone 57%
shorter (11 → 5 s: the runner starts in the clock's line and its pieces are in the hot pack), and the sleep 15 times
shorter (483 → 33 s: no disk prefetch, and the emulator names what is held instead of reading it). The section 4
figures were taken on a quieter machine, so their wake times are lower than either column here; the cold wake did not
reach the plan's 9 s. Wake from sleep did not improve (24 s both ways in Chromium): it is the guest's first touches of
a machine twice the size (239k pieces against 109k, the developer tools), not the emulator.

## The emulators side by side (Node 22, V8)

The published Debian (record 32270a03) resumed by name on each emulator, every piece local, the interpreter only, one
run each, on the shared machine. Build 8cf32ec differs from c7260a7 below only by #192 and main's router commits.

| Measure | Pinned (a06b0f9) | This release (c7260a7) | c7260a7 + `simd128` |
| --- | --- | --- | --- |
| A shell loop, 300,000 iterations | 429 s (20 MIPS) | 416 s (21 MIPS) | 488 s (18 MIPS) |
| Write 128 MB to the disk, sync | 59.7 s | 34.4 s | 41.7 s |
| Write 32 MB to /workspace (9p), sync | 60.5 s | 24.7 s | 33.7 s |
| Read it back | 9.4 s | 5.5 s | 7.6 s |
| Named suspend, everything emitted | 127 s | 38.6 s | 67.4 s |
| Named suspend, published pieces held (`has`) | not available | 2.2 s | 3.0 s |

`+simd128` was slower on every measure, so the release is built without it. The manifest is the same bytes with and
without `has`. MIPS in a browser with compiled code was not measured separately; the journey's first-command times
above are the closest figure.

## apt in the guest

Checked in Node on the new machine with the page's network (`machine-net.mjs`, the record's mirror, no way out),
after setting the clock as the page does: `apt-get update` fetched 16.9 MB, every request from the mirror, and
succeeded; `apt-get install tree` installed it; `apt-get install cowsay` (not in the mirror) ended with
`404 Not Found` and exit 100. The interpreter alone took 11 minutes for the update.

The mirror holds trixie, trixie-updates and trixie-security as the guest's `sources.list` names them on
snapshot.debian.org: each signed InRelease, Packages and Translation-en by name and by hash, and the packages apt
fetches for: nodejs, npm, golang, rustc, cargo, default-jdk-headless, postgresql-client, redis-tools, nginx,
python3-dev, python3-numpy, python3-requests, cmake, pkg-config, autoconf, automake, libtool, gdb, strace, lsof, tmux,
screen, rsync, openssh-client, gnupg, dnsutils, netcat-openbsd, tree, ripgrep, fd-find, zstd, bzip2, ruby, php-cli,
clang (and their dependencies). Anything else fails as cowsay did.

## Found on the way

- Firefox lost the machine with "unreachable executed": out of executable memory, it refused a compiled block, the
  emulator let its block host go, then wrote a dispatch slot in the emptied table (`x64_jit.rs`, index out of bounds).
  It was in the old emulator too. Fixed in #192, with a test that fails the same way without it.
- The image's disk stays 1.5 GiB (about 650 MB free): the build boots it from one buffer in the emulator's 4 GiB
  memory beside 1 GiB of RAM.

## Open

- The upstream PRs are not merged; that is the owner's call. The release is built from their branch.
- The IPFS folder in `sources.json` is the 2026-12-04 release and lacks this one's objects. The CAR is packed but not
  pinned: `~/.filebase.env` names no bucket. Storj, first in the list, holds everything.
- WebKit's IDE service-worker error (Phase 2 session).
- `debianSplash` (not in the catalog) keeps the emulator it was built with.
- The Storj access key and secret passed through this session's tool output once; rotating them is advisable.
