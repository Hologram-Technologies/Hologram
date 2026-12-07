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

- The Electron desktop app's installer size, cold start and memory on each OS.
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
| The native machine (step 2d, not built yet) | the tab's emulator, `machine-app.mjs` `startMachine`, by the same label; much slower (Debian boots in 39 s against 4.35 s native, workload 217 to 289 times slower) | yes | yes | yes |
| Commands the page can invoke in the core | none: no capability names the page, and `withGlobalTauri` is off | - | - | - |
| The `opener` plugin | the core's own; the page cannot reach it | - | - | - |

Planted defects, each caught by the node test: an unlisted command (`machine_wake`), an unlisted capability, an unlisted plugin (`sql`), a shell module reaching for `__TAURI_INTERNALS__` without a fallback, and a tab form naming an export that does not exist.

Found while writing the test: in a browser that gives a page no microphone, `openMicrophone` failed with an unnamed `TypeError`. Now it refuses as `voice.microphone`.

When step 2d lands, the `machine` plugin's commands go under `commands` with the tab form above. `machine-native.mjs` (#143) is already listed as a host module, with its fallback to the emulator.
