# Kernel words

Moved here from the top-level `README.md` on 2026-12-03, when the README was rewritten to lead with the product. The text and table below are that README's, unchanged except where a note says so.

The Holospace kernel decides every Holospace question in proved LexLean models, one request and one answer each. Browser hosts run it and hold no rules of their own. Note (2026-12-03): the old README named `holospace-shell` as a separate repository; the shell is now `shell/` in this one.

It is several Prism apps, each its own holo, so that a visit opens only what it needs. The Holospace kernel, in `app/`, decides what every visit needs before an app runs, and a host opens it with its page. The work kernel, in `work/`, decides the work inside a running holospace, and a host opens it only when one of its words is first asked. The runtime kernel, in `runtime/`, decides how Node workloads run (`NODE-DECISION.md`), and is opened the same way. Each answers the others' words `invalid`. Splitting changed no decision: each module, its theorems and its vectors moved whole.

Note (2026-12-03): the old README said three Prism apps. There are four: the agent kernel, in `agent/`, decides what an agent, a model call, a tool and the knowledge base may do, and is opened on demand like the work and runtime kernels (`hosts/web/kernels/kernel.json`).

## Routes, HK-01 to HK-22

This table stops at HK-22, as the old README did. The complete registers, with every claim and the theorems that prove it, are generated from each kernel's model: [`model/foundation/sandbox/CONFORMANCE.md`](../model/foundation/sandbox/CONFORMANCE.md) (HK-01 to HK-06, HK-16), [`model/compute/workspace/CONFORMANCE.md`](../model/compute/workspace/CONFORMANCE.md) (HK-07 to HK-15), [`model/compute/runtime/CONFORMANCE.md`](../model/compute/runtime/CONFORMANCE.md) (HK-17 to HK-22, HK-40) and [`model/foundation/agent/CONFORMANCE.md`](../model/foundation/agent/CONFORMANCE.md) (HK-23 and above).

| Route | Kernel | Holo | Decides |
| --- | --- | --- | --- |
| `verdict` | HK-01 `HolospaceLaunchVerdict` | Holospace kernel | whether an app is verified: seal, members, provenance, vectors, signature |
| `admission` | HK-02 `HolospaceAdmission` | Holospace kernel | whether bytes are taken under the name they were asked for |
| `isolation` | HK-03 `HolospaceIsolation` | Holospace kernel | whether one holospace may touch another's state |
| `gate` | HK-04 `HolospaceCapabilityGate` | Holospace kernel | whether a request is allowed, denied or asked, by grant |
| `lifecycle` | HK-05 `HolospaceLifecycle` | Holospace kernel | start, suspend, resume and terminate |
| `start` | HK-16 `HolospaceStart` | Holospace kernel | what a holospace opens on: the app it was asked for, the start page, a new project, or what was chosen on the start page |
| (identity) | HK-06 `HolospaceIdentity` | Holospace kernel | a holospace's identity bytes, from architecture and definition digest |
| `build` | HK-07 `HolospaceBuildLoop` | work kernel | whether a build replaces the running app, is kept, or must migrate |
| `workspace` | HK-08 `HolospaceWorkspace` | work kernel | whether a file operation is ok, a conflict, or refused |
| `ide` | HK-09 `HolospaceIdeBoundary` | work kernel | what Prism IDE may get from the holospace it was opened on |
| `imports` | HK-10 `HolospaceProgramImports` | work kernel | which of a program's declared imports it is linked to |
| `process` | HK-11 `HolospaceProcess` | work kernel | whether a process starts, and what is delivered, ended or ignored |
| `command` | HK-12 `HolospaceCommand` | work kernel | whether a command line runs a builtin, a program from the table, or nothing |
| `route` | HK-13 `HolospaceRouting` | work kernel | which build answers a request to a holospace's server |
| `line` | HK-14 and HK-15 `HolospaceLine` | work kernel | how a command line is read (its words, quotes, variables and operators) and grouped (each word an assignment, a word of the command or a redirection's file), or why it is refused |
| `blocking` | HK-17 `HolospaceBlocking` | runtime kernel | how a Node process waits on a synchronous call: Atomics when the page is isolated, else JSPI, else a request its service worker answers, else refused |
| `builtin` | HK-18 `HolospaceBuiltin` | runtime kernel | which path runs a workload: the in-tab Node runtime, a WebAssembly substitute for a native addon, the Linux guest, or refused |
| `semver` | HK-19 `HolospaceSemver` | runtime kernel | how two release versions compare for package resolution (eq, gt, gte, lt, lte, caret, tilde), as npm's semver does; a prerelease or build-tagged version is refused |
| `resolve` | HK-20 `HolospaceResolve` | runtime kernel | where a module specifier may resolve: never a URL, never outside the workspace, a built-in only when the runtime provides it, a package subpath only when its exports map names it, a `#` import only through its package's imports map |
| `tree` | HK-21 `HolospaceTree` | runtime kernel | what a tree from outside (a mount, a snapshot, a kept tree read back, a pulled object) may hold, entry by entry: never a name a file system does not hold, never deeper than 256 folders, never a link that leads out of the tree |
| `install` | HK-22 `HolospaceInstall` | runtime kernel | what a package install may take: asked before each fetch and after each tarball is hashed; only a registry range, over HTTPS from the registry's own host, for this platform, whose bytes match the registry's integrity; tampered bytes refuse the install; an optional package that cannot be had is skipped |

Each kernel is a template contract 2 workspace of its own: `model/foundation/sandbox/` for the Holospace kernel (HK-01 to HK-06 and HK-16), `model/compute/workspace/` for the work kernel (HK-07 to HK-15), `model/compute/runtime/` for the runtime kernel and `model/foundation/agent/` for the agent kernel. In each, `CONFORMANCE.md` lists every claim with the theorems that prove it, generated from its `model/ids.toml`.

What each proved statement does and does not cover, guarantee by guarantee, is in [`KERNELS.md`](KERNELS.md).

## Published

From the old README, unchanged: the `pages` workflow runs `build` and `verify` on every push and pull request. On `main`, it publishes the Holospace kernel at https://hologram-technologies.github.io/holospace/app.holo and the work kernel at https://hologram-technologies.github.io/holospace/work/app.holo, each with signed build provenance.
