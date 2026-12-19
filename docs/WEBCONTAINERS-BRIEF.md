# Prompt: make Holospace a drop-in replacement for StackBlitz WebContainers, with a built-in VS Code-style IDE

## Role and mission

You are the lead engineer for Holospace (https://github.com/Hologram-Technologies/holospace, shell in `hosts/web/`).
Your mission: make Holospace a drop-in replacement for StackBlitz WebContainers (`@webcontainer/api`), and beat it on capability, speed and security.
It must ship with a built-in IDE: a VS Code-compatible workbench in the browser, like vscode.dev.
It must run 100% in the browser with no server of ours: static hosting only.
For developers it must feel as familiar as WebContainers: same API, same mental model, same five-minute quickstart.

"Drop-in" means: an app written against `@webcontainer/api` 1.5.x runs on Holospace by changing only the import. No other code change.

"Exceeds" means: measured, not claimed. Every claim of "faster" or "more secure" needs a benchmark or test in the repo that anyone can rerun.

## Rules of engagement

1. Read `AGENTS.md`, `GOVERNANCE.md`, `SECURITY.md`, `ARCHITECTURE_INDEX.md` and `CLAUDE.md` in the Holospace repo before changing anything. Follow the Qortara lifecycle checks. Never bypass a failing check, claim owner approval, or edit `.qortara/` by hand.
2. Keep the Holospace principle: every decision is made by a proved LexLean kernel; the shell holds no rules of its own. New decisions (Node module resolution policy, network egress, port routing, package admission) become kernel words with theorems and vectors, the same way HK-01 to HK-16 were built.
3. Stop and ask the owner where a goal below conflicts with an accepted decision. The known conflicts are listed under "Owner decisions needed". Record each as an open owner action and continue only the work that does not depend on it.
4. Measure before and after every performance change. Report single runs as single runs. Never present a vendor claim as a measured fact.
5. Do not copy StackBlitz code, branding or docs. Match the public API surface (names, types, behaviour) only. Do not use Microsoft's VS Code Marketplace or the "Visual Studio Code" brand: build from Code-OSS (MIT) through `monaco-vscode-api` and use Open VSX for extensions.

## Part A. What WebContainers is (reference spec)

Research done 2026-11-30 from webcontainers.io (guides, `/api`, `/enterprise`, `/changelog`, troubleshooting, browser support), github.com/stackblitz/webcontainer-core, and StackBlitz blog posts. Items marked VERIFY were not confirmed; check them yourself by running the real API in a prototype (prototypes need no commercial licence).

### A1. Architecture as publicly described

A WebAssembly "micro operating system" that runs Node.js inside the browser tab.
An in-memory virtual file system, empty on each boot.
Processes run on the browser's own JS engine; Wasm threads and SharedArrayBuffer are its foundation, so it requires cross-origin isolation.
A virtual TCP stack mapped onto the Service Worker API serves dev servers as preview URLs.
"Turbo", its own npm client, installs packages; it builds a lockfile first if `package-lock.json` is missing.
A shell (VERIFY: named `jsh`) runs commands. VERIFY: emulated Node version (`process.version`, reported as 18.x or 20.x); issue #560 asking for newer Node versions has 78 comments and is the top request.
Native addons are disabled (`--no-addons`); only JS and Wasm run.
Previews live on per-port subdomains (VERIFY exact form; seen as `*.webcontainer-api.io`, `*.local-credentialless.webcontainer-api.io`, `*.webcontainer.io`, `*.stackblitz.io`).

### A2. Public API surface (`@webcontainer/api`, latest changelog 1.5.1)

Boot: `WebContainer.boot(options?)`, one instance at a time; `BootOptions`: `coep?: 'require-corp' | 'credentialless' | 'none'`, `workdirName?: string`, `forwardPreviewErrors?: boolean | 'exceptions-only'`.
Properties: `fs`, `path`, `workdir`.
`mount(tree | Uint8Array | ArrayBuffer, { mountPoint? })`. `FileSystemTree`: `{ [name]: { file: { contents: string | Uint8Array } } | { file: { symlink: string } } | { directory: FileSystemTree } }`. Binary snapshots come from `@webcontainer/snapshot`.
`spawn(command, args?, { cwd?, env?, output?, terminal?: { cols, rows } })` returns `WebContainerProcess { exit: Promise<number>, input: WritableStream<string>, output: ReadableStream<string>, kill(), resize({ cols, rows }) }`.
`fs`: `readFile`, `writeFile`, `readdir` (`withFileTypes`, `encoding`), `mkdir` (`recursive`), `rm` (`force`, `recursive`), `rename`, `watch` (`recursive`, events `rename` and `change`, returns `{ close() }`).
`export(path, { format: 'json' | 'binary' | 'zip', includes?, excludes? })`.
`on('port' | 'server-ready' | 'error' | 'preview-message', listener)` returns an unsubscribe function. Preview messages: `UncaughtException`, `UnhandledRejection`, `ConsoleError`, with `previewId`, `port`, `pathname`, `search`, `hash`.
`setPreviewScript(src, { type?, defer?, async? })`, `teardown()`, `reloadPreview(iframe, hardRefreshTimeout = 200)`.
`configureAPIKey(key)` before boot. `auth.init({ clientId, scope, editorOrigin? })`, `auth.startAuthFlow({ popup? })`, `auth.loggedIn()`, `auth.logout()`, `auth.on('logged-out' | 'auth-failed')`.
The companion embed SDK `@stackblitz/sdk` (`embedProject`, `openProject`, `embedGithubProject`, VM handle) is part of the familiar experience. VERIFY its surface.

### A3. Hosting and browser requirements

Requires `Cross-Origin-Embedder-Policy: require-corp` (or `credentialless`, Chromium only) and `Cross-Origin-Opener-Policy: same-origin`, HTTPS, and `crossOriginIsolated`.
Embedding needs both pages isolated and `allow="cross-origin-isolated"` on the iframe.
Chromium desktop is supported; Firefox is alpha or beta; Safari is beta from 16.4 (needs `Atomics.waitAsync` and regex lookbehind).
Third-party cookie blocking breaks it (Chrome exceptions, Brave Shields, Edge Strict mode disables Wasm).

### A4. Known pain points (from issues by comment count)

Old fixed Node version (#560). Native modules: sharp (#147), wish for Wasm fallbacks (#286). Frameworks failing: Next.js dev and build (#659), Angular (#856, #382), Prisma generate (#857), Ember, Astro, Quasar, Webpack stalls (#668). Out of memory (#970, #908). Embedded preview breaks (#2100, #773, #209). Symlinks (#1107). Chrome on Android (#810). Puppeteer (#59). Payments inside preview iframe (#49).

### A5. Performance and commercial terms

Claims only, no published method: boot "in milliseconds"; installs "up to 10x faster than local"; 2021: builds 20% faster, installs 5x faster than npm or yarn.
Free for open source; a commercial licence is required for for-profit production use; enterprise adds self-hosting, private registries and SSO.

## Part B. What Holospace is today (read the repo to confirm)

Kernel: two proved Prism apps. The Holospace kernel (HK-01 to HK-06, HK-16: verdict, admission, isolation, capability gate, lifecycle, identity, start) and the work kernel (HK-07 to HK-15: build loop, workspace, IDE boundary, program imports, process, command, routing, line).
Shell (`hosts/web/`): one page plus a service worker, offline after one visit, a content-addressed store in OPFS (BLAKE3, 256 KiB chunks, OCI-style manifests and tags), Sigstore verification in the browser, strict CSP and Trusted Types, no cross-origin isolation needed.
Processes: WASI 0.2 components through jco, one worker per process, `spawnProcess` already returns `input`, `output`, `exit`, `kill`, `resize`, modelled on WebContainers.
Shell language: a proved line reader, builtins `cd ls cat cp mv rm mkdir echo env pwd exit`, pipes, redirects. Pipelines run in sequence; blocking input needs JSPI (Chromium only).
HTTP: `wasi:http` components served at `/~/<space>/<path>`; preview is an opaque sandbox with a `fetch()` bridge only (no XHR, links or unlisted sub-resources).
Linux machines: riscv64 interpreter (about 9 MIPS in Chromium, 3 in Firefox; cold boot 17 s to 55 s; resume 0.14 s plus unpack), Holo Linux Debian 13, and x86-64 Alpine on v64 (compiles guest code to Wasm). No guest network.
IDE: none shipped. File-system providers for Prism IDE's `monaco-vscode-api` 39.0.5 workbench pass 20 of 20 tests in Node, never mounted in the IDE page.
Measured budgets: shell returning visit 74 ms Chromium; Prism app from store 25 ms; WASI hello world spawn to exit 19 ms Chromium, 95 ms WebKit; first jco load 310 to 650 ms.
Already WebContainers-aligned: `forwardPreviewErrors: 'exceptions-only'` equivalent (`&view-errors=exceptions-only`), `reload()`, spawn streams.

## Part C. The decisive gap

WebContainers' core value is running real Node.js projects (npm install, Vite, Next.js, Express) fast in a tab. Holospace has no Node.js runtime.
`docs/NODE-DECISION.md` says "Holospace does not replace Node.js" and keeps a thin Node layer in PrismPM. That decision blocks the drop-in goal. Raise it with the owner first (see Owner decisions).
Every other gap (preview fidelity, npm, IDE) depends on this one.

## Part D. Target architecture

### D1. Node.js runtime ("holonode")

Recommended primary path: run user JavaScript on the browser's own JS engine (JIT speed), with Node's built-in modules implemented over Holospace's virtual kernel. Each process is a Web Worker. This is how WebContainers gets its speed; an emulated Linux guest cannot match it (Part B numbers).
Fallback path: the Linux guest, for what the fast path cannot run (native binaries, non-JS tools), chosen by the capability gate kernel, as `NODE-DECISION.md` already states as a rule.
Target the current Node LTS (24.x at time of writing; VERIFY), with `process.version` configurable per project. Newer Node than WebContainers is a direct win on issue #560.
Built-ins in scope: `fs` (sync and async), `path`, `events`, `stream`, `buffer`, `util`, `url`, `os`, `crypto` (WebCrypto plus Wasm for sync hashes), `zlib` (CompressionStream plus Wasm), `child_process` (spawn, exec, fork into workers), `worker_threads`, `http`, `https`, `net` (in-tab loopback only), `tls` (loopback), `dns` (stub), `readline`, `tty`, `module` (CJS and ESM loaders, `require.resolve`, package exports and imports maps, conditions), `vm`, `perf_hooks`, `async_hooks` (AsyncLocalStorage), `assert`, `timers`, `querystring`, `string_decoder`.
Synchronous syscalls are the core design problem. Node's sync `fs` and `child_process.execSync` need a blocking call from a worker. Choose per browser, measured:
1. SharedArrayBuffer plus `Atomics.wait` when the page is cross-origin isolated (fastest).
2. JSPI (`WebAssembly.Suspending`) where available.
3. Synchronous XHR to the service worker, which needs no isolation and works in all browsers (slower; measure).
Keep "no cross-origin isolation required" as a capability Holospace has and WebContainers lacks: path 3 must work, paths 1 and 2 are accelerators.
Native addons: provide a Wasm-substitution map for the common ones (esbuild-wasm, @swc/wasm, sharp via wasm-vips, lightningcss wasm, rollup wasm, bcrypt to bcryptjs, sqlite3 to sqlite-wasm, @parcel/watcher to a virtual-fs watcher). Make the map data, decided by a kernel word, not ad hoc code.
Databases: ship PGlite (Postgres in Wasm) and SQLite Wasm as drop-in local databases, reachable over the in-tab loopback.

### D2. File system

One virtual file system shared by Node processes, WASI programs, the Linux guest (9p) and the IDE.
Hot tier in memory; durable tier in the existing OPFS kappa store; snapshot and restore by label, so a reload or a revisit resumes instead of reinstalling. WebContainers starts empty every boot; persistence is a win.
Full POSIX semantics Node tools rely on: symlinks (issue #1107), hard links, modes, mtimes that survive reload, inotify-style recursive watch with event coalescing.
`mount`, `export` (`json`, `binary`, `zip`) and binary snapshot format compatible with `@webcontainer/snapshot` input.

### D3. Package management

Run real `npm`, `pnpm` and `yarn` CLIs on holonode, plus a fast native installer (Holospace's answer to Turbo).
Fetch metadata and tarballs straight from the npm registry from the browser (VERIFY CORS on `registry.npmjs.org` and tarball hosts; if missing, that registry path is not serverless and must be labelled so).
Store every tarball and extracted file by BLAKE3 in the kappa store: identical files are stored once across all projects; a second install of the same lockfile is a mount, not a download; installs work offline once cached.
Verify npm `integrity` (SHA-512) on every tarball through the admission kernel. Support lockfiles from all three managers. Support private registries with tokens held only in the tab.

### D4. Networking and previews

Virtual ports: a `listen()` inside holonode registers a port; emit `port` and `server-ready` events with a URL.
Preview must run real apps unchanged: full navigation, XHR, `<link>`, `<script>`, images, fonts, WebSocket and HMR to the in-tab server. The current fetch-only bridge is not enough.
Preferred design: the service worker serves each port at a stable origin per holospace and port, so the browser enforces isolation between previews and from the shell. This needs a wildcard static host (DNS only, still no server of ours). Owner decision: which domain.
Outbound: `fetch` and WebSocket to hosts that allow CORS work directly. Raw TCP (Postgres, Redis, SMTP) and non-CORS hosts need a relay or extension and must be labelled "not serverless", as GUARANTEES line 20 already requires. Never hide a relay.
Preview errors: `preview-message` with the same three types and fields as WebContainers; `setPreviewScript` equivalent.

### D5. Shell and processes

A POSIX-enough interactive shell for developers: job control, `&`, `export`, `which`, `node`, `npm`, `npx`, `pnpm`, `yarn`, `git`, `curl` (fetch-backed), coreutils as WASI programs, history, tab completion. Keep the proved line reader; extend the kernel word as needed.
Concurrent pipelines (no sequential stand-in) once blocking is solved in D1.
`git`: isomorphic-git for local work; clone, pull and push over CORS-enabled hosts or a labelled proxy.

### D6. IDE: VS Code-compatible workbench

A full workbench from Code-OSS through `monaco-vscode-api` (the version Prism IDE pins), mounted on the providers already in `workspace.mjs` and `workbench.mjs`.
Explorer, editor with TypeScript and JavaScript language services in a worker, search (ripgrep-style over the virtual fs), source control (isomorphic-git), integrated terminal (xterm.js over holonode processes), tasks, debug (Node inspector protocol bridged to the workbench), ports panel with preview, settings sync to the local store.
Extensions from Open VSX. Web extensions run in the web extension host; Node-only extensions run in a holonode extension host (this replaces `node-exthost.js`, per NODE-DECISION's "keep one Node shim").
Opens a GitHub repo by URL (`/github/<owner>/<repo>` style) like vscode.dev, with no server.
Embeddable: the same IDE in an iframe for docs, tutorials and AI agents.

### D7. Developer experience and API

Package `@holospace/api` with the exact `@webcontainer/api` 1.5.x surface (Part A2), same types, same events, same errors where documented. A compatibility alias lets `import { WebContainer } from '@webcontainer/api'` resolve to it.
Ship a one-file quickstart that runs on any static host with no headers to configure. That alone removes WebContainers' biggest setup friction (COOP/COEP, HTTPS, cookie settings).
Ship `@holospace/sdk` mirroring `@stackblitz/sdk` (embed, open, GitHub import, VM handle).
Additive APIs beyond WebContainers, clearly namespaced: `snapshot()` and `restore()` by label, multiple concurrent instances, persistence, permission grants, verification verdicts, Linux machine attach.
`auth` and `configureAPIKey` exist as no-ops that succeed, because Holospace needs no account. Document that.
Errors are typed with codes (Holospace already does this); keep that.

### D8. Security model

Each holospace and each preview runs in its own browser-enforced origin or opaque sandbox. The IDE is not same-origin with untrusted code.
Capability gate decides every file, network and process request; deny by default; network only by explicit grant.
Every fetched byte is checked by the admission kernel against its name or integrity hash.
CSP and Trusted Types on every page; no `unsafe-eval` for shell pages; user code runs only in workers or sandboxed frames.
Supply chain: npm integrity checked; optional install-script sandboxing (scripts run with no network and only the package's folder by default); Sigstore provenance for packages that carry it.
Memory and time limits per process, enforced by worker termination, as `hologram.mjs` already does for Prism guests.

### D9. Browsers

Full support targets: Chromium desktop, Firefox desktop, Safari 17+ desktop. Reduced: Android Chrome, iOS Safari.
Unlike WebContainers, must work with third-party cookies blocked, in Brave Shields default, and in Edge Strict mode (VERIFY Wasm behaviour there).

## Part E. Performance targets

Build `bench/` first: a harness that runs the same scenarios on WebContainers (prototype use) and on Holospace, in Chromium, Firefox and WebKit, headless, 10 runs, median and spread, on stated hardware. Publish results with commit hashes.

| Scenario | Target |
|---|---|
| Boot to `fs` ready, cold | at most WebContainers' median, and under 300 ms |
| Boot, returning visit | under 100 ms |
| `npm install` Vite React template, cold network | at most 0.8x WebContainers |
| Same install, cached | under 1 s (mount from store) |
| `vite` dev server to `server-ready` | at most 0.8x WebContainers |
| HMR edit to repaint | under 100 ms |
| `next dev` first page | runs (WebContainers #659) and at most 1x WebContainers |
| Reload with running project | resume to ready under 1 s, no reinstall |
| Memory, Vite React running | at most WebContainers |
| Firefox and WebKit | within 1.5x of Chromium |

Conformance targets: WebContainers' own tutorial and the webcontainers.io quickstart run unchanged; the top 20 framework starters (Vite vanilla, React, Vue, Svelte, Solid, Preact, Lit, Astro, Next.js, Nuxt, SvelteKit, Remix or React Router, Angular, Qwik, Express, Fastify, Hono, Koa, NestJS, Prisma with SQLite) install, start and serve; a curated suite of Node's own `test/parallel` cases for the built-ins in scope passes at a reported rate.

## Part F. Phases and gates

1. Ground truth. Read both repos; run WebContainers' quickstart in a prototype; fill every VERIFY above; build `bench/`. Gate: a baseline report.
2. API shell. `@holospace/api` surface over the existing WASI process model, fs and mount. Gate: the quickstart's non-Node steps pass a typed compatibility test.
3. Holonode core. Module loader, fs (sync and async), process, events, streams, child_process; blocking strategy chosen by measurement. Gate: `node -e`, a CJS and an ESM package, and `npm --version` run in three browsers.
4. Packages. npm CLI plus the fast installer over the kappa store. Gate: Vite React installs and `vite build` succeeds.
5. Ports and preview. Virtual http, net loopback, WebSocket, service-worker preview with per-port origins. Gate: `vite` dev with HMR in a real preview.
6. IDE. Workbench mounted, terminal, search, git, ports, debug, Open VSX. Gate: edit in IDE, see HMR in preview, commit with git.
7. Frameworks and natives. Wasm substitution map, PGlite and SQLite. Gate: the 20-starter suite.
8. Hardening and parity report. Security review, Firefox and WebKit, mobile reduced mode, docs and quickstart. Gate: Part E targets met or each miss reported with its cause.

Each phase: kernel words and proofs for new decisions, tests in all three engines, measurements in the README, Qortara checks green.

## Owner decisions needed (ask before the dependent work)

1. Replace `docs/NODE-DECISION.md`: Holospace ships a Node.js runtime on the browser's JS engine, with the Linux guest as fallback. Without this the drop-in goal cannot be met.
2. Preview origins: a wildcard domain for per-port preview origins (static DNS, no server), versus keeping the single-origin fetch bridge (which cannot run real apps unchanged).
3. Cross-origin isolation: keep it optional (recommended) and accept slower sync calls without it, or require it for speed as WebContainers does.
4. Relays: whether to offer an optional, labelled relay for raw TCP and non-CORS hosts, given the 100% serverless rule.
5. IDE home: build the workbench in Holospace, or in Prism IDE with Holospace providers (current `ARCHITECTURE.md` says Holospace ships no workbench).
6. Name and scope of the compatibility alias for `@webcontainer/api` (legal review: API compatibility, no trademark use).

## Deliverables

A parity matrix: every WebContainers API member, capability and known issue, with Holospace status (done, partial, missing, better) and the test that proves it.
`@holospace/api` and `@holospace/sdk` packages with types and docs.
The holonode runtime, installer, preview and IDE, each with tests in three engines.
`bench/` with published results against WebContainers.
New kernel words with theorems and vectors for every new decision.
A quickstart page that runs from any static host with no header setup.

## Done means

An existing WebContainers app runs after changing only its import.
The 20-starter suite passes in Chromium, Firefox and WebKit.
Part E targets are met, or each miss is reported with its measured cause.
Nothing runs on a server of ours; every path that leaves the tab is labelled.
A skeptical reviewer can rerun every number and every test from the repo.
