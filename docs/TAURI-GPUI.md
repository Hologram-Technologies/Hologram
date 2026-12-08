# The model-centric runtime: measurements

Results of `docs/prompts/TAURI-GPUI-PROMPT.md`, Phase 1. Every number is named with its method, its machine and its commit. A number not yet measured is said to be missing, not estimated.

Machine for local runs: Windows 11, the owner's desktop, 2026-12-06. Single runs of the command, or 20 runs where stated.

## Step 1a: the baseline, first rows

### The live tier's WebAssembly

The runtime kernel's guest (`blake3:10c4ee3a…`, 103,837 bytes) is prism-code's evaluator with the model's program attached. It was measured by `bench/native/guest.mjs` (raw results: `bench/native/guest.json`). Each operation ran 20 times from a cold copy of the bytes, and the request asked was `appwindow self yes`. Times are in milliseconds, median / p95.

| Engine | Compile | Instantiate | Ask one request |
|---|---|---|---|
| Node 22.21.0 (V8) | 0.155 / 6.2 | 0.054 / 0.097 | 0.040 / 0.085 |
| Chromium 141 | 0.2 / 0.5 | 0.1 / 0.4 | 0.1 / 0.3 |
| Firefox 142 | 2 / 4 | 0 / 1 | 0 / 1 |
| WebKit 26 | 15 / 15 | 16 / 17 | 1 / 2 |

Firefox and WebKit round `performance.now()` to the millisecond, so their small values say only "under a millisecond".

What this means:
- **The ask itself is cheap everywhere.** The cost of a new answer is starting an instance.
- **WebKit is the outlier.** It pays about 16 ms per instance and 15 ms per compile.
- **`shell/kernel.mjs` makes a fresh instance for each request it has not answered before.** So in WebKit each new decision costs about 16 ms. Reusing an instance, or a pool of them, removes that, and compiling the evaluator once removes the 15 ms per edit (step 1c).

### Edit to checked model

`npx prism-code@0.11.14 check`, a cold run and then a check after a one-word change to a text in a surface model. The edit changed "Undo all" to "Undo alX" in `ui/app/src/AgentsChangesSurface.lex.tex` and was then restored.

| Workspace | Modules, theorems | Semantic snapshot | Whole check | Wall time including `npx` |
|---|---|---|---|---|
| `ui/` cold | 15, 9 | 297 ms | 5,289 ms | 17.8 s |
| `ui/` after the edit | 15, 9 | 297 ms | 5,010 ms | 8.0 s |
| `runtime/` (this branch's model) | 32, 116 | 1,203 to 1,549 ms | 9,342 to 12,232 ms | not taken |
| `runtime/` build (977 vectors replayed) | 32, 116 | 1,203 ms | 470,722 ms | 7 min 55 s |

That table is the CLI's path: every `npx prism-code check` is a new process, which opens Lean's kernel (about 2.5 to 3 s, even resumed from its kept image) and LexLean before it reads the model. The live loop does not take that path.

### Edit to checked model, in a kept process

The same model and edit, with prism-code's own steps called in one Node process (`lexlean-wasm.mjs` `wasmSnapshot`, then `model-prove.mjs` `modelProve` on a kernel opened once), which is what the tab's kept toolchain worker does (`shell/toolchain.mjs` `keep`, `shell/toolchain-job.mjs` `warm`):

| Run | Semantic snapshot | Proof | Theorems judged / remembered |
|---|---|---|---|
| Lean's kernel opened, once | | 3,030 ms | |
| cold | 624 ms | 38 ms | 0 / 9 |
| unchanged | 268 ms | 32 ms | 0 / 9 |
| one edit | 302 ms | 22 ms | 0 / 9 |
| the next edit | 290 ms | 19 ms | 0 / 9 |

What this means:
- **Proof already costs only the delta.** Each theorem's verdict is kept under a Merkle key: the label of its statement and of every declaration it reaches (prism-code `vendor/kernel-path/lower.mjs:381`). The tab keeps these keys in the holospace's store (`toolchain.mjs` `knownKey`), so an edit judges only the theorems whose closure it changed. A text edit to a surface reaches no theorem, and it cost 19 to 22 ms of proof.
- **The tab already keeps Lean's kernel and LexLean open** between jobs, so it does not pay the 3 s again.
- **What is not yet delta is LexLean's snapshot.** It re-reads all 15 modules on each edit, 0.3 s here and 1.2 to 1.5 s for the runtime kernel's 32. Making it delta (only the changed module and what imports it) is LexLean's kept `serve` process on 0.5, measured by the LexLean sessions at about 15 ms for an edit to a small model. It is not yet pinnable (issue 695).
- So the brief's section 6.0 rule 3 needs no two-step form for surfaces whose edits reach no theorem. Their verdicts are remembered, and the live projection waits only for the snapshot.

### The DOM surface renderer

`bench/native/render.mjs` (raw results: `bench/native/render.json`). `shell/surface-render.mjs` draws a surface once, then 50 times changes one element's text and draws again, each timed with the layout that follows. Times are in milliseconds; Firefox and WebKit round to the millisecond.

| Engine | Surface | First draw | One change, median / p95 |
|---|---|---|---|
| Chromium 141 | AiSettingsSurface, 120 elements | 35.5 | 0.2 / 0.5 |
| Chromium 141 | list of 1,000 rows | 13.6 | 0.7 / 1.7 |
| Chromium 141 | list of 10,000 rows | 104.9 | 9.8 / 14.9 |
| Firefox 142 | AiSettingsSurface | 11 | 0 / 1 |
| Firefox 142 | 1,000 rows | 9 | 1 / 1 |
| Firefox 142 | 10,000 rows | 97 | 6 / 13 |
| WebKit 26 | AiSettingsSurface | 30 | 0 / 1 |
| WebKit 26 | 1,000 rows | 19 | 1 / 1 |
| WebKit 26 | 10,000 rows | 461 | 7 / 11 |

What this means:
- **Every surface Hologram has today keeps to the 120 Hz budget (8.3 ms) with room to spare,** in all three engines. So does a 1,000-row list.
- **A 10,000-row list misses it** (p95 11 to 15 ms), because a one-text change still walks every element.
- **The cheaper remedies come before a GPU renderer (step 3c):** draw only the rows in view, and find what changed by the κ of each element rather than by walking all of them. The GPU path is for what those leave over budget.

## Still missing from step 1a

- (Measured: see "Step 2a: Tauri and Electron on each OS" below.)
- The Electron app launch.
- Hologram's Linux machine on each OS, in the tab and native.
- Making κ_live itself in the tab (`encodeProgram` and `linkGuest`). The build log says only "nothing is compiled".

## Step 2a: Tauri and Electron, first measurements

Local run, 2026-12-06, Windows 11, the owner's desktop. Both apps show https://gethologram.ai/agents.html; one run each, so these are first readings, not a benchmark. CI's installer sizes per OS come from `desktop-tauri.yml` and `desktop.yml`.

| | Tauri v2 (`desktop-tauri/`) | Electron 45.6.1 (`desktop/`) |
|---|---|---|
| What ships beside the page | 3.4 MB release binary (Rust core; the system's WebView2) | 358 MB Electron runtime (`node_modules/electron/dist`) |
| Window | its handle after 438 ms | shown after 1,817 ms (at its first painted frame, `ready-to-show`) |
| Private memory 8 s after launch | 313 MB: core 5.3 MB, six WebView2 processes 308 MB | 244 MB, four processes |
| Electron's CI artifacts (zip, both architectures) | from `desktop-tauri.yml` | Windows 441 MB, macOS 416 MB (universal), Linux 193 MB |

What this means:
- **Size is where Tauri wins, by about a hundred times on disk.**
- **On Windows, memory is not lower in this reading.** WebView2 ran six processes against Electron's four. The brief's target (under half of Electron's idle memory) is not met here and stays open. It needs repeated runs and the same event on both sides, and macOS and Linux readings.
- **The two start times measure different moments,** so they are not compared. Tauri's at its first painted frame is still to be measured.

## Step 2a: Tauri and Electron on each OS (section 9's desktop table)

`desktop-bench.yml` (`bench/native/desktop.mjs`), run 47819066307 at commit `998888b4`, 2026-12-07, on GitHub's hosted runners. Each app was started 20 times, alternating the two, and both showed https://gethologram.ai/agents.html over the network.
- **Start:** from spawning the app to the main frame having finished loading (Electron's `did-finish-load`, Tauri's `PageLoadEvent::Finished`), the same event on both sides.
- **Memory:** taken 8 s later over the app's whole process tree. On Windows it is private working set. On Linux it is PSS, so shared pages count once. On macOS it is RSS, which counts a shared page twice, with WebKit's XPC processes counted as Tauri's.
- **Installer:** the file `cargo tauri build` or electron-builder writes. **App:** what is installed.

Medians, with p95 in brackets.

| OS (runner) | Installer, Tauri / Electron | App on disk, Tauri / Electron | Start ms, Tauri / Electron | Memory MB, Tauri / Electron | Processes, Tauri / Electron |
|---|---|---|---|---|---|
| Windows (4 vCPU EPYC, 16 GB) | 1.2 MB / 113 MB | 3.4 MB / 327 MB | 386 (3,274) / 239 (1,080) | 105.5 (115.7) / 111.9 (116.1) | 7 / 4 |
| macOS (3 vCPU M1, virtual, 7 GB) | 1.8 MB / 109 MB | 3.3 MB / 566 MB | 1,868 (3,171) / 1,005 (2,527) | 238 (261) / 449 (465) | 3 / 4 |
| Linux (4 vCPU EPYC, 15.6 GB) | 78 MB / 99 MB | 4.6 MB / 282 MB | 768 (2,426) / 256 (449) | 416 (440) / 321 (329) | 3 / 7 |

What this means, plainly:
- **Size: Tauri wins everywhere.** The installer is about 90 times smaller on Windows and 60 times smaller on macOS. The installed app is 60 to 170 times smaller. Linux's AppImage is the exception at 78 MB, because it carries WebKitGTK's libraries. The binary itself is 4.6 MB.
- **Start: Tauri is slower on all three OSes** in this measurement: 1.6 times on Windows, 1.9 times on macOS and 3 times on Linux. Electron starts its own Chromium, which is already loaded once spawned. Tauri starts the system's webview, whose processes start after the window. The page is fetched over the network on both sides, so the bundled release (step 2a, served by κ from the binary) may change Tauri's number. That is to be measured, not assumed.
- **Memory: it depends on the OS.**
  - On macOS, Tauri uses about half of Electron's. This meets the brief's target, though RSS over-counts both sides.
  - On Windows the two are within 6% of each other, so the target (under half) is not met. WebView2 runs seven processes against Electron's four.
  - On Linux, Tauri uses 30% more, because WebKitGTK's web process holds more than Chromium's renderer for this page. The target is not met.
- **So "leaner" holds for disk and download on every OS, and for memory on macOS only. "Faster to start" does not hold yet on any OS.** Section 9's start and memory targets stay open on Windows and Linux. The next measurements are the same bench with the bundled release, and the first painted frame instead of the load event.

## Browser parity: the desktop app adds nothing a tab lacks

The rule: the browser is the first-class path, and the desktop app is the same Hologram made faster, never a requirement. It is the same Hologram as https://gethologram.ai. Nothing in Hologram requires the app. Everything the app adds either works the same way in a plain browser tab or is refused there by name. No server is introduced.

"Serverless", as the owner confirmed it on 2026-12-07: Hologram may rely on existing public infrastructure (package registries, CDNs, static hosting, DNS, public relays, peers). It may not need a server, cloud account or VPS that the person must rent or run, nor any service run by Hologram. The desktop app adds none of these: its page is the published static site, and its core talks to nothing but that page and the person's own browser.

The list is `desktop-tauri/parity.json`. Two tests hold it:
- `shell/test/tauri-parity.test.mjs` (node) reads the app as built: `tauri.conf.json`'s capabilities and `withGlobalTauri`, and `main.rs`'s commands and plugins. Everything that reaches the page must be listed with its tab form. No shell module may reach for Tauri unless the list names its fallback.
- `shell/test/tauri-parity.browser.test.mjs` opens a plain page in Chromium, Firefox and WebKit with no Tauri present. It checks each tab form there. Where an engine lacks a form, the page must give the listed refusal by name.

| What the app adds | In a plain tab | Chromium | Firefox | WebKit (Playwright, Windows) |
|---|---|---|---|---|
| A web link to another origin, or a new window, opens in the person's own browser | the tab is the person's browser (`window.open`) | yes | yes | yes |
| Hologram's page may use the microphone | `getUserMedia`, the browser asks; refused as `voice.microphone` where a browser gives a page none | yes | yes | refused by name |
| Hologram's page may read the clipboard | `navigator.clipboard.readText`, the browser asks | yes | yes | yes |
| The native machine (step 2d: `src/machine.rs` over hologram-hv; Linux with KVM, Windows with WHP) | the app offers no emulator (the owner, 2026-12-07): where the native engine cannot start, `machine_list` answers engine "none" with the reason and the page shows the named refusal. The tab's emulator (`machine-app.mjs` `startMachine`) stays in the browser for now, much slower (Debian boots in 39 s against 4.35 s native, workload 217 to 289 times slower) | yes | yes | yes |
| Commands the page can invoke in the core | none: no capability names the page, and `withGlobalTauri` is off | - | - | - |
| The `opener` plugin | the core's own; the page cannot reach it | - | - | - |

Planted defects, each caught by the node test: an unlisted command (`machine_wake`), an unlisted capability, an unlisted plugin (`sql`), a shell module reaching for `__TAURI_INTERNALS__` without a fallback, and a tab form naming an export that does not exist.

Found while writing the test: in a browser that gives a page no microphone, `openMicrophone` failed with an unnamed `TypeError`. Now it refuses as `voice.microphone`.

Step 2d's commands are under `commands`, each held to the `machine` entry and its tab form above, and granted by `capabilities/machine.json` to Hologram's own page alone. The core decides nothing about them: every call names its window and hologram-hv's proved policy answers it (`machine.grant`, `machine.busy`, `machine.call`, `machine.failed`). A machine is kept by κ: the core records its base, its last sleep and the backend that slept it, wakes it from that sleep on the next start, and never offers one backend's sleep to another. `machine_look` returns the changed 64-pixel tiles as bytes, the plugin being the one caller of `look` for a machine. hologram-hv is pinned by commit; its engine runs on Linux with KVM and on Windows with the Windows Hypervisor Platform (hologram-compute PR 202, backend `whp`; a WHP sleep is never offered to KVM, or the reverse), and elsewhere each call is refused as `machine.failed` with the reason. The page's side is `shell/machine-native-display.mjs`: `startNativeMachine` gives the interface `startMachine` gives the tab, its display hands `attachDisplay` the changed tiles as whole rows, and the console reaches the page as the guest writes it. The engine word comes from the core (`machine_list`), never from the page, and the app offers no emulator.

The first start makes the published Linux image ready once (`machine_prepare`, `src/machine_base.rs`). The page hands the core the release's `machine/native-base.json`; the core fetches its two files from this repository's releases only (HTTPS through rustls on ring), checks each file's length and SHA-256 as it arrives, unpacks the disk from zstd as it streams, and runs hologram-hv's own import. The image is used only when the import gives the kernel, initrd and disk κ the manifest names. The base record's own κ holds the disk's local path, so the core keeps a map from the published base to its own import, and a wake by the published κ opens that. Progress reaches the page as `hologramMachine.onProgress({ stage, done, total })`. Every wake reads the sleep's pages in behind the guest (`HV_PREFETCH=all`, hologram-compute PR 208, KVM): the first open after a wake no longer waits on the store, at the cost of about 920 MB held by the monitor instead of about 270 MB.

## Phase 2: where it ends

Released as `desktop-v0.3.0`, the first Tauri release: installers for Windows (x64, arm64), macOS (universal) and Linux (x86-64, arm64) on that release and under the stable names in `desktop-latest` that gethologram.ai links to.

| Step | What it gave | PR |
|---|---|---|
| 2a | The Tauri core decides through the window model as certified Rust; carries the shell release and serves it by κ; the Browser pane (CDP on Windows, page hands on macOS and Linux); Electron's `desktop/` removed | #151, #162, #163, #169 |
| 2b | One grant for Tauri apps, Electron apps and Hologram's windows, decided by the same proved words | #145 |
| 2c | A window moves between devices with its state equal by κ; the core built as a library for Android and iOS | #168, #170 |
| 2d | The machine plugin over hologram-hv: 18 commands, a machine kept by κ, the page's display and console, no emulator in the app | #172 |
| Parity | Everything the app adds works in a plain tab or is refused there by name, held by tests in three engines | #152 |
| Measured | Size, start and memory against Electron on each OS | #154 |

The bench at #169's head (run 47867932739, 20 alternating starts, hosted runners), median start ms and memory MB:

| OS | Installer MB, Tauri / Electron | Start, Tauri / Electron | Memory, Tauri / Electron |
|---|---|---|---|
| Windows | 1.2 / 108.0 | 421 / 249 | 107.7 / 112.5 |
| macOS | 1.8 / 104.1 | 2,099 / 994 | 240.5 / 450.8 |
| Linux | 74.4 / 94.9 | 707 / 196 | 419.9 / 321.4 |

Not done, said plainly:
- **Start is slower than Electron on all three OSes,** 1.7 to 3.6 times to page loaded. The core now writes its own start timeline (`HOLOGRAM_BENCH`), so the next bench names where the time goes.
- **Memory is under half of Electron's on macOS only.**
- **The native machine runs on Linux with KVM and on Windows with WHP only.** Windows needs Windows Hypervisor Platform turned on (the refusal says so); its pointer delay and wake on first touch are not measured or done yet. macOS has no engine. Elsewhere the app refuses by name. The first start fetches and imports the published image (release linux-image-1a0b8a37); it has not yet been run end to end in the app on a real hypervisor.
- **The installers are unsigned:** SmartScreen and Gatekeeper warn on first open, and there is no updater. Both need the owner's signing identities (decision T6).
- **Phones:** the core builds for Android and iOS, but no signed phone app is released.

## Phase 3

### Step 3a.1: the desk's windows, a projection of their model

`shell/wm.mjs` no longer decides anything about a window. Its model is `ui/app/src/WindowDesk.lex.tex`: `step(desk, event)` and `view(desk, area, narrow)`, with the snaps, fitting, placement, focus, minimise, maximise, close and the next window in front, and now also the drag (grab, move, release, with the snap under the pointer), the resize grips, the layouts the maximise button offers, opening a view at a size, the dock's click, refitting on a resize and restoring an account's windows. `ui/app/src/App.lex.tex` `dispatch`, the ui project's one entry, answers `desk <numbers>`: the event's 15 numbers, then the desk's (12, then 9 per window; none at all for the model's initial desk). It decodes them, runs `step`, then `view` of the next desk, and answers both as decimal numbers. Any other request is refused with `refused: ask desk with its numbers`.

prism-code 0.11.14 builds `ui/` into `shell/kernels/hologram-ui.holo`, pinned in `shell/kernels/kernel.json` as the on-demand kernel `ui` with the word `desk` (`tools/derive.mjs` builds and pins it like every kernel). On a page, the kernel answers in a worker of its own (`shell/desk-worker.mjs`), so the page's policy need not allow WebAssembly to compile. The host (`wm.mjs`) holds the desk only as the model's last answer. It sends each event with that desk through the desk word and draws the view that comes back. `APPS`, the snap names, the layouts and the desk word's codes are written into `shell/ui-surfaces.mjs` from the model by `shell/ui-sync.mjs` (`shell/window-desk-read.mjs` reads them), the same projection that writes the surfaces.

Proved by Lean's kernel (`prism-code check`, 36 theorems in `ui/`). UI-04's thirteen theorems are restated over the new event. UI-05 adds three: the desk word's answer is the numbers of `step`, then of `view` of the next desk; a desk of two windows, one held, and an event decode from their own numbers to themselves; a window dragged by its title bar to the left edge shows the left half. APP-01 proves the refusal of a request without the desk word. `prism-code build` replays 8 acceptance vectors: a launch, a second launch, a grab, a move and a release, each answered with the model's numbers, and three refusals (`hello`, `desk`, `desk 1 2`). The desk holds at most 27 windows: a 28th does not open, and a request of 27 windows fits the bounds the model declares (request 4096 bytes, answer 8192, guest allocation 16384). The longest measured was a request of 832 bytes and an answer of 1,545.

#### Lines that decide or hold UI state, before and after

Method: read `shell/wm.mjs` line by line, leaving out blank lines and comments. A line counts if it computes a window's place, size, order or flags, holds one of those (a field, a counter, a map of windows), or chooses an outcome (which window is in front, what a click or a drop does). Drawing (setting styles and classes from a view), DOM wiring, input and storage effects, and carrying numbers to and from the kernel do not count.

| | Code lines | Decide or hold UI state |
|---|---|---|
| Before (`origin/main` at db41a1a3) | 363 | 127 |
| After | 307 | 0 |

The 127 lines before were these (line numbers of `origin/main`'s `shell/wm.mjs`). The constants were 15 to 19. `SNAPS`, `LAYOUTS` and `APPS` were 21 to 65. `snapBox`, `snapAt`, `appForLink`, `fit` and `placeNew` were 37 to 98. The area, the window map, the z counter and narrowness were 102 to 105. The front test was 120 and the placement 125 and 127. Focus, close (and the next window in front), minimise and toggle were 134 to 165. The drag was 24 lines between 173 and 215, the picker's state and click 243 to 257, a new window's box and flags 311 to 313, and launch 321. `openView`'s box was 328 to 337 and the retitle 346. The dock click was 391, the resize 394, restore 404 to 407, and `front`, `snapTo` and `list`'s order 415 to 427.

What the host keeps after is the model's last answer (the desk and its view), each window's DOM nodes, and the number that names each view (apps are numbered by their place in the model's `apps`). The hover timers wait before the host sends offer or withdraw. A move that is not yet sent is replaced by the next. Two things are closest to a decision, said plainly. The picker's tile art, as fractions, is drawing only: `shell/test/window-desk.test.mjs` holds each tile to where the model snaps a window. `appForLink`, which app a link of this site opens, is a lookup of the link's page among the model's app URLs; it stays in the host and is not yet in the model.

#### An ask's time

Node 22 (`node --test shell/test/window-desk.test.mjs`), each move a distinct request on a fresh guest instance: with 4 windows the median is 0.66 ms and p95 0.99 ms; with 27 windows, median 2.79 ms and p95 3.76 ms. An answer asked again comes from the kernel's memo, in 3.4 to 6.4 µs.

Chromium (Playwright), the desk in its own worker, two asks per sample at a pointer's pace (8 ms apart), 200 samples: median 1.6 ms, p95 2.4 ms, max 4 ms. A worker is ended after 32 guest instances (each holds about 10 GiB of address space until the worker's collector takes it). The next worker is always opened and warmed beside it. Without that warm worker, every 32nd ask waited about 100 ms for the kernel to open again.

#### Planted defect

The gate is in `shell/test/window-desk.test.mjs`: "the screen wm.mjs draws is view(state)". It drives the real host over a fake page: launch three apps, maximise one, minimise one, snap one, open a view, close one. It then asks the kernel for the view of the desk the host holds (an event of kind 0 leaves the desk as it is), and requires every drawn window's box, z, hidden, max and snapped flags to equal that view.

- Defect: a host that keeps one piece of UI state of its own, a stacking counter. The test writes a copy of `wm.mjs` whose draw sets `zIndex` from `++ownZ`, not from the model's `z`.
- Command: `node --test shell/test/window-desk.test.mjs`, the test "a host that keeps its own z order is caught".
- Diagnostic: on the planted host, `screenIsTheView` fails with `the screen is not the model's view of the desk the host holds`: the z values drawn are 31, 30 and 29 where the model's view says 16, 14 and 13 (the test prints them). The test asserts that rejection.
- Restored: the real host passes the same check, 7 of 7 tests in the file.

#### Not verified

- The desktop in a real browser session with a person's pointer; Playwright drives `startWindows` (electron.browser.test) but no browser test drags a window yet.
- Firefox and WebKit timings of an ask.
- `appForLink` is not in the model (above).
- Firefox fails one test in each of `q-desk.browser.test.mjs` and `agents.browser.test.mjs`. Both fail on a click inside `agents.html`, after the desktop step has passed; that page loads none of the desk's code. Chromium and WebKit pass both files. This was not compared against `main` on the same machine.
- `shell/test/compat.test.mjs` needs `shell/corpus/`, which is not in the repository; it was not run.

### Step 3a.2, first half: the AI settings panel, a projection of its model

`shell/agent-panel.mjs` (the AI settings panel) no longer decides anything about what it says, offers, picks or shows, or about what a form, a choice, a button or an effect's end does. Its model is `ui/app/src/AgentPanel.lex.tex`: a state of 18 numbers, `step(state, event)` over 20 kinds of event, and `view(state)`. The model decides each refusal of a form (no key typed, a key of another provider, a model with no name or key, a server or a page without HTTPS, an address that is not one, no catalogue, no token), which effect an accepted one asks (seal a key, grant a model, add a server, keep a choice, install a plugin, settle the bridge's question, draw a version of the screen, put the last one back), what the status line says after each effect's end, whether the lists are drawn again, which provider the model form offers, which key it picks (the one just sealed, or the one named as the provider), when the model in the tab is filled in and the model's name emptied, the bridge's line, the pairing question and the Disconnect button, which publishing target is named, the health window (a quarantined version is never drawn; one that did not hold is put back), and how each row of the lists reads (a key with no header is not listed, a model's line, whether a search result offers Add, a plugin's line). Its 64 words (`says`) are the panel's text; `{name}` and the like are filled in by the page.

`App.lex.tex` `dispatch` answers `panel <numbers>` beside `desk <numbers>`: the event's 5 numbers, then the state's 18 (none for the initial state), then 4 for each row the event carries. It answers the next state, then its view (15 numbers), then one number for each row. A panel request whose numbers do not decode is refused with `refused: ask panel with its numbers` (UI-07); any other request keeps APP-01's refusal. The ui kernel is pinned with the words `desk` and `panel`, and `desk-kernel.mjs` opens either word in the same workers (`openWord`, with `openDesk` and `openPanel`). The words and codes the host carries are written into `shell/ui-surfaces.mjs` (`PANEL_SAYS`, `PANEL_CODES`) by `shell/ui-sync.mjs`, read by `shell/agent-panel-read.mjs`.

Proved by Lean's kernel (`prism-code check`, 52 theorems in `ui/`). UI-06 has fifteen: the panel has a word for every say; a look (an event of kind 0) keeps what the panel says, asks no effect, and a second look changes nothing; no key typed and a key of another provider are never kept, and a key of its own provider is sealed; a server without HTTPS is never added; a kept key turns the model form to it and is picked once listed; a save that fails says so and draws nothing again; a bridge that stops pairing withdraws the question; a screen change that did not hold is put back, and a quarantined one is never drawn; the answer is the numbers of `step` and of `view` of the next state; an encoded ask decodes to itself. UI-07 proves the refusal. `prism-code build` replays 11 acceptance vectors: the 8 of 3a.1, the panel's first draw, a key refused for another provider, and `panel 1 2` refused. The request and answer bounds are unchanged: a panel ask is about 50 bytes plus 8 a row.

#### Lines that decide or hold UI state, before and after

Method, as for 3a.1: read `shell/agent-panel.mjs` line by line, leaving out blank lines and comments. A line counts if it computes what the panel says, offers, picks, shows or enables, holds one of those, or chooses an outcome of an event (which message, which effect, whether the lists are drawn again, what a row reads). Drawing a view, DOM wiring, the effects themselves (the secret worker, the store, the bridge, the plugin registry, the catalogue, localStorage), reading a fact for the model (a field is empty, an address parses, a key's prefix), and composing the settings record a save writes do not count: the settings are the person's data, read by the agent kernel, not the panel's state.

| | Code lines | Decide or hold UI state |
|---|---|---|
| Before (`origin/main` at 1ddfa3b4) | 311 | 85 |
| After | 379 | 0 |

The 85 lines before were these (line numbers of `origin/main`'s `shell/agent-panel.mjs`). The save's message and repaint were 84. The skills' and plugins' removal and the plugin install were 100, 103 to 108, 112 and 113. `nextKey` was 115, and `offer` (the provider's fallback, suggestions, placeholder, picked key and the model in the tab) 120 to 125, five lines. The forms' refusals, messages and resets were 135, 140, 144 to 146, 151, 153, 154, 157, 159, 160, 165, 167, 169, 171, 173, 174, 181, 185, 186, 195, 196, 201, 202, 206, 212, 217, 218, 223, 224 and 231, 232, 237, 238. The buttons' requests were 244 and 245, the changes 255, 256 and 265. `paint` held 272, 273, 278, 280, 282 to 287, 290, 300 and 304. The bridge was 314, 315, 326, 329 to 334, 337 to 339 and 344, and the health window 369, 377, 379, 382 and 383.

What the host keeps after is the model's last answer (the state and its view), the settings as the store keeps them, the DOM, and the data the model's words are filled with: the status line's fill from the event whose answer said it, the bridge's from the bridge's own state, the name of the key the secret worker last sealed (shown when the model picks it), the versions of the screen by the number the model holds them by, and the bridge's waiting question (the promise the model's settle effect answers). Three things are closest to a decision, said plainly. A provider's `hint` (what the empty model name shows) is data in `PROVIDERS`, beside its models. An unknown bridge state is sent as off, the number the model reads as not connected. Which effects run one after another (those that write) and which beside them (the bridge's, the screen's) is the order effects are carried out in, not a decision about what the panel shows.

#### An ask's time

Node 22 (`node --test shell/test/agent-panel.test.mjs`), 200 distinct asks of one row each, a fresh guest instance each: median 0.28 to 0.51 ms, p95 0.57 to 0.80 ms, max 1.2 to 3.1 ms over three runs.

Chromium (Playwright, `shell/test/agent-panel.browser.test.mjs`), the panel word in the ui kernel's own worker, 200 distinct asks one after another: median 0.6 ms, p95 2.9 ms, max 364 ms (one ask; the worker is replaced after 32 asks, as for the desk).

#### Planted defect

The gate is in `shell/test/agent-panel.test.mjs`: "the screen agent-panel.mjs draws is view(state)". It drives the real host over a fake page, an in-memory store, secret worker and bridge: a Featherless key pasted while the form says Anthropic (refused), the same key for Featherless (sealed, the model form turned to it), the bridge connecting, an MCP server over plain HTTP (refused). It then asks the kernel for the view of the state the host holds (a look), and requires the status line, the bridge's line, the pairing question's and Disconnect's visibility, the key name's placeholder, the model form's provider and suggestions, and the publishing line to be that view.

- Defect: a host that keeps one piece of the panel's state of its own, whether the bridge is paired, and shows Disconnect by it. The test writes a copy of `agent-panel.mjs` whose `paintBridge` sets `ownPaired` and whose draw sets `bridgeOff.hidden = !ownPaired`.
- Command: `node --test shell/test/agent-panel.test.mjs`, the test "a host that keeps its own disconnect button is caught".
- Diagnostic: on the planted host, `screenIsTheView` fails with `the screen is not the model's view of the state the host holds`: `offShown: false` drawn where the model's view says `true` (the bridge is connecting). The test asserts that rejection.
- Restored: the real host passes the same check, 6 of 6 tests in the file.

#### Not verified

- `shell/agents-aside.mjs` (the agents panel) is not moved: another change is rewriting it. That is the second half of step 3a.2.
- The settings record each save writes is composed in the host (which models, keys, servers and pages are kept, the budget's check). It is the person's data, checked by `agent-grants.mjs`; its composition is not in the model.
- Firefox and WebKit timings of an ask.
- `shell/test/self-edit.browser.test.mjs`: Chromium passes all 4; on Firefox and WebKit the first test (Q changes the interface model) fails, and the run did not exit after its last test. Not compared against the base branch.
- `agent-panel.bundle.mjs` now carries `kernel.mjs` and `desk-kernel.mjs` to ask the panel word; its size was not measured against a budget.

### Step 3a.3: the sidebar's projects and the agents' card, projections of their models

Two hosts moved. `shell/agents-side.mjs`'s projects (sections, folds, pins, the project and section menus, naming a section, dropping a project) is a projection of `ui/app/src/SideProjects.lex.tex`, asked through the ui kernel's `side` word. `shell/agents-roster.mjs`'s list and card (New agent, Rename, Delete, Details, Pin, each act's outcome and what follows it) is a projection of `ui/app/src/AgentCard.lex.tex`, asked through the `card` word. `App.lex.tex` `dispatch` routes `side <numbers>` and `card <numbers>` beside `desk` and `panel`. A request whose numbers do not decode is refused with `refused: ask side with its numbers` (UI-09) or `refused: ask card with its numbers` (UI-11). The words and codes are written into `shell/ui-surfaces.mjs` (`SIDE_SAYS`, `SIDE_CODES`, `CARD_SAYS`, `CARD_CODES`) by `shell/ui-sync.mjs`, read by `shell/side-projects-read.mjs` and `shell/agent-card-read.mjs` through the panel's shared reader. The ui kernel is pinned with the words `desk`, `panel`, `side` and `card`.

Proved by Lean's kernel (`prism-code check`, 77 theorems in `ui/`). UI-08 has twelve (folds, pins, menus, naming, drops, the view's form) and UI-10 eleven (each card's opening, a refused and a failed act, what an allowed act asks next, the list's rows). `prism-code build` replays 17 acceptance vectors, among them both refusals, the sidebar's first draw and one with a project, the card's first draw and New agent.

#### The survey

| Host | Surface or state | Decision |
|---|---|---|
| `shell/agents-side.mjs` | AgentsSideSurface chrome; the projects' sections, folds, pins, menus | Moved |
| `shell/agents-roster.mjs` | the agents' list and card | Moved |
| `shell/agents-aside.mjs` | AgentsPanelSurface, AgentsPanelMenuSurface, AgentsSessionSurface, AgentsChangesSurface | Excluded: PR 196 and the pinned-tab PR touch it; it is step 3a.2b |
| `shell/account.mjs`, `shell/login.mjs` | the account and sign-in | Excluded: the owner is not established; not edited |
| `shell/wm.mjs`, `shell/agent-panel.mjs` | the desk's windows, AiSettingsSurface | Done in 3a.1 and 3a.2a |
| `shell/agents.mjs` | back and forward, the open agent | Excluded: PRs 196, 174, 143 and 108 touch it |
| `shell/agent-tab.mjs` | the agent's tab | Excluded: PR 108 |
| `shell/home.mjs` | the home page | Excluded: PRs 204, 199 and 182 |
| `shell/desktop.mjs` | the desktop | Excluded: PR 204 |
| names page | the named hosts | Excluded: PRs 179 and 174 |
| projects page | the projects list | Excluded: PR 191 |
| `shell/agent-helpers.mjs` | none (not UI) | Not a host |

The other apps (machines, project, boot, shell, voice) are step 4. The shared derived files (`ui-surfaces.mjs`, `kernel.json`, `ids.toml`, `app.feature`) are also touched by PRs 196 and 108; this change adds to them and may need a rebase.

#### Lines that decide or hold UI state, before and after

Method as for 3a.1 and 3a.2a, read line by line.

| Host | Code lines before (`origin/main` at 1ddfa3b4) | Deciding before | Code lines after | Deciding after |
|---|---|---|---|---|
| `agents-side.mjs` projects | 152 | 50 | 219 | 0 |
| `agents-roster.mjs` list and card | 138 | 18 | 194 | 0 |

The sidebar's 50 lines before were 47, 61, 65, 67, 76 to 78, 80 to 82, 86, 90, 97, 99, 104, 105, 107, 111, 114, 116, 117, 120 to 122, 124, 126 to 128, 130, 131, 133, 134, 136, 137, 142, 144, 145, 147, 148, 153, 157, 162, 164 to 167, 170, 171, 173 and 174. The roster's 18 were 83, 85, 89, 92, 102, 108, 109, 122, 128, 137, 140, 144, 153 and 162 to 166.

What is closest to a decision after, said plainly. In the sidebar: line 47 (the chrome's back and forward disabled before `agents.mjs` decides them) stays, since `agents.mjs` is excluded; a section's DOM attribute is labelled by its kind; `changes.get ?? p.changed ?? 0` chooses which count is current; a pointerdown sends closeMenu or nameEnd only when a menu or name field is open; the old layout's migration and a stale state's recovery read storage; the menu's position is clamped to the window. In the roster: the element helper (6 lines) and the roster word's storage helpers (6 lines) are unchanged; `perform` carries out the effect the view names; `paint` compares the view with the one before to know a card was opened, and leaves out a row whose agent is not listed.

#### An ask's time

Node 22, uncached, a fresh guest each: the side word with 20 projects, median about 2.7 ms, p95 3.6 to 3.8 ms, max 4.6 to 5.9 ms; the card word with 12 agents, median 0.9 to 1.05 ms, p95 1.5 to 1.7 ms, max about 3 ms.

#### Planted defects

- Sidebar: `shell/test/agents-side.test.mjs`, "a host that keeps its own folds is caught". The planted copy keeps `ownFolded` and draws a section's fold by it. Diagnostic: `folded: true` drawn where the model says `false`. The real host passes, 6 of 6.
- Card: `shell/test/agents-roster.test.mjs`, the planted host keeps `ownBusy`, set on a press and cleared only when the card closes. Diagnostic: `+ busy: true, - busy: false`. The real host passes, 5 of 5.

#### Not verified

- Firefox: `q-desk.browser.test.mjs` fails at line 124 (`#new-agent` not found within 30 s), and `agents.browser.test.mjs` at line 132 (the `.suggest` click). Both are clicks inside `agents.html`, as 3a.1 recorded; neither was compared against the base on this machine, so the roster's change is not ruled out for the first. Chromium passes both after the last change; WebKit passes `q-desk` after it and `agents.browser` before the roster moved (not re-run after).
- `self-edit.browser.test.mjs` was not run (only Chromium is allowed for it).
- Firefox and WebKit timings of an ask.
- The hosts excluded above.

### Step 3a.4: Hologram's other apps, one each

One app moved: the boot page. `shell/boot.mjs` (`boot.html`, a Linux machine booted in the tab) is a projection of `ui/app/src/BootPage.lex.tex`, asked through the ui kernel's `boot` word. The model holds the page's phase (fetching, splash, booted, failed), why a boot failed and the effect asked next. Its `step` decides each event: a link that names no machine fails and fetches nothing; a catalog of machines fails and is never started; a named machine is fetched, then started; the first frame shows the splash; the console's login prompt ends the boot, but only after the splash; a failed boot stays failed and keeps its reason. Its `view` says what the status line shows (6 words, `BOOT_SAYS`; `{name}` and `{error}` are filled in by the page). `App.lex.tex` `dispatch` routes `boot <numbers>` beside the other four words, byte by byte. A request whose numbers do not decode is refused with `refused: ask boot with its numbers` (UI-13). `shell/boot-page-read.mjs` reads the words and codes for `shell/ui-sync.mjs` (`BOOT_SAYS`, `BOOT_CODES`), and the ui kernel is pinned with the words `desk`, `panel`, `side`, `card` and `boot`.

Proved by Lean's kernel (`prism-code check`, 89 theorems in `ui/`). UI-12 has eleven: every say has its words; a look asks nothing and a second changes nothing; a look asks no effect; the six rules above; the answer is the numbers of `step` and of `view` of the next state; an encoded ask decodes to itself. UI-13 proves the refusal. `prism-code build` and `verify` replay 23 acceptance vectors, the 17 of 3a.3 and 6 new: the refusal (`boot 1 2 3`), a named machine, an unnamed one, a catalog refused, the first frame and the login prompt.

#### The survey

The apps are `APPS` in `shell/ui-surfaces.mjs` (Q, Code Editor, Projects, System Console) and the other pages the shell serves as apps. Open pull requests were read on 2026-12-08 (`gh pr list --state open`, then each one's files).

| App | Host | Decision |
|---|---|---|
| Boot | `shell/boot.mjs`, `boot.html` | Moved. No open PR touches either file. It imports `machine-app.mjs` (PRs 108 and 143 touch it), which is not edited. |
| Q (`agents.html`) | `shell/agents.mjs`, `agents-aside.mjs`, `agent-tab.mjs` | Excluded: PRs 196, 174, 143 and 108 touch `agents.mjs`; 196 and 211 `agents-aside.mjs`; 108 `agent-tab.mjs` |
| Code Editor, Projects (`space.html`) | `shell/space-start.mjs`, `space.mjs` | Excluded: PRs 197 and 209 touch `space.html`; 108 and 143 `space.mjs` |
| Machines (`machines.html`) | `shell/machines-page.mjs` | Excluded: PRs 197 and 209 touch `machines.html` |
| Projects page (`projects.html`) | `shell/projects-page.mjs` | Excluded: PR 191 |
| Names page (`names.html`) | `shell/names-page.mjs` | Excluded: PRs 179 and 174 |
| Home, desktop | `shell/home.mjs`, `desktop.mjs` | Excluded: PRs 204, 199 and 182 touch `home.mjs`; 204 `desktop.mjs` |
| Account, sign-in | `shell/account.mjs`, `login.mjs` | Excluded: the owner is not established; not edited |
| System Console (`console.html`) | `shell/shell.mjs` | Free; not moved in this change |
| Project (`project.html`, the SDK's embedded project) | `shell/project.mjs` | Free; not moved in this change |
| Voice test page (`voice.html`) | `shell/voice-demo.mjs` | Free; not moved in this change. Its voice states are already the voice kernel's |
| Electron's run page (`run.html`) | `shell/electron/run-page.mjs` | Free; not moved in this change |
| A view's frame (`view.html`) | inline script | Not an app window; `views.mjs` is touched by PR 179 |

The four free apps not moved are left for the next change, one commit series each; the System Console (526 lines) is the largest. The shared files (`ui-surfaces.mjs`, `kernel.json`, `ids.toml`, `app.feature`, and the derived bundles and labels) are also touched by PRs 108, 166, 179, 185, 196, 210 and 212, besides the 3a chain (203, 208, 213); this change adds to them and may need a rebase.

#### Lines that decide or hold UI state, before and after

Method as for 3a.1, read line by line, leaving out blank lines and comments.

| Host | Code lines before (`origin/main` at bf2472ca) | Deciding before | Code lines after | Deciding after |
|---|---|---|---|---|
| `boot.mjs` | 41 | 13 | 71 | 0 |

The 13 lines before were 17 (the page's state, with its phase and error), 27 (no machine named: fail), 29 (the fetching line), 32 (a catalog: fail), 39 to 41 (the prompt ends the boot only after the splash, and what is said), 46 to 48 (the first frame shows the splash, and what is said) and 52 to 54 (failed, the error kept, and what is said).

What is closest to a decision after, said plainly. `window.boot.frames` counts the frames drawn, as before; it is a measurement kept beside the display, and the model decides nothing by it. A frame or a login prompt is not sent again while the same event waits for its answer (`once`), as `wm.mjs` replaces a move not yet sent. Which error text is shown is the view's: the model's reason when it names one, else the error the host caught. `window.boot.phase` is now null until the model's first answer; it was `"fetching"` from the start before. If the ui kernel itself cannot be asked, the page says nothing more than its first line; the error is in the console.

#### An ask's time

Node 22 (`node --test shell/test/boot-page.test.mjs`), 200 distinct asks, uncached: median 0.12 to 0.19 ms, p95 0.38 to 0.39 ms, max 1.43 to 1.85 ms over three runs.

#### Planted defect

The gate is in `shell/test/boot-page.test.mjs`: "the screen boot.mjs draws is view(state)". It drives the real host over a fake page and machine: a named machine, fetched and started; the console reaches the login prompt before any frame is drawn; then two frames. It asks the kernel for the view of the state the host holds (a look) and requires the status line, `window.boot`'s phase and its error to be that view.

- Defect: a host that keeps its own phase, as the page did before: set to booted when the console ends in the login prompt, and to splash on the first frame while fetching. The test writes that copy of `boot.mjs` and draws the phase from it.
- Command: `node --test shell/test/boot-page.test.mjs`, the test "a host that keeps its own phase is caught".
- Diagnostic: `phase: 'booted'` drawn where the model's view says `'splash'` (a prompt before the splash is not the end of the boot). The test asserts that rejection.
- Restored: the real host passes the same check, 6 of 6 tests in the file.

`shell/test/boot-page.browser.test.mjs` opens `boot.html` under its own policy in Chromium, Firefox and WebKit, with no machine built: the boot word is asked in the ui kernel's worker, the page says the model's refusal and fetches no machine. 3 of 3 passed.

#### Not verified

- A real machine booted through the page: this checkout has no built machine (`machine/dist/` is absent), so the splash and the login prompt were driven only by the Node test's fake machine.
- An ask's time in a browser was not measured.
- The four free apps above are not moved.
- The other browser test files were not run after this change; the Node tests of the four earlier hosts pass (42 of 42 with `host.test.mjs` and `lexlean-placed.test.mjs`).

### Step 3a.4, second part: the run page and the voice test page

Two more apps moved, each in its own commit series: Electron's run page (`shell/electron/run-page.mjs`, `run.html`) is a projection of `ui/app/src/RunPage.lex.tex` through the ui kernel's `run` word, and the voice test page (`shell/voice-demo.mjs`, `voice.html`) of `ui/app/src/VoicePage.lex.tex` through the `talk` word (`voice` is the voice kernel's). `shell/page-word.mjs` holds what these hosts share: reading an answer, filling a say, sending events in order. It decides nothing.

- The run page's model decides its phase (waiting, open, ended, refused), what its status line says and its state, the minimal grant's note, and whether the app is opened. A link that names no app is refused by the model. UI-14 has eleven theorems, UI-15 the refusal `refused: ask run with its numbers`.
- The voice test page's model decides its phase and status line, the Talk button (offered only when the voice is ready; Stop while talking), the save button's count, and which effect comes next (press the voice, open the microphone, stop, start an answer). A language model still downloading fails the page, and the microphone opens only on the voice kernel's yes. The voice's own states stay the voice kernel's. UI-16 has twelve theorems, UI-17 the refusal.
- `prism-code` 0.11.14 in `ui/`: `check`, `build` and `verify` pass with 114 theorems and 35 vectors (6 new for each word).

The survey was read again on 2026-12-08: no open PR touches `run-page.mjs`, `run.html`, `voice-demo.mjs`, `voice.html`, `project.mjs`, `project.html` or `shell.mjs`. PR 166 touches `api.mjs` and `electron/host.mjs`, which the run page and the project page import; neither was edited. The run page is real UI: `run.html` is published by `pages.yml` and tested by `electron-run.browser.test.mjs`; it runs an Electron app in a tab and does not need the removed Electron desktop app.

#### Lines that decide or hold UI state, before and after

Method as for 3a.1. Before is `origin/main` at bf2472ca.

| Host | Code lines before | Deciding before | Code lines after | Deciding after |
|---|---|---|---|---|
| `electron/run-page.mjs` | 24 | 4 | 44 | 0 |
| `voice-demo.mjs` | 76 | 16 | 116 | 0 |
| `page-word.mjs` (new, shared) | | | 31 | 0 |

The run page's 4 were lines 13 (no app named: refused), 21 (pulled or kept, the minimal grant's note), 24 (ended) and 26 (not opened). The voice page's 16 were lines 22 (the opening line), 27 (a model half downloaded: fail), 38 (the answer line held), 51 (the save button's count and plural), 65 (thinking starts an answer), 67 (an empty transcript said as nothing heard), 68 (a sentence only into an answer), 70 (a barge-in said), 75 (the microphone as the talking state), 78 (a refused microphone said), 80 and 85 (Stop and Talk), 87 (Talk enabled), 88 (a press starts or stops), 89 (the ready line) and 92 (the failure line).

What is closest to a decision after, said plainly. In the run page, `window.__run` is the opened app's data, as before. In the voice page, `mic` holds the open microphone, the resource the stop effect closes; `answerLine` holds the line node the model's answer effect made; a sentence is added after every earlier event is answered; the engines' line (with "thread" or "threads") and "hearing: …" draw the engines' and the voice's own data unchanged; which VAD hears is chosen by the voice kernel's state, as before. A terminal height that is not a number now sets no height; before, it set `NaN%`.

#### An ask's time

Node 22, 200 distinct asks, uncached: the run word, median 0.14 ms, p95 0.28 ms, max 2.34 ms (one run); the talk word, median 0.29 ms, p95 0.69 to 0.71 ms, max 2.34 to 3.01 ms (two runs).

#### Planted defects

- Run page: `shell/test/run-page.test.mjs`, "a host that keeps its own note of the grant is caught". The planted copy keeps `ownMinimal`, set when the app opens and drawn after it ended. Diagnostic: `text: 'The app ended (exit 0) · minimal grant'` drawn where the model's view says `'The app ended (exit 0)'`. The real host passes, 6 of 6.
- Voice page: `shell/test/voice-page.test.mjs`, "a host that keeps its own Talk button is caught". The planted copy flips `ownTalking` on each press, so a press the voice kernel refuses says Stop. Diagnostic: `talk: 'Stop'` drawn where the model says `'Talk'`. The real host passes, 7 of 7.

#### In browsers

- `shell/test/electron-run.browser.test.mjs`, after the run page moved: 3 of 3 pass (Chromium, Firefox, WebKit): pulled once, opened from the store after, a wrong blob and a link without a label refused.
- `voice.html` through `voice-dev.mjs`, a one-off check not kept as a test: in Chromium, Firefox and WebKit the page says the model's failure for the language model this checkout does not have, with Talk disabled and no page error.

#### Not done, and why

- The SDK's project page (`project.mjs`): moved in the third part, below.
- The System Console (`shell.mjs`, 526 lines) is not moved, for the same reason. It is the largest host, and its browser tests boot Linux machines.

#### Not verified

- The voice loop with its models: this checkout has no language model, so a real press, transcript and answer were driven only by the Node test's fake loop.
- An ask's time in a browser.
- Other browser test files after these changes.

### Step 3a.4, third part: the SDK's project page

`shell/project.mjs` (`project.html`, the page `@holospace/sdk` embeds and opens) is a projection of `ui/app/src/ProjectPage.lex.tex` through the ui kernel's `project` word. Its state is 16 numbers, then the open files (a count and each file's number); its view is 13 numbers, then a row (file, selected) per tab. The host numbers files in the order it first meets their paths, reads facts for the model (a parameter, a file exists, a script is named, a port, an exit code), carries out the effect the view names and draws the view. `projectPage({ doc, win, WebContainer, ask })` is exported for tests; the page runs it only in a browser.

- The model decides the layout (theme, view, sidebar, navigation, the terminal's height kept between 10 and 90 percent), the tabs and the current file (a file opened twice is one tab; only an open file is made current), the server and the status line (13 words, `PROJECT_SAYS`; `{port}`, `{github}`, `{scripts}`, `{code}`, `{template}` filled in by the page), when a project given is started (the first only; on a click to load, held until the click), the one port served, which files open first (those asked, else `package.json`, else the first), which scripts run (those named, else `dev`, else `start`), the not-node note, and when the page isolates itself. UI-18 has sixteen theorems; UI-19 is the refusal `refused: ask project with its numbers`.
- `shell/page-word.mjs` now reads an answer whose state and view end in rows (`rowNumbers`); the run and talk words have none and read as before.
- `page-word.mjs` was not in the list `pages.yml` copies to the site, though the run page already imported it (PR 216); `site.test.mjs` caught it here, and it is now in the list.
- `prism-code` 0.11.14 in `ui/`: `check`, `build` and `verify` pass with 131 theorems and 41 vectors (6 for the project word).

The survey was read again on 2026-12-08: no open PR touches `project.mjs`, `project.html` or `ProjectPage.lex.tex`. PR 166 touches `api.mjs`, which the page imports; it was not edited.

#### Lines that decide or hold UI state, before and after

Method as for 3a.1. Before is `origin/main` at bf2472ca.

| Host | Code lines before | Deciding before | Code lines after | Deciding after |
|---|---|---|---|---|
| `project.mjs` | 206 | 48 | 245 | 1 |

The 48 before: the `ui` object and its setting from the parameters (34, 40 to 44); the current file and tabs (64, 67, 70, 75, 76); the server, its status and the preview path (118 to 120, 122); the files opened first, the not-node note, no manifest, the scripts chosen, installing, running or installed, ended (134, 136, 140, 143, 146, 148, 149); a changed current file shown again (162); the six editor and preview calls (172 to 177); connected, given, waiting and held, and what `take` decides (191, 192, 194, 195, 197 to 200); one port (208, 209); where a project comes from (217 to 220); when to isolate and the line said (226, 228, 231); click to load (236, 237).

The one deciding line after: `isolate` combines four facts (not isolated already, a service worker, not embedded, a project in the URL) into the one fact `could` the model is asked with; the model decides from it and from whether the page tried before. What is closest to a decision otherwise, said plainly: `perform` maps the view's effect and its argument to what is done (which list of files or scripts, which project); the file numbers and `servers` (each port's address) are data the model's numbers are drawn with; `previewPath` and `pendingPath` hold the path asked until the model says the preview moves; a terminal height that is not a number sets no height (before, `NaN%`); a fractional height is now rounded.

#### An ask's time

Node 22, 200 distinct asks, uncached: the project word, median 0.41 ms, p95 0.68 ms, max 2.68 ms (one run).

#### Planted defect

`shell/test/project-page.test.mjs`, "a host that keeps its own list of tabs is caught". The planted copy draws the tabs from a list it fills from `editor.openFile`, as the page before it kept `ui.open`; the file the page opened first (`src/a.js`) is missing from its tabs. The real host passes, 6 of 6, over a page and a machine kept in memory: the layout, the status line, the tabs and the current file are the model's view.

### Step 3a.4, fourth part: the System Console's verdict

`shell.mjs` (`console.html`) is too large for one clean change, so only its verdict moved. The verdict is now a projection of `ui/app/src/ConsolePage.lex.tex` through the ui kernel's `console` word, and `shell/console-verdict.mjs` is its host. The host reads the facts the shell's worker gives about an opened holo as numbers (seal, members, provenance, vectors, signature, verified, error, stateful, build route, a named link, a View, one attestation) and draws the view. `shell.mjs` asks it when an app is opening, when one opens, when opening fails, and when the kernels open or fail.

- The model decides:
  - the status line and its state;
  - each fact's line and whether it is good;
  - the verdict line, including a Hologram archive, signed statements that cannot be judged (counted), a bad signature, a session, verified and unverified;
  - the signer's line;
  - the build's line, said only for a verified app;
  - the link and its note;
  - whether the app may be asked;
  - whether its View is mounted;
  - whether the registry is offered.
- Its words are `CONSOLE_SAYS`; `{error}`, `{signers}`, `{passed}` and the like are filled in by the page.
- UI-20 has sixteen theorems; UI-21 is the refusal `refused: ask console with its numbers`.
- `prism-code` 0.11.14 in `ui/`: `check`, `build` and `verify` pass with 148 theorems and 47 vectors (6 for the console word).
- `desk-kernel.mjs` now imports `kernel.mjs` only where the kernel opens in that realm. Imported statically, it started `hash.mjs`'s WebAssembly in `console.html`, whose policy does not allow WebAssembly to compile, and Chromium and Firefox reported the refusal. `console.html`'s policy is unchanged.
- `precache.mjs` keeps what `shell.mjs` reaches. `pages.yml` publishes `console-verdict.mjs`.

#### Lines that decide or hold UI state, before and after

Method as for 3a.1 for the verdict. Before is `origin/main` at bf2472ca.

| Host | Code lines before | Deciding before (verdict) | Code lines after | Deciding after (verdict) |
|---|---|---|---|---|
| `shell.mjs` | 454 | 47 | 407 | 0 |
| `console-verdict.mjs` (new) | | | 73 | 0 |

The 47 before:
- the facts table (45 to 49) and the signer's line (53);
- what opening hides and says (69, 72, 77, 79);
- each fact's state and line (85 to 89);
- verified (92) and runs (94, 101 to 103);
- the verdict line (95 to 100);
- the build's line (106 to 109);
- the link (112 to 114, 116);
- the verdict and ask shown (118, 119);
- the View mounted (121, 134);
- the example (141) and the status (142);
- the three failures (151, 171, 196);
- the registry offered (511);
- the kernels' two status lines (520, 522);
- the link opened only with kernels (526).

Closest to a decision after: `factsOf` classifies the worker's words as numbers; for example, a link is named when admission checked it with an https source.

Not moved, a rough count from a scan rather than the line-by-line method: about 43 deciding lines remain in `shell.mjs`.
- About 35 are in the Linux machine panel: buttons enabled, its state lines, boot readiness by prompt, and resume and suspend.
- 3 are in the holospace panel, 2 in the registry list's words, 1 in the answer line and 1 in the arch switch.
- 1 is a fallback status line used when the console word itself cannot answer.

Two behaviours changed:
- The mount area shows whenever the model says mount, even if the View then fails to start; before, it stayed hidden.
- If the machine's state cannot be read after the kernels opened, the registry is now not offered; before, it stayed offered.

#### An ask's time

Node 22, 200 distinct asks, uncached: the console word, median 0.45 ms, p95 0.90 ms, max 2.71 ms (one run).

#### Planted defect

`shell/test/console-verdict.test.mjs`, "a host that decides the verdict line itself is caught". The planted copy says "Verified" for every holo the launch verdict kernel verified. A Hologram archive is then drawn as `'Verified: 3 of 3 vectors pass. It claims no signer. It may run.'` with state `good`, where the model says it does not run, with state `bad`. The real host passes, 5 of 5, over a page kept in memory.

#### In browsers

- `csp.browser.test.mjs`: 15 of 15 pass (Chromium, Firefox, WebKit) after the change to `desk-kernel.mjs`. This run is the coordinator's. Before the change, 13 of 15 passed: the console page in Chromium and Firefox reported the refused WebAssembly.

#### Not verified

- `browser.test.mjs`, the console's own browser test, is left to CI.
- An ask's time in a browser.

## Step 3c: GPU surfaces

**No surface needs the GPU path today, so the `render/` crate is not built.** After two cheaper changes to the DOM renderer, every size step 1a measured, and a 10,000-line terminal scroll, keeps p95 at or under 2 ms in Chromium, Firefox and WebKit, against the 8.3 ms budget. The GPU path's own bar (p95 at least two times better than the DOM's) has nothing left to win where the DOM is already under a quarter of the budget.

What changed in `shell/surface-render.mjs`:
- **A redraw of the same tree touches only what changed.** The renderer keeps the six fields it last drew of each element. When a draw has the same ids, parents and components in the same order, it checks and touches only the elements whose text, variant or action differ (`checkFields`, split out of `checkSurface` in `shell/surface.mjs`). It reads no DOM and places nothing. Before, every redraw checked the whole surface and read and placed every node. No per-element blake3 κ is computed: hashing 10,000 elements per draw costs more than comparing their fields, and the fields are what the κ would address.
- **A list of more than 1,000 rows is drawn only where it is seen.** It draws the rows in view, 20 either side, and any row holding the focus or either end of the selection. Each run of rows not drawn becomes one `aria-hidden` spacer of their height, so the list keeps its full height and scroll. A scroll redraws only that list's rows in the next frame; a row that stays is never moved, so focus, selection and an IME composition in it survive. Drawn rows carry `aria-setsize` and `aria-posinset` for the whole list. No surface Hologram has today holds a list that long, so they draw exactly as before.

Method: `bench/native/render.mjs` (raw results: `bench/native/render.json`), as in step 1a, with each size drawn into a fresh container. Two sizes are new: the 10,000-row list with every change made to a row in view, and a 10,000-line terminal in a 600 px pane scrolled a screen at a time, timing the renderer's redraw and the layout that follows. "Before" is the renderer at `origin/main` `bf2472ca`, served by the same bench (`SURFACE_RENDER`); "after" is commit `23c995cc`. One run per engine of 50 changes or 50 scrolls each, not section 9's 20 repetitions. Paint is not in the timing, as in step 1a. Local run, 2026-12-08, Windows 11 Home, AMD Ryzen AI Max 390, 28 GB, Playwright's headless builds. Firefox and WebKit round to the millisecond.

One change (or one scroll), median / p95 in ms, before → after:

| Engine | AiSettingsSurface | 1,000 rows | 10,000 rows | 10,000 rows, change in view | Terminal, 10,000 lines, scroll |
|---|---|---|---|---|---|
| Chromium 141 | 0.2 / 0.9 → 0.1 / 0.3 | 0.6 / 1.4 → 0.2 / 0.4 | 10.1 / 16.4 → 0.1 / 0.2 | 11.6 / 15.1 → 0.1 / 0.2 | n/a → 0.8 / 1.4 |
| Firefox 142 | 0 / 1 → 0 / 1 | 1 / 2 → 0 / 1 | 7 / 12 → 0 / 1 | 7 / 10 → 0 / 1 | n/a → 1 / 2 |
| WebKit 26 | 0 / 1 → 0 / 1 | 1 / 3 → 0 / 1 | 11 / 17 → 0 / 1 | 7 / 10 → 0 / 1 | n/a → 2 / 2 |

First draw of the 10,000-row list, before → after: Chromium 91 → 12 ms, Firefox 78 → 13 ms, WebKit 462 → 21 ms, with 51 of its 10,002 elements drawn. The old renderer draws every line of the terminal, so a scroll draws nothing and has no renderer time to compare.

How it is held (`shell/test/surface-long.browser.test.mjs`, each engine, under the shell's Trusted Types policy):
- the ARIA snapshot of a 2,000-row list's drawn rows equals the snapshot of the same rows drawn as a plain short list, before and after a scroll that holds a row out of the window;
- a focused button keeps its node and the focus when scrolled far away, and Enter still sends its action;
- a selection keeps its text across a change and a scroll;
- an input keeps its node, the focus, the composed text and the caret through a redraw and a scroll in the middle of a composition, with no blur. Chromium composes through CDP's `Input.imeSetComposition`. Firefox and WebKit have no IME a test can drive, so there the composition events are dispatched and the text typed between them;
- a fast redraw still refuses a change the catalogue does not allow, and draws none of it.

Planted defects, each run in Chromium and restored: no row held for the focus (fails "the focused row stays drawn"), spacers not `aria-hidden` (fails the ARIA comparison), changed fields not checked (fails the refusal). `shell/test/surface.browser.test.mjs` passes unchanged in all three engines.

Which surface would need the GPU path: one whose rows are not uniform DOM text. Candidates are a terminal that draws per-cell colour and glyph runs at 120 Hz, where one line becomes hundreds of spans, or a canvas-like surface (a minimap, a waveform, a large table scrolled horizontally and vertically at once). Neither exists in Hologram today. When one does, it is measured with this bench first, and moves only if it misses 8.3 ms.

Not verified here:
- Section 9's 20 repetitions with fresh profiles; this is one run per engine on one machine, and no CI run.
- Paint and compositing time; the timings stop at layout.
- Rows of different heights. The window assumes the average height of the drawn rows, and the 20-row overscan absorbs the difference. A list with very uneven rows may show a short blank before the next frame fills it.
- Tab past the last drawn row and the browser's find-in-page reach only drawn rows. A screen reader hears the whole list's size from `aria-setsize`, but can only walk the drawn rows. These are the usual limits of drawing only what is seen, and apply only to lists over 1,000 rows.
- A real IME in Firefox and WebKit.
- The Qortara and prism-code checks named in `AGENTS.md`; neither CLI is installed on this machine.
