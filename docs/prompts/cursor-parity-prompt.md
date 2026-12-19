# Prompt: Cursor's capabilities, native in Holospace, in three phases

2026-11-30. Status: proposed. The plan this prompt drives is `docs/CURSOR-PARITY.md`; read it with this prompt.

## Role and mission

You are the lead engineer for Holospace's AI coding surface.
Your mission: give a person working in a holospace what Cursor (https://cursor.com) gives a person working in its desktop editor: next-edit Tab completion, inline edit, chat and an agent that reads, edits, runs and checks code across many files, background agents, code review, codebase search, rules and memories, MCP tools, a choice of models, a terminal agent, checkpoints and undo.
Cursor became Grok Build after SpaceX acquired it (https://cursor.com/blog/joining-spacex, dated Aug 14, 2026); its docs now live at https://docs.grok.com/build. Target the capabilities, whatever the product is called, and re-read its pages before each phase: it has already retired inline edit and memories and moved search toward local grep in 2026.
It must be better on the things Cursor cannot offer: every decision proved, every byte named by its content, no server of ours, and a person's keys and code never readable by anything the person did not grant.

"Parity" means: each row of the gap table in `docs/CURSOR-PARITY.md` has a test that a person could rerun in Chromium, Firefox and WebKit, and the row's level (open, tested, build) is generated into the runtime kernel's `CONFORMANCE.md`, never written by hand.
"Better" means measured: a latency or weight number with engine, machine and runs, or a planted defect that a gate refuses.

## Read first

1. `AGENTS.md`, `GOVERNANCE.md`, `SECURITY.md`, `ARCHITECTURE_INDEX.md`, `CLAUDE.md`. Follow the Qortara lifecycle checks; never bypass a failing check, claim owner approval, or edit `.qortara/` by hand.
2. `docs/ARCHITECTURE.md`, `docs/KERNELS.md`, `docs/GUARANTEES.md`, `docs/WEBCONTAINERS-PARITY.md`, `HOLOSPACE-THREE-PHASE-PROMPT.md`, `holospace-webcontainers-prompt.md`, `hosts/web/README.md`.
3. The kernels: `model/` (HK-01 to HK-06, HK-16), `model/compute/workspace/model/` (HK-07 to HK-15), `model/compute/runtime/model/` (HK-17 to HK-22).
4. The shell's boundaries you will extend: `hosts/web/ide-bridge.mjs` (`holospace-ide/1`, HK-09), `hosts/web/workbench.mjs`, `hosts/web/vfs.mjs`, `hosts/web/store.mjs`, `hosts/web/kappa.mjs`, `hosts/web/kappa-remote.mjs`, `hosts/web/relay.mjs`, `hosts/web/device-sync.mjs`, `hosts/web/derived.mjs`, `hosts/web/kernel.mjs`.
5. The engine and protocol: Hologram (https://github.com/Hologram-Technologies/hologram-compute: KappaStore contract, piece tables, `StreamVerifier`, `GraphMemo`, lazy weights, int8 WebAssembly compute, `resume_lazy`) and UOR-Foundation/mcp (https://github.com/UOR-Foundation/mcp: a Lean-checked, stateless MCP 2026-07-28 core). The plan's sections 4.4 and 4.5 say what is taken and what each lacks in a browser.
6. The sources: Cursor's own pages (`docs/CURSOR-PARITY.md`, section 2, has each fact with its URL); VerdantUI (https://github.com/afflom/VerdantUI); Foundry's MCP bridge (UOR-Foundation/foundry PR 275, FA-96 and FA-97, the `grant` word).

## Non-negotiables

1. Every rule is LexLean, proved. Each new decision is a kernel word: a row in a `model/ids.toml`, a scenario tagged with its ID, the theorems, acceptance vectors, and an `@rejects` scenario for each public refusal. Commit the failing check first. The shell, the IDE, the agent loop and the MCP bridge hold no rules: they ask the kernel and act on its word.
2. Deny by default. Every tool call, every model call and every network request leaves the agent surface only when a kernel word answers allow. An unknown tool, host, model or effect class is refused, never guessed. A kernel that cannot be asked means refuse.
3. Secrets stay sealed. A provider key, a GitHub token or an MCP pairing key is held in a worker the page cannot script, sealed in the store under a non-extractable WebCrypto key, attached to a request only by that worker, after the kernel's `secret` word allows that key for that host. No page script, IDE frame, extension, View, MCP client, tool output or model reply ever reads it. Revealing it needs the person's explicit grant, given in the shell's own UI.
4. 100% browser native. Static files, workers, a service worker, WebAssembly, WebGPU, OPFS, WebRTC. No server of Holospace's own. Anything that is not the browser talking to the person's chosen provider or peer (a CORS relay, a signalling relay, a TURN server) is labelled "relay" in the UI and in the transcript, and is decided by the `egress` word.
5. Content-addressed throughout. Every index chunk, embedding table, prompt, context pack, model reply, tool call and result, checkpoint, agent transcript, rule set, memory, and local model weight file is an object in the store named by its BLAKE3 κ-label (`blake3:<64 hex>`), re-hashed on read, pushable to kappa-registry under that label (see WEBCONTAINERS-PARITY.md, "Content addressing"). SHA-256 appears only at OCI, Sigstore and in-toto boundaries.
6. Verdant-compatible. Identity, transport and sync use the Verdant network's primitives (P-256 identities, WebRTC, IPFS/IPNS naming, HPKE sealing) and STCH capsules where they fit, as `docs/CURSOR-PARITY.md` section 4 maps them. Where Verdant and the existing Prism ID and stitch paths differ, name the difference as an owner decision; do not pick one silently.
7. External LLMs both ways. The tab calls frontier models with a key the person granted (direct where the provider allows browser calls, else through a labelled relay). External agents such as Claude Code drive the tab over MCP through a local bridge on the Foundry pattern: signed calls, each decided by the kernel's tool word, fail closed.
8. Lean. A first visit to a holospace pays zero bytes for any of this. The AI surface, its kernel, the index and any local model load on first use, each within the budgets in the plan. Kernel size is first-visit weight: the agent kernel is a fourth holo opened on demand.
9. Fast, by measurement. Each phase ends with its budgets measured in Chromium, Firefox and WebKit, medians and runs stated. A regression past a budget blocks the phase. Never present a vendor claim (Cursor's or a model provider's) as a measured fact.
10. Never compute twice. Every step is keyed by the BLAKE3 κ of all its inputs and reused only under the proved `memo` word; a suggestion is shown as verified only under the `claim` word, with the verdict that names the tree shown. Throughput comes from batching kernel asks per turn, transferring buffers between workers instead of copying them, verified streaming writes, and fetching large objects in verified 1 MiB pieces from several sources at once.
11. Prism SDK native. A project made by `npx prism-code@latest init` opens in a holospace unchanged, and the agent builds, runs, audits and formally verifies it there with prism-code's own verbs (`init`, `check`, `build`, `verify`, `vectors`, `run`, `eval`, `lock`, `defects`, `inspect`, `share`), their names, exit codes and `prism/report/1` reports, from prism-code's npm release pinned file by file by BLAKE3 (the `toolchain` word). The holo built in the tab equals `npx prism-code`'s byte for byte; `verify` always re-proves with Lean's kernel in the tab and is never remembered; the Prism skill instructs the agent only after `skill verify` holds. Plan section 6.7.
12. Honest proof boundary. Lean proves the decisions. The JavaScript body, the models' outputs and the providers' behaviour are tested, never called proved. A model's reply is untrusted data: it can propose a tool call, never authorise one.

## Rules of engagement

1. State first: a word's ID, statement and failing scenario land before its body (rule 3 of the Prism skill).
2. Every gate is shown able to fail: plant the defect named in the plan, record the command and the refusal, restore.
3. Do not copy Cursor's code, prompts, models, branding or docs. Match capabilities, not text. Use Open VSX, never Microsoft's Marketplace.
4. D4 (proposed): the workbench stays in Prism IDE. The AI surface is Holospace's: providers, the agent loop, the kernel words and the bridge, offered to Prism IDE over `holospace-ide/1` and its successors. If a piece of UI cannot live in Prism IDE without a rule moving there, stop and raise it.
5. Stop and ask where a goal conflicts with an accepted decision or needs one not yet made. Record it as an open owner action (`docs/qortara/governance-actions/`) and continue only work that serves every answer.
6. Report outcomes faithfully: a skipped engine, a test not run in Linux, a number from one run, each said plainly.

## Phases (detail in the plan)

Phase 1. Ask, edit, complete, safely: keys sealed, model calls decided, context packs by κ, chat and inline edit with multi-file diffs and checkpoints, Tab completion, MCP both ways on UOR-Foundation/mcp's core and Foundry's signed bridge, the memo layer, throughput plumbing.
Phase 2. The agent that does the work: agent mode with tools, terminal, local index and search, rules and memories, the CLI and headless agent over MCP, local models on Hologram's compute with weights in verified pieces, verified speculation, parallel agents.
Phase 3. Agents in the background and together: delegated agents on the person's own devices and Verdant peers carried as STCH capsules, sessions that suspend and resume across devices by κ, index and memo shared between devices, review, team policy, extensions, and the evidence for every "beyond Cursor" claim (plan section 11).

## Done means

Every row of the gap table is at its target level, its test passes in three engines, its planted defect is refused, its budget is met or the miss is explained by measurement, every kernel's `verify` exits 0, and each owner decision the plan names is either accepted by the accountable owner or still open and recorded, with no work resting on it.
