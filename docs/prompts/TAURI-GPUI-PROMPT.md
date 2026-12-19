# Prompt: Hologram's model-centric runtime: every experience a live projection of its LexLean model, in the tab and native (Tauri v2 and GPUI studied)

Written 2026-12-06 against `origin/main` at `927db5c7`. This brief is for a later session to execute. It is not an implementation.

Terms used here:
- **Model**: an app's canonical LexLean 1.2 source (`*.lex.tex`), checked by Lean's kernel.
- **Projection**: code produced from the model by a tool and never edited by hand.
- **Host**: the hand-written code that moves bytes between a projection and the world (a tab, a window, a file system).
- **κ**: a BLAKE3 content label, `blake3:<hex>`.
- `VERIFY` marks a statement this brief could not check. Check it before relying on it.

## 0. The principle

The owner's words: "lexlean is the canonical model from which every Hologram experience is projected."

Every window, surface, decision and native app in Hologram is a projection of a LexLean model. Hologram itself is included. The projection happens in real time in the tab, and is certified in Rust in CI. Nothing a person sees or Hologram decides has another source. This is Hologram's model-centric runtime: the model is the running system's only source, causally connected to it (section 4.5), interpreted live and compiled certified. Every section below serves this sentence. Where a choice is unclear, choose the one that leaves less outside the model.

## 1. Goal

The owner's words: "my vision is for Hologram and every native app to be a real time projection for its canonical lexlean model; we can leverage existing lexlean to rust functionality to deliver this." The original request: "explore the most ingenious integration with Hologram; aim to make it lean, blazing fast and 100% serverless and browser native; explore how this can be projected from the canonical Hologram LexLean model into Rust and then into the Hologram native application and Hologram UX/UI; it must be seamless and blazing fast."

Later in the same conversation, the owner added: "Hologram must also be a projection from canonical lexlean model ... make sure the projection from lexlean to UI/UX is real time and canonical ... it just works ... making the most of existing lexlean to rust capabilities." They pointed to Amoui, Derakhshanmanesh, Ebert and Tahvildari, "Software Evolution towards Model-Centric Runtime Adaptivity", CSMR 2011, DOI 10.1109/CSMR.2011.14 (section 4.5).

That puts Hologram itself, not only the apps it runs, inside the rule. Hologram's own UI, windows and decisions are projections of Hologram's model too.

"Canonical" means one thing here. One model, named by its semantic identity, gives exactly one projection per tier. The projection is deterministic: the same bytes on every machine. The UI is always a function of the model's state and is never stored or edited apart from it.

Put concretely, an app in Hologram is its model and nothing else. A person, Q or an agent edits the model. Within one frame of interaction, the running app in the tab is the new model's projection. Within one CI run, the same model is also a certified Rust crate. That crate runs as WebAssembly in the tab and as native code in Hologram's desktop app.

Tauri v2 and GPUI are studied for what to take from them, not adopted wholesale:
- From Tauri: a lean Rust desktop host on the system webview, and a capability model that becomes Hologram's grants. Unmodified Tauri apps also run in a tab.
- From GPUI: the app-state and render-loop architecture, plus a GPU scene renderer for the surfaces where the DOM cannot hold the frame budget.

The bar: lean, measured as fast, nothing requiring a server, and the same in Chromium, Firefox and WebKit.

## 2. Non-goals

- Rewriting Hologram's shell in Rust by hand. Hologram's behaviour moves into its models, and from there into projected Rust. What stays hand-written is a small, fixed host that moves bytes, draws surfaces and performs effects the words allowed. Step 3a measures that host shrinking.
- Hand-writing any decision in Rust, or editing a generated crate. LexLean coordinator: "Do not hand-write Rust (or JS) decision functions, and do not edit generated crates."
- Shipping a dependency on `gpui`, `gpui_platform`, `gpui_wgpu` or `gpui_web` while they are unpublished or published only as a stale crates.io version (section 4.2). R6 forbids git dependencies in shipped outputs.
- Replacing the DOM renderer. It stays the accessible default; a GPU renderer is added only where measurement demands it.
- A server, a hosted build farm reachable only by Hologram, or an account system beyond Prism ID.
- Shipping the desktop move before the measurements in section 9 say it is better.

## 3. What cannot be done as asked

These are the honest limits.

1. **A certified Rust build is not real time.** LexLean's certified path, `lexlean production build` to the `rust-std` target, needs rustc plus Lean checking the certificates. That happens in CI or on a desktop host, not in a tab. The LexLean coordinator said: "There is no faster certified code path today", and "LexLean does not compile Rust in a tab". The live path in section 6.3 is therefore tested, not proved. The certified crate replaces it by κ when it arrives.
2. **GPUI runs in a tab, but Hologram cannot ship it yet.** Zed merged `gpui_web` (wasm32, WebGPU with a WebGL fallback) on 2026-02-26. However, it, `gpui_platform` and `gpui_wgpu` are not on crates.io, and `gpui` there is 0.2.2 from 2025-10-22. A git dependency breaks R6. Hologram takes GPUI's architecture and the same published building blocks it uses (wgpu, Taffy, cosmic-text) now, and revisits the crate when it is published (decision T3).
3. **An unmodified Tauri binary cannot run in a tab.** Its commands are native machine code. The frontend runs unmodified, and so do the official plugins Hologram re-implements. A custom `#[tauri::command]` runs only if the app's Rust source is rebuilt to WebAssembly (section 6.5); otherwise it is refused by name.
4. **Tauri's system webviews differ by OS.** Hologram's desktop Browser pane drives real Chromium through CDP (Chrome DevTools Protocol), in `desktop/browser-views.cjs`. WebView2 on Windows exposes CDP. WKWebView on macOS and WebKitGTK on Linux do not. A Tauri desktop gives Q weaker hands in the Browser pane on those two OSes unless something else fills the gap (section 6.4, decision T2).
5. **Pixels drawn on a canvas are invisible to assistive technology.** Any GPU-rendered surface must keep a DOM accessibility mirror, with IME, selection and find-in-page working. That costs DOM nodes, so the GPU path wins only for dense views.
6. **Lean proves the model, not the host.** The request decoder, dispatch and effects remain the stated unproved step, as `decide.mjs`'s `factsOf` and `DISPATCH` are today. They are held by exhaustive vectors where the request space is finite.

## 4. Sources, as studied

### 4.1 Tauri v2

Read on 2026-12-06 from v2.tauri.app, docs.rs (tauri 2.13.0) and the `dev` branch of tauri-apps/tauri. The wire details come from the source, not the docs, so pin a version before building on them.

**Architecture.**
- A compiled Rust binary with no bundled runtime: TAO for windows, menus and tray; WRY for the webview (https://v2.tauri.app/concept/architecture/).
- The webview per OS: WebView2 (Chromium, self-updating) on Windows; WKWebView on macOS and iOS; WebKitGTK on Linux (version per distro); the Android System WebView (https://v2.tauri.app/reference/webview-versions/).
- Multiple webviews in one window (`Webview::builder`, `Window::add_child`) need the `unstable` crate feature in 2.13.0 (https://docs.rs/tauri/latest/tauri/webview/struct.Webview.html).

**IPC, which is what a tab shim must provide.**
- The backend injects, before the page loads:
  - `window.isTauri = true`;
  - `window.__TAURI_INTERNALS__`, holding `plugins` and `metadata: { currentWindow: { label }, currentWebview: { label } }`.

  Source: `crates/tauri/src/manager/webview.rs`.
- `crates/tauri/scripts/core.js` defines on it:
  - `transformCallback(cb, once)`: a random Uint32 id kept in a Map; with it `unregisterCallback` and `runCallback`;
  - `convertFileSrc(path, protocol = 'asset')`, which gives `<protocol>://localhost/<path>`, or `http(s)://<protocol>.localhost/<path>` on Windows and Android;
  - `invoke(cmd, payload, options)`: two once-callbacks, then `__TAURI_INTERNALS__.ipc({ cmd, callback, error, payload, options })`.
- **Transport** (`scripts/ipc-protocol.js`):
  - The request is `POST` to `ipc://localhost/<cmd>`, or `http://ipc.localhost/<cmd>`, with the headers `Tauri-Callback`, `Tauri-Error` and `Tauri-Invoke-Key`.
  - A response header `Tauri-Response: ok` selects success; the body is decoded by content type.
  - Payloads: binary goes as `application/octet-stream`, anything else as JSON.
  - The fallback is `window.ipc.postMessage(JSON)`.
- **Plugin commands** are named `plugin:<name>|<command>` on the wire, for example `plugin:fs|read_text_file`.
- **Events** are commands too: `plugin:event|listen`, `emit` and `unlisten`, with `__TAURI_EVENT_PLUGIN_INTERNALS__.unregisterListener`.
- **Channels** serialise as `"__CHANNEL__:<id>"` and deliver `{ message, index }`, reordered by index (`packages/api/src/core.ts`).
- **Tauri's own reference shim** is `@tauri-apps/api/mocks` (`mockIPC`, `mockWindows`). It is the starting point for Hologram's.
- **The isolation pattern**, an AES-GCM-encrypted iframe hook, is optional; the default is `brownfield` (https://v2.tauri.app/concept/inter-process-communication/isolation/).

**Capabilities.**
- **Files and fields.** JSON or TOML files in `src-tauri/capabilities/` with `identifier`, `windows` (labels and globs), `webviews`, `permissions`, `platforms` and `remote.urls`. Remote URLs get no API access unless granted (https://v2.tauri.app/security/capabilities/).
- **Permission names.** Permissions are `<plugin>:default` and `<plugin>:allow-<cmd>` or `deny-<cmd>`, defined in TOML with `commands.allow` and scopes `[[permission.scope.allow]]` and `deny`. Path variables include `$APPDATA`, `$HOME`, `$DOCUMENT` and `$DOWNLOAD` (https://v2.tauri.app/security/permissions/, https://v2.tauri.app/plugin/file-system/).
- **Example** (shape from the docs):
  `{"identifier":"main-capability","windows":["main"],"permissions":["core:window:default","fs:default",{"identifier":"fs:allow-exists","allow":[{"path":"$APPDATA/*"}]}]}`
- **Refusals.** A refused command rejects with a string such as `"<plugin>.<cmd> not allowed on window \"w\", webview \"v\", URL: local ... referenced by: capability: <id>, permission: <p>"`, or `"... Plugin not found"`, `"... Command not found"`, `"... not allowed on origin"` (`crates/tauri/src/ipc/authority.rs`). Hologram's shim answers with the same strings, so the app's own error handling still works, and appends the Hologram reason's name.

**Plugins.** Thirty are listed (https://v2.tauri.app/plugin/):
- autostart, barcode-scanner, biometric, clipboard-manager, cli, deep-link, dialog, fs;
- geolocation, global-shortcut, haptics, http, localhost, log, nfc, notification;
- opener, os, persisted-scope, positioner, process, shell, single-instance, sql;
- store, stronghold, updater, upload, websocket, window-state.

**Updater, size, web target.**
- The updater's signatures cannot be disabled. The update manifest is a static JSON of `{ version, platforms: { <target>: { url, signature } } }`, so it is serverless on GitHub Releases (https://v2.tauri.app/plugin/updater/).
- Tauri says a minimal app "can be less than 600KB" (https://v2.tauri.app/start/). It publishes no memory figures and no comparison with Electron, so step 1a measures them.
- Tauri has no official browser or WebAssembly target. One third-party project, R1, compiles `src-tauri` to WebAssembly for a browser (https://dev.to/r__1/r1-a-runtime-that-runs-tauri-apps-in-the-browser-1h64). `VERIFY` it before learning from it; do not depend on it.
- A Tauri frontend is a static SPA or MPA (no SSR) in `build.frontendDist`. Outside Tauri, `isTauri()` is false and `invoke` throws, so a frontend runs in a tab only with a shim.

### 4.2 GPUI and Zeron

Read on 2026-12-06 from zed-industries/zed `main`, crates.io and zeronsh/zeron.

**Model.** GPUI is a "hybrid immediate and retained mode, GPU accelerated, UI framework", pre-1.0 (`crates/gpui/README.md`). Its parts:
- **State** is `Entity<T>`, owned by `App`.
- **`Context<T>`** adds `notify` and `emit`.
- **Views** are entities that implement `Render`.
- **Elements** go through `request_layout`, then `prepaint`, then `paint`.
- **Retention.** `AnyView::cached` keeps subtrees, the retained half.
- **Redraw.** Only views in `dirty_views` re-render (`window.rs`).
- **Layout** is Taffy (pinned `=0.16.1`).
- **Actions** are structs, dispatched along the focus tree with keymaps (`docs/key_dispatch.md`).
- **Executors.** A foreground executor runs on the main thread and a background executor on others.
- **Accessibility** is AccessKit.

The older `Model`/`View` names were removed in PR #22632 (2025-01).

**Rendering.** A `Scene` holds one vector per primitive: shadow, quad, path, underline, monochrome sprite, subpixel sprite, polychrome sprite, surface and native view. They are batched into one instanced draw each (`scene.rs`).
- Backends: Metal on macOS and iOS; wgpu on Linux, replacing Blade in PR #46758 (2026-02); Direct3D 11 on Windows, as `gpui_d3d11` (PR #67885, 2026-12-05).
- Text: cosmic-text with swash on wgpu, CoreText, DirectWrite.
- Zed's 120 fps post gives the budget, 8.33 ms, and the method: SDF quads, glyph atlas, instancing. It gives no measured benchmarks (https://zed.dev/blog/videogame).

**Web.** `crates/gpui_web` ("GPUI on the web", PR #50228, merged 2026-02-26) is a platform for `wasm32-unknown-unknown`.
- It draws through `gpui_wgpu` with WebGPU and a WebGL fallback.
- It shapes text with cosmic-text, falling back to canvas text.
- It mirrors the IME to a hidden input (`ime_mirror.rs`).
- Threads are optional.
- It has one example, `hello_web`. Work on it is active (PRs through 2026-11-30).

**Publishing.**
- `gpui` on crates.io is 0.2.2 (2025-10-22), far behind `main`.
- `gpui_platform`, `gpui_wgpu` and `gpui_web` are `publish = false` (workspace).
- A community snapshot, `gpui-pre` 0.3.15, is published by Longbridge, not Zed.
- Licence: Apache-2.0.
- Zed is working on publishing (PR #67792, 2026-12-05).

**Zeron** (zeronsh/zeron, MIT, 0.3.25) is "a native control plane for Claude Code, Codex, Cursor, Devin and other coding agents". It is a headless Tokio engine (agents, PTYs, git worktrees, an MCP server, Luau plugins) with state in Loro CRDTs on SQLite, plus a UI process joined to it over a localhost WebSocket.

It ran a GPUI UI of about 267k lines and retired it on 2026-11-17 (PR #1499) for its own wgpu and winit host running a hot-reloading Luau UI:
- every engine build compiled all of GPUI;
- UI CI jobs took 5 to 45 minutes each.

Three lessons Hologram keeps:
1. **Split engine from UI**, so the UI is replaceable. In Hologram, the engine is the model's projection and the UI is the host's renderer of its surface.
2. **Build rows off the UI thread and share unchanged ones** (`docs/whale-ui-responsiveness.md`).
3. **Watch image memory.** A decoded image, its atlas tile and its encoded bytes together come to about 2.5 times the decoded size (`docs/memory-plan.md`).

The ecosystem: `longbridge/gpui-kit` (formerly gpui-component, 0.12.0, claims wasm32 support, pins `gpui-pre`), and `zed-industries/awesome-gpui`.

### 4.3 LexLean and prism-code (established by reading and by the LexLean coordinator, 2026-12-06)

- **Rust is LexLean's certified projection, and it exists today.** The production registry (`language/production-1.2.toml`) has two targets:
  - `rust-core`: safe Rust, the core library only, no heap, 64-bit naturals and integers.
  - `rust-std`: safe Rust with the standard library and heap.

  A root is projected only if its definition says `executable: true` and `production: {targets: [rust-std, ...]}`. Eligibility refuses what a target cannot realise. Heap data (lists, strings) needs the `allocation` effect, so `rust-core` refuses it. Input-dependent recursion needs `recursion`; fuel-bounded recursion is ordinary. Overflow past 64 bits needs `overflow`.
- **The theorems carry over by proof.** `lexlean production build` emits certificates that Lean checks, relating the crate's semantics to the model's. `verify` checks them again. The package says `certified: true` and carries each file's κ in `provenance.json`. TypeScript, Python, C and Kotlin targets (open 0.5 PRs) are `certified: false`.
- **Issue 694.** Certificate A can exhaust memory when a production root does arithmetic with a Nat literal of 16,777,216 or more. Avoid such literals in production roots, and always cap `verify`'s memory.
- **On 0.5**, a new eligibility rule refuses `to_int` of a Nat for every production target. Holospace pins LexLean 0.4.3. LexLean 0.4.4 and later refuse a `lexlean/project/1` config. Every `lexlean.toml` here is project/1, for example `model/compute/runtime/app/lexlean.toml`. Nothing on 0.5 can be pinned yet (issue 695).
- **0.5 `serve`** answers checks and projections in a kept process in the tab. Measured by the LexLean sessions in Chromium: 3 to 7 ms per language on a no-change save, about 15 ms for an edit on a small model. The TypeScript projection runs directly but is uncertified.
- **prism-code's guests are not compiled per model.** Read in prism-code 0.11.14, `src/journey/model-guest.mjs`: one fixed evaluator module (`guest/evaluator.wasm`, 27,916 bytes, κ `blake3:24e68c12…`, built by rustc 1.97.1 for `wasm32-unknown-unknown`) plus the app's program, attached as a data segment.
  - `encodeProgram(snapshot)` writes the program as a table of four-word nodes. `linkGuest(evaluator, program)` attaches it. Both are pure functions, so the same model gives the same guest bytes everywhere.
  - The guest is held to the reference evaluator by `guestAgrees`, which is tested, not proved.
  - This is why every kernel in `hosts/web/kernels/` opens as an import-free `hologram:guest/core-wasm@1` module (`memory`, `holo_alloc`, `holo_run`; `hosts/web/vendor/prism-code/src/core.mjs`).
- **`prism-code generate` writes a Rust host crate** (`src/generate/rust.mjs`) with no dependencies and no `unsafe`. It holds the world's exports as a trait, a `dispatch` function and a typed client over any `FnMut(&[u8]) -> Result<Vec<u8>, E>`. These are typed bindings, not the logic.
- **The pipeline already runs in this repository for one root.** `.github/workflows/mcp-core.yml` and `services/mcp/README.md` do the following:
  - check UOR-Foundation/mcp's core with Hologram's provider;
  - run `lexlean production build` for the root `UorMcp.Hologram.hologramRun` (`services/mcp/src/Hologram.lex.tex`: `executable: true`, `production: {effects: [allocation, overflow], targets: [rust-std]}`);
  - wrap the exported crate unedited in `services/mcp/shim/` (a byte ABI: `alloc`, `step`, `out_ptr`, `out_len`);
  - build it to `wasm32-unknown-unknown`;
  - pin the result in `hosts/web/mcp-bridge/hologram-core.json` (1,047,649 bytes, `blake3:b4d51af4…`).

  This brief generalises that pipeline.

### 4.4 Hologram today (read in this repository)

- **Kernels.** `hosts/web/kernels/kernel.json` pins six kernel holos by BLAKE3 and SHA-256, with their vector counts (runtime kernel `10c4ee3a…`, 977 vectors).
  - `hosts/web/kernel.mjs` opens each by a fixed rule (pinned bytes, verifying holo, every vector replayed) and answers each request on a fresh guest instance. It keeps 512 answers.
  - `hosts/web/kernel-worker.mjs` runs them in a worker so that a page need not allow `wasm-unsafe-eval`.
- **The `app` words.** Seven proved words, HK-984 to HK-990, decide everything an Electron app does (`docs/ELECTRON.md`): `appwindow`, `appdialog`, `appfile`, `appfetch`, `appexternal`, `appipc`, `appapi`. Their models are `model/compute/runtime/app/src/HolospaceApp*.lex.tex`.
  - `hosts/web/electron/decide.mjs` gathers their answers once per launch.
  - `factsOf` and `DISPATCH` are the unproved host step. They are held by `tools/kernel-words/app_specs.py` on all 7,680 requests.
  - The models are written by `tools/kernel-words/kgen.py`. None of them is marked `executable: true` with production targets yet (`VERIFY` by grep; this brief found the marker only in `services/mcp/src/Hologram.lex.tex`).
- **Surfaces.** Hologram's UI is LexLean data: `model/foundation/interface/app/src/` (13 models, six of them `*Surface.lex.tex`). One renderer, `hosts/web/surface-render.mjs` (84 lines), draws a surface's elements as DOM, by element id. It keeps unchanged nodes, changes text in place and moves only what moved. It writes no markup and never runs a surface's code.
- **The desktop app** (`desktop/`, Electron 45.6.1) is 218 lines.
  - It loads `https://gethologram.ai/agents.html` (not a bundled copy) in a sandboxed window locked to that origin.
  - It grants the page only media, clipboard and fullscreen.
  - It draws Browser tabs as `WebContentsView`s driven by CDP (`desktop/browser-views.cjs`).
  - The view judge is hand-written JavaScript. `hosts/web/test/browser-views.test.mjs` holds it equal to `model/foundation/interface/app/src/BrowserViews.lex.tex` by parsing the model with regular expressions in all 72 cases. That hand-written judge is exactly what this brief removes.
  - Installers are built unsigned by `.github/workflows/desktop.yml` for Windows (NSIS x64, arm64), macOS (universal dmg) and Linux (AppImage).
- **Electron apps in a tab** (`hosts/web/electron/`, `docs/ELECTRON.md`): unmodified, decided by the app words, opened by κ at `run.html#blake3:<hex>`. Measured launches: Chromium 183 ms in a sandboxed frame; preview origin 890 to 925 ms in Chromium, 353 to 433 ms in Firefox, 1,031 ms in WebKit.
- **Window manager.** `hosts/web/wm.mjs` (432 lines) draws apps as same-site iframes in windows, with snapping and layouts. Its `APPS` list is hand-written, and its windows have no grant.
- **holonode** (`hosts/web/node/`): Node 22 built-ins on the browser's JS engine, one worker per process.
- **Rust already in the Hologram family** (repo Hologram-Technologies/hologram-compute, read 2026-11-27, `side-session-notes/.../hologram-notes.md`):
  - `hologram-space`: a no_std κ store contract, builds for wasm32.
  - `hologram-store`: backends redb, file and OPFS.
  - `hologram-runtime`: engines wasmtime (native) and wasmi (no_std, wasm32).
  - `hologram-compute`: wasm simd128; its wgpu backend is native only.

  `VERIFY` these against Hologram's current main before reusing any of them.

### 4.5 Model-centric runtime (the owner's reference)

Amoui, Derakhshanmanesh, Ebert, Tahvildari, "Software Evolution towards Model-Centric Runtime Adaptivity", 15th European Conference on Software Maintenance and Reengineering, Oldenburg, March 2011, DOI 10.1109/CSMR.2011.14. Only the abstract and introduction were read; the full text is behind a sign-in.

The paper's architecture:
- Behaviour is obtained by **interpreting models at runtime**.
- The models are **causally connected** to the running application.
- The models can be **queried and transformed while it runs**.
- An adaptation manager watches the adaptable software through sensors and changes it through effectors, in a closed feedback loop.

Hologram's version is stronger in three places:
- **The causal connection is exact, not a binding.** The running app is the model's projection, so there is no second artifact to drift.
- **The model is proved.** Lean's kernel checks it, and the certified projection's relation to it is checked by certificate.
- **Interpretation and compilation are one model's two tiers.** The live tier is interpretation: prism-code's evaluator guest reading the model's program as data. The certified tier is compilation: LexLean's `rust-std` crate.

The feedback loop maps onto words Hologram already has:
- **Sensors** are events, vectors, traces and the measurements in section 9.
- **Effectors** are model edits.
- **The adaptation manager** is the person, Q or an agent, editing through the agent kernel's `apply`, `extend` and `improve` words (`model/foundation/agent/app/src/HolospaceApply.lex.tex`, `HolospaceExtend.lex.tex`, `HolospaceImprove.lex.tex`).

An adaptation is therefore a model edit that passes `check`, is swapped in live by κ, and is later replaced by its certified projection.

### 4.6 hologram-compute and hologram-live (read 2026-12-06)

**hologram-compute** (Hologram-Technologies/hologram-compute, MIT or Apache-2.0, 0.14.0) has the κ building blocks the live loop needs:
- `hologram_space::derive_label(domain, inputs)` (`crates/hologram-space/src/substrate.rs:173`) labels a result by the labels of its inputs, the key for memoising any projection step.
- `GraphMemo` (`crates/hologram-exec/src/session.rs:46-112`) is an LRU from input κ to output κ. Its own benchmarks show an 8-op chain going from 584 µs to 150 ns on a hit.
- `PieceTree` and `StreamVerifier` (`crates/hologram-space/src/piece.rs`: 1 MiB pieces, each a BLAKE3 subtree) verify bytes against their κ as they arrive, and verify ranges.
- The OPFS `js_api` store persists by κ across reloads.

It has no cache of compiled WebAssembly modules and no browser WebGPU path.

**hologram-live** (Hologram-Technologies/hologram-live, 1.0.0, MIT or Apache-2.0) is a native daemon with a Tauri desktop app that runs it as a sidecar. It does not project a model into a UI: its "live" is a 600 ms file-watch debounce that recompiles a whole archive, and its LexLean use only checks CLI command names. The daemon conflicts with "no server", so take its disciplines, not its shape:
- **Last good.** A failed build never replaces the running version (`crates/hologram-application-watch/src/lib.rs:267-298`). That is rule 3 in 6.0.
- **Prepare once, fresh state per call.** Compile and test-instantiate a guest once, keep the compiled code warm, and give each call a fresh store (`src/holo_component.rs:741-755`).
- **One origin per surface,** derived from κ and position, with GET and HEAD only, a strict CSP and `nosniff` (`apps/desktop/src-tauri/src/view_surface.rs:574-622`, `src/holo_view_provider.rs:109-114`). This is the pattern for step 2a's asset protocol.
- **One bounded intent channel** from a view to its model: versioned, size-capped, unknown fields refused (`crates/hologram-view-surface/src/lib.rs:8-56`). In Hologram, the caps are declared in the model.
- **Honest labels.** `x-hologram-stream: native|emulated` and a typed `LIVE_CAPABILITY_MISSING` instead of a simulated result. These match 6.0 rule 6 and the refusals by name.
- **An agent front door.** Every page has a machine-readable twin (`.md` or `.json`), and `/.well-known/agent-card.json` names the MCP endpoint. In Hologram, the twin of a surface is its κ-named snapshot, generated from the model.

Its `docs/PRISMPM_PERFORMANCE_REPORT.md` figures ("13.2 ns dispatch", "75% DRAM reduction") are not backed by its measuring script. Do not cite them.

## 5. The idea in one paragraph

An app is a model with two roots: `step : State × Event → State × List Effect` and `view : State → Surface`. One model gives two projections, which carry the same κ-named semantics:
- **Live**: prism-code's evaluator guest with the model's program attached. It is pure JavaScript to make, about a millisecond, and runs at once.
- **Certified**: LexLean's `rust-std` crate, whose theorems carry over by Lean-checked certificates. It is built in CI.

Both projections run in the same two hosts:
- the tab: the browser's WebAssembly engine, in a worker;
- Hologram's native app: a Tauri v2 Rust core with the system webview.

In the tab, both run as wasm32 modules. In the native app, the certified crate is linked natively, and the live guest runs on wasmtime from the identical bytes.

Every effect a projection asks for (a window, a file, a fetch, an IPC message, a Tauri command) is decided by the same proved `app` words. Those words are projected the same way. So one grant governs Hologram's own windows, Electron apps and Tauri apps.

The UI is the `view` root's surface, drawn by the DOM renderer. A GPUI-style GPU scene renderer (WebGPU in the tab, wgpu natively) draws the surfaces the DOM cannot hold at frame rate.

A projection is swapped by κ while its state is kept, because state is model data. That is what "real time" means here.

Hologram is the first such app, not an exception. Its desktop, windows, dock, agent panel, settings and every surface are roots of Hologram's own models:
- `model/foundation/interface/app/src/` for the surfaces;
- `app/src/` for the kernel;
- `model/compute/runtime/`, `model/compute/workspace/`, `model/foundation/agent/`, `model/network/networking/` and `model/foundation/voice/` for the others.

Nothing Hologram shows or decides has a source outside them.

## 6. The design: answers to the six questions

### 6.0 Real time and canonical, as rules the host keeps

"It just works" is made of these rules. Each one is a test.

1. **One model, one projection per tier.** κ_live is a pure function of the model's semantic snapshot (`encodeProgram` and `linkGuest` are pure). The certified crate is a function of the model, the LexLean revision and rustc's version, all recorded in the projection record. Two machines given the same model run the same bytes.
2. **The UI is `view(state)` and nothing else.** No surface is stored, cached or edited apart from the model's state. Renderer-local state (scroll position, caret, selection, focus) is kept by element id, as `surface-render.mjs` does now, and is never a source of truth.
3. **An edit that fails `check` never runs.** The running projection stays on screen, and the editor shows the diagnostic. The person never sees a broken app.
4. **State survives a swap, or the swap is refused by name.**
   - If the new model's State type is the same as the old one's (by semantic identity), the state carries over as is.
   - If the type changed, the model must give a `migrate : OldState → State` root, which is projected like any other. Without one, the swap is refused with `state.shape` and offered as a restart.
   - Never guess a migration.
5. **Swaps happen between frames.** The host queues events, runs `step`, flushes effects and renders once per frame, as GPUI's loop does. A swap lands at a frame boundary, so no frame mixes two projections.
6. **Every answer and every window names its tier** (`live` or `certified`) and the κ that gave it. A person or an agent can always ask which model is running.
7. **The certified projection replaces the live one only when it is equal on every vector**, and on the whole request space where that space is finite. When the certified projection of the same `semantic_id` lands, the host checks it and swaps in place.

Making the most of LexLean's Rust:
- Every root that can be projected is projected:
  - `rust-core` for words that need no heap (no_std; the smallest WebAssembly; native without allocation);
  - `rust-std` for `step`, `view` and anything holding lists or strings.
- The same certified crate is compiled to wasm32 for the tab and linked natively into the Tauri core.
- `prism-code generate` gives the typed Rust bindings the host is written against.
- `lexlean production run` is the third witness in the differential gate.
- On 0.5, `serve`'s kept projections make the edit-time projection cheap.

The only hand-written code left is the host. Its size is reported in every phase.

### 6.1 What "browser native" means for a Rust or GPUI-style UI

Everything runs in the tab, and the native app is an optional host of the same artifacts. In the tab:
- the model's projections (wasm32, in a worker);
- the kernel words;
- the surface renderer (DOM, plus a WebGPU canvas for dense surfaces, drawn in a worker through `OffscreenCanvas`);
- holonode;
- the κ store (OPFS).

Nothing requires a server:
- The shell and every projection are static, κ-named files.
- Updates are new pins.
- The desktop app bundles the shell release it was built with, so it starts offline and verifies the same pins.

Only the native host adds three things:
- a real file system, and OS integration (tray, global shortcuts, notifications, deep links);
- real Chromium or WebView2 views for the Browser pane;
- native-speed certified crates where native speed matters (large builds, search indexes, model inference).

None of these is needed for an app to run. Each capability has a web form or a named refusal.

Tauri's way (a Rust binary plus the OS webview) is the desktop host, not the definition of the app. GPUI's way (Rust owns the surface and draws every pixel) is used only inside a canvas for dense surfaces, never instead of the page. `gpui_web` shows this works in a tab with WebGPU. The person's browser stays the runtime.

### 6.2 One grant: Tauri's capabilities, Electron's block and Hologram's windows decided by the same words

**Today.** An Electron app's `hologram` block parses into a Grant: roots, origins, channels, dialogs, external, windows. The seven words decide every request against it.

**Tauri v2.** A capability names windows and webviews, a list of permissions (`fs:allow-read-text-file`, `core:window:allow-create`, an app's own `allow-<command>`), and scopes (allow and deny path or URL patterns). It can also name remote URLs that may call commands.

**The mapping**, one Grant for all three kinds of app:

| Tauri | Grant field | Word | Change to the model |
|---|---|---|---|
| `fs` permissions and allow scopes | `roots` | `appfile` | none |
| `fs` deny scopes | `denyRoots` (new) | `appfile` | new label `underDeniedRoot`, refusal `deniedRoot`; deny takes precedence, as in Tauri |
| `http` scope URLs | `origins` | `appfetch` | none |
| `dialog` permissions | `dialogs` | `appdialog` | none |
| `opener`/`shell` open | `external` | `appexternal` | none |
| `core:window` create, `windows` count | `windows` | `appwindow` | none |
| an app's own command permissions | `channels` | `appipc` | a command is a channel named `cmd:<name>`; plugin commands `plugin:<p>\|<cmd>` |
| capability's `windows`/`webviews` targeting | per-window channel sets | `appipc` | new label for "this window's capability names it"; refusal `notGrantedToWindow` |
| `remote.urls` | none | `appwindow`, `appipc` | refused by name, `remoteInvoke`: in Hologram only an app's own origin may call it |
| tray, global-shortcut, updater, autostart, single-instance, deep-link, positioner, native sidecars | none | `appapi` | add each to the Api list as `notSupported(<name>)`, as `nativeAddon` was added |

Hologram's own windows get the same treatment:
- Each entry of `wm.mjs` `APPS` gets a Grant, written in its model, not in JavaScript.
- A window opening, a fetch or a file pick by a Hologram app is decided by the same words.

The person then sees one kind of authority line on every window, whoever wrote the app.

Every new label, reason and Api name follows the repository's workflow (section 11): an ID, a scenario, theorems, vectors, a planted defect. `app_specs.py` is extended so that the dispatch plus words equals the one wide table on every request again.

### 6.3 The projection chain

```
model (*.lex.tex)
  | prism-code check: Lean's kernel proves every theorem; vectors replayed
  |
  +-- live:      prism-code encodeProgram + linkGuest -> guest.wasm (evaluator + program) -> κ_live
  |              made in the tab in milliseconds; held by guestAgrees and the vectors (tested)
  |
  +-- certified: lexlean production build (rust-std) -> crate (certified: true, provenance κ per file)
                 | byte-ABI shim (services/mcp/shim pattern), unedited crate
                 +-> wasm32-unknown-unknown module -> κ_cert_wasm   (tab)
                 +-> native rlib linked into the Tauri core          (desktop)
                 built in CI (mcp-core.yml pattern), pinned in a projection record
```

**One record per model**, `projections/<name>.json`, generated and never edited. It holds:
- the model's `source_id` and `semantic_id` (from `check`);
- `κ_live`;
- the certified crate's κ, its `provenance.json` κ and `κ_cert_wasm`;
- the native target triples built;
- the vector count.

The shell opens a projection by the same fixed rule as the kernels: pinned bytes, verifying, every vector replayed.

**Swapping, live first and certified when it lands.**
- When a model changes, the host makes κ_live at once and runs it.
- Each answer is marked with the tier that gave it: `live` (tested) or `certified` (proved by certificate).
- When CI publishes a certified projection with the same `semantic_id`, the host checks it against the vectors and swaps it in by κ. State is model data, so it carries over unchanged, and the window does not flicker.
- A certified projection whose `semantic_id` differs from the running model is refused, `projection.stale`.

**The words first.** The seven `app` words, `BrowserViews`, and then the rest of the runtime kernel become production roots:
- `executable: true`;
- `production: {effects: [...], targets: [rust-core, rust-std]}`;
- `rust-core` wherever no heap is needed, because those crates are no_std and the smallest.

The request-line codec stays host code, as the LexLean coordinator noted: "the 112-byte request-line encoding/decoding is host code, not part of the word."

**What exists and what is added:**

| Piece | Exists | Added by this work |
|---|---|---|
| Certified Rust projection | LexLean `production build`, `rust-std`/`rust-core`; used for one root in `mcp-core.yml` | production markers on the app words and surfaces; one generic CI workflow for many roots |
| Live projection | prism-code `encodeProgram`/`linkGuest`, the evaluator guest | a host call that makes κ_live from an edited model in the tab and swaps it in |
| Typed Rust bindings | `prism-code generate` (rust writer) | used by the Tauri core, generated in CI, never edited |
| Holding certified to live | the vectors; `production run` as a third witness | a differential gate: certified wasm, certified native and the live guest give equal answers on every vector, and on the whole request space where it is finite (as `app_specs.py` does for 7,680 requests) |
| 0.5 `serve` | released? No: nothing on 0.5 can be pinned (issue 695) | when pinnable, `serve` gives the edit-time check and projections in the tab; until then, prism-code's in-tab path |

**Version question, decided first** (step 1b): whether `lexlean production build` at the LexLean that prism-code 0.11.14 pins (0.4.3) projects these roots. The coordinator inferred yes but did not check it against the tag. `mcp-core.yml` uses LexLean at the MCP core's own revision `5dccf9e5`, not 0.4.3. If 0.4.3 cannot, use the MCP core's pattern: a pinned LexLean revision for the production build only, recorded in the projection record. Moving holospace to project/2 is an owner decision (T4).

### 6.4 Hologram's desktop app: from Electron to Tauri

**Decided by the owner, 2026-12-06: Hologram's desktop moves to Tauri v2.** The owner's words in the conversation that commissioned this brief: "lets proceed with Tauri, given its leaner than electron and Rust based." The executing session records the decision through Qortara's governance actions (`docs/qortara/governance-actions/`). This brief quotes the words and is not itself the approval.

The reasons, in order:

1. **It is the native host the vision needs.** A Tauri core is Rust. It links the certified `rust-std` crates directly, with no WebAssembly between the proof and the machine, and runs the live guests on wasmtime from the same bytes. Electron would put the same crates behind Node and a native addon, or run them as WebAssembly only.
2. **It removes a hand-written judge.** `desktop/browser-views.cjs` re-types the BrowserViews judge in JavaScript and is held to it by regular expressions. In Tauri, the judge is the projected crate.
3. **Size and memory.** Electron bundles Chromium and Node. Tauri uses the OS webview. Section 4.1 gives Tauri's published figures. Step 1a measures Hologram's own installers.
4. **Security posture.** Tauri's core enforces its access control list in Rust, before a command runs. That is where Hologram's decision should sit too.

**The known cost: the Browser pane's real Chromium with CDP.**
- On Windows, WebView2 exposes CDP. Keep the same hands: the ARIA snapshot through `Accessibility.getFullAXTree`, real input through `Input.dispatch*`.
- On macOS and Linux, the system webview has no CDP. Q's hands come from a page agent injected into an isolated script world (WKWebView `WKContentWorld`; WebKitGTK script worlds), which reads the accessibility tree from the DOM and acts by dispatching events. Real OS-level input is not available there. `VERIFY` each API.
- Tauri's multi-webview, needed for a view per Browser tab, is behind an unstable feature (section 4.1).

**Cut-over.** Tauri becomes the desktop app when step 2a's done-means pass. In the same or the next PR, `desktop/` and `.github/workflows/desktop.yml` are removed, and `desktop-tauri/` takes the name `desktop/`.

Wherever Q's Browser hands are weaker (macOS and Linux, until a CDP-equivalent exists), the Browser pane says so on screen, and `docs/TAURI-GPUI.md` lists exactly what differs. Section 9's desktop numbers are recorded for both apps before Electron is removed, so the gain is measured, not assumed.

Removing Electron from Hologram's own desktop does not touch `hosts/web/electron/`. That shim runs other people's Electron apps in a tab, with no Electron binary, and stays.

**One codebase with the browser build:**
- The desktop window loads the same κ-pinned shell release, bundled as Tauri's `frontendDist`, served by Tauri's asset protocol and checked against the release root κ. The live site stays a fallback.
- The shell's host interface is Tauri's own API (6.7). Under Tauri it is Tauri's. In a tab it is the shim's, selected once at start by `isTauri()`.
- The core's commands are few and are all effects: open a real file, open a view, show a notification. Each is decided by the projected words in Rust before it runs.
- The native binary updates through Tauri's signed updater from static files on GitHub Releases. The shell inside updates by κ pins, as the site does, so most releases need no binary update.

### 6.5 Unmodified Tauri apps in a tab

This is the counterpart of `hosts/web/electron/`, in `hosts/web/tauri/`:
- **Mounting.** An app is its built frontend (`frontendDist`) plus its `src-tauri/tauri.conf.json` and `capabilities/`, stored under one κ. It opens as an Electron app does: at `run.html#blake3:<hex>`, on a preview origin or in a sandboxed frame.
- **The shim**, `hosts/web/tauri/internals.js`, is loaded before the app's scripts. It defines what `@tauri-apps/api` calls: `window.__TAURI_INTERNALS__` with `invoke`, `transformCallback`, `convertFileSrc`, and the metadata the window and webview APIs read. It also covers the event plugin (`listen`, `emit`, `unlisten`) and Channels. `VERIFY` the exact surface against section 4.1 and `@tauri-apps/api` source at a pinned version.
  - `invoke(cmd, args)` posts to the host over the window's MessagePort.
  - The host turns the call into a request, decides it with the app words against the app's Grant (parsed from its capabilities, section 6.2), and only then runs it.
- **Official plugins**, re-implemented over Hologram:

| Plugin | In Hologram | Decided as |
|---|---|---|
| fs | holonode's file system over the κ store; `/files` for the person's picks | `fsRead`/`fsWrite` |
| dialog | Hologram's file picker | `dialogOpen`/`dialogSave` |
| http | `fetch` through the host | `netFetch(origin)` |
| opener / shell open | the person's browser | `shellOpenExternal` |
| shell `Command` (spawn) | a holonode process or `jsh` line, decided first by the work kernel's `process` and `command` words | `ipc` plus the work words |
| store, path, os, clipboard-manager, notification, window, webview, event, app | web equivalents | their words; anything without a web form is `notSupported(<api>)` |
| sql | refused, `notSupported(sql)`, unless a WebAssembly SQLite is pinned (owner decision T5) | |
| tray, global-shortcut, updater, autostart, single-instance, deep-link, positioner, sidecar | refused by name | `appapi` |

- **Custom commands.** An app's own `#[tauri::command]` functions are native code.
  - Without a WebAssembly build, each is refused as `notSupported(nativeCommand)`, and the refusal says which command.
  - The rebuild path is a separate step with its own gate (step 3b). A crate `tauri-holo`, patched in by `[patch.crates-io]`, provides the `command` macro, `State`, `AppHandle` and the IPC types for `wasm32-wasip2`. The app's `src-tauri` then rebuilds with its source unchanged and runs on holonode's WASI.
  - That is "unmodified source", not "unmodified binary". Say so on screen.
- **Agents drive a Tauri app as they drive an Electron app.** Expose the same `windows`, `snapshot`, `click`, `type` and `ipc` (now `invoke`) calls, and the same `app_*` MCP tools.

### 6.6 What GPUI gives Hologram's UI

GPUI's architecture maps onto a LexLean app almost one to one:

| GPUI | Hologram |
|---|---|
| `Entity<T>` (single-owner state) | the model's state, held by κ |
| `cx.notify()` | a `step` that changed state |
| `Render` | the model's `view` root |
| element tree, layout with Taffy | the surface's elements, laid out by the renderer |
| actions dispatched along the focus path, keymaps | events into `step`, keymaps as model data |
| a scene of primitives, batched to the GPU | the GPU renderer's scene |

The GPUI names are as read on Zed `main`, 2026-12-06 (section 4.2).

Hologram adopts four things:
1. The frame loop. Events are queued, `step` runs, effects flush once per frame, and only dirty surfaces re-render. `surface-render.mjs` already diffs by id.
2. Keymaps and actions as model data, so Q can read and change them.
3. A scene format: quads, borders, shadows, glyph runs, images, paths, κ-labelled so that two equal frames have one label.
4. A GPU renderer crate, `render/` (Rust), with the following parts:
   - Taffy layout;
   - a glyph atlas, with text shaping by `cosmic-text` or an equivalent pure-Rust stack;
   - `wgpu` to WebGPU in the tab (WebGL2 where WebGPU is absent), drawing to an `OffscreenCanvas` in a worker, and to Metal, DX12 or Vulkan natively;
   - a DOM accessibility mirror for every element drawn: role, name, value, focus, selection, and IME through a hidden input.

The GPU renderer is used only where it wins. Candidates are the terminal, the editor viewport, long lists (search results, file trees, logs), diffs and graphs. A surface is marked `render: gpu` in its model only after step 1a's numbers show that the DOM misses the frame budget there.

Why not use `gpui_web` directly:
- It is unpublished (R6).
- GPUI is pre-1.0 and changes often.
- Zeron left GPUI over its build weight.

Hologram's renderer needs only the scene and the draw. Elements, layout and state come from the model, not from GPUI's entities. A small crate over published wgpu, Taffy and cosmic-text is therefore leaner than all of GPUI.

Decision T3 revisits this when Zed publishes `gpui_platform`, `gpui_wgpu` and `gpui_web`. At that point, measure `gpui_web` drawing a surface against `render/`, on the same numbers.

### 6.7 Tauri's ecosystem, every device, and simplicity (the owner's additions)

The owner added: "this will also enable Hologram to leverage existing Tauri library and ecosystem while delivering seamless cross device interoperability; aim to abstract complexity and deliver simplicity; make it fast, lean and secure; making the most of lexlean and prism sdk to deliver this."

**Tauri's API is Hologram's host interface.**
- Hologram's shell does not invent a host API. It calls `@tauri-apps/api` and the official plugins' JavaScript packages (`@tauri-apps/plugin-fs`, `-dialog`, `-notification`, `-opener`, `-store`, `-clipboard-manager`, `-os`, `-deep-link`, `-updater`, `-global-shortcut`, `-window-state` and the rest in 4.1).
- On desktop and mobile, these are Tauri's own: Rust, native, maintained by Tauri.
- In a tab, the shim from 6.5 answers the same calls with web equivalents, or with a refusal by name.

So one shell runs unchanged on every device. Hologram's own apps and third-party Tauri apps use the same API, and each Tauri plugin Hologram adopts is a version bump, not new code. `hosts/web/host.mjs` in 6.4 is therefore not a new interface. It is the thin module that loads Tauri's API, or the shim when `isTauri()` is false.

**Two locks, one source.**
- Natively, every command passes two checks.
  - Tauri's own capability check.
  - The projected words, in the core.
- The capability files are not hand-written. They are generated from the Grant in Hologram's model by a production root, `tauriCapabilities : Grant → Bytes`, projected like any other.
- They are written to `desktop/src-tauri/capabilities/hologram.json`. CI holds the checked-in file equal to the projection's output.

So Tauri's access control and Hologram's proofs cannot disagree, and a mistake in one is still caught by the other.

**Every device, one state.** Tauri v2 builds the same core for Windows, macOS, Linux, iOS and Android (4.1). The tab covers every other device.
- A Hologram window's state is model data under a κ label. Moving a window to another device is offering that κ over the net kernel's session (`docs/NET-KERNEL.md`: `peer`, `carry`, `serve`, `flow`, `reach`; WebRTC between a person's devices, every frame held to its label).
- The receiving device runs the same model's projection and continues from the same state.
- No server holds the state.
- Tauri's `deep-link` plugin opens `hologram://blake3:<hex>` links natively. In a browser, `run.html#blake3:<hex>` is the same link.

**Prism SDK, used to the full.**
- `prism-code check`, `build` and `verify` stay the one acceptance boundary for every model.
- `prism-code generate` writes the typed Rust and JavaScript bindings the core and the shell call. No hand-written binding is allowed.
- An app is shipped as a `.holo` holding its model, live guest, certified wasm32 module and vectors. It is opened by κ and verified the same way in the tab (`prism-code/browser`), on desktop and on mobile.
- Whether prism-code offers holo verification in Rust, or the core must run the JavaScript verifier, is a question for PrismPM before step 2a. `VERIFY`.

**Simplicity, as the person sees it.** The person sees apps, windows and their devices, nothing else:
- tiers, κ labels and grants are one tap away, never in the way;
- an app opens from a link;
- a window moves to another device from its menu;
- an edit shows at once.

What is hidden is still exact. Every detail is available to the person, Q and agents on request (6.0 rule 6).

**Fast, lean, secure, as numbers.** Section 9's targets apply on every device. Mobile is added as a column for cold start, memory and install size, measured on one current iPhone and one current Android phone and named.

### 6.8 Proof-based computation: compute once, prove once, look up forever (the owner's additions)

The owner's words: "proof based computation", "with model centric runtime", and "in the future we will make this automated and compounding, so that every novel proof or lexlean model or module is automatically saved by its κ address, making it seamlessly available for future reuse as look up, avoiding expensive compute and reproving; the more hologram is used the better it gets, 100% automatically". Also: compatible with UOR-Foundation/prism-registry and UOR-Foundation/kappa-registry, making the most of hologram-compute.

**The rule.** Every result in the runtime is a function of the κ of exactly what it depends on, so it is computed and proved once and looked up after. A model edit is the only input. Everything downstream is first a lookup by κ, and is computed and proved only for what the edit changed:
- the semantic snapshot of each module;
- each theorem's verdict and proof;
- the live guest;
- the certified crate and its wasm32 module;
- each kernel answer;
- each rendered surface.

**What exists, measured** (`docs/TAURI-GPUI.md`):
- prism-code keys each theorem's verdict by a Merkle key over its statement and every declaration it reaches (`vendor/kernel-path/lower.mjs:381`).
- The tab keeps those verdicts in the holospace's store (`hosts/web/toolchain.mjs` `knownKey`), and whole results by the κ of every file read.
- Lean's kernel and LexLean stay open between jobs.
- An edit to a surface judged 0 of 9 theorems and took 19 to 22 ms of proof.
- prism-code's `proof-store.mjs` already reads a public κ store (`derived/<key>` → label, `bytes/<label>`), trusting nothing: bytes re-hash to their label, and Lean's kernel judges every reused proof term.
- The shell's `kappa-remote.mjs` pushes to and pulls from a kappa-registry.

**What is not delta yet, and its owner:**
- **LexLean's snapshot re-reads the whole project per edit** (0.3 s for `model/foundation/interface/`, 1.2 to 1.5 s for `model/compute/runtime/`). This is LexLean 0.5's kept `serve`, not yet pinnable (issue 695).
- **Each kernel request runs on a fresh guest instance inside prism-code's `dispatch`,** about 16 ms in WebKit. The fix is a prism-code change: a pool of instances made ahead. Ask PrismPM.
- **Kernel answers are kept for the session only** (`hosts/web/kernel.mjs`, 512). Persist them under `derive("holospace/kernel-answer/1", [κ of the guest, request])` in the holospace's store. An answer is a pure function of those two, so a reload re-asks nothing.

**hologram-compute, used to the full:**
- `derive_label` and `GraphMemo` (an LRU keyed by the κ of inputs) for every projection step;
- `PieceTree` and `StreamVerifier` to verify large objects as they stream and to read ranges (a runtime kernel holo is 3.5 MB, 2.8 MB of it the proof snapshot);
- the OPFS κ store so a reload starts warm;
- snapshot-as-κ for machine state (step 2d).

**The shared, compounding store**, compatible with both registries (read on 2026-12-06):
- **kappa-registry** is the storage node (`registry.uor.foundation`, OCI-shaped). Reads by κ need no credentials, allow ranges, are cached `immutable`, and allow any origin. Writes need a bearer token and are refused from a browser origin. It recomputes every digest on write and has no notion of a derived key or a verdict.
- **prism-registry** is a GitHub Actions indexer that builds, verifies and mirrors Prism apps into kappa nodes, ghcr.io and a static Pages mirror.

**Content is always safe to share and look up by κ.** Publish:
- modules and snapshots;
- live guests, certified crates and their modules, holos;
- proof bundles;
- kernel answers as bytes.

Every byte is re-hashed on arrival, as `pullObject` does.

**A claim is not content, so it is attested in Prism's own format.** "Theorem key K is proved, its proof is bundle L" is an in-toto Statement v1 in a DSSE envelope in a Sigstore bundle v0.3: the attestation format prism-code defines (`attestations.mjs`, issue #267, the holo's `attestation-bundle/v1` extension).
- **Subjects.** The proof bundle, named by both `sha256` and `blake3`, as ADR-015 requires.
- **Predicate type** `https://uor.foundation/attestation/theorem-verdict/v1`. It points at LexLean's own record instead of restating it (LexLean coordinator, 2026-12-06). A language-1.2 project's `verify` writes `lexlean/attestation/4` (`schemas/attestation-v2.schema.json`): its lock hashes, its process records, its `.olean` hashes, the axiom policies and observed sets, `preservation.json`, and status `verified`. The predicate carries:
  - that attestation file's κ and its schema ID;
  - an index into it: each theorem's Merkle key (prism-code's `lower.mjs`), name and axioms;
  - for prism-code's in-process proofs, the κ of the kernel, the library and the lowering (the `proofsKey` operands).
- **A certified crate's predicate** names the same LexLean attestation. LexLean has no per-theorem verdict schema of its own, so this is an index into LexLean's record, not a competing one.

**Signed with no secret key.** CI signs keylessly through GitHub Actions' OIDC identity, as `pages.yml` already signs the kernels' provenance (`actions/attest-build-provenance`; a verdict uses `actions/attest` with this predicate). There is no key to hold, rotate or leak.

**Verified in the tab.** `hosts/web/signatures.mjs` already verifies a keyless bundle with WebCrypto and nothing fetched: the certificate chain to the pinned Sigstore root, Rekor inclusion and the signed time. The one policy added is the signer's identity, pinned in this repository:
- certificate SAN `https://github.com/Hologram-Technologies/holospace/.github/workflows/certify.yml@refs/heads/main`;
- issuer `https://token.actions.githubusercontent.com`.

**How a reader takes a claim:**
- **An attestation that verifies under that policy** skips the work.
- **Anything else** has its bundle fetched and judged by Lean's kernel locally, which is cheap: checking a found proof, not finding one. The verdict is then kept in the reader's own store.

An unattested claim never marks a theorem proved.

**Where it lives, with no new credential:**
- CI publishes content and attestations in prism-code's proof-store layout (`derived/<key>` → label, `bytes/<label>`, the layout `proof-store.mjs` reads from GitHub) with the workflow's own `GITHUB_TOKEN`, to a branch or release of this repository and its Pages site.
- prism-registry's indexer, which already holds kappa tokens (`KAPPA_MIRROR_TOKENS`), mirrors it into `registry.uor.foundation` under a `hologram/` namespace. Readers use whichever answers first, and re-hash everything.

**People's novelty, signed with Prism ID.**
- A tab that made and proved something the store lacks signs a claim with Prism ID: `signAction` with the device key and passkey presence (`hosts/web/account.mjs`, `frame/source/identity/prism-id.mjs`). The action is `hologram/claim/1`, and the payload is the in-toto statement's digest.
- With the person's yes, it offers the claim and its content as a pull request to an intake branch, through the person's own GitHub sign-in.
- CI re-judges everything and re-attests keylessly. The Prism ID signature records who found it, and readers may later choose to trust particular people's signatures. CI's attestation is what lets everyone else skip the work.
- A tab never writes to kappa, which refuses it anyway.

**Privacy.** A lookup is one GET of a κ or a derived key. The registry learns that key, the IP and the time, nothing of the model. Immutable caching keeps repeats in the browser. A person may turn lookups off, or read only the static mirror by whole namespaces.

**Step 1d (Phase 1): the compounding store, read side.**
- Persist kernel answers by κ.
- Read derivation records and content from `registry.uor.foundation` through `kappa-remote.mjs`: signed claims skip work, unsigned ones are re-judged.
- Measure the reload with and without the store.

**Step 2e (Phase 2): the write side.** `certify.yml` publishes and attests keylessly on every push to `main`; then the Prism ID intake. Done means:
- a second, fresh browser opening a model another person proved judges none of its theorems, and finds none of its proofs;
- the time saved is in `docs/TAURI-GPUI.md`.

## 7. Architecture

```
            tab (any engine)                                   desktop (Tauri v2)
 +--------------------------------------+        +-----------------------------------------+
 | shell (JS host)                      |        | system webview: the same shell, bundled |
 |  host.mjs --web impl                 |        |  host.mjs --tauri impl --invoke-------+ |
 |  surface-render (DOM)                |        |                                       | |
 |  render worker (WebGPU, wasm32)      |        | Rust core                             v |
 |  projection worker:                  |        |  commands (effects only)                |
 |    live guest (evaluator + program)  |        |  words: certified rust-std, native      |
 |    certified wasm32 modules          |        |  live guests on wasmtime (same bytes)   |
 |  kernel worker (app words, ...)      |        |  Browser views: WebView2+CDP / page     |
 |  holonode, κ store (OPFS)            |        |    agent in an isolated world           |
 +--------------------------------------+        |  κ store (hologram-store, redb/file)    |
        ^                                        +-----------------------------------------+
        |  the same κ-pinned artifacts (projection records, shell release)  ^
        +---------------- static files, GitHub Pages / Releases ------------+
```

Every arrow carries bytes, and every decision is a projected word. Host code reads requests, asks the words and performs only what they allow.

## 8. Phases

Three phases, each a set of steps. Each step is one PR, or a few, merged only when every check is green. Each lists the files it touches and what done means, as evidence. A phase is done when all its steps are.

### Phase 1: The model runs everywhere, proved

Edit a model, see Hologram change in place. Its decisions are certified Rust. Steps 1a, 1b and 1c.

**Step 1a: Baseline measurement.** Nothing changes behaviour.
- Files: `bench/native/` (new), `docs/TAURI-GPUI.md` (new, the results).
- Measure, with the method in section 9:
  - the Electron desktop app's installer size, cold start to first paint, and idle and working memory, on all three OSes in CI;
  - the DOM surface renderer's frame times on the five candidate dense surfaces, in Chromium, Firefox and WebKit;
  - kernel answer latency, cached and uncached;
  - the cost of making κ_live for the runtime kernel in the tab;
  - the time `prism-code check` takes in the tab for a one-line edit to a surface model, split into parsing and elaboration versus proving theorems. This decides rule 3 in 6.0: if proving takes longer than the edit budget, the live projection runs as soon as the model elaborates, marked `unproved`, and becomes `proved` when the theorems pass;
  - the Electron app launch.
  - Hologram's Linux machine on each OS: time to wake, the tab's reference workload, and memory, in the tab emulator and under the native hypervisor (the Q bot Phase 2 session measured Debian 13 booting to a shell in 4.35 s under QEMU+KVM in WSL2, against 39 s in the tab, with the workload 217 to 289 times faster; `docs/NATIVE-MACHINE.md` on branch `claude/q-bot-phase2-178576`);
- Done means: a table of medians and p95s from at least 20 runs per cell, the raw runs committed as JSON, and the machine named.

**Step 1b: Words as certified projections.**
- Files:
  - `model/compute/runtime/app/src/HolospaceApp*.lex.tex` and `model/foundation/interface/app/src/BrowserViews.lex.tex`: production markers, added through `tools/kernel-words/kgen.py`, not by hand;
  - `.github/workflows/projections.yml` (new, generalising `mcp-core.yml` to a list of roots);
  - `projections/*.json` (generated);
  - `native/shim/` (the byte ABI, `services/mcp/shim` pattern);
  - `hosts/web/test/projection.test.mjs`.
- First answer the version question in 6.3, and record it.
- Done means:
  - CI builds certified `rust-core`/`rust-std` crates for the eight roots, with `certified: true` and `verify` passing under a memory cap;
  - wasm32 modules and their κ are pinned;
  - a differential gate shows the certified wasm, the certified native build (`cargo test` on the CI runner) and the current kernel guest equal on every vector, and on all 7,680 app requests and all 72 BrowserViews cases;
  - a planted defect is caught: a wrong answer in one projected crate, simulated by swapping the pin, is refused by the gate.

**Step 1c: Live projection in the tab.**
- Files: `hosts/web/projection.mjs` (new: make κ_live from a model edit, open, swap by κ, mark the tier), `hosts/web/projection-worker.mjs`, tests in three engines.
- Make it instant (4.6):
  - **Compile the evaluator once.** It is one fixed module (κ `blake3:24e68c12…`) whatever the model, so compile it once per tab and keep it. Each edit only writes the new program into a fresh instance's memory. Hold this to `linkGuest`'s bytes by `guestAgrees`; κ_live stays the label of the linked bytes.
  - **Coalesce per frame.** Edits arriving within one animation frame make one projection, not one per keystroke, and there is no fixed debounce.
  - **Memoise by κ.** A projection step's result is kept under `derive_label(step, κ of its inputs)`, as `GraphMemo` does. An edit then recomputes only what its κ changed, and a reload starts warm from the OPFS store.
  - **Last good.** An edit that fails stays in the editor with its diagnostic, and the running projection is untouched.
- Done means:
  - editing a surface model in Hologram's editor shows the change in the running app within the frame budget in section 9, in all three engines;
  - every answer carries its tier;
  - a stale certified projection is refused with `projection.stale`;
  - state survives a swap, checked by a test that edits a model mid-interaction.

### Phase 2: Tauri, one Hologram on every device

The desktop app becomes Tauri and links the certified crates natively. One grant governs every app, and Hologram runs on desktop, mobile and the web with the same core and the same models. Steps 2a to 2d.

**Step 2a: Tauri desktop, replacing Electron.**
- Files:
  - `desktop-tauri/` (new: `src-tauri/` with the core, commands, capabilities; frontend is the bundled shell release);
  - `hosts/web/host.mjs` (loads `@tauri-apps/api` and plugins, or the tab shim when `isTauri()` is false; replaces `desktop/preload.cjs`'s `hologramBrowser` bridge, 6.7);
  - `hosts/desktop/src-tauri/capabilities/hologram.json` (generated from the model by `tauriCapabilities`, 6.7);
  - `.github/workflows/desktop-tauri.yml` (pinned actions, as `desktop.yml`).
- The part of 6.5's tab shim that the shell itself calls is built here (`hosts/web/tauri/internals.js` and the plugins the shell uses). Step 3b extends it to third-party apps.
- The core links the certified crates from step 1b natively (as `services/mcp/shim` links its generated crate today; confirm with `prism-code check` that this link meets R6 before relying on it) and runs live guests on wasmtime. It has no hand-written judge.
- Done means:
  - installers for Windows, macOS and Linux built unsigned in CI;
  - the same origin lock and permission set as `desktop/main.cjs`, shown by tests;
  - the Browser pane on Windows through WebView2 and CDP, passing `browser-views` and the hands tests;
  - macOS and Linux with the page-agent hands, their test results stated;
  - section 9's desktop table filled for both apps.

  Then the cut-over in 6.4: Electron's `desktop/` is removed.

**Step 2b: One grant.**
- Files:
  - `model/compute/runtime/app/src/HolospaceAppfile.lex.tex` (deny roots), `HolospaceAppipc.lex.tex` (per-window channels), `HolospaceAppapi.lex.tex` (new Api names), `HolospaceAppReasons.lex.tex`;
  - `model/compute/runtime/model/ids.toml`, `ledger.toml`;
  - `model/compute/runtime/features/suites/`;
  - `tools/kernel-words/app_specs.py`;
  - `hosts/web/electron/decide.mjs` (renamed or shared as `hosts/web/app/decide.mjs`), `hosts/web/app/grant.mjs` (Electron block and Tauri capabilities to one Grant);
  - `hosts/web/wm.mjs` (grants for Hologram's own windows, read from the apps' models).
- Done means:
  - new HK IDs with scenarios, theorems and vectors;
  - `prism-code check` and `build` pass;
  - `app_specs.py` holds dispatch plus words equal to the wide table on the enlarged request space;
  - the projections from step 1b are rebuilt and the differential gate passes;
  - two planted defects are caught: deny not taking precedence, and a window granted a channel its capability does not name.

**Step 2c: One Hologram on every device.**
- Files: `desktop/src-tauri/` gains the iOS and Android targets (`tauri ios init`, `tauri android init`), `.github/workflows/mobile.yml`, and `hosts/web/devices.mjs` (handoff over the net kernel).
- The same Rust core and the same certified crates are built for `aarch64-apple-ios` and `aarch64-linux-android`. The shell is the same bundled release.
- Handoff: a window's model state is κ-labelled data, so moving it to another device is offering that κ over the net kernel's session (`peer`, `carry`, `serve`, `flow`), as projects already open across devices (`docs/NET-KERNEL.md`).
- Done means:
  - the mobile builds run the shell and answer the same vectors as desktop and tab, shown in CI;
  - a window moves from a desktop to a phone and back with its state equal by κ, shown by a test over two browser contexts and recorded once on real devices;
  - every plugin the core uses on mobile is listed with its mobile support, from Tauri's plugin pages.

**Step 2d: The native machine, a Tauri plugin.** This step is owned by a separate session, briefed from `docs/NATIVE-MACHINE.md`'s "With Tauri" section (Q bot Phase 2 session, PR #108). It lands after step 2a creates the core.
- The machine is a plugin in the Rust core:
  - `machine_*` commands (wake, sleep, run, type, console, files), the same API as the tab's machine, so callers cannot tell which engine runs;
  - the console streamed over a Tauri channel;
  - the hypervisor driven in process, with no QEMU sidecar, so the installer target holds: rust-vmm/KVM on Linux and WSL2, Virtualization.framework through objc2 on macOS, and OpenVMM or WHPX on Windows.
- Its capability is a Grant decided by the `app` words (step 2b). Only Hologram's own window holds it.
- `hosts/web/host.mjs` chooses the native machine when `isTauri()` and the plugin answers, and the tab emulator otherwise.
- Done means:
  - the tab machine's tests pass against the plugin on each OS where a hypervisor is available;
  - section 9's machine row is filled for both engines;
  - the plugin's commands are refused by name for any window without the grant.

### Phase 3: Everything a projection

Hologram's own interface moves into its models. Third-party Tauri apps run in a tab, and dense surfaces get the GPU renderer where it measures faster. Steps 3a, 3b and 3c.

**Step 3a: Hologram itself a projection.** Hologram's own behaviour moves into its models, one PR per step, in this order:
1. **The desktop.** `wm.mjs`'s windows, snapping, layouts and `APPS` become a model with `step` and `view` roots. `SNAPS`, `LAYOUTS` and `snapAt` are pure functions today and translate directly.
2. **The agent panel and the aside.** Their surfaces already live in `model/foundation/interface/app/src/`. Their state machines move from `agents-aside.mjs` and `agent-panel.mjs` into `step` roots.
3. **Settings, account and the remaining surfaces.**
4. **Hologram's other apps**, one each.

Each step makes its JavaScript a host for that model. The host reads events, runs `step` and draws `view`.

Done means:
- `APPS` is generated from the models;
- no window, surface or decision of Hologram has a source other than its model;
- the shell's hand-written lines that decide or hold UI state are counted before and after each step, and the count falls to zero, leaving only byte moving, drawing and effects;
- a planted defect is caught: the host keeping a piece of UI state outside the model, by a test that swaps the projection and checks that the screen equals `view(state)`.

**Step 3b: Tauri apps in a tab.**
- Files: `hosts/web/tauri/` (host, `internals.js`, plugins), `hosts/web/test/tauri.test.mjs`, `hosts/web/test/tauri.browser.test.mjs`, and fixtures under `hosts/web/test/tauri-apps/`:
  - the `create-tauri-app` vanilla template, byte for byte, with its source commit and licence recorded;
  - one app that uses fs, dialog and http.
- Done means:
  - both fixtures run unmodified in Chromium, Firefox and WebKit;
  - every plugin call is decided by the words;
  - each refusal in 6.5 is shown by a test that expects its name;
  - two planted defects are caught (an fs deny ignored; an undeclared command allowed).

  The `tauri-holo` rebuild path for custom commands is a spike inside this phase. It ships only if one real app's `src-tauri` rebuilds unchanged and runs; otherwise it is recorded as not done.

**Step 3c: GPU surfaces.**
- Files: `render/` (Rust crate, wasm32 and native), `hosts/web/render-worker.mjs`, `model/foundation/interface/app/src/*Surface.lex.tex` (a `render` field on the surfaces step 1a named), the accessibility mirror in `hosts/web/surface-render.mjs`.
- Done means:
  - on each surface moved to the GPU path, p95 frame time is at least two times better than the DOM's in all three engines, at the sizes step 1a used;
  - the accessibility tree is equal to the DOM renderer's for the same surface (a test compares the two ARIA snapshots);
  - IME and selection work, checked by a test in each engine.

  A surface that does not meet this stays on the DOM, and the result is recorded.

## 9. Performance targets and how they are measured

Each target is checked in CI or in a recorded local run. Where a number is a guess, step 1a replaces it with the baseline and the target becomes "this much better than the baseline".

| What | Target | How measured |
|---|---|---|
| Edit to the running app showing it (live path, small surface model) | p95 under 50 ms in Chromium, under 100 ms in Firefox and WebKit | timestamp at the editor's change event to the first `requestAnimationFrame` after the renderer reports the change |
| Making κ_live for the runtime kernel | under 20 ms | `performance.now()` around `encodeProgram` + `linkGuest`, 20 runs |
| A word's answer, cached | under 5 µs | a loop of 10⁵ asks |
| A word's answer, uncached, tab | under 200 µs, including a fresh instance | 10³ distinct requests |
| A word's answer, native certified crate | under 2 µs | `cargo bench` on the CI runner |
| Surface frame time, DOM, 1,000 elements, one changed | p95 under 8.3 ms (120 Hz) | the frame loop's own timing; Long Animation Frames in Chromium |
| Surface frame time, GPU path, 10,000-row list or 10,000-line terminal scroll | p95 under 8.3 ms | the same, on the render worker |
| GPU renderer bundle (wasm32, brotli) | under 600 KB | file size in CI |
| A certified wasm32 word module | under 64 KB each for `rust-core` words | file size in CI |
| Desktop installer (Tauri) | under 15 MB on each OS, against step 1a's Electron size | CI artifact size |
| Desktop cold start to first painted frame | under 500 ms, and better than Electron's step 1a median | a process timestamp at spawn to the window's first `ready` event, 20 runs, a cold OS file cache where possible |
| Desktop idle memory (window open, shell loaded) | under half of Electron's step 1a median | sum of the process tree's private working set (Windows), RSS (macOS, Linux) |
| Tauri app in a tab, launch to first paint | no slower than the Electron shim's numbers in `docs/ELECTRON.md`, each engine | the shim tests' timers |
| `invoke` round trip in the tab | p50 under 0.5 ms | 10³ no-op commands |

How measurement is done:
- **Browser runs** use Playwright's Chromium, Firefox and WebKit builds, as the existing `*.browser.test.mjs` tests do. Each run uses a fresh profile, starts with the pane in the foreground, and is repeated 20 times; report the median and p95.
- **Memory in a tab.** It is not comparable across engines, because `measureUserAgentSpecificMemory` needs cross-origin isolation, which Hologram does not require. Report JS heap only where an engine gives it, and say so.
- **Desktop runs** are recorded on the CI runners for each OS, with the runner image named, plus one recorded local run per OS. Results go to `docs/TAURI-GPUI.md` with the commit.

## 10. Threat model, briefly

- **A projected crate that differs from its model.** For certified projections, Lean's certificates and `verify` catch it. For live projections, `guestAgrees` and the vectors do. The differential gate in step 1b does for all three.
- **A host that asks the wrong question.** This is the unproved step. It is held by exhaustive vectors where the space is finite, and by a planted defect per gate.
- **A Tauri app reaching beyond its capabilities.** Every `invoke` is decided by the words before it runs. Remote origins may never invoke. A plugin with no web form is refused by name, never stubbed.
- **The desktop core trusting the webview.** The core decides every command itself, with the projected words. The webview's word is a request, not a permission. The window navigates only within the bundled shell's origin.
- **The live tier mistaken for proof.** Every answer and every window shows its tier. Only certified projections may decide effects outside the tab: real files, native views. Live projections decide in the tab only, and that is decision T1.
- **Supply chain.** Every Rust dependency is locked, with no git, path or wildcard source in shipped outputs (R6). The `wasm32` and native builds record rustc's version. The generated crates are pinned by κ.

## 11. Repository rules (binding)

- Read `AGENTS.md`, `GOVERNANCE.md`, `SECURITY.md` and `ARCHITECTURE_INDEX.md` first. Run the Qortara checks it names before protected work. Do not edit `.qortara/` by hand, and do not claim owner approval. Record any NOT_ESTABLISHED policy as an open owner action.
- R1 to R6 apply in full. The model is the single source. A capability begins as an ID and a scenario. Nothing is stubbed or hidden behind a flag. Every refusal is registered with a rejecting scenario. Shipped outputs use only locked production dependencies.
- Every gate is evidence only after a planted defect shows that it can fail. Record the defect, the failing command, the diagnostic and the restored result in the verification documentation.
- Kernel words are written through `tools/kernel-words/` (`kgen.py`, `add_word.py`), as the seven app words were. Read `tools/kernel-words/README.md` first.
- Merge only when every check is green. Re-run a flaky check; never merge past a red one.
- Every commit ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (or the attribution line the session is given). Every PR description ends with the Claude Code line.
- Branch first; never commit to `main`.

## 12. Decisions for the owner

| ID | Decision | Proposed |
|---|---|---|
| T1 | May a live (tested, not certified) projection decide effects outside the tab? | No. Live decides in the tab only; native effects need certified |
| T2 | Electron or Tauri for the desktop | **Decided 2026-12-06: Tauri** (6.4). Still open: whether the macOS and Linux Browser hands are good enough, or a CDP-capable engine is added there later |
| T3 | Depend on GPUI (`gpui_web` in the tab, GPUI windows natively) instead of Hologram's own `render/` crate | Not while unpublished (R6). When published, measure both on step 3c's numbers and choose the faster and smaller |
| T7 | Change the order of the ladder in step 3a | The order given, lowest risk first |
| T8 | Who may sign a verdict others skip work on, and where the shared store lives | **Proposed, needing no secret:** keyless Sigstore from this repository's `certify.yml` on `main` (the pinned identity in 6.8); the store on this repository's Pages and releases with `GITHUB_TOKEN`; prism-registry mirrors it into kappa. Prism ID signs people's claims for credit, and CI re-attests. The owner confirms the identity pin and asks prism-registry to index the `hologram/` store |
| T4 | Move holospace's LexLean projects from project/1 to project/2 (needed past 0.4.3) | When 0.5 is pinnable (issue 695), as its own PR |
| T5 | Pin a WebAssembly SQLite for Tauri's sql plugin | Not now; refuse `sql` by name |
| T6 | Code-sign the desktop installers | Needed before Tauri's updater is turned on; owner supplies the identities |

## 13. Coordination

- **LexLean coordinator** (session `local_7676b85d-90a3-4184-99e2-e0afed85962e`). Its answers of 2026-12-06 are folded into 4.3 and 6.3. Ask it before relying on: `production build` at 0.4.3, issue 694 limits for the app words' literals, 0.5 `serve` pinning, and whether a direct model-to-Wasm LexLean target is ever planned (a maintainer decision; none today).
- **prism-code.** The live path depends on `encodeProgram` and `linkGuest` staying public. Ask PrismPM before relying on them from the shell. If they are internal, request them as a public API (`prism-code/browser`).
- **The Electron shim** (`hosts/web/electron/`). Step 2b changes `decide.mjs` under it. Coordinate with whoever owns it at the time.

## 14. Done

The work is done when:
- every Hologram app and every kernel word runs from its model's projections, live in the tab within the edit budget, certified in CI, in the tab and natively;
- one grant decides Hologram's windows, Electron apps and Tauri apps;
- the desktop app's host is chosen by measurement;
- every number in section 9 is filled and committed.

## 15. Not verified by this brief

- Whether `lexlean production build` at LexLean 0.4.3 projects the app words (inferred yes by the LexLean coordinator, not checked).
- Whether `encodeProgram` and `linkGuest` are public API of prism-code 0.11.14, and how much of `check` runs in the tab today (`hosts/web/lean-kernel/`, `journey/prove-core.mjs`).
- That none of the runtime kernel's roots is already marked `executable: true`: this brief found the marker only in `services/mcp/src/Hologram.lex.tex`.
- The Rust crates of Hologram-Technologies/hologram-compute as they are on main today.
- Every Tauri and GPUI fact in section 4 that is marked `VERIFY`. The Tauri wire format was read on the `dev` branch, not at a tag.
- How Tauri's core delivers results and events back into the webview (eval of `runCallback` or otherwise).
- `gpui_web`'s real bundle size and maturity; whether it runs more than its `hello_web` example.
- The model-centric runtime paper beyond its abstract and introduction.
- macOS and Linux webview APIs for an isolated script world, and their accessibility reading.
