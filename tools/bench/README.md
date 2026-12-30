# bench

The desktop app is measured by `tools/bench/test/desktop-app.mjs` (sizes, cold and warm start, first paint, memory, idle CPU, the core's `HOLOGRAM_BENCH` timeline) on GitHub's hosted runners (`.github/workflows/desktop-bench.yml`). Pull requests that touch the app build base and head in the same job and start them alternately (`tools/bench/test/desktop-compare.mjs`); `tools/bench/test/desktop-gate.mjs` refuses a size or time regression past the margins in `tools/bench/test/desktop-margins.json`. The earlier Tauri-against-Electron start and memory method stays in `tools/bench/native/desktop.mjs`. The committed record of the 2026-12-30 hosted run is `tools/bench/results/2026-12-30-desktop-app.json`.


The same steps, measured on StackBlitz WebContainers and on Holospace, in Chromium, Firefox and WebKit (Playwright,
headless), each run in a fresh browser so no cache carries over. This is how `docs/WEBCONTAINERS-PARITY.md` says
"faster": by a number anyone can rerun here, never by a claim.

```
node tools/bench/run.mjs webcontainers 3      # @webcontainer/api 1.6.4, on a cross-origin isolated page
node tools/bench/run.mjs holospace 3          # hosts/web/api.mjs, on a page with no isolation headers (run `node hosts/web/bundle.mjs` first)
node tools/bench/run.mjs <page> <runs> chromium,firefox   # a subset of engines
```

Each run writes `tools/bench/results/<date>-<page>.json`: every run's steps and facts, the median of each step per engine,
the engine versions and the machine. Results are measurements on one machine, not benchmarks: run on a quiet machine,
and say the machine, the network and the number of runs whenever a number is quoted.

- `fetch.mjs` takes `@webcontainer/api` from npm, held to the integrity npm states for its tarball, into `.cache/`.
  Nothing of it is committed or shipped; WebContainers' terms let a prototype or a measurement use it without a
  commercial licence.
- `serve.mjs` serves the pages, the cached API and the shell; isolated (COOP and COEP), except under `/plain/`.
- `pages/project.mjs` is the project both measure: the smallest Vite app, Vite pinned.
- `pages/webcontainers.mjs` and `pages/holospace.mjs` are the two sides. A step Holospace cannot do yet is `null`
  and named in `facts.missing`.

WebContainers loads its runtime from `https://stackblitz.com/headless` in a frame (the package's `iframe-url.js`), so
its measurements include StackBlitz's servers and the network to them. Holospace's include no server.
