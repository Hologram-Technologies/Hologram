# WebContainers parity

2026-11-30. Status: proposed. The decisions it rests on (D1 to D4) are an open owner action: `docs/qortara/governance-actions/webcontainers-parity-decisions.json`.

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
| G1 | Node.js runtime | Node on the browser's JS engine | none; `NODE-DECISION.md` declines it | missing, blocked by decision |
| G2 | Blocking calls | SharedArrayBuffer and Atomics | JSPI only, Chromium only; pipelines run one after another | partial |
| G3 | API surface | `@webcontainer/api` 1.5.x | pieces: `spawnProcess` streams, events, view-error forwarding | partial |
| G4 | File system | live shared VFS, symlinks, `watch` | WASI copies workspace in and out (64 MiB cap); watch polls once a second; mtimes lost on reload | partial |
| G5 | Package managers | npm, pnpm, yarn, Turbo | none | missing |
| G6 | Preview | per-port origin, full pages, WebSocket, HMR; `port` and `server-ready` events | opaque frame with `fetch()` bridge only; no XHR, links, sockets; handler recompiled per request (25 to 120 ms) | partial |
| G7 | Outbound network | fetch, CORS rules | `wasi:http` outgoing not provided; sockets never linked; Linux guest has no network | missing |
| G8 | Shell | full shell, `node`, `npm`, `npx` | proved line reader, 11 builtins, no job control | partial |
| G9 | Git and GitHub import | StackBlitz GitHub import | isomorphic-git in old holospaces only; GitHub endpoints lack CORS | missing |
| G10 | Native addons | refused | none; Linux guest too slow to fall back to | missing |
| G11 | IDE | StackBlitz editor, Codeflow (VS Code) | none shipped; providers pass 20/20 in Node, never mounted | missing |
| G12 | Embed SDK | `@stackblitz/sdk` | `openHolospace` library, host messages | partial |
| G13 | Offline | none (fresh install each boot) | offline after one visit; jco and WASI workers not precached | ahead, with a hole |
| G14 | Isolation | origin per preview | View sandboxed; IDE same origin as page; no domain for per-holospace origins | partial |
| G15 | Browsers | Chromium full; Firefox, Safari beta; breaks under cookie blocking | no COOP/COEP needed; Firefox and WebKit lack JSPI; real Safari untested | mixed |
| G16 | Trust | none beyond HTTPS | proved kernels, admission by hash, Sigstore, CSP, Trusted Types | ahead |
| G17 | Licence | commercial licence for production | MIT or Apache-2.0 | ahead |
| G18 | Evidence | vendor claims, no method | budgets measured, but no baseline against WebContainers | missing |

The critical path is G1, then G2, G4, G5, G6. Everything else hangs off them.

## How LexLean carries the plan

Holospace is a Prism app: every decision is a kernel word, proved in LexLean, and the JavaScript body holds no rules. Keep that, and grow it.

1. A third kernel holo, the runtime kernel. Start it with `npx prism-code@0.11.9 init runtime --name HolospaceRuntime` inside the repo, as `work/` was. It opens on demand, like the work kernel, so a visit that never runs Node never loads it.
2. Pure, bounded decisions go into it as words, each with theorems, acceptance vectors and `@rejects` scenarios. These are where Node runtimes usually break, and where proof pays most:
   - `resolve`: Node module resolution (CJS and ESM, `exports` and `imports` maps, conditions, self-reference). Vectors from Node's own resolution tests.
   - `semver`: range satisfaction and best-match choice, the core of an installer.
   - `install`: package admission (integrity match, lockfile agreement, lifecycle-script policy).
   - `builtin`: which path serves a built-in or a native addon: holonode, a Wasm substitute, the Linux guest, or refused. This is `NODE-DECISION.md`'s rule, made a decision as that document asks.
   - `port`: port registration, collision, and which origin and build answer a preview request (extends HK-13).
   - `egress`: a destination goes direct, through a labelled relay, or is refused (GUARANTEES line 20, proved).
   - `blocking`: which sync-call strategy a browser gets from its facts (isolated, JSPI, neither).
3. The parity matrix is the claim ledger. Each WebContainers API member and each starter project is a row in `runtime/model/ids.toml` with a level: `build` when a theorem proves the decision, tested when vectors and browser tests cover it, `open` when not yet met. `prism-code build` writes `CONFORMANCE.md`, so the parity report is generated and cannot drift.
4. State first. Rule 3 of the Prism skill: each word's theorem and examples go in the model before the body changes, so `check` fails first.
5. The proof boundary stays honest. Lean proves the decisions. The JavaScript runtime is tested against them with differential tests (a second reading of each rule, as the shell already does), never called proved.
6. Dogfood. The shell already runs `prism-code init`, `check`, `build` and `verify` in the browser. Make holonode run the real `npx prism-code` too, so authoring a Prism app in Holospace is the first Node workload and a showcase WebContainers cannot match.

## Phase 1. Decide, measure, prove the foundations

Goal: no open decisions, a baseline against WebContainers, and the runtime kernel and file system in place.

1. Owner decisions, answered 2026-11-30 and awaiting ratification: D1 Node in the tab, Linux guest as fallback (`NODE-DECISION.md` rewritten); D2 per-port preview origins on a wildcard domain; D3 isolation optional, opt-in labelled relay; D4 the workbench stays in Prism IDE. Still open: the domain's name and the `@webcontainer/api` alias after legal review.
2. Bump the pin to prism-code 0.11.9 through `npm run pin:toolchain` and the pin workflow.
3. Baseline: `bench/` runs the same scenarios on WebContainers (prototype use) and Holospace in three engines; fill every VERIFY in the prompt (Node version, shell, preview URL form).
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

Read from the running product by `bench/` with `@webcontainer/api` 1.6.4, which settles the brief's VERIFY items:
- Node is v24.22.2 (`process.versions.webcontainer` 343e849c), npm 10.8.2, the shell `/bin/jsh`, `PATH` `/bin:/usr/bin:/usr/local/bin`, the workdir `/home/<random>`.
- A dev server's preview is `https://<id>--<port>--<hash>.local-corp.webcontainer-api.io` (per port, StackBlitz's domain).
- 1.6.x adds the `xdg-open` and `code` events and a `connect` entry beside 1.5's surface.
- The runtime is loaded from `https://stackblitz.com/headless` in a frame: a WebContainer depends on StackBlitz's servers to boot, and on a cross-origin isolated page.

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

## Phase 1 progress (2026-11-30)

Done:
- D1 to D4 recorded as proposals awaiting ratification (`docs/qortara/governance-actions/webcontainers-parity-decisions.json`); `NODE-DECISION.md` rewritten.
- prism-code 0.11.9: both kernels check, build and verify; the shell's toolchain and `ide.json` re-pinned together; the shell's build reports `weight` with prism-code's own module.
- The runtime kernel (`runtime/`, made by `npx prism-code@0.11.9 init`): HK-17 `blocking` and HK-18 `builtin`, 17 of 17 theorems, 61 of 61 vectors, two planted defects rejected; pinned on demand in the shell; built and published by the pages workflow. HK-17 was corrected the same day: JSPI cannot suspend a JavaScript stack, so it is answered only for a WebAssembly caller.
- `bench/`: the baseline above, both sides.
- `shell/blocking.mjs`: the three strategies HK-17 answers, in Chromium, Firefox and WebKit (9 of 9 browser tests).
- `shell/vfs.mjs`: the live file system; `shell/api.mjs`: `@holospace/api`, WebContainers' 1.6.4 surface over it, spawning WebAssembly programs by the kernels.
- Shell tests: 415 of 415 in Node.

Not done yet, in order: a quiet rerun of the baseline; `resolve` and `semver` words (hand-written LexLean: they need numbers, not a rule table); the store keeping the live tree on every change; WASI programs on the live tree instead of a copy; the kappa-registry client and its conformance suite; reading `@webcontainer/snapshot` bytes.
