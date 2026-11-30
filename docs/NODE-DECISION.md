# Node decision

2026-11-30. Proposed; replaces the 2026-11-20 decision below. Ratification is an open owner action (`docs/qortara/governance-actions/webcontainers-parity-decisions.json`), because the accountable owner is NOT_ESTABLISHED in `GOVERNANCE.md`.

## Answer

Holospace ships a Node.js runtime that runs in the tab, on the browser's own JavaScript engine.
The Linux guest stays, as the fallback for what that runtime cannot run.
Which path a workload takes is a decision, so it is a kernel word (`builtin`, in the runtime kernel), not ad hoc code.

## Why it changed

The goal is now a drop-in replacement for StackBlitz WebContainers (`@webcontainer/api`), whose whole value is running Node.js projects in a tab: `npm install`, Vite, Next.js, Express. That needs Node, so a Holospace without Node cannot meet it.
The guest cannot be the main path. Measured on 2026-11-20 (`ARCHITECTURE.md`): 9.4 MIPS in Chromium and 2.9 in Firefox while booting, 17 to 55 s to a cold prompt. Node and npm on that interpreter would take seconds to minutes per command.
The browser's engine compiles JavaScript to machine code. A runtime that hands user code to it, and implements Node's built-in modules over Holospace's own file system, processes and ports, runs at the speed WebContainers does.
The 2026-11-20 objection still holds for the thin shim it measured (38.9% of Node-only extensions reached): a shim is not enough. The runtime must cover synchronous `fs`, child processes and loopback sockets, which that shim lacked.

## Rule

A workload runs on the in-tab runtime when it is JavaScript or WebAssembly and uses only what the runtime provides.
A native addon runs as its WebAssembly substitute when the runtime kernel names one (esbuild-wasm for esbuild, for example).
Anything else (native binaries, non-JavaScript tools) goes to the Linux guest, or is refused with a typed reason when no guest can run it.

## Duplication to remove

One Node runtime only. The in-tab runtime replaces the planned thin Prism Node layer and the `node-exthost.js` extension host. Prism IDE runs Node-only extensions on it.

## The decision of 2026-11-20, superseded

Holospace did not replace Node.js: a thin Node layer would stay in PrismPM beside Prism IDE, and the Linux guest would take everything the thin layer could not run. The rule then: the thin layer for `fs`, `path`, `events`, `util`, `buffer`, `http` over `fetch`, or a fork of its own JavaScript; the guest for native modules, non-JavaScript child processes, raw sockets and install scripts. Not measured then, and still not: Node start-up and `npm install` in the guest.
