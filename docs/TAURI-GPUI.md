# The model-centric runtime: measurements

Results of `docs/prompts/TAURI-GPUI-PROMPT.md`, Phase 1. Every number is named with its method, its machine and its commit. A number not yet measured is said to be missing, not estimated.

Machine for local runs: Windows 11, the owner's desktop, 2026-12-06. Single runs of the command, or 20 runs where stated.

## Step 1a: the baseline, first rows

### The live tier's WebAssembly

The runtime kernel's guest (`blake3:10c4ee3a…`, 103,837 bytes) is prism-code's evaluator with the model's program attached. It was measured by `tools/bench/native/guest.mjs` (raw results: `tools/bench/native/guest.json`). Each operation ran 20 times from a cold copy of the bytes, and the request asked was `appwindow self yes`. Times are in milliseconds, median / p95.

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
- **`hosts/web/kernel.mjs` makes a fresh instance for each request it has not answered before.** So in WebKit each new decision costs about 16 ms. Reusing an instance, or a pool of them, removes that, and compiling the evaluator once removes the 15 ms per edit (step 1c).

### Edit to checked model

`npx prism-code@0.11.14 check`, a cold run and then a check after a one-word change to a text in a surface model. The edit changed "Undo all" to "Undo alX" in `model/foundation/interface/app/src/AgentsChangesSurface.lex.tex` and was then restored.

| Workspace | Modules, theorems | Semantic snapshot | Whole check | Wall time including `npx` |
|---|---|---|---|---|
| `ui/` cold | 15, 9 | 297 ms | 5,289 ms | 17.8 s |
| `ui/` after the edit | 15, 9 | 297 ms | 5,010 ms | 8.0 s |
| `runtime/` (this branch's model) | 32, 116 | 1,203 to 1,549 ms | 9,342 to 12,232 ms | not taken |
| `runtime/` build (977 vectors replayed) | 32, 116 | 1,203 ms | 470,722 ms | 7 min 55 s |

That table is the CLI's path: every `npx prism-code check` is a new process, which opens Lean's kernel (about 2.5 to 3 s, even resumed from its kept image) and LexLean before it reads the model. The live loop does not take that path.

### Edit to checked model, in a kept process

The same model and edit, with prism-code's own steps called in one Node process (`lexlean-wasm.mjs` `wasmSnapshot`, then `model-prove.mjs` `modelProve` on a kernel opened once), which is what the tab's kept toolchain worker does (`hosts/web/toolchain.mjs` `keep`, `hosts/web/toolchain-job.mjs` `warm`):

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

`tools/bench/native/render.mjs` (raw results: `tools/bench/native/render.json`). `hosts/web/surface-render.mjs` draws a surface once, then 50 times changes one element's text and draws again, each timed with the layout that follows. Times are in milliseconds; Firefox and WebKit round to the millisecond.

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

`desktop-bench.yml` (`tools/bench/native/desktop.mjs`), run 47819066307 at commit `998888b4`, 2026-12-07, on GitHub's hosted runners. Each app was started 20 times, alternating the two, and both showed https://gethologram.ai/agents.html over the network.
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

The list is `hosts/desktop/parity.json`. Two tests hold it:
- `hosts/web/test/tauri-parity.test.mjs` (node) reads the app as built: `tauri.conf.json`'s capabilities and `withGlobalTauri`, and `main.rs`'s commands and plugins. Everything that reaches the page must be listed with its tab form. No shell module may reach for Tauri unless the list names its fallback.
- `hosts/web/test/tauri-parity.browser.test.mjs` opens a plain page in Chromium, Firefox and WebKit with no Tauri present. It checks each tab form there. Where an engine lacks a form, the page must give the listed refusal by name.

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

Step 2d's commands are under `commands`, each held to the `machine` entry and its tab form above, and granted by `capabilities/machine.json` to Hologram's own page alone. The core decides nothing about them: every call names its window and hologram-hv's proved policy answers it (`machine.grant`, `machine.busy`, `machine.call`, `machine.failed`). A machine is kept by κ: the core records its base, its last sleep and the backend that slept it, wakes it from that sleep on the next start, and never offers one backend's sleep to another. `machine_look` returns the changed 64-pixel tiles as bytes, the plugin being the one caller of `look` for a machine. hologram-hv is pinned by commit; its engine runs on Linux with KVM and on Windows with the Windows Hypervisor Platform (hologram-compute PR 202, backend `whp`; a WHP sleep is never offered to KVM, or the reverse), and elsewhere each call is refused as `machine.failed` with the reason. The page's side is `hosts/web/machine-native-display.mjs`: `startNativeMachine` gives the interface `startMachine` gives the tab, its display hands `attachDisplay` the changed tiles as whole rows, and the console reaches the page as the guest writes it. The engine word comes from the core (`machine_list`), never from the page, and the app offers no emulator.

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

## Bench of the bundled Tauri app, 2026-12-30

`desktop-bench.yml` run [52741137663](https://github.com/Hologram-Technologies/Hologram/actions/runs/52741137663), 8 starts, GitHub-hosted runners, merge commit `da3d4c64`. The app now carries the shell release and serves it by κ. Raw record: `tools/bench/results/2026-12-30-desktop-app.json`. These figures are not the #169 table: that bench opened the live site.

| OS (runner, web view) | Installer | Installed | Cold first paint | Cold page loaded | Warm page loaded | Memory | Idle CPU |
|---|---|---|---|---|---|---|---|
| Windows Server 2025 (`win25-vs2026`, WebView2 158.0.4370.61) | 27.18 MB | 30.57 MB | 1,239 ms | 1,254 ms | 1,254 ms | 950.7 MB private | 0% |
| macOS 26.7.3 (`macos26`, WebKit 21624.5.1.11.3) | 53.89 MB | 58.05 MB | 1,059 ms | 6,371 ms | 6,411 ms | 1,393.8 MB RSS | 0.4% |
| Ubuntu 24.04.5 (`ubuntu24`, WebKitGTK 2.52.6) | 100.40 MB | 266.14 MB | unmeasured | 2,421 ms | 1,029 ms | 1,131.4 MB PSS | 340.8% |

Start timeline medians, milliseconds from `run`:

| OS | setup | window built | page started | page finished | files served | bytes served | check |
|---|---|---|---|---|---|---|---|
| Windows | 6 | 414 | 432 | 648 | 118 | 8.7 MB | 34 ms |
| macOS | 217 | 490 | 1,811 | 6,354 | 190 | 56.8 MB | 115 ms |
| Linux | 252 | 659 | 1,504 | 1,709 | 117 | 8.1 MB | 53 ms |

Not done, said plainly:
- **Start is slower than Electron on all three OSes,** 1.7 to 3.6 times to page loaded. The core now writes its own start timeline (`HOLOGRAM_BENCH`), so the next bench names where the time goes.
- **Memory is under half of Electron's on macOS only.**
- **The native machine runs on Linux with KVM and on Windows with WHP only.** Windows needs Windows Hypervisor Platform turned on (the refusal says so); its pointer delay and wake on first touch are not measured or done yet. macOS has no engine. Elsewhere the app refuses by name. The first start fetches and imports the published image (release linux-image-1a0b8a37); it has not yet been run end to end in the app on a real hypervisor.
- **The installers are unsigned:** SmartScreen and Gatekeeper warn on first open, and there is no updater. Both need the owner's signing identities (decision T6).
- **Phones:** the core builds for Android and iOS, but no signed phone app is released.

## Step 3c: GPU surfaces

**No surface needs the GPU path today, so the `render/` crate is not built.** After two cheaper changes to the DOM renderer, every size step 1a measured, and a 10,000-line terminal scroll, keeps p95 at or under 2 ms in Chromium, Firefox and WebKit, against the 8.3 ms budget. The GPU path's own bar (p95 at least two times better than the DOM's) has nothing left to win where the DOM is already under a quarter of the budget.

What changed in `hosts/web/surface-render.mjs`:
- **A redraw of the same tree touches only what changed.** The renderer keeps the six fields it last drew of each element. When a draw has the same ids, parents and components in the same order, it checks and touches only the elements whose text, variant or action differ (`checkFields`, split out of `checkSurface` in `hosts/web/surface.mjs`). It reads no DOM and places nothing. Before, every redraw checked the whole surface and read and placed every node. No per-element blake3 κ is computed: hashing 10,000 elements per draw costs more than comparing their fields, and the fields are what the κ would address.
- **A list of more than 1,000 rows is drawn only where it is seen.** It draws the rows in view, 20 either side, and any row holding the focus or either end of the selection. Each run of rows not drawn becomes one `aria-hidden` spacer of their height, so the list keeps its full height and scroll. A scroll redraws only that list's rows in the next frame; a row that stays is never moved, so focus, selection and an IME composition in it survive. Drawn rows carry `aria-setsize` and `aria-posinset` for the whole list. No surface Hologram has today holds a list that long, so they draw exactly as before.

Method: `tools/bench/native/render.mjs` (raw results: `tools/bench/native/render.json`), as in step 1a, with each size drawn into a fresh container. Two sizes are new: the 10,000-row list with every change made to a row in view, and a 10,000-line terminal in a 600 px pane scrolled a screen at a time, timing the renderer's redraw and the layout that follows. "Before" is the renderer at `origin/main` `bf2472ca`, served by the same bench (`SURFACE_RENDER`); "after" is commit `23c995cc`. One run per engine of 50 changes or 50 scrolls each, not section 9's 20 repetitions. Paint is not in the timing, as in step 1a. Local run, 2026-12-08, Windows 11 Home, AMD Ryzen AI Max 390, 28 GB, Playwright's headless builds. Firefox and WebKit round to the millisecond.

One change (or one scroll), median / p95 in ms, before → after:

| Engine | AiSettingsSurface | 1,000 rows | 10,000 rows | 10,000 rows, change in view | Terminal, 10,000 lines, scroll |
|---|---|---|---|---|---|
| Chromium 141 | 0.2 / 0.9 → 0.1 / 0.3 | 0.6 / 1.4 → 0.2 / 0.4 | 10.1 / 16.4 → 0.1 / 0.2 | 11.6 / 15.1 → 0.1 / 0.2 | n/a → 0.8 / 1.4 |
| Firefox 142 | 0 / 1 → 0 / 1 | 1 / 2 → 0 / 1 | 7 / 12 → 0 / 1 | 7 / 10 → 0 / 1 | n/a → 1 / 2 |
| WebKit 26 | 0 / 1 → 0 / 1 | 1 / 3 → 0 / 1 | 11 / 17 → 0 / 1 | 7 / 10 → 0 / 1 | n/a → 2 / 2 |

First draw of the 10,000-row list, before → after: Chromium 91 → 12 ms, Firefox 78 → 13 ms, WebKit 462 → 21 ms, with 51 of its 10,002 elements drawn. The old renderer draws every line of the terminal, so a scroll draws nothing and has no renderer time to compare.

How it is held (`hosts/web/test/surface-long.browser.test.mjs`, each engine, under the shell's Trusted Types policy):
- the ARIA snapshot of a 2,000-row list's drawn rows equals the snapshot of the same rows drawn as a plain short list, before and after a scroll that holds a row out of the window;
- a focused button keeps its node and the focus when scrolled far away, and Enter still sends its action;
- a selection keeps its text across a change and a scroll;
- an input keeps its node, the focus, the composed text and the caret through a redraw and a scroll in the middle of a composition, with no blur. Chromium composes through CDP's `Input.imeSetComposition`. Firefox and WebKit have no IME a test can drive, so there the composition events are dispatched and the text typed between them;
- a fast redraw still refuses a change the catalogue does not allow, and draws none of it.

Planted defects, each run in Chromium and restored: no row held for the focus (fails "the focused row stays drawn"), spacers not `aria-hidden` (fails the ARIA comparison), changed fields not checked (fails the refusal). `hosts/web/test/surface.browser.test.mjs` passes unchanged in all three engines.

Which surface would need the GPU path: one whose rows are not uniform DOM text. Candidates are a terminal that draws per-cell colour and glyph runs at 120 Hz, where one line becomes hundreds of spans, or a canvas-like surface (a minimap, a waveform, a large table scrolled horizontally and vertically at once). Neither exists in Hologram today. When one does, it is measured with this bench first, and moves only if it misses 8.3 ms.

Not verified here:
- Section 9's 20 repetitions with fresh profiles; this is one run per engine on one machine, and no CI run.
- Paint and compositing time; the timings stop at layout.
- Rows of different heights. The window assumes the average height of the drawn rows, and the 20-row overscan absorbs the difference. A list with very uneven rows may show a short blank before the next frame fills it.
- Tab past the last drawn row and the browser's find-in-page reach only drawn rows. A screen reader hears the whole list's size from `aria-setsize`, but can only walk the drawn rows. These are the usual limits of drawing only what is seen, and apply only to lists over 1,000 rows.
- A real IME in Firefox and WebKit.
- The Qortara and prism-code checks named in `AGENTS.md`; neither CLI is installed on this machine.
