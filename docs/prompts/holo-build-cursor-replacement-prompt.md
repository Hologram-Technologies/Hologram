# Prompt: Holo Build, a drop-in replacement for Cursor, in three phases

2026-12-03. Status: proposed. The map that justifies this prompt is `docs/CURSOR-CAPABILITY-MAP.md`; read it with this prompt. The earlier plan it extends is `docs/CURSOR-PARITY.md`, driven by `cursor-parity-prompt.md`.

This prompt is written for a session that has seen nothing else. It builds nothing by itself: it tells you what to build, in what order, and what must be true before you say it is done.

## Role and mission

You are the lead engineer for Holo Build, the IDE of Holospace (repository Hologram-Technologies/holospace).

Your mission: a person who uses Cursor (https://cursor.com, the AI-first IDE) can switch to Holo Build in a browser tab and find the same window, panels, shortcuts and flows, with every capability they rely on present, and with one difference that is the point of the product:

**The AI writes and edits only LexLean models. It never writes or edits code. All code is a projection of the model.**

A LexLean model is a specification whose guarantees are theorems that Lean's kernel proves. An agent that edits the model gets a verdict before anything is shown, so what the person sees is checked, not merely plausible. Code derived from the model carries the label of the model it came from and is never edited by hand or by an agent.

The owner's words: a drop-in replacement for Cursor, 100% browser native, fast, feature complete and secure, with the LexLean kernel as the source all code is projected from, abstracting complexity and delivering simplicity, and feeling as familiar as Cursor.

"Drop-in" means: every row of the map's section 3 is at its target, with a test a person can rerun in Chromium, Firefox and WebKit, and its level generated into the agent kernel's `CONFORMANCE.md` by `prism-code build`, never written by hand. It does not mean claiming more than the evidence shows, least of all about projection (non-negotiable 6).

## What exists, so you do not rebuild it

Holospace holds four proved LexLean kernels (`app/` with `model/`, `model/compute/workspace/`, `model/compute/runtime/`, `model/foundation/agent/`) and a browser shell (`hosts/web/`) that runs them. Holo Build is the pinned Prism IDE from UOR-Foundation/prismpm (`hosts/web/ide.json`), framed from its own origin, with a Holospace-owned extension (`hosts/web/ide-extension/`) that draws the agent's interface and decides nothing.

On `main` (4c68e1c) the agent kernel has 27 proved words (HK-23 to HK-39 in part, HK-60 to HK-68, and HK-71 `source` since #28 merged) and gap rows CP-C1 to CP-C27 and CP-P11 at level `open`. Tab, chat, the four modes, the agent's terminal with run modes, branches, checkpoints, hunk-by-hunk review, a local index, rules, memories, MCP both ways, own-key providers with keys sealed in a worker, local models, background agents on the person's own devices, review, and team policy are all there. The map names the file, test and ID for each.

Open pull requests you build on: #32 (edit to verdict measured in the page, with a speed-up), #30 (the site's root opens Holo Build's start view), #26 (knowledge words, HK-69 `curate`). If one is not merged when you start, say so and build on its branch only with the owner's word. An unmerged branch, `claude/speech-to-speech`, registers a voice kernel (HK-70, HK-72 to HK-74); the words proposed here are numbered from HK-75 and every number is provisional until that branch lands or is dropped.

Of 78 Cursor capabilities read on 2026-12-03: 22 are on `main`, 2 in open pull requests, 22 partial, 17 absent, 10 deliberately different, 5 out of scope. Your work is the 39 partial and absent rows, eight new kernel words, two amended ones, and the evidence.

## Read first

1. `AGENTS.md` (rules R1 to R6 and the required workflow), `GOVERNANCE.md`, `SECURITY.md`, `ARCHITECTURE_INDEX.md`, `CLAUDE.md`. Follow the Qortara lifecycle checks. Never bypass a failing check, claim owner approval, or edit `.qortara/` by hand.
2. `docs/HOLO-BUILD-PLAN.md`: the work order, what each step waits on, and what the pinned LexLean answered when called.
3. `docs/CURSOR-CAPABILITY-MAP.md` whole: the map (section 3), what only Holospace has (4), the word specs (5), the plan (6), the owner's decisions (7).
3. `docs/CURSOR-PARITY.md`: sections 5 (gap table), 7 (words), 9 (decisions D1 to D25), 10 (risks), 12 to 14 (what was built and measured), and section 15.
4. `docs/KERNELS.md`, `model/foundation/agent/model/ids.toml`, `tools/kernel-words/README.md`, three specs as examples (`hosts/web/test/specs/ghost.json`, `hunk.json`, `exec.json`).
5. `hosts/web/README.md`: "What is here", "Check and build again, measured", "A check or build already done, and one made ahead", "Content Security Policy and Trusted Types", "Known limits".
6. `hosts/web/ide-extension/README.md` and `docs/cursor-parity-sources/cursor-ux.md`.
7. https://github.com/UOR-Foundation/lexlean-mcp (`TOOLS.md`, `DRAFTS.md`, `PROFILES.md`, `FEATURES.md`) and https://github.com/UOR-Foundation/mcp (`README.md`, `CONFORMANCE-RUN.md`), with `docs/cursor-parity-sources/uor-mcp-notes.md` and decisions D19 and D24.
8. Cursor itself, again, before each phase: https://cursor.com/changelog, https://cursor.com/docs/release-notes/ide, https://docs.grok.com/build (Cursor is now Grok Build; its docs moved there) and https://docs.grok.com/llms.txt for the index. Record each fact with its page and date. It changes monthly: it retired inline edit in 3.28 and was at 3.31 on 2026-12-03.

## Non-negotiables

1. **100% browser native.** Static files, workers, a service worker, WebAssembly, WebGPU, OPFS, WebRTC. No server of ours, no container, no host toolchain. Model providers are reached from the tab with the person's own key. The one thing outside the tab that already exists is the person's own bridge program for local MCP servers and the headless CLI; it stays optional, and nothing in the three phases may come to depend on it.

2. **The AI writes only LexLean.** Every agent capability is designed under that rule. What each becomes when the thing edited is a model:

   | Cursor capability | In Holo Build |
   |---|---|
   | Tab | Completes LexLean in a model file. A suggestion LexLean's own check refuses is never shown (HK-61's `check` field). In a derived file Tab offers nothing: the file is read-only. |
   | Inline edit | Rewrites the selected definition, rule or theorem of the model on the agent's branch; the hunks carry the verdict of the tree they would make. |
   | Chat (Ask) | Reads anything the context word admits, models and derived code alike, and explains it. It writes nothing. |
   | Agent mode | Edits the model's LexLean, runs `check`, reads Lean's refusal, fixes the model, runs `build`, replays the vectors. Derived code changes only because the toolchain derived it again. |
   | Plan mode | The plan is the list of guarantees to add or change, written before any rule: the statement first, then the model. The register rows it implies are for the person to write or accept (Q19b). |
   | Debug mode | Finds the acceptance vector or theorem that fails and the rule that fails it; it does not add logging to code. |
   | Background agents | A signed capsule on the person's other device edits the model there; the result returns as a branch and is checked here before it is kept. |
   | Review | Reviews the model's diff and its verdict: which guarantees changed, which vectors, which theorems are new or gone. Reviewing derived code is reviewing the wrong thing, and the interface says so. |
   | Rules | Enter instructions as today (HK-33). They guide how models are written; they never change a grant. |
   | Memories | Saved only on the person's yes (HK-62). |
   | MCP | A tool can read, fetch and act within its class; it cannot write a derived file, and its output never becomes an instruction. |

   The kernel enforces it: the `source` word (HK-71) is asked before every write to an agent's branch.

   In a project whose files are code (an ordinary Node project, a Cursor user's existing repository), an agent only reads: it searches, explains and reviews, and writes nothing; Tab and Edit Selection are off there. The owner decided this on 2026-12-03 (Q1). Inside a Prism project the same line holds: an agent never writes the app's page (`app/view/`: HTML, JavaScript, styles), decided by the owner on 2026-12-03 (Q19). The page is the person's, by hand or with `prism-code edit`; an agent changes what a page shows only by changing the model. And the rule is strict (Q19a, the owner's words: "AI agent should never write code, only lexlean"): an agent writes a project's `.lex.tex` modules and no other file. Not the registers the Prism contract requires beside them (`model/*.toml`, `features/suites/*.feature`), not `prism.toml` or `lexlean.toml`. Since R3 asks for a registered ID and a scenario before the model, an agent cannot add a capability on its own; who writes the registers was Q19b, now answered: the toolchain does, through the tool `prism.register` (an ID, a statement, theorem names; it writes the row and its scenario for theorems the model states), built in pull request #38. This rule is written and proved by the Holospace session on branch `model/foundation/agent/lexlean-only`, stacked on #26 and not yet pushed (as reported on 2026-12-03: `path` is `lexlean`, `register`, `page`, `derived`, `other`; an agent refused in `open` mode and for every path but `lexlean`; 23 existing agent tests that had an agent writing code are being reworked). Build on that branch's word, not on a second version of it.

   So "drop-in" for an existing repository means the same window, reading and review, with edits made by the person; an agent writes only once the person has started a Prism project. Say this in the product where a Cursor user would expect the agent to edit, in one plain line, with the way forward (New app).

3. **Fast, by measurement.** The target is an edit to a verdict within 1,000 ms, median, in every engine. Each phase names its budgets; each is measured in Chromium, Firefox and WebKit with machine, runs and medians stated; a regression past a budget blocks the phase. Never present a vendor's figure as measured here.

4. **Lean.** A first visit pays zero bytes for the agent's interface, its kernel, the index or any model. Everything loads on first use. Each new word adds to a holo opened on demand; measure the agent kernel's size, raw and gzipped, at each phase.

5. **Secure, and no looser than today.** The pages' Content Security Policy and Trusted Types stay exactly as strict as `hosts/web/README.md` describes; a change that needs a wider policy stops and goes to the owner. Secrets stay sealed in the secret worker and are attached only by it, after the `secret` and `egress` words allow. Every agent decision is a word of a proved kernel: deny by default, an unknown tool, host, model or kind refused, a kernel that cannot be asked meaning refuse. A model's reply is untrusted data: it can propose, never authorise.

6. **Honest about projection.** What LexLean can project today, as its own session reported and nobody here has audited: full programs to Rust only, through LexLean's native compiler, with certificates its README describes as kernel-checked (that session has not yet run or audited them); no Java and none planned; "any target from the kernel" is the maintainer's direction, not built. The typed clients `prism-code generate` writes (JavaScript, Rust, Python) are bindings to a built app, not projections of the model's logic. A Rust-first validation was requested from the LexLean session and had no result on 2026-12-03. So: "project to target X" is a gated capability with its own evidence (HK-75), nothing is labelled "projected" without the word's answer, and no page, README or pull request says more than this paragraph does.

7. **Familiar, and simpler.** A Cursor user finds the same window, panels, names and keys (section "The interface to match"). Where Cursor exposes complexity that the model-first design removes, remove it and say so in the map: no worktrees (a branch is a label), no sandbox configuration (the browser is the sandbox), no LLM command classifier (a proved word decides), no privacy toggle (there is no backend), no plans or usage meters (the person's own key and a budget).

8. **Made with LexLean and the Prism SDK.** One toolchain, `prism-code`, pinned. This section was checked on 2026-12-03 against `npx prism-code@latest --help`, a fresh `npx prism-code@latest init`, and the Prism skill that init writes; the map's section 10 has the findings. Use the SDK for everything it does:
   - **One start.** A new app in Holo Build is what `npx prism-code@latest init` writes: the canonical template `UOR-Foundation/template` (contract `template/2`; 58 files in 0.11.14), `prism.toml` with no capability granted, `prism.project`, and the Prism skill in `.claude/skills/prism` and `.agents/skills/prism`. The "New app" card runs it, byte for byte (`test/parity.test.mjs`). There is no other template to choose.
   - **The skill's order of work, for every word and every app:** the brief first (`model/brief.toml`, `prism/brief/1`: thesis, audience, each `[[limit]]` with requests below, at and above it, each `[[defect]]` with the exact edit that plants it); then the row in `model/ids.toml` and its scenario, committed failing; then the model, its theorems and its examples; `check --json` after every edit; `manifest --json`; `build --json`; `verify --json`. For a kernel word the model is rendered from its rule table (`hosts/web/test/specs/<word>.json`, `kgen.py`, `agent_kernel.py`).
   - **Refusals are registered (R5).** A refusal that is a public failure is a row with `failure`, the exact text answered, and `negative`, with a scenario tagged `@rejects` and a vector answered with exactly that text. The agent kernel's 26 rows on `main` carry no `failure` member; whether a word's `refuse` answer is a public failure in R5's sense is Q18. Ask before you register the first new word.
   - **Defects by the SDK.** Every planted defect is a `[[defect]]` of `model/foundation/agent/model/brief.toml` (the file #26 adds; write it if #26 is not in), so `prism-code defects` plants and catches all of them and `prism-code brief` writes the count into `BRIEF.md`.
   - **The SDK's verbs by their own names**, in the terminal and as the agent's tools: `init`, `manifest`, `check`, `eval`, `build`, `verify`, `vectors`, `run`, `record`, `replay`, `lock`, `brief`, `defects`, `generate`, `inspect`, `design`, `skill verify`, `push`. `audit` is the shell's own verb, not prism-code's; keep it named as such.
   - **Use `eval` for speed.** It answers what the model on disk says for a request before anything is built, proving nothing and writing nothing. It is the right tool under Tab's `check` field and the keystroke budget.
   - **The SDK's three claim levels are the only ones registered:** `build` (proved by Lean's kernel), `some-true` (reproduced from a named authority), `open` (measured, never asserted). The map's "proved" is `build`; its "tested" and "measured" are both `open`.
   - **LexLean 1.2, closed vocabulary.** Read the skill's `references/lexlean-1.2.md` before the first edit; a guessed form is refused. No `sorry`, no undeclared axiom, no stub, no flag hiding unfinished work (R4). Imports only through the committed `lexlean.lock`, rewritten by `prism-code lock`, never by hand (R6).
   - **An app's own page** (`app/view/`) is built from the SDK's design system; `check` refuses a `design.` violation, and `prism-code design` prints the catalogue. That page is HTML and JavaScript inside a Prism project, which the `source` word counts as the model today; by Q19's answer an agent never writes it, and HK-71 is amended to refuse it.
   - **The pin.** The repository pins one release, and on 2026-12-03 `latest` is that release: 0.11.14 (`hosts/web/toolchain-pin.mjs` and `hosts/web/ide.json` together). A newer `latest` reaches the tab only through the pin workflow with its parity test (D23), never by an agent's choice (HK-39). Name the version in every command: on this machine a bare `npx prism-code` runs an older installed 0.11.13.
   - **Never another build step.** The skill forbids a container file, a server configuration or an outside compiler in a Prism project. Do not add a vendored, path, Git or workflow-only copy of any prism-code behaviour.
   - **What the SDK does not do.** No verb of prism-code 0.11.14 projects a full program to a target language: `generate` writes bindings and a typed client, and `export` writes a browser export of a release. Projection is LexLean's, outside the SDK, and stays behind HK-75.

9. **Any browser, stated exactly.** The gate is Chromium, Firefox and WebKit, each run, none skipped. WebKit here is Playwright's build on Windows, not Safari on a Mac or a phone; Firefox has no Trusted Types and no JSPI. Where an engine cannot do something, the capability degrades to a stated, tested behaviour, and the miss is written down with its measurement. Whether Safari itself and phones are in the gate is Q14.

10. **LexLean is part of the editor, not a tool beside it.** The owner's words: the LexLean kernel seamlessly embedded in the IDE. "Embedded" here means the pinned LexLean and Lean's kernel, both as WebAssembly, the ones prism-code ships and the tab already loads by BLAKE3 label (LexLean about 4.2 MB gzipped, Lean's kernel about 3.6 MB, fetched once and kept). "Seamless" means a person never installs, starts, configures or waits on it knowingly:
   - It is ready before the first keystroke: fetched, compiled and the kernel opened when the IDE opens (`warm()` does this today), from the store with the network off after a first use.
   - A verdict needs no command. Every save is checked and built ahead (built today); the result shows where a Cursor user already looks: squiggles and the Problems panel for LexLean's diagnostics, a verdict in the status bar, the badge on each change.
   - A `.lex.tex` file is a first-class language in the editor: highlighting, diagnostics as you type, hover showing a theorem's state (proved, refused, not yet judged), go to definition across modules, format on save with LexLean's own formatter, and Lean's refusal shown at the line it concerns in plain words.
   - One LexLean everywhere: the editor, the terminal, the agent's tools and the kernels' own builds use the same pinned bytes (HK-39 already requires the IDE's and the shell's pins to agree).
   - It costs a first visit nothing, and it never blocks typing: all of it runs in workers.
   What LexLean gives an editor, as its session reported on 2026-12-03 from the native compiler (0.4.0), not from the check-only WebAssembly the tab pins (0.4.3), so confirm each there before building on it:
   - Diagnostics: yes. `check --diagnostic-format json` gives a code, file, line and column; `explain <code>` gives the registered entry for a code.
   - Format: yes. `fmt` writes the one canonical spelling; `fmt --check` compares bytes.
   - Hover and go to definition: no query and no language server. The data is in `build`'s output: `declarations/<Module>.json` (each declaration's BLAKE3 id, kind, name and the names it references) and `maps/<Module>.map.json` (source byte ranges to declarations). Answer both from those two files. Whether the wasm's `build` works, and what it costs, is unverified.
   - A module's κ: in no released LexLean; it is in the unmerged reference kernel slice (LexLean PR 651). Until then the nearest key is a declaration's BLAKE3 id.

   What Prism IDE and `hosts/web/diagnostics.mjs` already give a `.lex.tex` file was not checked when this prompt was written: your first step in Phase 1 is that inventory, and calling each command above in the pinned WebAssembly. Build only on what it answers; ask the LexLean maintainers for the rest rather than writing a second reader of the language. "The kernel" in this prompt is the pinned LexLean plus Lean's kernel. The reference kernel slice of LexLean PR 651 is a different thing: draft, unmerged, with no browser form and no date for one (Q20).

11. **Any agent starts cold, and it just works.** The owner's words: any agent should get started as fast as possible, with no prior knowledge of LexLean. An agent here is the one in the tab on any granted model, or an outside one (Claude Code, Cursor's own agent, any MCP client) driving the tab. None is assumed to have seen LexLean. So the tab teaches and carries it, in the same tool results the agent already reads:
   - **One surface, standard names.** The agent's tools are prism-code's verbs and lexlean-mcp's tool names (decision D24), the same in the tab and over MCP: `lexlean_check`, `lexlean_snapshot`, `lexlean_format`, `lexlean_build`, `lexlean_verify`, `lexlean_explain`, `lexlean_lexicon_search`, `lexlean_lexicon_read`, `lexlean_profiles`, `lexlean_draft_write`, `lexlean_draft_read`, `lexlean_draft_assemble`, `lexlean_present`. An agent that has used LexLean MCP anywhere finds the same tools here; one that has not reads their schemas, which are closed.
   - **No syntax needed to begin.** `lexlean_draft_assemble` builds a module from its data form, a JSON object, and LexLean's own SDK renders the canonical notation. The agent supplies meaning; the toolchain writes the text. This repository's rule tables (`holospace/kernel-spec/1`, rendered by `kgen.py`) are the same idea and the second entry: fields, outcomes, rules in order, guarantees, with the model and its proofs rendered. The file that lands is a `.lex.tex` module, so the strict rule holds.
   - **The vocabulary is looked up, never guessed.** LexLean's vocabulary is closed and a guessed form is refused; `lexlean_lexicon_search` answers what exists.
   - **Every refusal teaches.** A failed check returns, in one result, the diagnostic (code, file, line, column), what `lexlean_explain` says for that code, the remediation prism-code names, and for a refused theorem Lean's own message at its line. The agent never needs a second call to learn what a code means.
   - **The skill arrives by itself.** In a Prism project the pinned Prism skill is already an always-rule (HK-33, held to its label by HK-39); its LexLean reference is under 5 KB. An outside agent gets the same text as the server's instructions and as an MCP prompt, so it needs no file on its own disk.
   - **A running app before the agent's first act.** New app gives a model that already checks, builds and runs. The person starts it (the New app card, or `init` in the terminal), or an agent begins with `prism.init`: the files `init` writes are the toolchain's write, not the agent's. For the same reason an agent cannot write a `.lex.tex` in a workspace with no Prism project, since that workspace is in `open` mode. So the interface must make starting a project one click and say so when an agent is asked to build something where none exists.
   - **Fast for an agent as well as a person.** `eval` answers in under a second with nothing built; every tool result is remembered under the label of its inputs; one turn's calls are decided by the kernel together.
   What the two repositories are, read on 2026-12-03, and what that allows:
   - UOR-Foundation/lexlean-mcp (v0.1.0, 2026-11-12) is a Rust gateway on the loopback interface. It is a server, so it cannot be the tab's dependency (non-negotiable 1). Take its tool names, schemas and results; serve them in the tab from the pinned LexLean WebAssembly. Its README says its model is broader than what it demonstrably runs; hold each tool to a parity test against the gateway's recorded vectors rather than to its documentation.
   - A hosted LexLean gateway exists (this repository's `docs/KERNELS.md` records one that stores what it is sent, unlisted). It is never a default: a model is the person's source. It is reachable only as a host the person granted, through `egress`, and never for a local or private holospace (Q21).
   - UOR-Foundation/mcp is the protocol core, modeled in LexLean, with no release, at the same commit (2f307e2) this repository measured on 2026-12-01; its own README says MCP conformance is not established. Decision D19 stands: Holospace's own layer now, the core adopted when a release exists and it meets D19's size and speed thresholds (measured then: 251,929 bytes gzipped against 100 KB; a 100 KB `tools/call` in 20.4 ms against 5 ms). Measure again before you conclude either way.
   - What the tab's LexLean can back today. Called on 2026-12-03 in Node (`docs/HOLO-BUILD-PLAN.md`, section 2): the module exports only `_start`, so the SDK calls are unreachable and the data form waits on UOR-Foundation/lexlean#666; `check` (48 ms median on the template), `explain` (18 ms), `snapshot` and `fmt --check` work; `fmt`, `build` and `verify` are refused because the host has no file lock (LLV7010), so format on save, hover and go to definition wait on upstream too. Before that call, as the LexLean session read from the source (release/v0.5):
     - Reachable as commands: `check` with JSON diagnostics, `fmt`, `explain`, `snapshot`, `build`. So an agent can hand over a module as text, have `fmt` write its canonical form, and repair from diagnostics that explain themselves. That path works with what is pinned, and it is the one to build first.
     - Compiled in but perhaps unreachable: `assemble`, `read_module`, `write_module` and `declaration_spans` are library functions, not commands. If the pinned module is the command-line program built for WASI, as it appears to be, the tab cannot call them unless the module exports them. Check its exports before promising the data form.
     - Not known: the lexicon reads behind `lexlean_lexicon_search` and `lexlean_lexicon_read`; no command reads a lexicon.
     So "no syntax needed" is a target that rests on exports nobody has confirmed. If they are missing, the request goes to the lexlean-mcp or prism-code maintainers (exports, or a build of lexlean-mcp's tool layer for the tab); do not reimplement them here. Until then the cold start rests on the skill's reference, self-explaining refusals, `fmt`, and this repository's rule tables for decision words.

12. **Content-addressed, never computed twice.** Every prompt, pack, reply, tool call, checkpoint, summary, plugin and projection is an object named by its BLAKE3 label, re-hashed on read, reused only under the `memo` word (HK-37). `verify` is never remembered.

## Rules of engagement

1. State first: a word's ID, statement and failing scenario land before its body.
2. Every gate is shown able to fail: plant the defect the map names, record the command and the refusal, restore.
3. The shell, the extension and the agent loop hold no rules. They ask the kernel and act on its word. If a piece of interface cannot be built without a rule moving into the IDE, stop and raise it (D4, D12).
4. Do not copy Cursor's code, prompts, models, marks or docs. Match capabilities and interaction, not text. Own names in the product (D17); `.cursor/` files are read for compatibility.
5. Stop and ask where a goal meets an owner decision not yet made. Record it under `docs/qortara/governance-actions/` and continue only work that serves every answer.
6. Report faithfully: an engine skipped, a number from one run, a test not run, each said plainly.
7. Do not edit `CONFORMANCE.md` by hand, `.qortara/`, or a universal file bound by `template.lock`.
8. This machine's drive C: runs near full (97% used, 31 GB free when measured on 2026-12-03, and reported lower the same day). Check before you build large artifacts; do not install toolchains.

## The interface to match

Read from Cursor's docs on 2026-12-03 (https://docs.grok.com/build/agents-window/reference/keyboard-shortcuts and the pages the map cites). Windows keys shown; Cmd for Ctrl on a Mac.

**Window.** Activity bar and explorer on the left, editor tabs in the middle, the Agent panel in the secondary side bar on the right, terminal and problems below, status bar with a Tab indicator at the bottom right. This is Cursor's classic Editor window, which the owner chose to match (Q4); its Agents Window, with a layout that puts chats first on Ctrl+E, is not built. The panel itself holds several chats: chat tabs and past chats.

**Agent panel.** The input at the bottom; a model picker at the top of the input; a mode picker (Agent, Ask, Plan, Debug); `@` for context (Files & Folders, Terminals, Chats, Commit, Branch, Browser); `/` for commands and skills; a context ring beside the input that opens a breakdown (system prompt, tools, rules, skills, MCP, subagents, summarised conversation, conversation); queued messages listed under the running task; checkpoints in the timeline with Restore Checkpoint; tool calls as collapsible cards; an approval card with Run and Skip.

**Keys.**

| Action | Key |
|---|---|
| Toggle the Agent panel | Ctrl+I |
| Add selection to a new chat | Ctrl+L (and Ctrl+K in Cursor today; see Q5) |
| Add selection to the current chat | Ctrl+Shift+L |
| Mode menu; rotate modes | Ctrl+. ; Shift+Tab |
| Loop models; model toggle | Ctrl+/ ; Ctrl+Alt+/ |
| Settings for the AI; general settings | Ctrl+Shift+J ; Ctrl+, |
| Command palette; open file; search files | Ctrl+Shift+P ; Ctrl+P ; Ctrl+Shift+F |
| Queue a message; send now; cancel | Enter ; Ctrl+Enter ; Ctrl+Shift+Backspace |
| Accept all changes; reject all | Ctrl+Enter ; Ctrl+Shift+Backspace (focus decides) |
| Paste as context; paste as text | Ctrl+V ; Ctrl+Shift+V |
| New chat; new chat tab; previous, next, close chat | Ctrl+N or Ctrl+R ; Ctrl+T ; Ctrl+[ ; Ctrl+] ; Ctrl+W (see Q6) |
| Find in conversation | Ctrl+F |
| Tab: accept; next word; reject | Tab ; Ctrl+Right ; Esc |

The extension binds twelve of these today and differs on Ctrl+Shift+L (it opens a new agent). Bring the table to parity, then hold it with a test that replays every row in three engines and names each key a browser kept for itself.

**Names.** Cursor's docs do not name the review buttons; its forum does (Keep, Undo, Keep File, Undo File, Keep All, Undo All), and the extension uses those. Settings sections to mirror: Models, Agents (Approvals & Execution, Auto-Run, Inline Diffs), Tab, Indexing (Ignore Files), General, Customize (Rules, Plugins, MCP).

**Added for the model.** Three things Cursor has no place for, kept as small as they can be: a verdict badge on every change (verified, failed, unverified, by HK-38, with the tree's label on hover); a "derived, read-only" banner on any file under `.prism/` with the model it came from and, once HK-75 exists, whether it is projected or bindings; a guarantees view listing the model's theorems and which the last edit touched.

## Phases

Each phase has one gate. A phase is not done until: every row named is at its target; its tests pass in Chromium, Firefox and WebKit; each new word's planted defect is refused by `prism-code check` or `defects` and recorded in `model/foundation/agent/VERIFICATION.md`; its budgets are met or the miss is explained by a measurement; `prism-code check`, `build` and `verify` exit 0 in all four kernels; the first-visit byte count is unchanged; and `test/csp.test.mjs` and `test/csp.browser.test.mjs` pass with the policies unchanged.

### Phase 1. Model first, and it feels like Cursor

**Goal.** A Cursor user opens Holo Build, recognises it, and makes a proved change to a model with Tab, edit, chat and the agent, seeing a verdict inside a second.

**Before anything.** #32 and #30 on `main`, or the owner's word to build on their branches. Q1's, Q19's and Q19a's answers recorded under `docs/qortara/governance-actions/`. #26 landed before HK-71 is amended, since both rebuild the agent kernel; the amendment made as one change by the `tools/kernel-words` scripts (the word, its theorems, vectors, the kernel's holo and the shell's pin together). Q1a, Q5, Q6 and Q9 answered, or their work left out and named.

**Capabilities** (map rows 1, 4, 5, 6, 13, 15, 19, 21, 23, 26, M1, M7):
- The cold start as non-negotiable 11 says: lexlean-mcp's tools in the tab and over the bridge, refusals that explain themselves, the skill delivered to any agent.
- LexLean embedded as non-negotiable 10 says: the inventory, then `.lex.tex` as a first-class language, the verdict with no command, and one pinned LexLean everywhere.
- The model as the source in the interface: derived files read-only with their banner; the verdict badge; the guarantees view; Tab, edit, chat and agent behaving as non-negotiable 2 says.
- Tab's check: HK-61 amended with `check`; accept next word; snooze and disable per file type.
- The window: chat tabs in the panel (the classic editor, Q4; no agents layout); the settings window with Cursor's sections; the key table at parity; the IDE's file providers mounted (a known limit today).
- Conversation: queue, send now, steer and stop (HK-76 `steer`); the context ring and compaction (HK-77 `compact`); the plan as an editable file of guarantees; past chats searchable.

**Specs.** HK-76 and HK-77 as the map's section 5 gives them; the amendments to HK-61 and to HK-71 (an agent's write in an open project, to an app's page, or to any file that is not a LexLean module, is refused). Gap rows CP-C28, C29, C30, C37, C38, CP-M1, CP-M3 registered at `open`.

**Tests, each in three engines.** A model edit by Tab, by edit and by the agent, each ending in a verdict badge that names the tree shown. An agent's attempt to write a derived file refused, with the kernel's answer in the transcript. An agent's write to `app/view/` refused, and one to `model/ids.toml` refused. In a Node project fixture, every agent write refused, Tab and Edit Selection offering nothing, and Ask and review working. A Tab suggestion LexLean refuses never shown. A new project, network off after one earlier use: a diagnostic appears on a broken rule and a verdict on a fixed one, with no command typed. The editor's LexLean and the terminal's are the same label. The cold-agent test: an agent given one sentence and nothing about LexLean but what the tab hands it reaches a verified build; run with recorded turns in three engines, and live on each granted provider's model where the person supplies a key, reporting turns, tool calls and seconds to the first verified build. Each lexlean-mcp tool answers as the gateway's recorded vector does. A message from a tool's output never starting or steering a run. A rule never summarised away; a compacted session's originals read back by label. The key table replayed row by row. The panel and the settings under their own policy, with screenshots beside `docs/cursor-parity-screens/`.

**Budgets, measured by `test/latency.browser.test.mjs` and a new one for keystrokes.** An edit to a verdict: 1,000 ms median on the template app in each engine (measured by the Holospace session on 2026-12-03, medians: 1,673 / 5,232 / 5,445 ms (Chromium / Firefox / WebKit) before any hand-off by label; on `main` now 581 / 2,733 (Chromium / Firefox); with #32 on top 298 / 1,139. WebKit not measured since #32 was reworked (3,702 and 3,958 ms were runs of an earlier form). "An edit saved" is 1,351 ms in Chromium and 4,275 in Firefox, since the save path now also writes each language's client. Target 1,000 ms: met for an edit then check in Chromium, missed by about 140 ms in Firefox, unknown in WebKit; WebKit keeps a fresh worker per job, which is the thing to fix or to report). LexLean's check of a keystroke's change: 100 ms as a target only, with no measurement behind it (LexLean reads every module again per job and has no per-file incremental check its session knows of); measure first, and report the figure if the target cannot be met. A kernel decision never asked before: 1 ms. LexLean ready after the IDE opens: measure it per engine, cold and from the store, and set the budget from the figure. Typing never waits on it: no long task on the page's thread above 50 ms from LexLean or the kernel. Cold start: from New app to an agent's first verified edit, report the median turns and seconds per model, and set the budget from the first measurement (it depends on the provider, so it is `open`, never asserted). A refusal with its explanation attached: one tool result, 50 ms over the bare check. Tab, a memo hit: 16 ms; a local 8-token completion: 150 ms where the engine has WebGPU or threads, and the measured figure where it does not. The settings opening: 300 ms. First-visit bytes added: 0.

**Security rule.** No new host in any policy. A turn starts only from the person. The `source` word is asked before every agent write, and a test fails if any write path skips it.

**Gate 1.** A recorded session, in each engine: open Holo Build, New app, ask the agent for a rule with a guarantee, watch it fail and fix it, keep the hunks, see "verified" within the budget, with the network log listing only hosts the kernel allowed.

### Phase 2. Feature complete

**Goal.** Everything a Cursor project carries and a Cursor user reaches for works, or is named as different or out of scope with its reason.

**Before anything.** Q7, Q8, Q11, Q12 and Q16 answered, or their work left out and named.

**Capabilities** (map rows 7 to 10, 14, 18, 20, 24, 27, 31 to 34, 41 to 44, 48, 49, 53, 55, 59 to 61, 63, 65, 66, 71 to 73):
- What a project carries: skills, custom agents, commands and plugins, loaded only by the `extend` word (HK-79); a skill used as a mode; user rules; hierarchical and global ignore lists; multi-root workspaces.
- Links in: deeplinks for a prompt, a rule, a command, a server, each asking first (HK-78 `link`).
- MCP in full: OAuth with PKCE in the tab, the verifier and token in the secret worker (HK-82 `authorize`); resources and prompts as untrusted content; SSE where a server still needs it.
- Source control: commit, push, open a pull request, review one and comment, each by the `vcs` word (HK-81); a commit message drafted for the person to accept; Agent Review after a commit, quick or deep; a security review as a review skill.
- The browser tool and Design Mode on the app's own View and previews only (HK-80 `drive`): an agent reads and annotates a page, and never edits it (Q19); @Browser and @Chats; images in a prompt; side chats and forks; a goal that outlives a turn; edits predicted in other files; Auto over granted models; the CLI's output formats; import of VS Code settings, keybindings and themes from a file the person gives.

**Specs.** HK-78 to HK-82 as the map gives them. Gap rows CP-C31 to C36 registered at `open`.

**Tests, each in three engines.** A real Cursor project fixture (`.cursor/rules/*.mdc`, `AGENTS.md`, `.cursorignore`, `.cursor/mcp.json`, `.cursor/skills/`, `.cursor/agents/`, `.cursor/commands/`) opened unchanged, each file having its effect. A plugin whose bytes changed refused. A deeplink that adds nothing without a yes and sends nothing by itself. An OAuth flow against a stand-in server where the page never holds the token, and a forged state refused. An agent's push without a yes held; a review that can only comment. A navigate to an ungranted origin refused; a page's text tainting the session. The planted-page exfiltration test of Phase 2 of the earlier plan (`test/agent-injection.test.mjs`) still refusing with every new surface open.

**Budgets.** Every Phase 1 budget held. Loading a workspace's skills, agents and commands: 50 ms for 100 files. A deeplink to its question: 100 ms. Agent kernel holo: report raw and gzipped against the 250 KB compressed budget the earlier plan set, and say if it is passed. First-visit bytes added: 0.

**Security rule.** Nothing loaded from a workspace, a plugin or a link widens a grant; a hook never runs as a program; a token never reaches the page; every new fetch goes through `egress`.

**Gate 2.** The map's section 3 has no row at absent or partial without an owner's decision beside it, and the Cursor project fixture passes whole in three engines.

### Phase 3. Projection, and proof of replacement

**Goal.** "All code is projected from the model" is true to exactly the extent the evidence shows, and "drop-in replacement" is shown, not said.

**Before anything.** The LexLean session's Rust validation has a result, and Q2 and Q3 are answered. If either is missing, do the second half of this phase only and say so.

**Projection** (map rows M2, M8):
- HK-75 `project` as the map gives it. The interface labels every derived file from the word's answer: projected, bindings, or not projected.
- A target becomes `gated` only by evidence pinned in the release, the same for every target: the same answers as the model on every acceptance vector and on generated inputs; byte-identical output on a second derivation; every certificate checked by Lean; a planted defect in the model refused before any output is written; the output building for wasm and for ARM. Rust is first. No second target starts until Rust's gate is recorded. Building Rust needs an outside compiler, which the Prism skill forbids in a Prism project and non-negotiable 1 forbids on the person's machine; so that evidence is produced in LexLean's own repository and arrives here as objects pinned by label, checked in the tab, never built here.
- The LexLean in the tab is a check-only build that refuses a production build (LLC0205); whether a full build could run in a tab is untested, so where a projection is made is the owner's to place (Q3). What the tab can check of one made elsewhere is unknown: the compiler has `production verify-artifact` for replaying a published bundle, but nobody has called it in the tab's LexLean, and do not write that Lean's kernel as WebAssembly checks the certificates until it has. Until then the tab shows bindings and says so. The validation's final result (map section 8) supports this much and no more: one small kernel word projects to Rust with identical answers and identical bytes on Linux x86_64, after the model was annotated as a production root; a bundle's integrity replays in about 2 s without Lean, which is not a re-check of its proofs. So HK-75 answers `intact` for a bundle whose files match its result and `projected` only where the proofs were checked again, and the interface shows which.
- A projection's label binds the app, the compiler-semantics ID and the target's digest, since either of the last two changes the output with the model unchanged.

**Proof of replacement:**
- The switch: a Cursor user's project and habits. The fixture of Phase 2, the key table, the settings import, each replayed in three engines on a second machine.
- Offline: after one use, Tab on the local model, chat on a local model, search, the agent's check loop, and a build, with the network off.
- A security review of all three phases against the threat table in `docs/CURSOR-PARITY.md` section 14, with each new word's control and test added, and an outside reader if the owner names one.
- The comparison table, Holo Build measured beside Cursor's published figures, each labelled as which.

**Tests.** The projection differential test (model against projected output on every vector and 10,000 generated inputs, in the tab where the target runs there). A projection with a failed or absent certificate never labelled projected. An agent's hand-written file never labelled projected or bindings.

**Budgets.** A projection of the template app: 5 s, with the engine and place it ran stated. Every earlier budget held on the second machine, or the difference reported.

**Security rule.** A projected file is trusted no further than its certificate and its label; nothing derived is ever an input to a model call as an instruction.

**Gate 3.** Every row of the map at its target or beside a recorded decision; every "beyond Cursor" claim of the earlier plan's section 11 with its evidence; the README says about projection only what HK-75's evidence supports.

## Out of scope, and why

Each needs a server of ours or of a vendor, which non-negotiable 1 rules out. Say so in the product where a Cursor user would look for it.

- Cloud agents in hosted virtual machines, their environments and snapshots. Holo Build's answer is a capsule on the person's own device.
- Automations on a schedule or a webhook; bots in chat tools and trackers; a hosted pull-request bot. A tab that is closed does nothing.
- Hosted apps, hosted git, a hosted marketplace, an agent SDK with deploys.
- SSO, SCIM, audit logs by API, analytics, compliance certificates. The evidence here is proofs, tests and a signed, narrowing policy.
- Image generation: a vendor's model service. Voice was listed here; a branch is now building it in the tab, so it waits on Q15.
- Plans, usage pools and billing.
- Cursor's own models. Providers' models and pinned open models are used instead, and Tab's acceptance rate may trail; measure it on a fixture and say so.
- Driving arbitrary web sites from the agent: a page can drive only frames it owns.

## Decisions that are the owner's

Listed as questions. Q1, Q4, Q19, Q19a and Q19b are answered; none of the others is assumed, and each blocks only the work named. The accountable owner is the one `GOVERNANCE.md` names.

1. **Q1. Answered 2026-12-03: an agent only reads a project whose files are code.** Given by the owner in the session that wrote this prompt; recorded as stated, not through the Qortara runtime. It is designed in above. It opens **Q1a**: may an agent run commands in such a project, given that a command can write files the `source` word does not see: none, only those the person runs, or as today under HK-30?
2. **Q2.** Before LexLean's Rust validation has a result, may anything be labelled "projected"? Is Rust accepted as the only target for Phase 3?
3. **Q3.** Certified Rust comes from LexLean's native compiler, and the tab's LexLean refuses a production build; whether one could run in a tab is untested. Is a run on the person's own device within "100% browser native", or does projection wait?
4. **Q4. Answered 2026-12-03: the classic editor.** Holo Build matches Cursor's Editor window, not its Agents Window. No agents layout, no tiles, no Ctrl+E; the panel keeps several chats, chat tabs and past chats.
5. **Q5.** Ctrl+K: follow Cursor today (the selection goes to the agent) or keep Edit Selection, which Cursor retired?
6. **Q6.** Keys a browser keeps (Ctrl+N, Ctrl+T, Ctrl+W, to be confirmed per engine): other keys, or an installed app window?
7. **Q7.** Hooks stay signed policy only, with no person-written program run on an agent's events?
8. **Q8.** A git implementation in the tab as a new locked dependency, or the code host's API only?
9. **Q9.** Amend proved words (HK-61, HK-71), or add words beside them?
10. **Q10.** Who allocates HK ids across #26, the voice branch (HK-70, HK-72 to HK-74) and this work? The numbers here are provisional.
11. **Q11.** Read Cursor's plugin format and marketplace, or only plugins by label from a registry the person names?
12. **Q12.** Add Azure OpenAI and AWS Bedrock as providers? Their browser access is unchecked.
13. **Q13.** If WebKit cannot reach 1,000 ms edit to verdict, is a measured miss acceptable at a gate?
14. **Q14.** Does "any browser" put Safari itself and phones in the gate?
15. **Q15.** Confirm the out-of-scope list above.
16. **Q16.** Does the new interface live in the Holospace extension or upstream in Prism IDE?
17. **Q17.** The product's name in the interface: Holo Build, Hologram IDE or Holospace Agent?
18. **Q18.** Is a kernel word's `refuse` answer a public failure under R5, to be registered with `failure`, `negative` and a `@rejects` scenario? The agent kernel's rows on `main` register none.
19. **Q19. Answered 2026-12-03: no, LexLean only.** An agent never writes an app's page (`app/view/`); it is designed in above. Given by the owner in the session that wrote this prompt; recorded as stated, not through the Qortara runtime. **Q19a, answered the same day:** an agent never writes code, only LexLean, read strictly: `.lex.tex` modules and no other file, the registers included. **Q19b, answered the same day:** the toolchain writes the registers from what the agent says the model proves, through `prism.register` (pull request #38). One conflict follows and is open: the pinned Prism skill tells an author to write the registers and the page by hand, which the strict rule refuses; a short Holospace rule read after the skill must say so (map section 8.1).
20. **Q20.** Does "the LexLean kernel embedded in the IDE" mean the pinned LexLean and Lean's kernel as WebAssembly (what this prompt builds on), or the reference kernel slice of LexLean PR 651? The LexLean session says the second has no browser form today; running it in the browser is in its plan's third phase, unscheduled and waiting on the maintainer.
21. **Q21.** May a person point Holo Build at a hosted LexLean gateway at all, given it receives and keeps their model? This prompt allows it only as a granted host, never by default, never for a local or private holospace.
22. **Q22. Is the home the agent-first window, with the editor behind an IDE link? Answered 2026-12-03: yes, build it.** The owner's answer, recorded as stated, not through the Qortara runtime. It sets decision D12 aside for the home: the agent's interface is drawn in the shell's own page there, and the editor's extension keeps it inside the editor. First built in pull request #52. After answering Q4 with the classic editor, the owner showed Cursor's Agents Window on 2026-12-03, noted that it opens the IDE from a link at its top right, and asked for the same experience. Read together: the home is agent-first (a sidebar of chats by project, a composer in the middle, `Start from scratch`), and the editor it opens is the classic one. In Holospace that home is the shell's own page, where the agent's session already lives. It reverses decision D12 for the home (D12 put the agent's interface in the editor's extension), so it needs the owner's word before it is built. Recorded screen by screen in `docs/cursor-parity-sources/cursor-ux.md`, section 10.

## Done means

Every row of the map is at its target or beside a recorded owner decision. Each test passes in three engines. Each planted defect is refused and recorded. Each budget is met or its miss explained by a measurement. Every kernel's `check`, `build` and `verify` exit 0. The policies are unchanged. Nothing anywhere claims a projection the `project` word did not answer.
