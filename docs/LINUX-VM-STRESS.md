# Holo Linux in the tab, under stress

`shell/bench/linux-stress.mjs`, run on 2026-12-06 and 2026-12-07 against catalog `962b859a` (Debian 13 on the
hologram-compute emulator with the Firefox fix, hologram-compute#192), on the Phase 2 branch. Each engine: a cold first
visit, the console used as a person uses it, the operating system through Q's path (`machine.run`), fixed workloads
timed in the guest, then a sleep, a reload and a wake.

**Conditions, read first.** The run shared the computer (AMD Ryzen AI Max 390, Windows 11) with other sessions' builds
and benchmarks. The guest ran at 6 to 25 million instructions a second against about 75 on a quiet machine. Most
failures below are commands that ran past their 5-minute limit at that speed, not faults; each row says which. The
speeds are lower bounds, not this machine's numbers.

## What a person does at the console

| | Chromium 141 | Firefox 142 | WebKit 26 |
|---|---|---|---|
| Keys echo, history, Tab completion | pass | pass | pass |
| Ctrl+C, Ctrl+Z and fg, Enter in `read` | pass | pass | pass |
| Colours, `top`, `less`, `nano` full screen | pass | pass | pass |
| Resize, a paste, 10,000 lines out | pass | pass | pass |
| Unicode and wide characters | pass | see below | see below |

Terminal: 14 of 14 in Chromium, 13 of 14 in Firefox and WebKit. The Unicode check is judged from a screenshot taken
right after printing; in Firefox and WebKit, at 6 and 25 MIPS, the screenshot caught the 256-colour grid still being
drawn under the line. Chromium's shows `日本語 ┌─┐ │ λ → ✓ 😀` drawn right. Not established as a defect; rerun on a quiet
machine.

## The operating system, through Q

Passed in every engine: what is installed, systemd running with no failed units, a service restarted, users and
permissions, processes (kill, nice, parallel jobs), the out-of-memory killer, links and permissions, the clock, loopback
networking, an agent's own folder.

Passed where the engine was fast enough: outbound HTTPS, `apt-get update` from Debian's mirrors, openssl, the disk
filled to 100 % and recovered, and the timed workloads.

| Failed | Where | Why |
|---|---|---|
| A fork bomb, held by `ulimit` | all three | The bomb was held (the guest survived), but at this speed its processes outlived the 15-minute cleanup. It also starved the next commands: "fork: Resource temporarily unavailable" in Chromium's disk-fill (`su` failed) and 9p write, and in Firefox's and WebKit's `perl` and `dd`. Fixed in the harness: the bomb and the OOM test now run last. |
| `find /`, `gzip`, unpacking an archive, `apt-get`, openssl, `addresses and routes` | Firefox (6 MIPS), some WebKit | Past the 5-minute limit. |
| State kept across a sleep, a second sleep | WebKit | Past the limit, after the starved commands above. |

## Speed and sleep

| | Chromium | Firefox | WebKit |
|---|---|---|---|
| Cold first visit to a prompt | 37.3 s | 24.5 s | 28.1 s |
| Bytes fetched before the prompt | 141 MB | 144 MB | 141 MB |
| Guest instructions a second (shared machine) | 17 M | 6 M | 25 M |
| First sleep | 7.3 s | 7.7 s | 16.8 s |
| Wake after a reload | 68.9 s | 28.3 s | 46.0 s |
| Second sleep | 38.2 s | 8.1 s | 20.3 s |

Sleep was 455 to 483 s before the new emulator's named suspend; it is now seconds. Timed workloads in Chromium:
300 runs of `/bin/true` 103 s, `perl` sum to 2 million 62 s, a prime sieve to 50,000 42 s, SHA-256 of 4 MB 44 s, gzip
of 4 MB 83 s, 64 MB written to the disk 25 s. These are the tab's numbers at 17 MIPS; the native machine
(`docs/NATIVE-MACHINE.md`, hologram-hv) runs the same kind of work in tenths of a second.

## Found by this run and fixed

- The Firefox emulator panic (Firefox refused executable memory; the emulator then wrote past its emptied compiled-code
  cache): hologram-compute#192, in this catalog.
- Re-entry of the emulator from Firefox's synchronous fetches: every call goes through the worker's gate.
- Q's line splitting the prompt as it was drawn: notes wait for a line's end.
- systemd's start-up status ("Job … running", "Reached target") printed into the person's shell after a wake: the
  wake's hidden line now sets `dmesg -n 1` and turns systemd's status off (SIGRTMIN+21 to PID 1).
- Alpine's task runner started with `bash` and `disown`, which its shell lacks: started only where bash is.
- Piece requests: a place that lacks an object is not asked again, and a pack is fetched in at most four ranges. The
  public IPFS gateways answered bursts with 429 and no CORS header, which stalled the machine.

## To rerun

On a quiet machine, from `shell/`: `node bench/linux-stress.mjs --engine chromium` (then `firefox`, `webkit`). Results
and screenshots go to `shell/bench/stress/`, which git ignores.
