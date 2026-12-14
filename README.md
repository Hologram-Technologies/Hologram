# Hologram

[![pages](https://github.com/Hologram-Technologies/holospace/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/Hologram-Technologies/holospace/actions/workflows/pages.yml)
[![shell test](https://github.com/Hologram-Technologies/holospace/actions/workflows/shell-test.yml/badge.svg?branch=main)](https://github.com/Hologram-Technologies/holospace/actions/workflows/shell-test.yml)

AI editors write code and hope the tests catch what is wrong. Cursor, the one this project measures itself against, also passes every request through its own servers ([docs/CURSOR-PARITY.md](docs/CURSOR-PARITY.md), section 2).

Hologram is an AI-first IDE that runs whole in one browser tab, with no backend of ours. Its agent does not edit code. It edits a model of your app, written in LexLean (a language whose claims Lean can prove), and Lean's kernel (the small program that checks a proof) judges that model in the tab before anything is shown. Code is derived from the model and is never edited by hand or by an agent.

To see it, open [the published page](https://gethologram.ai/space.html) and choose New Project. Nothing is installed.

Status: early, and not a product yet. What is proved, tested, measured and not done is kept apart [below](#status).

On the name: the product is Hologram and its IDE is Holo Build. This repository is still named `holospace`, and the code, the page and the older documents say Holospace. The repository will be renamed. The site is published at https://gethologram.ai/, which does not change with the repository's name; its GitHub Pages address, https://hologram-technologies.github.io/holospace/, redirects there.

[Try it](#try-it) · [Why it is different](#why-it-is-different) · [How it fits together](#how-it-fits-together) · [Check and build](#check-and-build-this-repository) · [Measured](#measured) · [Status](#status) · [Where things are](#where-things-are) · [Security and governance](#security-and-governance) · [Licence](#licence)

## Try it

In the tab, with nothing installed:

1. Open <https://gethologram.ai/space.html>.
2. Choose New Project. Holo Build opens on an empty workspace.
3. Open its Terminal and type `prism-code init`.

The starter app's files appear and its model, `app/src/App.lex.tex`, opens. The status bar reads `1/1 proved · 1/1 examples`: Lean's kernel proved the model's one theorem in your tab. From there `prism-code check`, `build`, `verify` and `run` are the verbs you would type on a machine; [shell/README.md](shell/README.md) lists where the two differ. Seen on the published page on 2026-12-03, in one Chromium browser on Windows.

The site's root, <https://gethologram.ai/>, opens the kernel console today: open any `.holo` (a Prism app, one self-verifying archive), list the registered apps, or boot Linux in the tab.

On your own machine, with Node.js 22 or later, the same toolchain starts a new Prism app:

```
npx prism-code@latest init my-app
```

It writes the template and prints the next commands. Run on 2026-12-03 with prism-code 0.11.14 on Windows.

## Why it is different

**The agent writes the model, not the code.** In a Prism project, an agent may write only the model: the files the project's build reads. What is derived from the model, builds and generated clients under `.prism/`, is written only by the pinned toolchain. This is a rule of the agent kernel (`HK-71`), proved by Lean's kernel, and asked before every write an agent makes. An open pull request ([#38](https://github.com/Hologram-Technologies/holospace/pull/38)) narrows the rule to LexLean modules alone; it has not landed.

**Hologram itself is held to the same rule.** Every Hologram-native feature and app is written in LexLean, and any code that runs is a projection of its model ([GOVERNANCE.md](GOVERNANCE.md), rule G1). That is not yet true of all of it: the hand-written code still on main is counted by a gate that lets the count only fall.

**Code is derived.** From a verified app, the toolchain in the tab generates typed clients in JavaScript with TypeScript declarations, Rust and Python. Each calls the one program the model was built and proved into; none restates its logic. Turning a model itself into certified Rust exists in LexLean but needs native Lean, so it does not run in the tab: the owner decided it will run in GitHub Actions on the person's own repository, with the tab replaying the result. Neither is wired yet. Until then the editor labels every file under `.prism/` "not projected", and a generated client "bindings". LexLean has no Java or TypeScript target. See [docs/CURSOR-PARITY.md](docs/CURSOR-PARITY.md), section 15.

**The rules are proved.** The shell holds no rules of its own. Whether an app is verified, what an agent may write, where a request may go: each is one question to a kernel, and each kernel is a LexLean model whose theorems Lean's kernel proved. What is proved is the rule. That the JavaScript does what an answer says is tested, not proved.

**Nothing in the middle.** The page is static files, and there is no backend of ours. The agent loop, the index and the store live in the tab. An agent's request goes only to a host you granted, and a kernel decides each one (`HK-23`, `HK-25`). Your key is sealed in a worker and attached only to its provider's host (`HK-24`).

**Every part has one name.** Kernels, apps, toolchain files, builds and saved work are each named by the BLAKE3 hash of their bytes, and bytes that do not match their name are refused. A result computed once for the same inputs is kept and reused under that name.

## How it fits together

```mermaid
flowchart LR
  subgraph tab["One browser tab"]
    ide["Holo Build<br/>the IDE, in its own frame"]
    page["Shell<br/>page, workers, service worker"]
    kernels["Kernels<br/>proved LexLean models"]
    tool["Toolchain worker<br/>prism-code, LexLean, Lean's kernel"]
    store[("Store<br/>every object under its BLAKE3 name")]
    view["Your app<br/>in a sandboxed frame"]
  end
  out["Model provider or registry<br/>you chose"]
  ide -- "every call" --> page
  page -- "one question, one answer" --> kernels
  page --> tool
  page --> store
  tool --> store
  page --> view
  page -. "only where a kernel allowed" .-> out
```

In words: the shell (`shell/`) is the page. The IDE and your running app each sit in a frame and ask the shell for what they need. Before the shell acts, it asks a kernel. There are four kernels, each a Prism app of its own: the Holospace kernel (`app/`, opened with the page), and the work, runtime and agent kernels (`work/`, `runtime/`, `agent/`, each opened when one of its words is first asked). The toolchain that checks and builds a model runs in a worker as WebAssembly. Everything kept is in the browser's own storage, under its hash.

Holo Build is a build of Prism IDE, a VS Code workbench from [UOR-Foundation/prismpm](https://github.com/UOR-Foundation/prismpm); `shell/ide.json` pins the build this page loads by its BLAKE3 name.

## Check and build this repository

Node.js 22 or later is all it needs. LexLean and Lean's kernel run inside `prism-code` as WebAssembly, with no container, server or host toolchain. Run these at the root for the Holospace kernel, and in `work/`, `runtime/` and `agent/` for the others.

```
npx prism-code@0.11.14 check --json    # the model checks, every theorem is proved, the contract holds
npx prism-code@0.11.14 build --json    # check, then write the kernel's .holo and replay its vectors
npx prism-code@0.11.14 verify --json   # prove again, require the .holo to be the build of the model, replay every vector
```

The shell's own tests:

```
cd shell
npm run collect        # fetch the apps the compatibility test opens, by hash
npm test               # kernels, open path, store, toolchain, agent
npm run test:browser   # Chromium, Firefox, WebKit (needs Playwright installed globally)
```

What was run for this README, on one Windows desktop on 2026-12-03, at commit `8d53f20`:

| Command | Result |
| --- | --- |
| `check`, at the root | passed: 67 of 67 theorems proved, 7 claims, 21 s |
| `build`, at the root | passed: 93 of 93 vectors replayed, 44 s |
| `verify`, at the root | passed when run alone, 20 s. Run beside `npm test` it failed once, out of memory |
| `check`, `build`, `verify` in `work/`, `runtime/`, `agent/` | not run here; the `pages` workflow runs them on every push and pull request |
| `npm test`, in `shell/` | 844 tests: 810 passed, 31 skipped, 3 failed. `npm run collect` was not run first, which the compatibility test needs. Of the other two, one fetched a toolchain file that did not match its hash and refused it (`toolchain.altered`), and one, the comparison with `npx prism-code`'s reports, failed an assertion. The machine's disk was nearly full during the run, which may be why; neither was looked into further |
| `npm run test:browser` | not run here |

On `main`, the `pages` workflow publishes the shell as the site, with each kernel's `.holo` beside it and signed build provenance.

## Measured

These are measurements on one Windows desktop, not benchmarks. Each row names its date and its source, which gives the method, the spread and what was not measured.

| What | Chromium | Firefox | WebKit (Playwright's) | When, where |
| --- | --- | --- | --- | --- |
| The shell, on a returning visit | 74 ms | 217 ms | 167 ms | 2026-11-21, [shell/README.md](shell/README.md#latency-budgets-measured) |
| The shell, on a first visit | 4,200 ms | 1,081 ms | 812 ms | the same |
| A model edited, to Lean's kernel's verdict | 298 ms | 1,139 ms | not measured in this form | 2026-12-03, [shell/README.md](shell/README.md#edit-to-verdict-measured-and-held) |
| `check` of an unchanged project (`npx prism-code` on the same machine: 4.8 s) | 0.12 s | 0.56 s | 1.1 s | 2026-12-01, [shell/README.md](shell/README.md#a-check-or-build-already-done-and-one-made-ahead) |

The target for an edit to its verdict is 1,000 ms in every engine. It is met in Chromium and not yet in Firefox.

## Status

| | What | Where |
| --- | --- | --- |
| Proved | The kernels' rules, by Lean's kernel on every check. Each claim names its theorems. | `CONFORMANCE.md` at the root and in `work/`, `runtime/`, `agent/`; [docs/KERNELS.md](docs/KERNELS.md) |
| Tested | That the shell does what a kernel answers. The IDE, the agent, Node and npm in the tab, in Chromium, Firefox and Playwright's WebKit. | `shell/test/`; [docs/CURSOR-PARITY.md](docs/CURSOR-PARITY.md), [docs/WEBCONTAINERS-PARITY.md](docs/WEBCONTAINERS-PARITY.md), [docs/RAG-ANYTHING.md](docs/RAG-ANYTHING.md) |
| Measured | Speed, on one machine. Reported, never asserted. | [Measured](#measured) |
| Not done | See the limits below. | [shell/README.md](shell/README.md#known-limits) |

Known limits:

- **Safari.** The home is now tested in Safari on a Mac in CI: it opens, loads with no error, and takes typing in the message box. Phones are not tested. The rest of the browser suite runs in Playwright's WebKit, not Safari. In WebKit the toolchain cannot keep a worker open between jobs, so an edit waits longer; Vite with React did not pass; and on Windows, Lean's kernel ran out of memory in about half the runs of the latency test.
- **A first visit is heavy.** The first `check` or `build` fetches about 6 MB (LexLean, prism-code, Lean's kernel) and works offline only after that. No budget is set for a first visit.
- **Projection.** Typed clients are generated in the tab. Certified Rust from a model is not: it needs native Lean, and the GitHub Actions run that will build it, with the tab replaying its bundle, is not wired yet.
- **"Verified" is about bytes.** An app is verified when its bytes are the published ones, agree with their own record and answer their own vectors. That says nothing of whether its program follows its model.
- **Models.** Hologram trains none. It calls a provider with your key, or a pinned open model in the tab.
- **Owner policy.** The review process and the security reporting channel are not established ([below](#security-and-governance)).

## Where things are

| Path | What |
| --- | --- |
| `shell/` | The page, its workers and its tests. [shell/README.md](shell/README.md) says what each file does and what is not done. |
| `app/`, `model/`, `features/` | The Holospace kernel: its model, its claim register and one scenario per claim. |
| `work/`, `runtime/`, `agent/` | The other three kernels, each a workspace of the same shape. |
| `docs/` | The design. Start with [docs/KERNELS.md](docs/KERNELS.md) (what is proved) and [docs/KERNEL-WORDS.md](docs/KERNEL-WORDS.md) (which kernel answers which word). |
| `AGENTS.md` | The rules every change follows, R1 to R6. |

To change something, read [AGENTS.md](AGENTS.md) first: a capability starts as a registered claim and a scenario, the model is its one source, and `prism-code check` is the gate.

## Security and governance

[SECURITY.md](SECURITY.md) records the private reporting channel, the response process and the supported versions as NOT_ESTABLISHED. Do not put the details of a vulnerability in an issue.

[GOVERNANCE.md](GOVERNANCE.md) names the accountable owner. The review process and the authority to change policy are NOT_ESTABLISHED there.

## Licence

MIT or Apache-2.0, at your option. See [LICENSE](LICENSE). Vendored and redistributed parts keep their own licences, listed at the end of [shell/README.md](shell/README.md#licence).
