# WebContainers parity

2026-11-30. Status: accepted. The owner (`humuhumu33`, named in `GOVERNANCE.md`) accepted D1 to D4 as proposed on 2026-11-30; open still are D2's domain, the alias's legal review and Qortara's own checks of the acceptance (`docs/qortara/governance-actions/webcontainers-parity-decisions.json`).

Goal: Holospace as a drop-in replacement for StackBlitz WebContainers (`@webcontainer/api` 1.5.x), with Prism IDE as its workbench, browser-native and serverless, and better by measurement. The full brief, with the WebContainers API surface researched on 2026-11-30, is `docs/WEBCONTAINERS-BRIEF.md`.

## Facts checked 2026-11-30

`registry.npmjs.org` metadata and tarballs answer `Access-Control-Allow-Origin: *`. Serverless npm installs are possible.
`codeload.github.com` allows only `render.githubusercontent.com`, and git smart-HTTP on `github.com` sends no CORS header. GitHub import must use the REST API and raw content (verify their CORS), or a labelled proxy.
`prism-code` latest is 0.11.9 (published 2026-11-30). Holospace pins 0.11.8.
`npx prism-code@latest init` writes a template/2 workspace (58 files, template `blake3:557130ab…`); a fresh one checks in 3.8 s with 1 theorem proved.

## Gap matrix

Status: missing, partial, ahead.

| # | Area | WebContainers | Holospace today | Status |
|---|---|---|---|---|
| G1 | Node.js runtime | Node on the browser's JS engine | holonode: Node 22's built-ins on the browser's JS engine, one Web Worker per process, CommonJS and ES modules resolved by HK-20; V8's stack trace API supplied in Firefox and WebKit | ahead on version choice, partial on built-ins (https, egress refused) |
| G2 | Blocking calls | SharedArrayBuffer and Atomics | JSPI only, Chromium only; pipelines run one after another | partial |
| G3 | API surface | `@webcontainer/api` 1.5.x | `@holospace/api`: WebContainers' 1.6.4 surface, types held to 1.5.3 and 1.6.4; the quickstart and tutorial run unchanged | met |
| G4 | File system | live shared VFS, symlinks, `watch` | one live tree for Node, WASI, the API and the IDE; symlinks admitted by HK-21; push-based watch; kept in the store across reloads in all three engines | met |
| G5 | Package managers | npm, pnpm, yarn, Turbo | `npm install`/`ci`/`run`, `npx`; pnpm and yarn's common verbs over the same installer; every decision by HK-19, HK-22, HK-40; tarballs kept by BLAKE3 | partial (pnpm and yarn lockfiles, Turbo) |
| G6 | Preview | per-port origin, full pages, WebSocket, HMR; `port` and `server-ready` events | per-port origin on any host serving the pinned preview site, full pages and subresources, streaming, WebSocket to the preview's server, `port`, `server-ready`, `preview-message`; Vite's HMR and React Fast Refresh run; zone domain unnamed | partial |
| G7 | Outbound network | fetch, CORS rules | `wasi:http` outgoing not provided; sockets never linked; Linux guest has no network | missing |
| G8 | Shell | full shell, `node`, `npm`, `npx` | `jsh`: every line read by the kernel's line word; pipelines, redirections, `export`, `&` and jobs; `node`, `npm`, `npx`, `pnpm`, `yarn` | partial (`2>`, `2>&1`) |
| G9 | Git and GitHub import | StackBlitz GitHub import | `importGitHub`: a repository at one commit over the REST API and raw content, each file held to its git blob id | partial (local history, push) |
| G10 | Native addons | refused | none; Linux guest too slow to fall back to | missing |
| G11 | IDE | StackBlitz editor, Codeflow (VS Code) | none shipped; providers pass 20/20 in Node, never mounted | missing |
| G12 | Embed SDK | `@stackblitz/sdk` | `@holospace/sdk`: the same API over project.html; project ids refused; preview drawn once the preview origin lands | partial |
| G13 | Offline | none (fresh install each boot) | offline after one visit; jco and WASI workers not precached | ahead, with a hole |
| G14 | Isolation | origin per preview | View sandboxed; IDE same origin as page; no domain for per-holospace origins | partial |
| G15 | Browsers | Chromium full; Firefox, Safari beta; breaks under cookie blocking | no COOP/COEP needed; Firefox and WebKit lack JSPI; real Safari untested | mixed |
| G16 | Trust | none beyond HTTPS | proved kernels, admission by hash, Sigstore, CSP, Trusted Types | ahead |
| G17 | Licence | commercial licence for production | AGPL-3.0, commercial use allowed; a commercial licence only to keep changes closed | ahead |
| G18 | Evidence | vendor claims, no method | the same Vite steps measured on both, three engines (2026-12-01); the full bench is Phase 3 | partial |

The critical path is G1, then G2, G4, G5, G6. Everything else hangs off them.

## How LexLean carries the plan

Holospace is a Prism app: every decision is a kernel word, proved in LexLean, and the JavaScript body holds no rules. Keep that, and grow it.

1. A third kernel holo, the runtime kernel. Start it with `npx prism-code@0.11.9 init runtime --name HolospaceRuntime` inside the repo, as `model/compute/workspace/` was. It opens on demand, like the work kernel, so a visit that never runs Node never loads it.
2. Pure, bounded decisions go into it as words, each with theorems, acceptance vectors and `@rejects` scenarios. These are where Node runtimes usually break, and where proof pays most:
   - `resolve`: Node module resolution (CJS and ESM, `exports` and `imports` maps, conditions, self-reference). Vectors from Node's own resolution tests.
   - `semver`: range satisfaction and best-match choice, the core of an installer.
   - `install`: package admission (integrity match, lockfile agreement, lifecycle-script policy).
   - `builtin`: which path serves a built-in or a native addon: holonode, a Wasm substitute, the Linux guest, or refused. This is `NODE-DECISION.md`'s rule, made a decision as that document asks.
   - `port`: port registration, collision, and which origin and build answer a preview request (extends HK-13).
   - `egress`: a destination goes direct, through a labelled relay, or is refused (GUARANTEES line 20, proved).
   - `blocking`: which sync-call strategy a browser gets from its facts (isolated, JSPI, neither).
3. The parity matrix is the claim ledger. Each WebContainers API member and each starter project is a row in `model/compute/runtime/model/ids.toml` with a level: `build` when a theorem proves the decision, tested when vectors and browser tests cover it, `open` when not yet met. `prism-code build` writes `CONFORMANCE.md`, so the parity report is generated and cannot drift.
4. State first. Rule 3 of the Prism skill: each word's theorem and examples go in the model before the body changes, so `check` fails first.
5. The proof boundary stays honest. Lean proves the decisions. The JavaScript runtime is tested against them with differential tests (a second reading of each rule, as the shell already does), never called proved.
6. Dogfood. The shell already runs `prism-code init`, `check`, `build` and `verify` in the browser. Make holonode run the real `npx prism-code` too, so authoring a Prism app in Holospace is the first Node workload and a showcase WebContainers cannot match.

## Phase 1. Decide, measure, prove the foundations

Goal: no open decisions, a baseline against WebContainers, and the runtime kernel and file system in place.

1. Owner decisions, answered 2026-11-30 and awaiting ratification: D1 Node in the tab, Linux guest as fallback (`NODE-DECISION.md` rewritten); D2 per-port preview origins on a wildcard domain; D3 isolation optional, opt-in labelled relay; D4 the workbench stays in Prism IDE. Still open: the domain's name and the `@webcontainer/api` alias after legal review.
2. Bump the pin to prism-code 0.11.9 through `npm run pin:toolchain` and the pin workflow.
3. Baseline: `tools/bench/` runs the same scenarios on WebContainers (prototype use) and Holospace in three engines; fill every VERIFY in the prompt (Node version, shell, preview URL form).
4. Runtime kernel: `init runtime`, then `resolve`, `semver`, `builtin`, `blocking` with theorems and vectors; wire into `kernel.mjs` as an on-demand pin.
5. Live VFS: one in-memory tree shared by processes, WASI and IDE, durable in the kappa store; symlinks, hard links, modes, mtimes kept across reload, push-based recursive watch. Replace the copy-in, copy-out WASI workspace and the one-second poll.
6. Blocking: implement all three strategies (Atomics when isolated, JSPI, sync XHR to the service worker) behind the `blocking` word; measure each.
7. `@holospace/api` skeleton: `boot`, `mount`, `fs`, `spawn`, `on`, `export`, `teardown` over the live VFS and existing processes; type-compatible with 1.5.x.

Gate: owner decisions recorded; baseline report published; runtime kernel `verify` exits 0; WebContainers quickstart's `mount`, `fs` and `spawn` steps pass against a WASI program in three engines.

## Phase 2. Run Node projects unchanged

Goal: an app written for WebContainers runs by changing only its import.

1. Holonode core: module loader driven by `resolve`; `fs` sync and async, `path`, `events`, `stream`, `buffer`, `util`, `url`, `os`, `process`, `timers`, `crypto`, `zlib`, `child_process`, `worker_threads`, `readline`, `tty`, `vm`, `module`, `async_hooks`. One Web Worker per process. Node 24 LTS by default, configurable.
2. Packages: run the real `npm`, `pnpm` and `yarn` CLIs; add a fast installer on `semver` and `install`, caching every tarball and file by BLAKE3 in the kappa store, so a repeat lockfile is a mount.
3. Networking: `http`, `net` loopback, WebSocket inside the tab; `port` and `server-ready` events; outbound `fetch` decided by `egress`.
4. Preview: service worker serves each port at its own origin (Phase 1 domain), full pages, sub-resources, WebSocket and HMR; `preview-message`, `setPreviewScript`, `reloadPreview`.
5. Shell: `node`, `npm`, `npx`, `pnpm`, `yarn`, `export`, `&`, job control, concurrent pipelines now that blocking works; keep the proved line reader.
6. GitHub import over the REST API and raw content (CORS verified first), isomorphic-git for local history; push with a token held in the tab.
7. `@holospace/sdk` mirroring `@stackblitz/sdk`.

Gate: the webcontainers.io quickstart and tutorial run unchanged; Vite React installs, starts and hot-reloads in three engines; `npx prism-code@0.11.9 check` runs in holonode; first bench numbers against Phase 1 baseline.

## Phase 3. IDE, frameworks, hardening, parity proof

Goal: familiar workbench, broad framework coverage, and published evidence that Holospace exceeds WebContainers.

1. IDE: Code-OSS workbench through `monaco-vscode-api`, on the existing providers; terminal over holonode; search; source control; tasks; Node debugger bridged; ports panel; Open VSX; Node-only extensions in a holonode extension host (delete `node-exthost.js`). Opens `/github/<owner>/<repo>` with no server.
2. Natives: the Wasm substitution map (esbuild-wasm, @swc/wasm, wasm-vips for sharp, lightningcss, rollup wasm, sqlite-wasm, bcryptjs) as `builtin` vectors; PGlite and SQLite as local databases.
3. Frameworks: the 20-starter suite (Vite family, Astro, Next.js, Nuxt, SvelteKit, React Router, Angular, Qwik, Express, Fastify, Hono, Koa, NestJS, Prisma with SQLite).
4. Isolation: IDE on its own origin; per-holospace origins; precache jco and WASI workers for offline.
5. Browsers: Firefox and real Safari on macOS and iOS; reduced mobile mode.
6. Evidence: full bench in three engines against WebContainers; `CONFORMANCE.md` of the runtime kernel shows every API row and starter at its level; security review.

Gate: every starter passes in three engines; bench targets met or each miss explained by measurement; no path leaves the tab unlabelled; `verify` exits 0 on all three kernels.

## Risks

Node API breadth is large; the starter suite sets scope, not Node's whole surface.
Sync XHR to a service worker may be too slow without isolation; Phase 1 measures it before Phase 2 depends on it.
Per-port origins need a domain; without one, previews stay a bridge and real apps will break.
Proved decisions do not make the JavaScript body correct; differential tests carry that weight.

## The stress test: build a Prism app natively

The final gate of the parity work is the developer's own loop, run in a holospace exactly as on a local machine with VS Code:

```
npx prism-code@latest init my-app
cd my-app
npx prism-code@latest check --json
npx prism-code@latest build --json
npx prism-code@latest verify --json
npx prism-code@latest run --input hello
```

It passes when, in the Prism IDE terminal of a holospace, in Chromium, Firefox and WebKit, with no server of ours:
1. `npx` resolves `prism-code@latest` from the npm registry (which allows cross-origin reads), checks the tarball's integrity, and runs its real `bin/prism-code.mjs` on the in-tab Node runtime (HK-18 answers `runtime`). The shell's own reimplementation of the verbs (`prism-shell.mjs`) is not used for this test.
2. Every file it writes appears in the IDE's explorer at once, and every edit in the IDE is what the next `check` reads.
3. The holo `build` writes is byte for byte the one `npx` writes on a local machine from the same `init` (today's anchor: `init app` under 0.11.9 builds `blake3:45eabcbc…`, 145,038 bytes).
4. A second `npx prism-code@latest` fetches nothing: every package file is held in the content-addressed store under its BLAKE3 label, as Hologram's KappaStore names it, and is re-hashed when read.
5. Measured against the same loop on a local machine and in WebContainers: first run, warm run, and `check` time.

Today the shell runs these verbs through its pinned toolchain, not through `npx`. That path already matches `npx prism-code@0.11.9` byte for byte (`test/parity.test.mjs`), and is the fallback until the Node runtime lands.

## Content addressing: Hologram and kappa-registry

Every byte Holospace stores or fetches is named by its BLAKE3 κ-label (`blake3:<64 lowercase hex>` of the raw bytes), as Hologram's KappaStore contract and kappa-registry both name blobs. That one rule is what makes installs dedupe across projects, resume offline, and verify on read.

kappa-registry (UOR-Foundation/kappa-registry, read 2026-11-30) is the future decentralised registry and storage. What already agrees with Holospace's store: the label form, the sharded blob path `blobs/blake3/<hex 0..2>/<hex 2..4>/<hex>` (kappa's on-disk layout), and tags that name manifests.

What Holospace must do to be fully compatible, as a client:
1. Push every blob under its `blake3:` label. kappa adds a `sha256:` alias itself; a push under `sha256:` gets no BLAKE3 alias (unless the one-step PUT carries `?also=`), which is why a BLAKE3 read failed on registry.uor.foundation.
2. Put manifests by their BLAKE3 digest with the tag in the same request: `PUT /v2/{ns}/manifests/blake3:<hex>?tag=<t>`. By tag alone kappa addresses a manifest by SHA-256.
3. Keep 256 KiB chunking as Holospace's own layout, and link each manifest to its chunks with `composed-of` edges (or pins), because kappa's `gc/sweep` deletes what no tag, pin or edge reaches.
4. Name chunk layers in a way stock OCI tools also accept: SHA-256 descriptors with the BLAKE3 label as an annotation, as prism-registry's mirror does.
5. Create the namespace on first write; avoid tag names starting with `_` (hidden, not reconciled).
6. Treat structured values with care: kappa labels them by SHA-256 over dCBOR, so only raw-byte blob labels are shared between the two.

What kappa-registry must change before a browser can use it fully, to raise with its owners: cross-origin writes are refused by its router's origin policy and by the live deployment's CORS (only GET, HEAD and POST pass preflight, and `X-Kappa-Label`, `Location`, `Link` and `ETag` are not exposed); `If-Match` is not an allowed header; there is no lookup of a blob across peers, and reconciliation moves tags, never blobs. Until then Holospace reads from kappa-registry directly and writes through a labelled relay (D3).

A conformance suite for this lives in Holospace (kappa's own suite runs only in-process in Rust): every route above, against a local kappa-registry, in three browsers.

## WebContainers, as measured (2026-11-30)

Read from the running product by `tools/bench/` with `@webcontainer/api` 1.6.4, which settles the brief's VERIFY items:
- Node is v24.22.2 (`process.versions.webcontainer` 343e849c), npm 10.8.2, the shell `/bin/jsh`, `PATH` `/bin:/usr/bin:/usr/local/bin`, the workdir `/model/foundation/home/<random>`.
- A dev server's preview is `https://<id>--<port>--<hash>.local-corp.webcontainer-api.io` (per port, StackBlitz's domain).
- 1.6.x adds the `xdg-open` and `code` events and a `connect` entry beside 1.5's surface.
- The runtime is loaded from `https://stackblitz.com/headless` in a frame: a WebContainer depends on StackBlitz's servers to boot, and on a cross-origin isolated page.

Quiet rerun, the same machine and network with nothing else running, Chromium and Firefox, 3 fresh-browser runs each, medians (`tools/bench/results/2026-11-30-*-quiet.json`). WebKit was not rerun: every WebContainers run there timed out before its dev server was ready.

| Step | WC Chromium 141 | WC Firefox 142 | Holospace Chromium / Firefox |
|---|---|---|---|
| boot | 3.8 s | 4.3 s | 1 / 1 ms, plus 0.66 / 1.01 s to open the kernels and jco at the first spawn |
| 1,000 file writes / reads | 424 / 366 ms | 1,121 / 1,012 ms | 7 / 4, 7 / 5 ms |
| `npm install` of Vite, no lockfile | 28.7 s | 24.6 s | not yet (Phase 2) |
| `vite` dev to server-ready | 1.7 s | 2.3 s | not yet (Phase 2) |
| reinstall from the lockfile | 2.1 s | 2.4 s | not yet (Phase 2) |
| a WebAssembly program, spawn to exit (warm) | | | 32 / 53 ms |

### Phase 2: the same steps, with Node in the tab (2026-12-01)

`tools/bench/pages/holospace.mjs` now runs every step `webcontainers.mjs` runs, through the same calls: `node -p`, `npm install` of the same Vite project with no lockfile, `npm run dev` to `server-ready`, then `rm -rf node_modules` and `npm install` from the lockfile. Quiet machine, one Windows desktop (Ryzen AI Max 390), headless, 3 fresh-browser runs per engine, medians (`tools/bench/results/2026-12-01-holospace.json`); every install and reinstall exited 0 in every run. WebContainers' numbers are the quiet 2026-11-30 rerun above (WebKit's from the first, noisy run).

| Step | Chromium 141: WC / Holospace | Firefox 142: WC / Holospace | WebKit 26: WC / Holospace |
|---|---|---|---|
| boot | 3.8 s / 3 ms | 4.3 s / 1 ms | 5.8 s / 3 ms |
| `npm install` of Vite, no lockfile | 28.7 s / 1.5 s | 24.6 s / 2.4 s | 28 s / 4.2 s |
| `vite` dev to server-ready | 1.7 s / 0.47 s | 2.3 s / 0.45 s | never / 0.51 s |
| reinstall from the lockfile | 2.1 s / 0.15 s | 2.4 s / 0.39 s | not reached / 0.72 s |
| 1,000 file writes / reads | 424 / 366 ms, 8 / 5 ms | 1,121 / 1,012 ms, 13 / 10 ms | 46 / 46 s, 6 / 6 ms |

Holospace is ahead on every step in every engine: in Chromium it installs Vite 19x sooner, serves it 3.6x sooner and reinstalls 14x sooner; in Firefox 10x, 5x and 6x. In WebKit, WebContainers never reached server-ready; Holospace did in every run. The comparison is not exact: WebContainers reports Node 24, Holospace Node 22 (decision P2-6), and both sides fetch packages from the npm registry over the same network.

How the first run of these numbers was made faster, by measuring each phase of an install in each engine (a probe, not kept):
- Firefox spent 63 s, summed over 233 writes, putting each package's files in the store one blob a file (12 s of wall time), and 17 s reading them back on the reinstall: its storage pays per operation. The store now keeps one blob a package, the tarball, under its BLAKE3 label and tagged by its sha512, and unpacks it again (about 140 ms for the whole install). Firefox: install 13.9 s to 2.4 s, reinstall 3.4 s to 0.39 s.
- WebKit spent 16.5 s in three maxSatisfying calls: every published version of Vite was put to the kernel, at about 15 ms a question in Playwright's WebKit on Windows (0.24 ms in Chromium). maxSatisfying now tries versions greatest first by number and stops at the first the kernel admits; whether a version satisfies, and which of two candidates is greater, stay the kernel's answers, and test/semver.test.mjs holds the search to the exhaustive one and to the kernel's order. WebKit: install 20.5 s to 4.2 s.
- `echo $SHELL` now prints `/bin/jsh`, as WebContainers' does; the bench found it empty.

The first, noisy numbers (other tests running at the same time), kept for the WebKit row they alone have:

First numbers, one Windows desktop, headless, 3 fresh-browser runs per engine, medians. Noisy: other tests ran on the machine at the same time and every WebContainers step crosses the network; a quiet rerun replaces them before any comparison is quoted.

| Step | WC Chromium 141 | WC Firefox 142 | WC WebKit 26 | Holospace Chromium / Firefox / WebKit |
|---|---|---|---|---|
| boot | 10.6 s | 11.5 s | 5.8 s | 1 / 0 / 1 ms, plus 0.55 / 0.87 / 1.06 s to open the kernels and jco at the first spawn |
| 1,000 file writes / reads | 270 / 210 ms | 1,016 / 944 ms | 46 / 46 s | 4 / 3, 6 / 6, 4 / 4 ms |
| `npm install` of Vite, no lockfile | 54 s | 34 s | 28 s | not yet (Phase 2) |
| `vite` dev to server-ready | 2.3 s | 2.0 s | never: 3 of 3 runs timed out | not yet (Phase 2) |
| reinstall from the lockfile | 3.7 s | 3.7 s | not reached | not yet (Phase 2) |
| a WebAssembly program, spawn to exit (warm) | | | | 27 / 42 / 108 ms |

What the numbers say, and do not: Holospace's file system is a tree in the page, WebContainers' sits behind a frame and a worker, so the 50x to 10,000x on files is partly where each keeps its files; it is still what an API caller waits for. Holospace has no Node yet, so the steps that matter most to a WebContainers user have no Holospace number.

## Speed by content address (2026-11-30)

What a spawn cost, measured first (`tools/bench/pages/holospace-perf.mjs`, visit 2 a reload in the same profile), then the levers BLAKE3 labels make safe:
- jco's output is a pure function of the component's bytes, jco's own files and the mode, so it is kept across visits under those labels (`hosts/web/derived.mjs`, IndexedDB): output blobs re-hashed on every read, the record sealed with the browser's non-extractable HMAC key, anything that does not hold refused and dropped. A returning visit loads no jco at all.
- Opening the kernels and transpiling a command do not depend on each other, so both start at boot and at `commands.add`.
- Each core module is compiled once per component label and name and handed to each worker compiled.
- One spare worker is held ready after a program has run (each worker still runs one process).
- The live tree gives a program its files in one pass, and the program's mirror shares their bytes, copying a file only when the program writes it, so an unchanged file is known by identity at exit instead of compared byte by byte.

Before (the previous commit, `tools/bench/results/2026-11-30-holospace-perf-before.json`) and after (`…-after.json`), one Windows desktop, headless, 3 fresh-browser runs per engine, medians:

| Step | Chromium 141 | Firefox 142 | WebKit 26 |
|---|---|---|---|
| first spawn, returning visit | 725 → 273 ms | 1,197 → 538 ms | 1,360 → 529 ms |
| first spawn, first visit | 721 → 671 ms | 1,395 → 1,130 to 1,489 ms (noisy) | 1,284 → 1,343 ms |
| warm spawn, median of 10 | 37 → 27 ms | 73 → 53 ms | 125 → 78 ms |
| 8 MiB through a program to stdout | 149 → 54 ms | 160 → 110 ms | 312 → 121 ms |
| a spawn over 5,000 files | 124 → 78 ms | 283 → 138 ms | 308 → 144 ms |

What it says: a returning visit's first program now starts 2.2x to 2.7x sooner, and throughput and workspace scaling roughly doubled in every engine. A first-ever visit is no better: jco itself (6.24 MB, 0.5 to 2 s) is the floor, and in WebKit overlapping it with the kernels costs about 250 ms (1,324 to 1,431 ms without the overlap, 1,558 to 1,789 ms with it, measured apart) where Chromium and Firefox gain 100 to 260 ms; the overlap is kept. What is left on a returning visit is opening the kernels (about 250 ms in Chromium).

Next by the same rule, from Hologram's own primitives (`crates/hologram-space/src/piece.rs`): BLAKE3 piece tables (32 bytes per MiB) so a read of a large blob hashes only the pieces it touches; verified fetch of pieces from several sources at once (`hologram-net` http `fetch_pieces`, to port to `fetch()` with Range); resuming the x86-64 machine with RAM fetched on touch (`Cpu::resume_lazy`); and memoising a pure step by its inputs' labels, as `GraphMemo` does, for the kernels' own opening.

## Phase 1 progress (2026-11-30)

Done:
- D1 to D4 recorded as proposals awaiting ratification (`docs/qortara/governance-actions/webcontainers-parity-decisions.json`); `NODE-DECISION.md` rewritten.
- prism-code 0.11.9: both kernels check, build and verify; the shell's toolchain and `ide.json` re-pinned together; the shell's build reports `weight` with prism-code's own module.
- The runtime kernel (`model/compute/runtime/`, made by `npx prism-code@0.11.9 init`): HK-17 `blocking` and HK-18 `builtin` (now 32 of 32 theorems and 788 of 788 vectors with HK-19), two planted defects rejected; pinned on demand in the shell; built and published by the pages workflow. HK-17 was corrected the same day: JSPI cannot suspend a JavaScript stack, so it is answered only for a WebAssembly caller.
- `tools/bench/`: the baseline above, both sides.
- `hosts/web/blocking.mjs`: the three strategies HK-17 answers, in Chromium, Firefox and WebKit (9 of 9 browser tests).
- `hosts/web/vfs.mjs`: the live file system; `hosts/web/api.mjs`: `@holospace/api`, WebContainers' 1.6.4 surface over it, spawning WebAssembly programs by the kernels.
- HK-19 `semver` (hand-written LexLean): 15 theorems, the kernel held to npm's semver on 1,218 comparisons; `hosts/web/semver.mjs` reads npm ranges over it, held to npm on 1,100 range cases. Two guarantees first written were false and Lean's kernel refused them; a planted defect showed the first set did not say which way is newer, and three guarantees now do.
- The baseline rerun quietly (Chromium, Firefox).
- Shell tests: 419 of 419 in Node.

- Speed by content address: see the section above.

- HK-20 `resolve`: 9 theorems; `hosts/web/resolve.mjs` answers as Node 22.21.0 in 72 cases of `require` and `import`.

- The live tree kept (`hosts/web/persist.mjs`): written to the store after every change as an OCI manifest (inode table as config, files as blobs), read back verified; a save after one edit hashes one file; a second tab's later save is refused, not lost. `WebContainer.boot({ persist })`. Kept across a reload in Chromium and Firefox; open in Playwright's WebKit on Windows, whose Cache API keeps nothing across a reload.
- WASI programs' writes reach the live tree while they run (gathered for 16 ms), not only at exit; a program still reads its own view of the tree as it started.
- `mount` reads `@webcontainer/snapshot` 0.1.0's bytes (`hosts/web/wc-snapshot.mjs`), held to a snapshot that package wrote.
- `@holospace/api`'s `fs` scoped to the workdir as WebContainers' is (the quickstart's `/index.js` had gone to the root).
- kappa-registry client (`hosts/web/kappa-remote.mjs`) and its conformance suite, against kappa-server built from kappa-registry at `1607bbf`: blobs pushed and read by BLAKE3 label (the registry's `sha256:` alias checked), a kept tree pushed as one tagged object and pulled whole into an empty store, and kept through a sweep (`hosts/web/test/kappa-remote.test.mjs`, 4 of 4); a page pulls it across origins in Chromium, Firefox and WebKit, verified there, and its own push is refused, as the registry answers a write's preflight 405 (`hosts/web/test/kappa-remote.browser.test.mjs`, 3 of 3). Without its pins, the sweep removed the blobs of a tagged manifest named by BLAKE3 labels: pinning is required, as noted above.
- Gate: the webcontainers.io quickstart's `mount`, `fs` and `spawn` steps pass in Chromium, Firefox and WebKit (`hosts/web/test/api.browser.test.mjs`), with no cross-origin isolation.

- `@holospace/api` opens its kernels in a worker of their own (`hosts/web/kernel-worker.mjs`): the quickstart gate now passes under the shell's strictest page policy, with no `'wasm-unsafe-eval'`, in all three engines.
- A running WASI program is told of others' changes to the live tree, and its view takes them when it next waits; input sent after a change is read after it (`hosts/web/test/wasi-cases.mjs`, Chromium, the one engine here with JSPI; Firefox and WebKit skip it, as a program there cannot wait).

Not done yet: a program that never waits still reads the tree as it was when it started. Reading the live tree on every call needs a synchronous call from the worker for each file opened: HK-17 already answers which (Atomics when the page is cross-origin isolated, 0.07 to 0.32 ms a call; a synchronous request to the service worker when one controls the page, 3.3 to 11 ms; none otherwise). The cost is one such call per open, not per read: the worker asks whether a path changed since its view and is answered with the change. It is left for Phase 2, where Node's own `fs` needs the same call.

## Phase 1 completed (2026-11-30)

Each of Phase 1's seven items, against what it asked:

1. Decisions: D1 to D4 accepted by the owner, `humuhumu33`, on 2026-11-30, and the owner named in GOVERNANCE.md (`docs/qortara/governance-actions/webcontainers-parity-decisions.json`). Not verified by the Qortara runtime, which was not available; D2's domain and the alias's legal review stay open.
2. prism-code 0.11.9 pinned. `npx prism-code@latest` is 0.11.12: its `init`, run on a copy of `model/compute/runtime/`, leaves the model as it is and adds only the Prism skill, and its `check` proves the runtime kernel too (41 of 41 before HK-21). The pin stays 0.11.9 until the pin workflow moves it.
3. Baseline: `tools/bench/results/` in three engines, every VERIFY answered above.
4. Runtime kernel: HK-17 `blocking`, HK-18 `builtin`, HK-19 `semver`, HK-20 `resolve`, and now HK-21 `tree` (13 theorems, rendered from `hosts/web/test/specs/tree.json` by the same renderer that reproduces HK-17, HK-18 and HK-20 byte for byte): 54 of 54 theorems, 994 of 994 vectors, `verify` exits 0; a planted rule that admits a link leading out was refused by `check` (`treeInv007Holds`, `treeInv010Holds`).
5. Live VFS: one tree for processes, WASI, the API and the IDE; kept in the store on every change and read back verified, with what it holds admitted by HK-21; WASI writes reach it while a program runs and others' changes reach a program when it waits; the workbench is told of changes as they happen over the live tree (no clock; the one-second comparison stays only for the store's and the machine's folders, which announce nothing).
6. Blocking: all three strategies behind HK-17, measured (median round trip over 50 calls, Playwright on Windows, 2026-11-30): Atomics 0.07 ms in Chromium, 0.32 ms in Firefox, 30.6 ms in WebKit; synchronous XHR to the service worker 3.3, 11.0 and 31.0 ms; JSPI suspends a WebAssembly caller in Chromium only (Firefox and WebKit here have no JSPI). WebKit's figures are not the channel's: measured apart (2026-11-30, Playwright's WebKit on Windows), a bare Atomics round trip is 0.24 ms, while every message between threads and every `setTimeout(0)` there takes about 15 ms, the Windows timer tick (even a `MessageChannel` post does). The test's 30.6 ms is two of those: the worker's message reaching the page, and the test handler's own `setTimeout(0)`. Safari on macOS is not measured here.
7. `@holospace/api`: `boot`, `mount`, `fs`, `spawn`, `on`, `export`, `teardown` over the live tree; type-compatible with 1.5.3 and 1.6.4 (`npm run test:types`; the check found its `code` event's types wrong, now right).

Gate: decisions accepted by the owner; baseline published; runtime kernel `verify` exits 0; the quickstart's `mount`, `fs` and `spawn` steps pass against a WASI program in Chromium, Firefox and WebKit, under the shell's strictest page policy. The three-phase prompt's further bar, the same tests in Playwright's Linux image, is not run here (Windows only).

### Phase 1: the Linux bar (2026-12-02)

The three-phase prompt's further bar, the same tests in Playwright's Linux image, now run: `mcr.microsoft.com/playwright:v1.56.1-noble` (the same Playwright as on Windows), the repository mounted, `hosts/web/test/api.browser.test.mjs`, `blocking.browser.test.mjs`, `wasi.browser.test.mjs`, `derived.browser.test.mjs` and `csp.browser.test.mjs` in Chromium, Firefox and WebKit. All pass. The quickstart's first spawn to exit there: 406 / 670 / 1,260 ms.

The one item left open on both systems, a tree kept by `persist` in WebKit, is closed. Measured in Playwright's WebKit on Windows and on Linux: a page has no `navigator.storage` (so no OPFS), what it puts in its Cache API is gone after a reload, and IndexedDB is kept. The store took the Cache API there. `hosts/web/backing.mjs` now has an IndexedDB backing, taken after OPFS and before the Cache API, so Chromium and Firefox are unchanged; the persist test passes in all three engines, on Windows and in the Linux image, and its WebKit todo is removed. The shell's older suite (`browser.test.mjs`) also runs there, except its six x86 Linux machine tests, which need `machine/dist` (`npm run machine`), not built on this machine.

Still open, as owner decisions: D2's domain for preview origins, and the legal review of the `@webcontainer/api` alias name.

## Phase 2 progress (2026-11-30)

- Node in the tab, first step (2026-12-01, branch `phase2/node-in-tab`): `node` in `@holospace/api` and the shell's spawn runs CommonJS programs in a worker of their own over the live tree, by HK-18 and HK-20, with the core modules the common packages need (see `hosts/web/README.md`). The same stdout and exit code as Node 22 on a 14-program corpus and on six registry packages installed by `install.mjs`; runs in Chromium, Firefox and WebKit under the shell's strictest page policy. A planted defect (the module cache turned off) was caught. Then: `stream`, `readline`, `vm`, `async_hooks`, stdio as streams, a configurable reported version, and ES modules (es-module-lexer vendored at the owner's choice, pinned by BLAKE3), held to Node on 4 more programs and run in Chromium, Firefox and WebKit (first `node` run 44 to 135 ms). Then `zlib` (two-way with Node's zlib on 20 cases) and `child_process` (async forms; a parent reads what its child wrote), held to Node and run in three browsers. Then the network and npm (2026-12-01): `net` and `http` over the container's loopback network (`hosts/web/network.mjs`), byte for byte with Node 22 on the wire (Date aside), `fetch()` to loopback, `port` and `server-ready` events and `holospace.fetch` from the page; `npm install`/`ci`/`install <name>`, `npm run`/`start`/`test` with pre and post scripts and `node_modules/.bin` commands, `npx` for installed commands. The quickstart's flow (install, `npm start`, server-ready, the page's request) passes in Node and in Chromium, Firefox and WebKit. Then the shell (2026-12-01): `jsh` in `@holospace/api` (`hosts/web/jsh.mjs`), every line read by the kernel's line word, which now reads `&` (HK-14 changed, the work kernel proved again and re-pinned); pipelines run at once with stdout streamed between Node processes (Node processes now take stdin), redirections, `export`, jobs, an interactive terminal; held to bash on 16 lines and run in three browsers. npm scripts run in it; `pnpm` and `yarn` are their common verbs over the same installer. Then GitHub import (2026-12-01): `holospace.importGitHub` reads a repository at one commit through the REST API and raw.githubusercontent.com (both answer a page's fetch; codeload does not), every file held to its git blob id, the tree admitted by HK-21, files kept by BLAKE3; held to `git clone` (686 files of sindresorhus/execa byte for byte) and run in three browsers. Then `@holospace/sdk` (2026-12-01): `@stackblitz/sdk` 1.11.1's API over `project.html`, which runs the project in the visitor's tab; its types held to StackBlitz's by tsc; driven from a page on another origin in three browsers. Project ids are refused: they name projects on StackBlitz's servers. The site's assemble step now publishes the Phase 2 modules it had left out (`test/site.test.mjs` holds it to every module the pages reach). Then previews (2026-12-01): each port at an origin of its own on a preview zone, any host serving the pinned preview site at a wildcard name (a Cloudflare Worker carrying the bytes, a self-hosted server, this machine's `*.localhost`), the files published on IPFS; a tab holds a zone to the pins and fails over across zones; requests go service worker to tab over one port, bodies streamed; `preview-message`, `setPreviewScript`, `reloadPreview`; run in three browsers (`hosts/web/preview/README.md`). D2's domain is still to be named, on a domain of its own. Then WebSocket through previews (hot reload's path): a preview page's socket to its own origin is tunnelled to its server in the tab (RFC 6455 client in the tab, round trip 1 to 19 ms), in three browsers, held to the `ws` package 8.18.3 itself; `https` and `tls` load for `ws` with every call refused. Then Vite (2026-12-01): Vite 7 installs, starts and hot-reloads in the tab in Chromium, Firefox and WebKit (esbuild and Rollup as their WebAssembly builds by an install substitution; `npm install` 5.3 to 13.6 s, dev server ready 0.6 to 1.2 s, edit to updated page 31 to 176 ms); the gate's React template is next. Not yet: `worker_threads`, the synchronous child_process forms, https and egress (refused), `2>` and `2>&1`, a private repository's token kept anywhere (it is passed per call), pnpm's and yarn's own lockfiles, preview (its URL is `http://localhost:<port>` until the D2 domain is named).

- HK-22 `install` (13 theorems): every decision the installer made in JavaScript is now the runtime kernel's. Each package is asked about before its tarball is fetched and after its bytes are hashed; a tarball on another host or without HTTPS is refused before any fetch (it was fetched before), and a required package for another platform is refused as npm refuses it (it was installed before). Every tarball path goes to HK-21. The runtime kernel: 67 of 67 theorems, 902 of 902 vectors, `verify` exits 0; a planted rule fetching over plain HTTP was refused (`installInv004Holds`). LexLean reads at most 1,024 nesting levels and the vector list nests one per vector, so HK-21 and HK-22 carry a covering set (one request per rule, the examples, four malformed requests); every combination is still held to the spec by the shell's tests against the built kernel.

D1 to D4 were proposals while this was done, so only work that serves either answer to D1 was done; they are now accepted (2026-11-30).

- The installer (`hosts/web/install.mjs`, item 2's "fast installer"): resolves, lays out and writes `node_modules` and `package-lock.json` as npm 11.11.1 does on two witness projects (101 and 256 packages; the same locations, versions and integrity, and 1,065 files byte for byte), every tarball verified, every tarball and file kept by BLAKE3, so a repeat lockfile installs from the store alone (85 ms for 101 packages in Node; 6 to 13 ms for 9 in the three browsers, nothing fetched). Runs in Chromium, Firefox and WebKit against the registry directly. No package's scripts are run.
- `semver.mjs` reads prerelease bounds as npm does wherever the kernel can answer: a release against a prerelease bound exactly, a prerelease by equality or by the order of its release version; held to npm's semver on 320 more cases. An order between two prereleases of one version is refused, not guessed: HK-19 orders release versions only.

Not done: `egress` for the registry fetch; prerelease order in HK-19; git, file, URL and alias dependencies (refused, install.spec); a first install in Chromium spends most of its 5 s on kernel round trips, to be measured and cut.

## Phase 2 completed (2026-12-02)

The gate, against what it asked:

1. The webcontainers.io quickstart runs unchanged in Chromium, Firefox and WebKit: `mount`, `fs` and `spawn` (`hosts/web/test/api.browser.test.mjs`), then install, `npm start`, `server-ready` and the page's request (`hosts/web/test/node.browser.test.mjs`).
2. The webcontainers.io tutorial runs unchanged in Node (`hosts/web/test/tutorial.test.mjs`) and now in Chromium, Firefox and WebKit (`hosts/web/test/tutorial.browser.test.mjs`, under project.html's page policy): express and nodemon installed from the registry, `npm run start`, the page's request, an edit to `index.js`, nodemon's restart. Measured (one machine, Playwright on Windows; Chromium / Firefox / WebKit): `npm install` 14.2 / 9.4 / 7.5 s; start to server-ready 0.38 / 0.33 / 0.71 s; edit to the restarted server answering 0.23 / 0.23 / 0.45 s.
   Running it outside Chromium found a hole: express's `depd` reads its callers through V8's stack trace API, and threw in Firefox and WebKit. `hosts/web/node/stack-trace.mjs` now supplies `Error.captureStackTrace`, `prepareStackTrace` with CallSites and `stackTraceLimit` where the engine lacks them, read from the engine's own stack text (`hosts/web/test/stack-trace.test.mjs`, depd's own calls on both engines' stack forms). Nothing changes in V8.
3. Vite React installs, starts and keeps a component's state across an edit (Fast Refresh) in Chromium (50 ms) and Firefox (61 ms) (`hosts/web/test/vite.browser.test.mjs`). Not met in WebKit, closed as recorded by the owner on 2026-12-02 (`docs/qortara/governance-actions/webcontainers-parity-decisions.json`, "Vite React in WebKit"): in Playwright's WebKit on Windows, esbuild-wasm's Go runtime corrupts its heap and aborts ("s.allocCount != s.nelems", the same counts each time), on some runs and not others. Two causes were ruled out by measurement: not sharing compiled modules between workers (3 of 3 runs still failed) and Go's collector off (2 of 4 failed). Vanilla Vite passes in all three engines. It is re-tested on Safari on macOS in Phase 3 before it counts.
4. `npx prism-code@0.11.9 check` runs in holonode: 288 s, against 258 s in Node itself.
5. First bench numbers against the Phase 1 baseline: the table under "Phase 2: the same steps, with Node in the tab" above. Holospace is ahead on every step in every engine.

Items 1 to 7 are in, with these left open and carried to Phase 3: https and `egress` (refused, not guessed); `2>` and `2>&1`; pnpm's and yarn's own lockfiles; git history and push; the preview zone's domain (D2); the synchronous `child_process` forms; prerelease order in HK-19.

### Phase 2: the Linux bar (2026-12-02)

Phase 2's browser tests run in Playwright's Linux image (`mcr.microsoft.com/playwright:v1.56.1-noble`), in Chromium, Firefox and WebKit: `node.browser`, `tutorial.browser`, `vite.browser`, `preview.browser`, `sdk.browser`, `install.browser` and `terminal.browser` all pass (33 tests); `github.browser` needs `GITHUB_WITNESS=1` and was not run. The tutorial there: `npm install` 8.4 / 11.3 / 4.7 s, start to server-ready 0.62 / 0.47 / 1.11 s, nodemon's restart 0.21 / 0.32 / 0.41 s.

Vite React in WebKit, closed as not met, passes on Linux: install 11.4 s, server-ready 2.2 s, first render 3.1 s, an edit to the refreshed component with its state kept 90 ms. The abort is of Playwright's WebKit for Windows alone, so `vite.browser.test.mjs` now marks it to do only there. Safari on macOS is still to be run (Phase 3).

## Phase 3 progress (2026-12-05)

The starter suite in three engines (`hosts/web/test/starters.browser.test.mjs`, under project.html's page policy; one Windows desktop): 34 of 57 pass. All five servers (Express, Fastify, Hono, Koa, NestJS) pass in all three; the Vite family passes in Chromium and Firefox but for Preact; SvelteKit in all three; React Router in Firefox and WebKit. Not yet in any engine: Astro, Nuxt, Next.js, Qwik, Angular, and Vite Preact; in WebKit on Windows also Vite vanilla, Svelte, Solid and Lit, whose builds go through esbuild-wasm, which aborts there as above. Prisma with SQLite, the twentieth, is not yet in the suite.

### Phase 3: the passing starters in WebKit (2026-12-07)

The seven starters that pass in Chromium and Firefox (14 of 14 after #139), each run alone in Playwright 1.56.1's WebKit on Windows (`STARTERS_WITNESS=1 STARTER=<name> BROWSERS=webkit node test/starters.browser.test.mjs`, at #139's head `1b0868c2`, merged as `e0fde700`): 4 of 7 pass. Times are the test's own: `npm install`, then to `server-ready`, then the first page.

| Starter | WebKit on Windows | Install | To server-ready | First page | Cause when it fails |
| --- | --- | --- | --- | --- | --- |
| Express | pass | 8.4 s | 0.5 s | 30 ms | |
| NestJS | pass | 12.6 s | 1.3 s | 31 ms | |
| Vite React | pass | 16.2 s | 1.0 s | 37 ms (`/src/App.jsx` 641 ms) | |
| Qwik | pass | 27.8 s | 5.9 s | 1.8 s | |
| Astro | fail (33 s) | | | | Astro's compiler, Go built to wasm, rejects while it starts (`UnhandledRejection` from wasm frames), so `transform` is undefined: `UnknownCompilerError`, the page is a 500. On the first run the page itself crashed. |
| React Router | fail (95 s) | 31.8 s | | | esbuild-wasm's Go runtime aborts while Vite loads `vite.config.js`: `fatal error: freeIndex is not valid`, then `unexpected signal during runtime execution`. On the first run the same abort surfaced as Vite's `fetchModule` transport timing out after 60 s, a 500. The 2026-12-05 run passed it: the abort is intermittent. |
| Next.js | fail (timeout, 600 s) | 22.0 s | 2.9 s | none | This WebKit has no `ReadableByteStreamController`: Next compiles `/` (4.9 s) and its renderer rejects with `TypeError: ReadableByteStreamController is not implemented`, the response never ends, and the page later crashes. |

Two causes are the Go-on-wasm runtime in Playwright's WebKit for Windows (Astro's compiler and esbuild-wasm), the abort recorded under Phase 2, which passes on Linux. Next.js's is a missing web platform class in this WebKit build, to be checked in Safari on macOS and in WebKit on Linux before anything in holonode is changed. None is fixed here.
