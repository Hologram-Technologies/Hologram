# Holo apps: what was run, and the numbers

2026-12-08, holo-apps session. This machine: Windows 11, Node 22.21.0, Chromium 141.0.7390.37 (the one Playwright
already had installed; headless). Nothing posted, pushed, committed or downloaded as a binary. No cargo, rustc or
native Lean job was run.

## The example

`gabrielecirulli/2048` (MIT), commit `478b6ec346e3787f589e4af751378d06ded4cbbc`, root tree
`693fbb47db2d71aa65cc0e566a288473970233e6`. 34 files, 603,765 bytes. A static web app: it needs no toolchain, so no
download was needed.

From the typed address `gabrielecirulli/2048` to the running app, in a page, no server building or running anything:

1. Two calls to `api.github.com` (commit with its root tree; the recursive tree), 34 files from
   `raw.githubusercontent.com` at that commit.
2. Every file hashed to the git blob id its tree names; every folder's tree object rebuilt and hashed, up to the
   root tree id the commit names.
3. Every file named by BLAKE3; the manifest (one piece listing them) is
   `blake3:0dcb968d5f2aa3fb1b6911ae6558fde8a65109ff498c5074b739bdf7aff11d23`.
4. The app's LexLean model written from the facts (`example/Model.lex.tex`, 6,646 bytes) and projected in the tab
   by LexLean build 8cc842abbc as WebAssembly (ts-std, no certificate). Model's source id
   `blake3:450c1be13518e8ab7fb92e3d01f8ef4a9942b0bb577bc4095faccf72bae75e73`; projected code 16,679 bytes.
5. The projection read: kind 1 (static web app), lane 1 (page), plan `hold <manifest>` then
   `page index.html 1024 768`, hosts none, and the model's own check of its plan (`sound`) true. The runner
   starts nothing unless that check is true on this device.
6. The app record `blake3:dd89480a42e31e1814a807b9f0d64e2bf82ec1849038958454a73a2f966cbb6b` kept.
7. 35 pieces handed by message to the app origin, each hashed there again; the frame opened at
   `/run/<manifest>/index.html`; a service worker answered every file from checked pieces.

Seen in the frame: title "2048", 2 tiles on the board, 10 scripts run, the app's own font loaded, origin
`http://127.0.0.1:8395` (not the Hologram page's). Picture: `example/running.png`.

## Times (ms)

Four fresh browser profiles, each: one first start, then three reloads with a repeat start. Run 4 was taken
after the `sound` root was added (four roots projected in place of three).

| | Run 1 | Run 2 | Run 3 | Run 4 |
|---|---|---|---|---|
| First start, total | 17,687 | 870 | 719 | 705 |
| of it: GitHub, all | 16,672 | 268 | 245 | 259 |
| of it: first API answer | 16,219 | 99 | 89 | 95 |
| tree listing | 232 | 22 | 22 | 20 |
| 34 files fetched | 128 | 128 | 120 | 129 |
| git ids checked, tree rebuilt | 31 | 5 | 3 | 4 |
| BLAKE3 of all files | 61 | 13 | 11 | 11 |
| pieces kept on the device | 232 | 184 | 127 | 75 |
| model projected (LexLean in the tab) | 204 | 134 | 116 | 143 |
| pieces handed to the app origin and checked | 399 | 234 | 180 | 155 |
| frame loaded | 111 | 33 | 32 | 57 |
| Repeat starts, total | 98, 60, 59 | 77, 58, 72 | 58, 60, 61 | 68, 81, 72 |
| Requests outside this machine on a repeat start | 0 | 0 | 0 | 0 |

Run 1's 16 s was one wait for GitHub's first answer in a new browser profile. Cause not found; it did not recur.
The LexLean build (20.7 MB) was served from this machine; over a network its fetch would add to a first start
(not measured). In Node the same import took 595 ms and the projection 137 ms.

## Checks

| Check | Result |
|---|---|
| A file with one byte added at import | refused (`integrity`) before anything is kept |
| The app's own code fetching `https://api.github.com/zen` (a host its model does not name) | refused by the browser under the policy header |
| A file the manifest does not list | answered 404 by the worker, marked refused; never asked of a server |
| One byte changed in a kept piece, then the app opened again | that file answered 409, refused |
| Other kinds through the same rule (facts changed by hand): Vite project, Express server, Rust, Dockerfile, compose, unknown | kinds 2, 3, 4, 7, 8, 0 and lanes 2, 2, 3, 3, 3, 0, each with the plan expected (`test.mjs`, 12 of 12) |
| A model with a wrong term | refused by LexLean with code LLT4001 and its line |
| The model's 7 theorems, by Lean 4.32.2's kernel as WebAssembly | 7 of 7 proved; kernel open 2.5 to 10.1 s, judging 69 to 92 ms |
| The same model with one false claim planted (`lane 0 = 1`) | that claim refused by the kernel, the other 6 proved |

## Headers read (2026-12-08), each with `Origin: https://example.org`

Answer any origin: `api.github.com`, `raw.githubusercontent.com`, `cdn.jsdelivr.net`, `registry.npmjs.org`,
`pypi.org/simple`, `static.crates.io`, `proxy.golang.org`.
Do not: `codeload.github.com` (only `render.githubusercontent.com`), `github.com/<repo>.git`, `github.com` archive
redirects, `index.crates.io`, `registry-1.docker.io`, `auth.docker.io`, `ghcr.io`, `dl-cdn.alpinelinux.org`,
`deb.debian.org`. `files.pythonhosted.org` answered a redirect; its end was not followed.

## Where the path stops

- **The Linux machine was not started.** Free memory read 3.5 and 3.9 GB, under the 6 GB rule. The `hv` binary
  (1.27 MB) and a 557 MB store from the hologram-hv session are in WSL (`/root/hv-target/release/hv`,
  `/root/hvstore`); I did not run them. So the machine lane is proved only as far as the model: a Rust, Dockerfile
  or compose repository gets the right kind, lane and plan, and the page then says it stops there.
- **The Node lane was not run.** The Hologram shell's Node layer and installer were read, not joined.
- No toolchain or image was fetched, so no build of any repository happened anywhere.

## Not verified

- Every "theirs" number in DESIGN.md (boot, wake, sleep sizes, Node installs, starter passes).
- The kernel judged a snapshot relabelled from format 4 to 2 (the home page prototype's known gap): that the
  lowered statements are the ones the model means has been checked by nobody.
- The projected code is from an unreleased LexLean build and has no certificate.
- That the commit id names the root tree: GitHub's answer over TLS. The files are bound to the tree id, not to the
  commit id.
- Firefox, Safari, a phone, the Hologram desktop app's webview. The built-in browser pane of this tool refused to
  register any service worker, so the page was driven in headless Chromium only; no person looked at it live.
- Repositories with submodules, LFS files, symbolic links, more than 5,000 files, or names with characters outside
  `A-Z a-z 0-9 _ . : / -` in the entry path (the model writer refuses those).
- Only one repository was started. Kinds other than static were exercised by changing facts by hand.
- One app origin serves every app in the prototype; isolation between two apps was not built or tested.
- The first-run question, the card as a streamed tree, a newer-commit check on a repeat start: not built.

## Files

| File | What |
|---|---|
| `DESIGN.md`, `NEEDS.md`, this file | the design, the needs, the results |
| `import.mjs` | reads a repository at a commit, checks it against git's ids up to the root tree, names every file by BLAKE3 |
| `rules.lex.txt` | the rules every app model carries: `kind`, `lane`, `planOf`, `granted`, `listed`, `machines`, six theorems |
| `model.mjs` | writes an app's model from facts, projects it with LexLean, reads the roots, makes the app record |
| `apps.mjs`, `index.html`, `apps.css` | the page: one field, first and repeat start |
| `origin/boot.html`, `boot.mjs`, `app-sw.js` | the app origin: takes pieces by message, answers files from checked pieces with the model's policy |
| `serve.mjs` | two static servers on this machine (page 8394, app origin 8395) |
| `test.mjs`, `run-browser.mjs`, `judge.mjs` | the Node checks, the browser run, the kernel's verdicts |
| `example/` | the model, projected code, app record, manifest, plan, browser run, verdicts, picture |
| `lib/`, `model/` | copies from the holo-games folder (BLAKE3 is prism-code 0.11.14's, MIT) and its LexLean project files |

Run: `node serve.mjs`, then `node test.mjs`, `node run-browser.mjs`, `node judge.mjs`, or open
`http://127.0.0.1:8394/` in a browser that allows service workers. Each test run spends 2 to 3 of GitHub's 60
calls an hour.

## Machine lane (added later on 2026-12-08)

State: **the app ran in the machine from its model's plan, slept under an address, and started again from that
address three times.** Windows free memory was 3.0 to 3.7 GB at the time, under the 6 GB rule; the owner said to
proceed, and each run was capped at 1 GB.

What ran:

| What | Result |
|---|---|
| The hologram-hv session's Debian 13 machine woken from its snapshot `blake3:d8d371fe…04ef` (store `/root/hvstore-api`, KVM in WSL, capped at 1 GB), one probe command, powered off | exit code passed through (7); 2.95 s around the whole call, measured once; nothing written to the store (both stores compared byte for byte afterwards: unchanged) |
| What that guest holds | Linux 6.12.118, `sh`, `bash`, `perl`, `tar`, `base64`, `sha1sum`. No compiler, no Python, no Node, no `curl`, no `git`. 1,973 MiB, 188 MiB used. Its clock read 6 December (the day it slept) |
| `dylanaraps/pfetch` (MIT, one POSIX shell program) read from GitHub and checked | commit `a906ff89680c78cec9785f3ff49ca8b272a0f96b`, root tree `287f23f756b91e672f1be6d24f954bad540c7a6b` rebuilt, 6 files, 64,335 bytes, 2 API calls, manifest `blake3:dd803ef0be092e99ffb36be56623efdd5cd07f45d6cf09456795d2875c0435f8` |
| Its model projected in Node by LexLean 8cc842abbc | kind 10 (shell program), lane 3 (the Linux machine), hosts none, `sound` true; plan `hold <manifest>`, `machine 10 2048 1536`, `run 0 pfetch`, `keep slept` (`example-machine/plan.json`, `Model.lex.tex`) |
| The same repository before the rule put a shell program ahead of `make` (it has a Makefile, for install only) | kind 9, the general machine plan with a `fetch` step and no host named: `sound` false, and the runner refused to start anything. The check did its job |
| The 12 Node checks after the rule change | 12 of 12 |

The run (`node machine.mjs dylanaraps/pfetch`, record in `example-machine/run.json`):

| Step | Number |
|---|---|
| First start, typed address to the machine asleep again | 1,753 ms |
| of it: GitHub (2 API calls, 6 files, checked up to the root tree) | 231 ms |
| of it: LexLean opened and the model projected, in Node | 33 + 198 ms |
| of it: the machine (wake, 6 files written in the guest and each hashed there to its git id, `./pfetch`, sleep) | 1,289 ms from Node; 1.142 s around `hv` |
| the program itself in the guest | 0.080 s |
| sleep | 0.598 s, 14,480,614 bytes written to the store |
| Snapshot kept | `blake3:0253d1f9db6710a15ad11a8a0cc3453afe9cb32a37038f9b846882f07be4b3ee` under start key `blake3:68e3a748bacc395a65c651aaa6ce2299b7a8c883fcb3463273839273c66868a9` |
| Repeat starts (snapshot by address, the command, power off), three | 0.425, 0.480, 0.393 s around `hv`; 0.534, 0.610, 0.526 s from Node; program 0.133, 0.174, 0.112 s; exit 0 each |
| GitHub, LexLean or files sent on a repeat start | none |
| One byte added to `pfetch` before it is sent (`--spoil`) | refused in the guest, exit 97, before the program ran; nothing kept; 2.2 s |

The program printed, from inside the guest: Debian GNU/Linux 13 (trixie), kernel 6.12.118+deb13-amd64, 136 packages,
memory 206M / 1973M.

The store `/root/hvstore-api` is the hologram-hv session's. It grew by 14,573,602 bytes (pack) and 113,652 bytes
(index); its index from before is at `/root/holo-apps-scratch/index-api.before`. The first try used the older `hv`
build (6 December), which ignores `--sleep` on `run` without saying so; the run above used
`/root/hv-flush-target/release/hv` (7 December).

Not done: a server in the guest reached through a forwarded port; any kind that needs a toolchain or a host; the
machine lane from a page (this runner is Node on the host calling `hv` in WSL); Windows' own hypervisor path; more
than one repository. Each number was measured once, except the repeat start (three times).

Found on the way:

- The older store `/root/hvstore` holds snapshots whose guest agent speaks protocol 1. The current `hv run` sends
  protocol 2 (working directory first); that agent reads the empty directory as a ping and answers exit 0 with no
  output, for any command. Nothing reports the mismatch.
- `hv run` has no way to put a file in the guest's `/workspace` (the library has `write_path`; the command line does
  not), and only `hv screen` can forward a port. So this runner sends the files inside the command (one argument to
  the guest's shell: about 90 KB of source at most) and cannot reach a server in the guest.
- A woken guest keeps the clock of the moment it slept.
- A machine plan made by the general rule (`fetch`, `build`, `start`) is never `sound` with an empty host list. Every
  kind but "shell program" therefore needs hosts named in its model (a registry, a toolchain host) before it can
  start, which is the owner's decision 4.

The rule change moved the page example's addresses: its model is now `blake3:753f2294…97e9` and its app record
`blake3:ccec74c4…d53b` (same commit, tree and manifest). The 7 kernel verdicts above are for the earlier rules text;
the rules now carry 8 theorems plus the app's one, and those 9 have not been judged.

## The operations know-how moved into the model (2026-12-08, later)

Before, the plan for a built app carried placeholders ("lockfile", "build", "start"). Now the rules text holds, per
kind, what an operator would otherwise decide: the hosts it may reach (`hostsOf`), and the install, build and start
commands (`installOf`, `buildOf`, `startOf`). A plan is made from those tables. In every plan only the install step
may reach a host; build and start run with no network. `open.mjs` is one door for any address: it prints what the
model decided in plain sentences and says whether this computer can start it today.

| Check | Result |
|---|---|
| The 12 Node checks on the new rules | 12 of 12 |
| The example model's 10 theorems, by Lean 4.32.2's kernel as WebAssembly (`example/verdicts.json`) | 10 of 10; kernel opened in 2.3 s, judged in 75 ms |
| Among them, one claim over every kind the rule can give (0 to 10): its plan reaches only its listed hosts, and at most one step reaches any | judged, by `decide` |
| `node open.mjs dylanaraps/pfetch` | shell program, the Linux machine, no host, 4 steps, starts today; read 854 ms, model 194 ms |
| `node open.mjs rakyll/hey` (a Go program that also has a Dockerfile) | Dockerfile, the Linux machine, 3 Docker hosts while it installs, 7 steps, check holds, does not start today; read 1,773 ms, model 199 ms |
| `node open.mjs heroku/node-js-getting-started` | not read: GitHub answered 403, the 60 calls an hour for this network address were used up (other sessions share it) |

The exact text of the claim over every kind, as in `rules.lex.txt`:
`((kindSound 0) && ((kindSound 1) && ... (kindSound 10))) = true`, where `kindSound k` is
`(listed (count (hostsOf k)) (planOf (lane k) k "a" "e" 0 0)) && ((netRuns (planOf (lane k) k "a" "e" 0 0)) <=? 1)`.
Caveat, unchanged: the kernel read a snapshot relabelled from format 4 to 2, so these stay "judged in this tab" in
notes and are not shown as proved in a product. The earlier 7 verdicts are kept as
`example/verdicts-7-earlier-rules.json`.

Not verified, new:

- The commands in the tables are each ecosystem's usual defaults, written by me. None was run. The Node, Rust, Go,
  Python, Dockerfile, compose and make plans have started nothing anywhere.
- The Docker steps are names of operations ("pull the base image layers"), not commands; hologram-compute's image
  assembly would carry them out.
- The host lists are from documentation and the header checks above, not from watching a real install.
- The rules changed, so the machine example's start key changed; the snapshot kept earlier is under the old key and
  the machine was not run again (disk).
- The page example's model and app record addresses moved again (`example/app.json`).

## Node lane (2026-12-08, later)

State: **a Node server app ran from its model's plan in the Hologram shell's own container**, the one the Hologram IDE
page (`hosts/web/project.html`) boots: `@holospace/api` with Node in it, imported read-only and unchanged from the
checkout (commit 5b6725ba). No machine, no server. New code: `plan.mjs` (54 lines: the
plan runner and the host gate) and `node-lane.mjs` (the Node command that drives it).

The app in this run is a fixture written in `node-lane.mjs` (a five-line Express 4.21.2 server and its
package.json), not a GitHub repository: GitHub's hourly limit was used up. A real repository is queued for when
the limit resets; its result is added below when it has run.

| Step | Number |
|---|---|
| First start, total | 2,146 ms |
| of it: the model projected | 314 ms |
| of it: the container booted, files mounted | 160 + 42 ms |
| of it: `npm install` (the plan's only step allowed a host) | 1,342 ms; 136 requests, all to registry.npmjs.org, about 728 KB |
| of it: `npm start` to the server announced | 262 ms |
| `GET /` on port 3000 | 200, "Hello from a Hologram Node app", 16 ms |
| Repeat starts, three: a new container restores the tree kept under the start key (node_modules included), then only `npm start` | 210, 194, 198 ms to the same answer; of each, 13 to 20 ms is boot and restore |
| Requests outside this computer on a repeat start | 0 |
| The model's host taken away (`--deny`) | `npm install` refused: "registry.npmjs.org is not a host this step may reach"; 0 requests let through, 6 refused; no server |

How the plan is enforced here: the container's installer is given one fetch (the gate), which lets through only
https requests to the hosts the current step may reach; the model gives `npm install` the registry and every other
step nothing. A process in the container has only the container's own loopback (the shell's rule, not mine).

Not verified:

- A real GitHub repository in this lane (queued).
- A browser. This ran in Node 22 on the host; the shell's own tests cover Chromium, Firefox and WebKit, mine do not.
- The kept tree is in a store in memory, so "repeat" is a second container in the same process. In a tab the shell's
  store is the browser's durable storage; that path was not run here.
- The repeat start reuses the plan already read; reading the kept projection by address (as the page lane does,
  58 to 98 ms in a tab) is not joined to it.
- Apps with a build step (kind 2), https from the app itself, pnpm or yarn lockfiles, native add-ons.
- Each first-start number was measured twice (2,166 and 2,146 ms); the table is the second run.

## Faster by address (2026-12-08, later still)

Three things are now kept by address, and each removes work from a start. Measured in Node 22 on this computer with
the Express fixture (GitHub's limit was still used up); `example-node/fixture.json`, `example/rules-once.json`.

| What is kept, under what address | Before | After |
|---|---|---|
| **The rules, projected once** (`rules.projected.mjs`, 22,424 bytes, `blake3:a77aef06…aa69`). A start applies the kept functions to the app's facts; LexLean does not run on the device | 43 ms per app with LexLean already open, 314 ms in a cold start, and the 20.7 MB LexLean build fetched first | 0.35 ms per app; the piece opens in 6 ms |
| **The built tree**, under the start key (the address of the files, the model and the rules) | first start 1,482 ms | repeat start 176, 202, 190 ms; 0 outside requests |
| **The resolution**: the lockfile an install wrote, under the address of the package.json it came from, with the shell's package store by BLAKE3 | a different app's first start: 1,482 ms, 136 requests to the registry | a different app with the same package.json: **first start 217 ms, 0 outside requests**; its install 44 ms |

First start of the Node fixture, end to end: 2,146 ms before, 1,482 ms now (install 1,180 ms, start 247 ms).

The kept rules are held to the long way: for all 11 kinds, the kept functions give the same kind, lane, hosts, check
and plan as the per-app model projected by LexLean (`node rules-once.mjs`, 11 of 11). The app's model text is still
written and its address is in the start key; it is projected only when someone asks to see or judge it.

Where the remaining time is:

- A first start with packages never seen: the registry (1.2 s for 68 packages here). Only a lockfile in the
  repository or a resolution kept by address removes the metadata half of it.
- A repeat start: about 165 of the 190 ms is `npm start` starting Node; boot and restore are 12 to 20 ms.
- A first start from GitHub: 230 to 270 ms for the two API calls and the files (measured in the page lane).

Not verified:

- All of this in a browser tab, and across two visits (the store here is in memory in one process).
- The resolution memo on packages whose install differs by platform, and with a registry that has published a newer
  matching version since: a kept lockfile gives the versions of the day it was made. That is what a lockfile is for,
  and it is a choice a person may want to see.
- The 11-kinds check uses made-up facts, not 11 repositories.
- A real repository in the Node lane is still queued behind GitHub's limit.

## Git's own transport, and a real repository in the Node lane (2026-12-08, last)

**No hourly limit outside a tab.** `git-read.mjs` reads a repository at one commit over git's smart HTTP: two
requests to github.com, none to api.github.com. It ran while the API limit stood at 0. Every object in the pack is
hashed; the commit object must hash to the commit id asked for, so here the commit id fixes every byte (the API
route had to take the commit-to-tree binding on GitHub's word). A tab cannot use it: github.com answers no other
origin. The Node runners (`open.mjs`, `node-lane.mjs`, `machine.mjs`, `test.mjs`) now use it; `--api` takes the
old route.

| Repository | git route | Same as the API route earlier today |
|---|---|---|
| gabrielecirulli/2048 | 641 ms (names 296, pack 328, check 4, BLAKE3 13); pack 312,124 bytes for 603,765 bytes of files | commit, root tree, 34 files and the manifest address `blake3:0dcb968d…1d23`: identical |
| dylanaraps/pfetch | 349 ms; pack 20,877 bytes for 64,335 bytes of files | commit, root tree, 6 files and the manifest address `blake3:dd803ef0…35f8`: identical |

Two routes that share no code past the address give the same tree address. Measured once each.

**A real repository in the Node lane: `heroku/node-js-getting-started`** (MIT, Express 5 and EJS, with its own
lockfile), commit `d33649d5ed`, 21 files, 219,414 bytes (`example-node/heroku--node-js-getting-started.json`).

| Step | Result |
|---|---|
| Read over git, rules applied | Node server, Node lane, host registry.npmjs.org, check holds |
| `npm install` from its lockfile | exit 0 in 2,056 to 2,136 ms; 347 requests, all to registry.npmjs.org, about 11 MB |
| `npm start` to the server announced | 356 to 388 ms, port 5006 |
| First start, total | 2,464 and 2,583 ms (two runs) |
| Repeat starts | 367 to 405 ms, 0 outside requests |
| **The app's own pages** | **`GET /` and its static files answer 500.** Not working |

Cause of the 500, from the app's own stack: the package `send` (under `express.static`) calls `Stream.call(this)`,
the older way to inherit, and the shell's Node layer defines `Stream` as a class (`hosts/web/node/stream.mjs` line 22),
which cannot be called without `new`. So the plan was carried out in full and the server runs, but an Express app
that serves static files does not answer in the shell's Node layer today. The fixture answers 200 because it serves
no static files. This is the shell's to fix; I did not edit it.

Checks after the rule changes: the kernel judged 10 of 10 theorems of the current example model (judged in 65 ms).
`test.mjs`: 11 of 12; the one that fails is the spoiled-file check, which needs the API route and got GitHub's 403.
A thirteenth check (both routes give the same address) is written and has not run for the same reason.

Latest fixture numbers (third run): first start 1,348 ms; repeat starts 126 to 131 ms; a second app with the same
package.json, first start 177 ms with 0 outside requests.

## GitHub card for the home page (2026-12-08)

A card shaped like the Games card (`github/github.mjs`, `mount(frame, anchorOf, { origin })`): one field, search,
press to run. The engine runs in the app origin (`origin/engine.mjs`); the home page origin runs no repository code.
Hand-over for the HTML session: `GITHUB-CARD.md`. Test: `node run-widget.mjs`, output in `example-widget/`.

Headless Chromium 141, card standing alone: ready 60 ms; search answered by GitHub in 73 to 622 ms; first open of
gabrielecirulli/2048 press to shown 861 to 1,194 ms with 35 outside requests; repeat opens press to shown 77 to 87 ms
with 0 outside requests (6 runs); dylanaraps/pfetch 642 ms, not run, plan and reason shown; 0 console errors.

Not verified: the card inside the real home page; any browser but Chromium; Node and machine lanes from the card.

### Card, second version after the HTML session's review (2026-12-08)

Engine moved to its own origin (port 8396); apps stay on 8395; the app frame is sandboxed; the card checks the
address the engine returns. From inside a running app: replacing the top page is refused, and the app can read 2
windows (itself and the app origin's door), not the engine or the page. First open 861 ms press to shown; repeat
80 to 84 ms with 0 outside requests. Open point: all apps share one origin, so one app can change another's list
of allowed hosts; an origin per app closes it.

### Card inside the home page (2026-12-08)

The Claude desktop app's browser pane (Chrome 156 inside the app) refuses every service worker registration
("An unknown error occurred when fetching the script"), also for the app origin opened alone. A web app's files are
answered by that worker, so in the pane the card now says so in 0.9 s instead of waiting for ever (door time limit
8 s). In headless Chromium 141 the card inside the home page (localhost:8765 and 127.0.0.1:8765) runs 2048, 2 tiles
seen: first open 3.5 s press to shown while the home page was still loading its own content, later opens 229 to
374 ms. Standing alone: first 378 ms to 1.3 s, repeat 77 to 90 ms.

### Stress test in the embedded browser (Claude desktop app pane, Chrome 156, 2026-12-08)

The pane refuses service workers, so the app origin gained a second way to show an app: the server answers
/run/<hex>/ with one fixed page (origin/stage.mjs) that reads the same pieces, hashes each again, turns them into
blob addresses, rewrites references between files, and shows the first file in an inner frame under a policy that
reaches no outside host. Where a service worker is allowed, nothing changed.

Card standing alone in the pane, press to app shown, repeat starts, 0 failures in 120 opens:
- gabrielecirulli/2048 (34 files, 0.6 MB), 60 opens: p50 56 ms, p95 78 ms, max 87 ms.
- jakesgordon/javascript-tetris (5 files, 0.07 MB), 20 opens: p50 42 ms, p95 67 ms.
- hextris/hextris (74 files, 1.5 MB), 20 opens: p50 102 ms, p95 165 ms.
- ellisonleao/clumsy-bird (51 files, 4.0 MB), 20 opens: p50 207 ms, p95 345 ms.
First starts (GitHub read included): 1.0 s (2048), 1.0 s (tetris), 2.6 s (hextris), 2.4 s (clumsy-bird).
Inside the home page in the pane: first open of 2048 654 ms; arrow keys move tiles.
Fast typing of 6 letters: 1 request, rows 924 ms after the first key (184 typing, 300 wait, 436 GitHub).
Found and fixed: two presses at once left the first waiting for ever (now one open, shared); Escape inside the app
did not close it (now does, in the stage path); focus did not return to the field after close (now does).
Observed, not explained: the page's script memory read 5 MB at start, 67 to 91 MB after 120 opens; not checked
after a forced collection. Outside hosts an app asks for (fonts, ads) are refused by policy, as intended.
The pane was not in view during the runs, so animation timing was not measured.

### Stress test with many GitHub apps, and a gap survey of complex ones (2026-12-08)

Method. GitHub's API limit (60 reads an hour, shared) was used up, so repositories were read over the git route
(`stress-read.mjs`, `stress-kinds.mjs`: no limit, every byte fixed by the commit id), the kept rules were applied as
the engine applies them, and `stress.html` handed each app's pieces to the app origin's door and ran it in a
sandboxed frame as the card does. The engine's own GitHub read was not exercised by this test.

Web apps, 39 repositories the rules call a static web app (45 MB, 5 to 590 files each), in the Claude desktop app's
browser pane (Chrome 156, no service worker, so the stage page shows them):
- 39 of 39 shown; 0 timed out; 0 pieces refused.
- First show after the pieces are held: median 83 ms, 37 of 39 under 300 ms, slowest 815 ms (104 files).
- Repeat show, 5 each, median of medians 93 ms; slowest app 505 ms (590 files, 8 MB).
- Handing pieces to the app origin (hashed again there): median 62 ms, slowest 1.2 s (590 files).
- Reading a repository over git, in Node: 0.3 to 0.9 s for these.
- 12 of 39 ask outside hosts (fonts, analytics, ads, a library from a public host); all refused by policy. For 10
  that is cosmetic. 2 are broken by it: they load jQuery from ajax.googleapis.com.
- Fixed during the test: inline module scripts, addresses in styles set by script, `new Audio(address)`,
  `history.replaceState` and service worker registration inside the app.
- Looked at by eye: 2048, Hextris, Tetris, Clumsy Bird. The other 35 were judged by counts (elements, canvases,
  script errors, failed loads), not by eye.

Complex repositories, 63 read and classified, nothing run:
- 12 Node app with a build and 4 Node server: sent to Node in the tab. That lane runs in Node on this machine; it
  is not wired into the card, and one real server answered 500 from a gap in the shell.
- 21 to the Linux machine (5 compose, 4 Dockerfile, 5 Python, 3 Go, 2 Rust, 2 C or make): desktop app only; only a
  shell program has been run end to end.
- 1 static web app of 87 MB and 4,495 files (tastejs/todomvc): over the size this test allowed.
- 18 not recognised, 6 could not be read (5 over 5,000 files, 1 pack over the size limit).

Gaps found, most useful first:
1. Web app not at the root: 9 of the 18 unrecognised have their index.html in a folder (demo/, web/, build/, one
   folder per project). The rules look only at the root.
2. Wrong kind: a static app with a package.json is called a Node server or a build (adarkroom, impress.js,
   reveal.js); a Node tool with a Dockerfile is sent to the machine (http-server); a PHP app with a package.json is
   called a Node build (laravel). Libraries (express, lodash) are not apps and should be said so.
3. Outside libraries: an app that loads a library from a public host breaks, because the model lists no host for
   a static web app. Two ways: list the hosts the app's own pages name and show them on the card, or fetch those
   files once at first start and keep them by address. Owner's decision.
4. No rule at all: PHP, Ruby, Java, C#, Dart, C++ with CMake, configure scripts.
5. Size: 5,000 files and 64 MB per repository; a tab reads every file before the first show.
6. GitHub's limit: 30 first opens an hour without a sign-in. The git route has no limit but a browser cannot use it.
7. Node and machine lanes are not reachable from the card.
Not run for lack of memory (1.5 GB free): Node lane installs of the complex Node apps.

### Gap 1 closed: a web app whose first page is in a folder (2026-12-08)

`import.mjs` `facts()` now finds the first page when the root has no index.html: folders at most three deep, not
tests, fixtures or other people's code; dist, build, public first and src last. A page is taken only if every local
script and stylesheet it names is a file of the tree, it names at least one, it is not a build template
(%PUBLIC_URL%, <% %>) and its scripts are not source a browser cannot run (.jsx, .ts, .vue, .svelte). The rules in
LexLean are unchanged: they still decide from the same flag, and the plan's page step carries the folder path.

Of the 18 repositories no rule recognised: 9 are now a static web app (7 within the size limits, 2 over 64 MB:
jgraph/drawio, mdn/dom-examples), 9 stay unrecognised. Two wrong matches seen with the first version (nginx's docs
page, a React template) are refused by the checks above. The 39 earlier apps are unaffected (a root index.html is
used as before).

The 7 within limits, run in the embedded browser: 7 of 7 shown; first show 62 to 500 ms, repeat 60 to 672 ms
(largest 31 MB). One (couchfriends/breakout) is broken by a library on an outside host, as in gap 3. Looked at by
eye: bradtraversy/vanillawebprojects (its breakout game draws).

Not done: a repository that is a collection (50 projects, one page each) opens only its first page; `facts.entries`
counts the others, the card does not show them, and an address cannot name a folder yet. The app frame allows no
microphone or camera, so mdn/web-dictaphone shows but cannot record. `node test.mjs`: 11 of 12; the failing check
and the skipped thirteenth need GitHub's API, whose hourly limit was used up.

## Every app is a projection of its own LexLean model (2026-12-08)

What changed. The engine (origin/engine.mjs) no longer decides anything by hand. On a first start it writes one LexLean text for the app (the rules in rules.lex.txt plus this repository's facts), has LexLean (the 20.7 MB wasm, loaded once in the engine's origin) project it, keeps the model text and the projected code by address, and reads kind, lane, entry, hosts and steps by running that projected code. A repeat start loads the kept projected code by address, checks its hash, and runs it again; LexLean and GitHub are not asked. The record (profile hologram/app/3) holds the model address, the projection address and the rules address; a changed rules text makes the next start a first start. The card's bar shows the first 8 hex of the model address.

What is not a projection. The app's own program files are the repository's files. The model names them by one address (the manifest); the stage rewrites their links at run time. No kernel judged the per-app model: it is projected, not proved.

Measured in the Claude desktop app's browser pane (no service worker there), card standing alone, 127.0.0.1:
- LexLean opened in the engine's origin: 78 ms.
- Projecting one app's model: 151 ms for the first app, 21 to 41 ms for the next 8.
- Running the projected code: 3 to 10 ms.
- First start, whole: 1,386 ms (2048), 1,645 ms (hextris), 1,558 ms (clumsy-bird); GitHub reading is 85 to 94 percent of it.
- Repeat start, engine part: 4 to 5 ms, 3 of 3.
- Card row pressed, 2048 on screen: 85 ms (repeat start).
- Other kinds through the same path: impress.js, reveal.js, vanillawebprojects static web app in this tab; flask Python program, Linux machine; express and laravel not recognised. Each has its own model address.

## Wrong kinds closed, 82 repositories reclassified (2026-12-08)

Kind rule has 12 inputs (index 0/1/2 and foreign added). 21 of 21 kinds agree between the kept functions and a per-app projection. Static web apps found went from 1 to 14 of the 63 complex repositories; not recognised from 18 to 11; 6 remain unreadable (over 5,000 files or pack limit).

Stress page in the pane with the refreshed list: 52 of 52 apps shown, first show median 77 ms, worst 693 ms, 0 pieces refused. 20 ask for an outside host. 6 have a script error: 4 from an outside library that the policy blocks (adarkroom, html5-canvas-game-boilerplate, screenfull, couchfriends/breakout), 1 needs a build (voxel-mipmap-demo, wrongly taken as static), 1 network error (mumuy/pacman). The other 16 miss only fonts, counters or adverts.

## Open gaps after this round

1. Outside libraries: 4 of 52 apps break without them. Owner's decision: fetch once and keep by address, or keep blocking.
2. GitHub allowance: 60 requests an hour per network address, shared by every session and page on this machine; it was at 0 for most of this round. A first start costs 2. No route without it works from a browser yet.
3. A repository that will not run here is still read whole before the model says so (express 4.1 s, flask 4.4 s). The facts need only the file list and a few files.
4. Unbuilt pages that use require() pass as static (voxel-mipmap-demo).
5. Node and Linux lanes are not reachable from the card. No rules for PHP, Ruby, Java, C#, Dart, C++.
6. Microphone and camera are not granted to the app frame (3 MDN audio demos show but cannot record).
7. vitejs/vite and BurntSushi/ripgrep gave no answer within 60 s of being opened through the engine, and the card shows no progress while it waits. Not yet known whether slow or stuck.

## Outside libraries fetched once and kept by address (2026-12-08, owner's word: "Yes, fetch and keep")

What changed. libs.mjs reads the app's first page for scripts and style sheets on another host, fetches each once on a first start, keeps it by address, and hands it to the app origin's door with the policy. A style sheet's own files (fonts) are fetched one level deep. The stage gives the app the kept copy; the app's policy still reaches no outside host. Counters, adverts and social buttons are never fetched. Limits: 4 MB each, 16 MB and 40 files per app, 8 s each. The card's bar says how many outside files are kept. The engine and the test page may now fetch from any https host (connect-src https:).

Measured in the browser pane:
- Stress page, 52 apps: 52 of 52 shown. 19 apps had outside libraries; 126 files, 6.2 MB kept in all; fetching them took a median 119 ms per app, worst 956 ms.
- Apps with a script error: 6 before, 3 now. Fixed: screenfull, html5-canvas-game-boilerplate, couchfriends/breakout; adarkroom no longer lacks jQuery. Left: voxel-mipmap-demo (needs a build), mumuy/pacman and adarkroom (their own calls to an outside service, blocked).
- Through the card's engine: screenfull first start 1,404 ms with 1 library kept, repeat start 9 ms; opened from the card it runs with no script error.
- Missed: 1 host gave no answer (yui.yahooapis.com), and impress.js's font sheet names more than 40 font files.

Not done or not verified:
- Show times in this run were noisy (2048 first show 2,549 ms against 58 ms an hour earlier, with no library involved), so the cost the kept libraries add to showing an app is not measured.
- Outside pictures, sounds and data an app asks for are still blocked; only scripts, style sheets and their fonts are kept.
- The service worker path (ordinary browsers) does not serve kept libraries yet; only the stage path does.
- The app's LexLean model does not name the kept libraries; they sit in the record and the door's policy beside it.
- Each first start sends this machine's network address to the library's host once.

## Kept libraries on the service worker path (2026-12-08)

origin/app-sw.js now points the first page's outside scripts and style sheets at /lib/<manifest hex>/<piece hex> in the app origin, and answers those from the same hash-checked pieces, only for a piece the app's policy lists. A kept style sheet's fonts are pointed the same way.

Measured with run-libs.mjs, headless Chromium 141 with a service worker, opened through the card:
- sindresorhus/screenfull: first start 1,081 ms to shown (120 ms of it keeping 1 library); jQuery is a function inside the app; 0 script errors.
- icecreamyou/html5-canvas-game-boilerplate: 3,182 ms (590 files, 8.2 MB from GitHub; 36 ms keeping 1 library); jQuery is a function; 0 script errors.
- cykod/alieninvasion: 561 ms (171 ms keeping 4 files); the kept style sheet is applied and the kept Bangers font is loaded; 0 script errors.
- All /lib/ answers were 200.

Not covered on this path: an outside address a script builds by itself (the stage path covers script and link addresses set by a script; the worker path does not).

## Build lane: web apps that need npm install and a build (2026-12-08)

Built on what Hologram already has. The shell's own container (@holospace/api: its Node layer, its npm installer with esbuild and Rollup as their WebAssembly builds, its package cache by BLAKE3) does the install and the build. I copied the shell at commit 5b6725ba to holo-apps/shell-built (52 MB, test folders left out) and made its worker bundles there with its own pinned step (node bundle.mjs); the shell checkout is untouched. That step fetched the shell's pinned jco files from the npm registry.

The model. rules.lex.txt has a new kind 11, "web app with a build", and lane 4, "built in the tab, then shown as a page". Its plan is the model's: hold, run npm install (may reach registry.npmjs.org), run npm run build (no network), keep, page index.html. A new fact, bundle (a bundler among the packages, a build script, no server package), is the 13th input of the kind rule. A page whose script imports a package by bare name no longer counts as a ready page. 23 of 23 kinds agree between the kept functions and a per-app projection. Each built app has its own LexLean model, projected in the tab as before; the built files are named by a second manifest that records the source manifest, the rules address, the folder and the publish address the build wrote into its files.

New code: build.mjs (carries out the plan up to "keep", reads the built folder, names each file by address), build-lane.mjs (Node runner), engine and stage changes. Hand-written; projected is only the model and its plan.

Measured:
- Fixture (Vite 7.3.8 and TypeScript, 5 files), Node 22: install 1,317 ms, build 721 ms, 27 requests, all to registry.npmjs.org, 6.1 MB.
- mdn/todo-react (React, Vite), Node 22: install 3,029 ms, build 1,535 ms, 429 requests; 4 built files, 152,836 bytes.
- mdn/todo-react through the card in the Claude desktop app's browser pane: first start 29.9 s the first time (install 25.3 s, build 2.2 s) and 13.0 s the second time with the shell's package cache warm (install 9.8 s, build 2.5 s). Repeat start 5 ms in the engine; pressed row to app on screen 65 ms; the app shows 63 elements, 0 script errors, 0 failed loads.
- The pane was hidden during the installs, which slows timers; install time in a visible tab is not measured.

Real apps tried in Node: 1 of 10 built.
| Repository | Result | Cause (all in the shell, which I do not edit) |
|---|---|---|
| mdn/todo-react | built | |
| ahfarmer/calculator (create-react-app) | build failed | a Node built-in the shell does not provide (ERR_NOT_PROVIDED) |
| chvin/react-tetris (webpack 3) | build failed | process.binding("natives") is not provided |
| mdn/todo-vue | build failed | util.parseEnv missing in the shell's Node layer |
| adrianhajdin/project_3D_developer_portfolio (Vite 4) | build failed | esbuild 0.16 as esbuild-wasm: "The service was stopped" |
| sveltejs/template, solidjs/solid-todomvc | install failed | Rollup 3.15 and 3.20 are swapped for @rollup/wasm-node, which has no such versions; Rollup before 4 is plain JavaScript and needs no swap |
| michalsnik/aos | install failed | a dependency named by a GitHub address is refused |
| antfu/vitesse-lite | install failed | pnpm "catalog:" versions |
| vuejs/create-vue-templates | not read | 20,250 files, over the 5,000 limit |

Not done or not verified:
- The service worker path does not read a build's publish address yet; a built app whose files use one shows blank there. A built page with root addresses (/assets/x.js) is also not handled on that path.
- The engine's policy now allows 'unsafe-eval' and blob workers, which the shell's Node layer needs.
- Kept across visits: the built files and the model are; node_modules is not (a changed commit installs again, from the shell's package cache).
- Progress is not shown on the card during a 10 to 30 s first build.
- build-lane.mjs and build.mjs hold the same steps twice.
- Prism IDE: not touched. The same container and plan runner could open a GitHub app's files in the IDE; that is a proposal for the owner and the Hologram core session, not built.

### Build lane safeguards: what code I tested enforces, and what is only intended (2026-12-08)

Asked for by the LexLean coordinator. A build lane runs other people's install scripts, build scripts and plugins.

| Safeguard | State |
|---|---|
| Install scripts off | Enforced by the shell's installer, seen in output ("packages have install scripts, not run here"). Allowing one per package by the model's policy: not built. |
| Network during the build is the model's list only | Enforced by code: the installer gets one fetch (plan.mjs hostGate) that passes only https to the hosts the current step is given; the build step is given none. Tested for refusal in the Node lane earlier (--deny: 0 let through, 6 refused). Not tested for refusal in the build lane. In the runs here every request went to registry.npmjs.org. |
| A process in the container reaches only the container's loopback | The shell's rule; I did not test it. |
| Build runs only inside the tab's container | True for the card (engine origin, port 8396). NOT true for build-lane.mjs: it runs the shell's container inside a Node process on this machine. The build's code runs in the shell's Node layer there, not as real processes, but that layer is not a wall against hostile code. 10 public repositories were run that way. From now on real repositories are built in the tab only; the Node runner is for the fixture. |
| Built app shown from an origin that shares nothing with the home page | Enforced and tested earlier: the app origin (8395) is separate from the page and the engine. All apps share that one origin with each other, which is the owner's open decision. The wallet's origin was not checked. |
| The build itself runs away from the home page's storage | The engine origin (8396) is separate from the home page, but the build runs in the same origin that holds the engine's memo and kept models, under 'unsafe-eval'. A build that broke out of the shell's layer could read those. A separate origin for builds is intended, not built. |
| Licence recorded per app | Not done. |
| One build at a time, stop under 1 GB free memory | One at a time holds (the shell allows one container). Memory is not watched by code; I checked by hand before Node runs only (6 GB and 10 GB free). |

Also bound by the IDE contract, as told: nothing from LexLean build 8cc842abbc ships in the product, so this lane is a prototype in notes; the package.json reader stays hand-written, small and closed (it reads scripts and dependency names today; it does not yet refuse what it does not recognise).

### Builds moved to an origin of their own (2026-12-08)

A fourth origin, the builder (origin/builder.mjs, port 8397 in the prototype), now runs an app's install and build. It serves the shell copy and build code only (engine.mjs there answers 404), holds only the shell's package cache, and answers messages from the engine's origin only. The engine no longer serves or runs the shell (/hosts/web/ there answers 404), and its policy again has no 'unsafe-eval' and no workers. The engine sends the app's files and the model's plan, and hashes every file that comes back: the count, each file's address and the source manifest named in the built manifest must all match, or nothing is shown.

Measured in the browser pane with mdn/todo-react: first start 20.8 s with the new origin's package cache empty (install 17.6 s, build 2.7 s); repeat start 6 ms; pressed row to app on screen 50 ms; 63 elements, 0 script errors, 0 failed loads.

Safeguard table above, changed rows: "The build itself runs away from the home page's storage" is now built and tested as far as the origin split goes. Not tested: a build that tries to reach the engine or another host (no hostile build was run). The builder may be framed by the pages above the engine, because a browser checks every ancestor; it still takes messages from the engine alone.

## Build category stress test in the embedded browser (2026-12-08)

How. build-read.mjs read 58 candidate repositories over git (read only; nothing of them runs in Node) and applied the rules: 40 are "web app with a build" with the model's plan (hold, npm install, npm run build, keep, page). build-stress.html then built each in the builder origin in the Claude desktop app's browser pane, hashed every built file, handed the pieces to the app origin and showed the app. 24 were run (Vite, Rollup, webpack, Angular). The 16 create-react-app apps were not run: one install took over 2 minutes in the hidden pane, and in Node earlier a create-react-app build stopped on a built-in the shell does not provide.

Result: 1 of 24 built on the first run. After two fixes, 3 of 24 build and 1 runs correctly.

| Cause | Apps | Whose |
|---|---|---|
| Runs correctly: mdn/todo-react (install 9.2 to 10.6 s, build 1.4 to 2.4 s, shown in 39 ms, repeat 35 ms, 0 errors) | 1 | |
| Built, but the page is nearly empty: safak/react-admin-ui (13 elements). Likely its router expects to be at the address "/"; not confirmed | 1 | mine (stage) |
| Built, but a script fails: solidjs/solid-realworld ("Failed to resolve module specifier ./index.js") | 1 | mine (stage) |
| Vite 8 (rolldown needs a native part or threads): 4 end with code 0 and write nothing, 1 ends with 1 | 6 | shell (its README says "not yet") |
| Vite 6 with "tsc && vite build": ends with code 0 after 4 s and writes nothing; cause not known | 2 | shell |
| Vite 3 and 4: esbuild 0.14 to 0.16 as esbuild-wasm, "The service was stopped" | 2 | shell |
| Rollup 1 to 3: install fixed in my copy; the build then gives no end in 90 s | 2 | shell |
| pnpm "catalog:" versions | 3 | shell |
| A dependency named by a GitHub address is refused | 1 | shell (its kernel's rule) |
| Two versions of react wanted at one place ("needed as ^16 and as 17") | 1 | shell |
| webpack 1: process.binding | 1 | shell |
| Angular: its worker pool needs worker threads | 1 | shell |
| Monorepo tools (turbo, lerna): install over 75 s or build not reached | 2 | shell and size |

Fixes made this round:
- Mine: the built folder is now found when the build writes into a folder the source already had a page in (public); a build that ends with code 0 and writes nothing is said to be that.
- In my copy of the shell only (shell-built/install.mjs, one line): Rollup below 4 is installed as itself, not swapped for a WebAssembly package that has no such version. A proposal for the shell's owner.
- The card now says which step it is on (reading, projecting the model, installing, building); the service worker path reads a build's publish address and root addresses. Neither is tested yet in a browser with a service worker.

Each app's kind, lane and plan came from the kept projection of the rules (23 of 23 kinds agree with a per-app projection). Per-app model text was not projected in this test; it is on the card's path.

What this means. The lane works end to end for a current React and Vite 5 app. For the category as a whole it does not yet: 19 of 24 stop inside the shell's Node layer or installer, and 2 more need work in my stage. Closing those is mostly work in the Hologram shell, which belongs to other sessions.

## The two stage gaps from the build stress test, closed (2026-12-08)

Changed: `origin/stage.mjs` only (backup `origin/stage.before-root.mjs`).

1. Imports that go round in a circle (a chunk imports the file that imported it). The stage left such an import as `./index.js`, which a blob address cannot resolve. It now names the file `app-file:/<path>` and an import map in the page turns that name into the file's blob address. `solidjs/solid-realworld`: the "Failed to resolve module specifier" error is gone.
2. A built app is now written into an empty frame instead of shown from a blob address. The frame then has an address on the app origin, and the shim sets it to the address the app was built for (`/`, or the path of the publish address, e.g. `/todo-react/`) before the app's scripts run. Checked: the frame's address reads `http://127.0.0.1:8395/`. Static apps still use the blob path.
3. A script setting `link.href` is now mapped like `script.src`.

`safak/react-admin-ui` was not a gap. Its default branch is a starter whose whole page is "Hello World"; the built bundle is 142,673 bytes (React only). It ran correctly before and after.

Rerun in the embedded browser, three apps, builder origin:

| App | Install | Build | First shown | Repeat (median of 3) | Page |
|---|---|---|---|---|---|
| mdn/todo-react | 12,656 ms | 1,729 ms | 67 ms | 51 ms | 63 elements, 0 errors |
| solidjs/solid-realworld | 579 ms | 1,146 ms | 77 ms | 92 ms | 28 elements, 1 error, 45 requests refused |
| safak/react-admin-ui | 8,584 ms | 2,579 ms | 119 ms | 61 ms | "Hello World", 0 errors |

solid-realworld's remaining error ("Cannot read properties of undefined (reading 'reduce')") is the app asking its data server, which the policy refuses (a built app is given no outside host). Whether that server still answers was not checked. This is the open gap "outside data is blocked", not a stage fault.

Regression: the 52 static apps, same page as before: 52 of 52 shown, median 81 ms, 3 with a script error (the same count as before the change).

Not verified: the service worker path for built apps (root address, circular imports are not an issue there); the other 21 build-step apps were not rerun, since they stop in the shell before the stage is reached.

## A built app may reach the data hosts its model lists (2026-12-08)

Owner's word: "Yes, do it". Changed: `import.mjs`, `model.mjs`, `origin/engine.mjs`, `origin/stage.mjs`, `serve.mjs`, `github/github.mjs` (backups `*.before-reaches.*`); new `reaches-test.mjs`.

- Reader (`dataHosts` in import.mjs, fixed code): an https address in quotes in the app's own script files whose host starts with `api.` or whose path starts with `/api`, `/v<digit>`, `/graphql` or `/rest`. Not read: node_modules, tests, dist, build, minified files, text files. At most four hosts, in order of name. This goes by the shape of the address only; a tracker written as `/v1/…` would be listed.
- Model: each app's model text has a new root `reaches`: the hosts above if the kind is "web app with a build", otherwise none. Projected and run per app like the other roots. Node check (`reaches-test.mjs`): built app with two hosts gives both; built app with none, static app and Node server give none.
- Engine: the policy kept beside a built app's manifest now holds `reaches` (before: nothing). Memo key is `hologram.apps/9`, so apps opened earlier are read again once.
- Enforced, stage path: the stage header now allows https for requests, and the stage puts a policy tag first in each app's page that narrows requests to the listed hosts. Tested in the embedded browser with `solidjs/solid-realworld`: a listed host answered 200 (`api.github.com`, put in the policy by hand for the test and put back), `example.com` and `api.github.com` when not listed were refused by `connect-src`.
- Enforced, service worker path: the worker already built its header from the policy's hosts. Not tested for a built app.
- Card: a built app's line reads "install may reach registry.npmjs.org · the app may reach api.realworld.io".

`solidjs/solid-realworld` from the card: first start 3,406 ms (GitHub 1,398, model 118, install 409, build 1,004), repeat start 14 ms, shown 32 to 61 ms, 44 elements (28 before). The model lists `api.realworld.io`. That host no longer resolves, so the app shows its frame and "Loading articles..." and still reports one script error. Nothing here can fix a data server that is gone.

Only requests (fetch, XHR, sockets) are opened. Pictures, fonts and styles from outside hosts are still refused on the stage path (43 refusals in this app: fonts.gstatic.com and the dead demo host).

Not verified: an app whose data server is alive, end to end from the card; static apps are given no data host (not asked for).

## Built once, by address; and what hologram-compute gives this lane (2026-12-08)

Owner's word: keep stress testing in the embedded browser, making the most of κ addressing, LexLean and github.com/Hologram-Technologies/hologram-compute.

Built once (changed `origin/engine.mjs`): a build is now named by the BLAKE3 address of what went into it (source manifest, rules, plan, data hosts). If that name is known and the app origin still holds every piece, the install, the build and the library downloads are skipped, whatever the repository is called and even when the per-name memo is gone. `solidjs/solid-realworld` from the card with the name memo cleared: 2,973 ms with the build, 177 ms the second time (GitHub read 111, model 49, no build). This is hologram-compute's "identical work is addressed once and reused", applied to a build.

hologram-compute, read (README and file list only; nothing downloaded, nothing compiled):
- Its store contract (`KappaStore`, label `blake3:` + 64 hex, verify on read) is the one the shell copy already follows (`shell-built/kappa.mjs` says so) and the one my pieces use. Nothing to change.
- Its capability set (`network_fetch_endpoints`, attenuate only) is the same idea as the per-app host list added today. Not wired to it; mine is a browser policy header.
- Its browser space (`spaces/holospaces-browser`, a wasm32 peer) and its emulators would give a real Linux for builds the Node layer cannot do. Using them needs either a Rust compile (this machine had 3.3 GB free; the rule is 6 GB) or a prebuilt binary (needs the owner's word). Not done.
- Sharing a built app between devices by address (`KappaSync`) would let a second device skip the build. Not done; it needs a peer or gateway, which is the owner's decision.

Regression after today's changes: 52 of 52 static apps shown, 3 with a script error, as before. `node test.mjs`: 19 of 19.

Vite 8 probed once more in the browser (mdn/todo-vue): cause found, written in SHELL-GAPS.md. It is in the shell's installer and Node layer.

State of the build category: 3 of 24 build and run as their source says; 21 stop in the shell. That number did not move today.

## The builder made cross-origin isolated, and the installer's lock-file gap (2026-12-08)

Owner's word: "Yes, patch it" (my copy of the shell, for Vite 8). Vite 8 itself is not fixed; two other causes were found on the way and fixed, in my own files and my shell copy.

1. Isolation (mine: `serve.mjs`, `build-stress.mjs`, `origin/engine.mjs`, `origin/builder.mjs`; backups `*.before-isolated.*`). The shell's Node layer has worker threads and blocking waits only in a cross-origin isolated page (`shell-built/blocking.mjs`, `node/mailbox.mjs`). My builder origin was not isolated. Every origin of the prototype now sends `cross-origin-opener-policy: same-origin`, `cross-origin-embedder-policy: credentialless` and `cross-origin-resource-policy: cross-origin`, and the builder frame is given `allow="cross-origin-isolated"`. In the embedded browser the builder reports `crossOriginIsolated` true. Effect: `sveltejs/template` and `solidjs/solid-todomvc` (Rollup 1 to 3, "no end in 90 s" before) now build in 1.5 s and 1.9 s and run with 0 errors. Angular no longer fails at once on `new WorkerPool`; its build now gives no end in 90 s.
   Open: on the home page (the HTML session's, port 8765) the builder is isolated only if that page sends the same two headers. Not changed, not mine. Without them the builder works as before today.
2. Lock file (my shell copy: `shell-built/install.mjs`, backup `install.before-lock.mjs`; bundles rebuilt). When a repository has a package-lock.json, the installer takes every package as the lock names it, so esbuild and rollup stay their native selves and the substitute word is never asked. `vite build` then ends with code 0 and no output. This, not Vite itself, was the cause of item 10 (Vite 6 with `tsc && vite build`). Patch: the lock is kept, and esbuild and rollup 4 and later are taken as their WebAssembly builds at the same version, with the registry's integrity for that version, only where the runtime kernel's substitute word answers "wasm". Effect: `maciekt07/TodoApp` builds (262 elements, 0 errors).
   A first variant (drop the lock, resolve again) built `adrianhajdin/project_hoobank` (216 elements) but lost exact versions and hit peer-version refusals in two other apps; not kept.

Build-step apps, embedded browser, after both changes (24 run, create-react-app apart):

| Outcome | Apps |
|---|---|
| Build and run as their source says | 6: mdn/todo-react, sveltejs/template, solidjs/solid-todomvc, solidjs/solid-realworld, safak/react-admin-ui, maciekt07/TodoApp |
| Vite 8 or Tailwind 4: native rolldown, lightningcss, oxide; code 0, nothing written | 6: mdn/todo-vue, gothinkster/vue-realworld-example-app, mutoe/vue3-realworld-example-app, coreui/coreui-free-react-admin-template, reduxjs/redux-essentials-example-app (ends 1), satnaing/shadcn-admin |
| esbuild 0.16/0.17 as WebAssembly: "The service was stopped" | 2: adrianhajdin/project_hoobank, adrianhajdin/project_3D_developer_portfolio |
| Native @swc/core (plugin-react-swc) | 1: minimal-ui-kit/material-kit-react |
| Install "Failed to fetch" (pnpm or workspace monorepos; cause not looked at, may be my host gate) | 4: vitejs/vite-plugin-vue, ElMassimo/vite-plugin-image-presets, codesandbox/sandpack, lukasbach/react-complex-tree |
| Other single causes, unchanged | 5: chvin/react-tetris (webpack 3), michalsnik/aos (GitHub-address dependency), antfu/vitesse-lite (pnpm catalog), jgudo/ecommerce-react (two React versions), gothinkster/angular-realworld-example-app (no end in 90 s) |

3 of 24 this morning, 6 of 24 now.

Vite 8 needs three things in the shell, none small: the installer accepting a package's `wasm32-wasi` build (rolldown, lightningcss, Tailwind's oxide and swc all publish one), a `node:wasi` module in the Node layer, and threads (which isolation now gives). Not attempted.

### create-react-app, first one built in the tab (2026-12-08)

`lynn/hello-wordl` (react-scripts 5): install 82 s cold for ahfarmer/calculator, 32 s for hello-wordl, 5 s on a repeat (packages kept by address). `npm run build` fails: react-scripts' launcher calls `child_process.spawnSync`, which the shell refuses by name. With the build script run directly (`node node_modules/react-scripts/scripts/build.js`, a diagnosis switch `?build=` on the stress page, not the model's plan) and one line added to my shell copy (`fs.realpath.native`, which fs-extra reads when it loads; backup `node/builtins.before-realpath.mjs`), it builds in 8.2 s and runs: 105 elements, 0 script errors, one tracker script refused.

So for the 16 create-react-app apps two things stand between the plan and a page: `fs.realpath.native` (one line) and `spawnSync` (needs a child the caller can wait for; the shell has the waiting part in an isolated page, not the wiring). Only hello-wordl was built; the other 15 were not run.

Regression with the isolation headers on: static apps 51 of 51 shown when read (the 52nd was under way), median 69 ms, the same 3 with a script error, 125 outside files kept. Not rerun after that: the card path from the home page, `node test.mjs`.

## The model names the build command for react-scripts apps (2026-12-08)

Owner's word: "Yes, do it". Changed: `rules.lex.txt`, `import.mjs`, `model.mjs`, `origin/engine.mjs`, `rules-once.mjs` (backups `*.before-cra.*`), rules projected again (`rules.projected.mjs`, pin `example/rules-once.json`, rules address blake3:d8e7944d…); new `stress-replan.mjs` (plans worked out again from kept pieces, no network).

- Reader: the `bundle` fact is 2 when the build script is exactly `react-scripts build` and react-scripts is a dependency (1 as before for other bundlers).
- Rules: new kind 12, "web app built with react-scripts", lane 4 like kind 11. Its plan is the same five steps, with the build step `node node_modules/react-scripts/scripts/build.js`: the script react-scripts' launcher would start as a child and wait for, which a tab cannot do. The theorem over all kinds now names kinds 11 and 12 too (judged by no kernel here). Kinds 11 and 12 both get the data hosts (`reaches`).
- Checks: 24 of 24 kinds agree between the kept functions and a per-app projection; `node test.mjs` 19 of 19. Of the 16 create-react-app apps kept for the stress test, 14 are kind 12; 2 have a different build script and stay kind 11.

Shell copy, for older react-scripts (webpack 4): MD4 added to `createHash` (`node/digests.mjs`, 7 of 7 RFC 1320 values in `md4-test.mjs`; Node 17 and later refuse md4 without a flag, so these apps fail on a present-day Node too), and `process.binding("constants")` answers the few numbers the old `tmp` package reads. Backups beside each file.

### create-react-app apps under the model's plan, embedded browser (2026-12-08)

16 apps (14 of kind 12, 2 of kind 11). Second pass, with the shell copy as it now stands (the last serializer change landed while the pass was running; apps before it were not rerun).

| App | Install | Build | First shown | Repeat | Page |
|---|---|---|---|---|---|
| ahfarmer/calculator | 81.2 s | 5.3 s | 57 ms | 41 ms | 18 elements, 0 errors |
| adrianhajdin/project_modern_ui_ux_gpt3 | 4.5 s | 10.0 s | 164 ms | 173 ms | 215 elements, 0 errors |
| bradtraversy/house-marketplace | 5.0 s | 21.4 s | 130 ms | 124 ms | 53 elements, 0 errors |
| bradtraversy/expense-tracker-react | 72.8 s | 5.5 s | 67 ms | 63 ms | 42 elements, 0 errors |
| gitname/react-gh-pages | 3.5 s | 5.9 s | 58 ms | 41 ms | 17 elements, 0 errors |
| lynn/hello-wordl | 4.5 s | 10.9 s | 238 ms | 191 ms | 105 elements, 0 errors |
| soumyajit4419/portfolio | 4.3 s | 21.1 s | 403 ms | 324 ms | 164 elements, 0 errors |

Installs of 70 to 90 s are repositories with no usable lock file: the tree is resolved again each time. With a lock, a repeat install is 3.5 to 5 s (packages kept by address).

Not built (9):
- adrianhajdin/project_travel_advisor: the app's own lint errors stop its build ("Unknown property 'lat'"), with the newer lint plugin a fresh resolve picks.
- bradtraversy/github-finder-app, creativetimofficial/material-dashboard-react: "Maximum call stack size exceeded" while compiling. github-finder ran before the serializer fix; material-dashboard after it, so its cause is something else, not found.
- gothinkster/react-redux-realworld-example-app: `process.binding("natives")`.
- saadpasta/developerFolio (kind 11, its build script is not plain react-scripts): `spawnSync`.
- ed-roh/react-admin-dashboard, creativetimofficial/argon-dashboard-react, themesberg/volt-react-dashboard: the installer refuses two versions of one peer package (react, chartist).
- dunky11/react-saas-template: the runtime kernel refuses a lock entry it calls insecure. Left alone: that is its rule.

From the card, end to end (`gitname/react-gh-pages`): kind "web app built with react-scripts", model projected for the app in 151 ms, first start 13.8 s (GitHub 1.4 s, install 3.9 s, build 8.1 s), shown in 33 ms, 17 elements, 0 errors.

Build-step apps that build and run in the embedded browser: 3 of 40 this morning, 13 of 40 now (6 of the 24 Vite, Rollup and other apps, 7 of the 16 create-react-app apps).

Shell copy changes today, all marked "holo-apps copy" in the source, each with a backup beside it: lock-file substitutes (install.mjs), fs.realpath.native and chown names (node/builtins.mjs), MD4 and the hash object's stream form (node/digests.mjs, node/builtins.mjs), process.binding("constants") (node/runtime.mjs), v8.serialize and deserialize in a format of this runtime's own, not V8's (node/more.mjs). The shell's owner refused v8.serialize on purpose; mine is a prototype for them to judge.

## 2026-12-08, later: peer versions, and causes read from longer logs

Measured in the embedded browser, one app at a time.

Changed, all in my copies:
- `shell-built/install.mjs`: a peer that wants another version than the one already installed is left unmet and listed as skipped, as npm 6 and `--legacy-peer-deps` do. Anything that is not a peer is still refused. This goes against the shell's stricter rule; it is the shell owner's to judge.
- `shell-built/node/more.mjs`: `v8.serialize` now copies with the engine's structured clone; the bytes only name the copy. Tested in Node: maps, sets, cycles, a 500-deep value, a function refused. It did not fix any app.
- `build.mjs`: makes `/tmp` before a build. It did not fix the esbuild failure below.

Result: build-step apps that build and run went from 13 to 14 of 40. `themesberg/volt-react-dashboard` now builds (install 89 s without a lock file, build 31 s, 42 nodes shown, 0 errors).

The four other apps the peer rule had stopped now pass install and stop later:
- `ed-roh/react-admin-dashboard`, and `bradtraversy/github-finder-app`: "Failed to compile. Maximum call stack size exceeded". Cause still unknown; the serializer is ruled out.
- `creativetimofficial/argon-dashboard-react`: build script is `cross-env PUBLIC_URL=/ react-scripts build`; the shell does not find `react-scripts` when cross-env starts it. The model's kind 12 matches only the plain `react-scripts build`.
- `jgudo/ecommerce-react`: esbuild as WebAssembly fails with "open /tmp/esbuild-<hash>: No such file or directory", with or without `/tmp` made first.
- `codesandbox/sandpack`: `child_process.execFileSync` is refused by the shell.

Also read: `vitejs/vite-plugin-vue` ends with "catalog: is not a version" (a pnpm workspace; npm cannot install it). The "Failed to fetch" installs were not reproduced on this one; the other three were not rerun.

Not verified: the static regression (`stress.html`) after these changes; whether the tab reload seen once during `ecommerce-react` was the app, memory, or the person. `node test.mjs`: 19 of 19.

## 2026-12-08, later: create-react-app builds started through cross-env

`import.mjs` now reads a build script of the form `cross-env NAME=value ... react-scripts build` as a create-react-app build (kind 12), the same as the plain form. `craScript` accepts at most 8 variables, names in upper case, values without spaces, quotes or `$`; anything else stays kind 11. The model's rules did not change (same rules address); it still names the direct command. `build.mjs` gives that command the variables the script set, read by `buildEnv`. The variables come from the reader, not from the model: the model has no root for them yet.

Measured in the embedded browser: `creativetimofficial/argon-dashboard-react` builds and runs (install 83 s with no lock file, build 19 s, 367 nodes shown, 0 errors). Build-step apps that build and run: 15 of 40. Of the 40, 15 are now kind 12 (was 14).

Not verified: that `PUBLIC_URL=/` reached the build, since `/` is also what the build uses without it. `node test.mjs` 19 of 19. The builder origin now serves `/import.mjs` (serve.mjs).

## 2026-12-08, later: the model names the build's variables

The per-app model has a new root, `sets` (roots are now app, hosts, plan, reaches, sets, sound). It is the variables the app's own build script sets, as a list name, value, name, value, and is empty unless the kind is 12 (react-scripts). The reader only supplies the fact; `build.mjs` now takes the variables from the projection (`read.sets`) and gives them to the step that may reach no host. The built-once name includes them. Record store key is `hologram.apps/10`. Rules address unchanged.

Tested in Node (`sets-test.mjs`, through LexLean): kind 12 with two variables gives all four texts; kind 12 with none, kind 11 with a fact, and a static app with a fact all give an empty list; all sound. `node test.mjs` 19 of 19; `rules-once.mjs` 24 of 24.

Tested in the embedded browser, through the card: `creativetimofficial/argon-dashboard-react` opened as "web app built with react-scripts", installed, built and was shown; card line ends "built here · 12 outside files kept".

Not verified: that the variable reached the build process (`PUBLIC_URL=/` equals the default, so the output does not show it). The stress page's plans come from the kept functions (`decide.mjs`), which carry neither `reaches` nor `sets`, so a stress run builds without the variables.

## 2026-12-08, later: stress plans from the full model; the variable is shown to reach the build

`stress-replan.mjs` now projects each kept app's own model through LexLean instead of using the kept rule functions, so `stress/tobuild.json` carries `reaches` and `sets`. 40 apps: 0 differ from the kept functions in kind or plan; 8 carry data hosts; 1 carries variables (`creativetimofficial/argon-dashboard-react`: PUBLIC_URL, /).

The variable reaches the build process. Measured in the embedded browser with the stress page's new `?sets=` override (diagnosis only) set to `PUBLIC_URL,/zz-probe`: the built `index.html` links to `/zz-probe/manifest.json`, `/zz-probe/favicon.ico`, `/zz-probe/apple-icon.png`. Install 82 s, build 14 s.

Not verified: the static regression after today's changes.
