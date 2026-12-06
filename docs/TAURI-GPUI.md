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

What this means:
- **The proofs dominate an edit, not WebAssembly.** The model's semantic snapshot, which is all the live tier needs to make its guest, takes 0.3 s for the UI models. Proving takes the remaining 4.7 s, and the edit re-proves all 9 theorems, including those it cannot have touched.
- **So rule 3 of the brief's section 6.0 takes its two-step form now.** The live projection runs as soon as the model elaborates, marked `unproved`, and becomes `proved` when its theorems pass.
- **Edit to running UI under a second, and then near the 15 ms the LexLean sessions measured for a small model, needs two things not yet pinnable:**
  - LexLean 0.5's kept `serve` process (issue 695);
  - per-declaration proof (PR 692).

## Still missing from step 1a

- The Electron desktop app's installer size, cold start and memory on each OS.
- The DOM surface renderer's frame times on the dense surfaces.
- The Electron app launch.
- Hologram's Linux machine on each OS, in the tab and native.
- Making κ_live itself in the tab (`encodeProgram` and `linkGuest`). The build log says only "nothing is compiled".
