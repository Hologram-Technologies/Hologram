# Holo Build: implementation plan

2026-12-03. Status: proposed. This is the work order for `holo-build-cursor-replacement-prompt.md`; the map it closes is `docs/CURSOR-CAPABILITY-MAP.md`. The prompt says what must be true; this says in what order to build it and what each step waits on.

## 1. Answer

Three phases, 31 steps. Eleven Phase 1 steps can start now; the rest wait on a pull request landing, an owner decision or an upstream change, each named beside the step.

The critical path is short: the kernel change (step 1.6) waits on #26, and nearly everything a person sees waits on nothing but work. So Phase 1 starts with what is unblocked: the inventory (done, section 2), the cold start on the tools that work today, and LexLean in the editor.

Sizes are S (one change, one test), M (a module and its tests), L (a kernel word or a surface across the shell and the extension). No dates: nothing here has been measured for effort.

## 2. Step 1.0, done: what the pinned LexLean answers

Called on 2026-12-03 in Node 22 on one Windows desktop, through prism-code 0.11.14's own runner (`src/journey/lexlean-wasm.mjs`), on the template `init` writes (two modules). Reproduce with `shell/measure-lexlean.mjs` (branch `phase1/cold-start`, pull request #35). Node figures, not browser figures.

| Asked | Answer | Consequence |
|---|---|---|
| `--version` | lexlean 0.4.3, then one block per language the compiler supports, 1.0 first (1.0, 1.1, 1.2, as the LexLean session reports); lean-toolchain v4.32.2, variant check-only | "language 1.0" at the top is the first of three, not the compiler's language. A project names its own in `lexlean.toml` (`language = "1.2"`), and that is what the editor should show |
| The module's exports | `memory`, `_start`, `__main_void`, and nothing else; imports only `wasi_snapshot_preview1` | it is the command-line program. The SDK's `assemble`, `read_module`, `write_module`, `declaration_spans` are unreachable. "A module handed over as data" needs upstream (lexlean#666) |
| `check --diagnostic-format json` | works. Median 48 ms over 7 runs (41 to 69); 37 ms (33 to 41) in a second run | checking as a person types is within reach for a small project; the 100 ms target stands, to be measured in three browsers |
| A diagnostic | code, message, severity, path, line and column start and end, byte start and end | squiggles and the Problems panel need nothing new |
| `explain <code>` | works. Median 18 ms. The entry is short: for LLP2003, one sentence, a class and an exit code | a refusal can carry its explanation today with a second call; lexlean#665 is a convenience. The entry alone will not teach an agent the fix, so step 1.1 also needs the skill's reference and prism-code's remediation |
| `fmt --check` | works, 55 ms. It reports the template's own `src/App.lex.tex` as not canonical (LLL1003) | a finding for prism-code's template: `init` writes a module `fmt` would rewrite |
| `fmt` (rewrite) | refused, LLV7010: this host has no file lock, so it runs no command that changes the project | no format on save in the tab today. Needs a form of `fmt` that prints instead of writing |
| `build` | refused, LLV7010, the same cause | no `declarations` or `maps`, so hover and go to definition have no data in the tab. Filed as UOR-Foundation/lexlean#669, with `fmt` |
| `verify` | refused, LLV7010 | the tab proves through prism-code's own kernel path, as today |
| `snapshot` | works, 60 ms | as the shell uses it today |
| `production targets` | works | as the Holospace session found |
| `production verify-artifact --help` | answers | the command is in the check-only module. A real run needs a bundle, which LexLean's validation has only just produced. Still untested |
| `assemble`, `lexicon`, `declare`, `lean-modules` | unrecognised subcommand | no data form, no lexicon read in this build |

What this changes in the prompt and the map: "no syntax to begin" cannot be met in the tab until lexlean#666 lands; format on save and hover wait on upstream too; the keystroke check and self-explaining refusals are achievable now.

## 3. Phase 1. Model first, and it feels like Cursor

Gate 1: a recorded session in each engine (open, New app, ask the agent for a rule with a guarantee, watch it fail and fix it, keep the hunks, see "verified" inside the budget, with only allowed hosts in the network log).

| # | Step | Where | Waits on | Size |
|---|---|---|---|---|
| 1.0 | Inventory of the pinned LexLean | `shell/measure-lexlean.mjs`, section 2 | in pull request #35 | S |
| 1.1 | Refusals that explain themselves: a failed check's result carries each of LexLean's codes' `explain` entry. Built: an `explain` line in the shell, a toolchain job that needs LexLean alone, the tool `lexlean_explain`, and `explanations` beside the report; additive, as agreed with #32's session | `agent-tools.mjs`, `toolchain-job.mjs`, `toolchain.mjs`, `prism-shell.mjs`; `test/agent-explain.test.mjs` | in pull request #36 (Node tests pass; no browser test yet). Lean's message at its line, and remembering an entry by its code, are not built | S |
| 1.2 | lexlean-mcp's names for what works. Built: `lexlean` as a shell line (LexLean itself, read only), the tools `lexlean_check`, `lexlean_snapshot`, `lexlean_format` (compare only), usable in Ask mode; the tools this LexLean cannot carry out answer `notsupported` by name with the upstream issue and are not offered | `agent-tools.mjs`, `toolchain-job.mjs`, `toolchain.mjs`, `prism-shell.mjs`; `test/agent-lexlean.test.mjs` | in pull request #37, stacked on #36 (Node tests pass; no browser test; lexlean-mcp's recorded vectors not replayed) | M |
| 1.3 | The skill reaches an outside agent. Built: the bridge's instructions on connecting, and the pinned skill's own text as MCP prompts, read from the tab only for an admitted frame. Also fixed: `toolchain-pin.mjs` had lost its `skill` member, so no agent in the tab was ever given the Prism skill as a rule | `agent-mcp.mjs`, `mcp-bridge/bridge.mjs`, `holospace.mjs`, `toolchain-pin.mjs`; `test/agent-mcp.test.mjs` | in pull request #39, stacked on #37 (178 Node tests pass; no browser test) | S |
| 1.3a | The tab's MCP end in the page. Built: the page connects to the person's bridge on this machine alone, shows its fingerprint in full, and pairs only on the person's press in the AI settings (read only, or to edit its branch); a pairing ends with its connection | `agent-bridge.mjs`, `agent-panel.mjs`, `space.mjs`; `test/agent-bridge.browser.test.mjs` | in pull request #49: three engines against the real bridge program. `space.mjs`'s own lines are joined by reading, not by a test through `space.html` | M |
| 1.4 | The cold-agent test: one sentence in, a proved guarantee out, with recorded turns that use only what the tab hands over. Measured: 4 model turns, 7 tool calls | `test/agent-cold.test.mjs` | in pull request #40 (recorded turns, Node; no live model, no browser) | M |
| 1.4a | The page's agent has a Prism shell. Found while reading the page: `agent-host.mjs` built the agent with no shell, so in the page every prism-code and LexLean verb answered that none was attached. Now the verbs run in a project holospace of the agent's own | `agent-host.mjs`, `space.mjs`, `agent-page.mjs`; `test/agent-page.test.mjs` | in pull request #41 (Node; the page's own lines not run in a browser; the committed bundle not rebuilt) | S |
| 1.5 | LexLean in the editor, the part that works today. Built: `ai.check` over the person's own files with the editor's unsaved text, diagnostics in Problems with each code's meaning, a status-bar verdict that says it is not a proof, stale answers dropped. Measured: 31 ms a keystroke in Node with LexLean kept open; in the page 197 ms in Chromium, 1,047 ms in Firefox and 1,801 ms in WebKit (pull request #47), so the 100 ms target is not met in a browser | `agent-lexlean.mjs`, `toolchain.mjs`, `ide-bridge.mjs`, `ide-extension/extension.js`; `test/ide-extension.test.mjs` | in pull request #42. Prism IDE has it only after it repins the extension (a change in UOR-Foundation/prismpm) | M |
| 1.6 | The kernel change, as one: HK-71 amended (an agent refused in `open` mode; `path` gains `lexlean`, `register`, `page`), HK-61 gains `check`, new words `steer` and `compact` | `shell/test/specs/*.json`, `tools/kernel-words/`, `agent/`, the agent kernel's holo and the shell's pin together | the HK-71 part is pull request #38 (open, stacked on #26), by the Holospace session on the owner's word. The rest (HK-61's `check`, `steer`, `compact`) waits on that branch and #26 landing; Q9, Q10 | L |
| 1.7 | The body of 1.6: the `source` word's facts from the path; Tab and Edit Selection off outside LexLean modules; an agent's branch refusing every other write | `agent-branch.mjs`, `agent-session.mjs`; `test/agent-source.test.mjs` | 1.6 | M |
| 1.8 | Registers without an agent writing them: `prism.register`, the toolchain's write from what the agent says the model proves. Built by the Holospace session | `shell/agent-register.mjs` | in pull request #38 (open, stacked on #26); not read here | M |
| 1.8a | The skill against the rule: a short Holospace rule read after the pinned skill (registers through `prism.register`; the page is the person's; `prism.init` begins a project), and a test that an agent following the skill literally is refused and then succeeds by the tools | `agent-rules.mjs`; a new test | #38 and #39 landed; agreed to go into #38 | S |
| 1.9 | Derived files read-only with their banner; the verdict badge; the guarantees view. Built, first part: every file under a `.prism/` folder opens read only in the editor (a default for `files.readonlyInclude`), and a status item says why | the extension; `agent-speculate.mjs` for the badge | first part in pull request #58 (a stand-in for the editor's API; not run inside Prism IDE). The label, the badge and the guarantees view: nothing | M |
| 1.10 | Tab's check in the body: a suggestion applied to a copy, checked, dropped if refused | `agent-session.mjs` (`ai.complete`, `ai.next`) | 1.6 for the word; the body can land first behind the existing `ghost` answer | M |
| 1.11 | Queue, send now, steer, stop; the context ring; compaction | `agent-session.mjs`, the panel | 1.6 | L |
| 1.12 | The key table. Built: Cursor's meanings for Ctrl+L and Ctrl+Shift+L, cancel, the next mode, and Ctrl+Shift+J for the settings, with a test that holds every bound key to Cursor's | `ide-extension/package.json`, `extension.js`, `media/panel.js`; `test/ide-extension.test.mjs` | in pull request #45. The panel's and the page's own lines were not run (no browser here). Still out: chat keys a browser keeps (Q6), queue keys (needs `steer`), Ctrl+E (Q4) | S |
| 1.13 | The settings under Ctrl+Shift+J with Cursor's section names. Built: the key and `ai.settings` (#45); the sections Models, Agents, Customize, with Publishing as Holospace's own; and under Agents the run mode and allowlist, which the settings held and no page could set | `agent-panel.mjs`, `space.html`; `test/agent-panel.browser.test.mjs` | in pull request #50, three engines | M |
| 1.14 | Chat tabs as the app has them. Built: each chat a tab titled by its first message, a plus for a new one, a close, the clock listing the open ones; an answer lands in the chat that asked, in front or not. Also fixed: a menu redrawn on hover could take an item from under a click | `ide-extension/media/panel.js`, `panel.css`; `test/ide-panel.browser.test.mjs` | in pull request #57, three engines. One request at a time across tabs (queue and steer wait on 1.6); a past chat's thread cannot be reopened; no keys (Q6); the history popup has no search | M |
| 1.17 | Cursor's interface recorded from the installed app. Done for what can be seen without typing: the start view, the agent panel, the mode, model, history and more menus, and six settings sections; written into `docs/cursor-parity-sources/cursor-ux.md` section 9 with a table of where Holo Build differs. No screenshot is kept (each shows an account) | `docs/cursor-parity-sources/cursor-ux.md` | still to see, each needing a project open or a prompt typed by the owner: tool cards, the approval card, the review controls, the `@` and `/` menus, the queue, Tab's ghost text | S |
| 1.18 | The agent-first home, as Cursor's Agents Window is. Built, first form: `agents.html`, a page of the shell's own, with a sidebar of projects and chats, `Start from scratch` (the person's first message begins a project with `prism-code init`, then the agent works on its LexLean model), the editor's own chat panel framed and served over the page's agent, Keep all writing to the workspace, and an IDE link to the project | `agents.html`, `agents.mjs`, `agents-panel.html`, `agents-panel-shim.js`; `test/agents.browser.test.mjs` | in pull request #52: three engines, the real toolchain, a recorded model, no host asked but the page's own, the toolchain's and the provider's | L |
| 1.18a | The home published and made the way in. Built: the site's root opens `agents.html` when a visit names nothing (the owner's word, 2026-12-03); the home is one module (`agents.bundle.mjs`, about 1.5 MB before compression), kept for offline use, copied to the site, and held by the policy test | `home.mjs`, `agents-start.mjs`, `bundle.mjs`, `precache.mjs`, `.github/workflows/pages.yml`, `test/csp.test.mjs`, `test/home.test.mjs` | in pull request #52, which now holds #30's branch and lands after it. Three engines from the site's root. Not checked: offline use in a real browser; first load against a budget | M |
| 1.18b | The home as Cursor lays it out. Built, first part (pull request #61, three engines): an empty chat puts the question and the composer mid-window. Still to build: the composer mid-window on an empty chat; pickers as popovers with search; `Run on` another device (capsules exist); the agent's questions as a card; Multitask as a mode; chats read from each session's own κ chain instead of `localStorage`; a kernel word for a new project taking the home's settings | `agents.mjs`, the panel | the word waits on #26 and #38, as every kernel change does | L |
| 1.15 | Edit to verdict inside 1,000 ms in each engine: land #32; give WebKit a kept worker or report the miss; a keystroke latency test | `toolchain.mjs`, `test/latency.browser.test.mjs` | #32 landed; Q13 if WebKit misses | M |
| 1.15a | A LexLean check in the page inside 100 ms: today listing the model's folder through the store costs 160 to 2,100 ms per check, engine by engine. Keep the listing by the workspace's own label, or have the store answer a folder's listing once | `toolchain.mjs`, `workspace-store.mjs` | best done with #32, which holds project files by label | M |
| 1.16 | Register CP-C28 to C30, C37, C38, CP-M1, M3, M4 at `open`; the planted defects in `agent/model/brief.toml`; `prism-code defects`, `brief`, `build`, `verify` | `agent/` | 1.6 | S |

State on 2026-12-03, end of day: the stack #36 to #50 and #52 hold `main` at #26; #57, #58 and #61 are stacked on #52. What is left of Phase 1 and what each waits on: 1.6, 1.7, 1.11, 1.16 on #38 landing and one writer for `agent/`; 1.8a on #38 and #39; 1.10's body on nothing; 1.15 and 1.15a on #32 (asked of the Holospace session: build on its branch, or after it lands); the rest of 1.9 and 1.18b on nothing; the screens of 1.17 that need typing on the owner. This machine's disk had 1.1 GB free, which limits full test runs here.

From the LexLean sessions on 2026-12-03, as reported, none of it built or measured here. `check` takes named modules as well as `--all`, so a job can name the edited module and what it reaches; whether that shortens the in-page check is not measured. `snapshot` and `lean-modules` print and write nothing. There is no `check` from stdin and no kept process; the fixed cost of a check is start-up and reading the language data, not the model's size. A second LexLean session has begun, on the owner's word, a `serve` command (one compiler process answering many requests, in the check-only WASI build), then lexlean#669, #665 and #667 as separate pull requests against release/v0.5, each output carrying BLAKE3 labels a host can cache by; #666 stays open; #668 gets a design comment. Nothing of it reaches the tab until a prism-code release pins a 0.5-line LexLean. `production project` (lexlean#674) includes the check, so on a save one job can serve both.

Also on 2026-12-03: `main` took #32 and #54; the stack and #52, #57, #58, #61 hold it. The rule tables for `steer`, `compact` and the amended `ghost` are written and held to their guarantees (24, 40 and 96 requests), handed to the Holospace session as files to place after #38; nothing under `agent/` is changed by this work. Voice is being wired into the home by the Voice session (branch `voice/home`), on the owner's choice.

## 4. Phase 2. Feature complete

Gate 2: no row of the map at absent or partial without an owner's decision beside it, and a real Cursor project fixture passing whole in three engines.

| # | Step | Word | Waits on | Size |
|---|---|---|---|---|
| 2.1 | Skills, custom agents and commands from the workspace; a skill used as a mode; user rules | `extend` (HK-79) | Phase 1's kernel change in; Q7 | L |
| 2.2 | Plugins by label | `extend` | Q11 | M |
| 2.3 | Deeplinks | `link` (HK-78) | nothing | M |
| 2.4 | MCP sign-in in the tab; resources and prompts; SSE | `authorize` (HK-82) | nothing | L |
| 2.5 | Source control, pull requests, review of one, a drafted commit message | `vcs` (HK-81) | Q8 | L |
| 2.6 | The browser tool and annotation on the app's own View | `drive` (HK-80) | nothing | L |
| 2.7 | The data form and the vocabulary lookup, once upstream gives them: `lexlean_draft_assemble`, `lexlean_lexicon_search` | none | lexlean#666, #667, then a prism-code release that pins them | M |
| 2.8 | Format on save, hover, go to definition | none | upstream: `fmt` and `declarations`, `maps` without a write | M |
| 2.9 | Images in a prompt; side chats and forks; a goal; @Chats; edits predicted in other files; Auto over granted models; CLI output formats; VS Code import | none | #26 for images; Q12 for more providers | M each |
| 2.10 | Agent Review after a commit, quick or deep; a security review skill | `review` (exists) | 2.5 | S |

## 5. Phase 3. Projection, and proof of replacement

Gate 3: every row at its target or beside a recorded decision, and the README saying about projection only what the evidence supports.

| # | Step | Waits on | Size |
|---|---|---|---|
| 3.1 | `project` (HK-75): the word, and the label on every derived file: `projected` (the compiler's text on an edit, uncertified), `certified` (the same labels found in a replayed bundle, saying whether integrity or the proofs were checked here), `bindings` | Q2; the format of `production project`'s document | L |
| 3.1a | Rust text beside the model on a save, from `lexlean production project` (LexLean's compiler, text only, no Lean, `certified: false`). Measured by the LexLean and Holospace sessions on one model: byte for byte the certified bundle's files; 366 ms an edit in Chromium, 375 ms in Firefox, 3,165 ms in WebKit, in browser workers | three blockers and one fixed upstream but unreleased, none of them here: the command is a draft pull request (UOR-Foundation/lexlean#674), unmerged and unreleased; the WASI call prism-code's host lacks is no longer imported in that pull request; the request spec is a version ahead of the pinned LexLean; a model must be annotated as a production root. Speed then rests on lexlean#668 and #666 | M |
| 3.2 | Rust's gate: the differential test, byte-identical output, certificates, the planted defect, taken from LexLean's repository pinned by label | LexLean's validation with a full result; Q3 | L |
| 3.3 | Replaying a bundle in the tab with `production verify-artifact` | a published bundle; untested today | M |
| 3.4 | The switch test on a second machine; offline; Safari itself if Q14 says so | Phases 1 and 2 | M |
| 3.5 | Security review of all three phases; the comparison table | everything | M |

Two consequences of the strict rule, reported by the Holospace session from the proved word, that later steps must design for: an agent cannot create a project or write its registers or page (a person, or the toolchain's `init`, does); and an agent cannot write a `.lex.tex` in a workspace that has no Prism project, since that is `open` mode. Step 1.4's test starts from a project made with `init`, which holds under the rule either way.

Browsers: Playwright 1.56.1 and its three engines are installed globally on this machine and the bundler runs through npx, so browser tests do run here (an earlier note in this plan said otherwise, wrongly). Run in three engines on 2026-12-03: the panel, the AI settings, the bridge, the pages' policy, the start page and the page's toolchain with LexLean's lines (pull requests #45, #47). Not yet run in a browser: the page's agent with its shell (#41), and the editor's `ai.check` inside Prism IDE.

## 6. What only the owner can unblock

In the order they hold work up (#26 landed on 2026-12-03 and Q19b is answered, so both are struck): #38 landing (1.6 and everything after it); the order in which the open pull requests land; a Prism IDE release and pin carrying the extension (#42, #45, #46, #48, #55; Q16); Q5, Q6 (the window's keys); Q9 and Q10 (how words are amended and numbered); Q1a (the agent's terminal in a code project).
