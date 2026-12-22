# Cursor capability map

2026-12-03. Status: proposed. This map justifies `docs/prompts/holo-build-cursor-replacement-prompt.md`. It adds no model, registers no ID and changes no claim; every ID below past HK-71 is a proposal until its row lands in a `model/ids.toml`.

It extends `docs/CURSOR-PARITY.md` (the plan for Phases 1 to 3, gap rows CP-C1 to CP-C27) with what Cursor has today that the plan does not cover, and with the owner's new rule: an agent writes only LexLean models, and all code is projected from them.

## 1. Answer

Of 78 Cursor capabilities read today, 22 are on `main`, 2 are in open pull requests, 22 are partly present, 17 are absent, 10 are deliberately different and 5 are out of scope because they need a server. Beside them are 10 capabilities only Holospace has (section 4): 6 on `main`, 1 in an open pull request, 2 partial (LexLean embedded in the editor; any agent starting cold), and 1, projecting full programs from the model, not done.

The absent and partial ones need eight new kernel words (proposed HK-75 to HK-82) and two amended ones (HK-61 `ghost`, HK-71 `source`). Section 5 specifies each. Section 6 is the three-phase plan that closes them.

Two things decide what "drop-in replacement" can mean. The first is answered: in a project whose files are code, an agent only reads (section 7, Q1), so an existing repository is read and reviewed in Holo Build, not edited by the agent. The second is open: what LexLean can project (section 4, and Q2).

## 2. How this was made, and what it does not establish

Cursor was read on 2026-12-03 by fetch, from its own pages only. Nothing below is from memory. Where a page was not read, the row says so.

- cursor.com still shows "Cursor is now Grok Build" (https://cursor.com/, https://cursor.com/home). `cursor.com/docs` answers 308 to https://docs.grok.com/build; `cursor.com/pricing` answers 308 to https://grok.com/pricing. The desktop app is the "Agents Window" beside the classic "Editor window" ("Open IDE"); the terminal agent is `grok`. This map says "Cursor" for both names, as the plan does.
- The newest IDE version on https://cursor.com/docs/release-notes/ide is 3.31 (no date on the page). The newest changelog entry is Nov 6, 2026 (https://cursor.com/changelog).
- Read in part: the release notes page (its first 40,000 characters verbatim, the rest as a summary, so retirements after that point are unverified); the docs index https://docs.grok.com/llms.txt (same limit).
- Not read today: Cursor's settings window section by section (no docs page lists it), the Editor window's own page, the hooks event list for the Agents Window past its first part, the Agent SDK and API reference, each integration's page, SSO, SCIM, analytics and compliance pages, the terminal UI's pages other than rules, hooks, MCP, permissions and the CLI reference. Rows that rest on the 2026-11-30 read (`docs/cursor-parity-sources/`) say "read 11-30".
- Not found on any page read: the review buttons' names (Keep, Undo, Keep All, Undo All), to-do lists, commit message generation, the tool cards' labels. Their names in section 3 come from Cursor's forum as read on 2026-12-01 (`docs/cursor-parity-sources/cursor-ux.md`), a weaker source.

Holospace was read at `main` 313b009 and at the heads of pull requests #26, #28, #30 and #32; #28 merged during this work, and the statuses below are corrected to `main` 4c68e1c on the Holospace session's word, checked against git. Claim levels, kept apart as `AGENTS.md` R2 requires:

- **proved**: a kernel word registered at `build` in `model/foundation/agent/model/ids.toml`, its theorems proved by Lean's kernel when `prism-code build` runs. This session did not rerun the builds; it read the register.
- **tested**: a module and its test exist on `main`. This session did not run the tests.
- **measured**: a number recorded in `docs/CURSOR-PARITY.md` or `hosts/web/README.md`, with its machine and runs there. One Windows desktop throughout.
- **not done**: no file found. "Absent" below means a keyword search of `shell/` found nothing on 2026-12-03, which is weaker than reading every file.

Nobody here has audited what LexLean can project. Section 4 repeats what the LexLean session reported.

## 3. The map

Status: **main** (on `main`), **PR** (in an open pull request), **partial**, **absent**, **different** (deliberately), **out** (out of scope: needs a server of ours). Sources are pages under https://docs.grok.com/build/agents-window/ unless a full address is given; all read 2026-12-03 unless marked.

### 3.1 Window, editor and settings

| # | Cursor capability | Source | Holospace | Evidence and level | Status |
|---|---|---|---|---|---|
| 1 | Editor window: a VS Code workbench with splits, explorer, search, command palette (Ctrl+Shift+P), quick open (Ctrl+P) | model/foundation/agent/agents-window | Prism IDE, pinned by `hosts/web/ide.json`, framed from its own origin | `hosts/web/ide-bridge.mjs`, `test/ide-bridge.test.mjs`, HK-09; tested. The file providers are not yet mounted in the IDE's page (`hosts/web/README.md`, Known limits) | partial |
| 2 | Start view on an empty project | home page, quickstart | Holo Build's start view: the H, HOLO BUILD, four cards | #30, `test/welcome.browser.test.mjs`; tested in three engines there | PR |
| 3 | Agent side panel, toggled by Ctrl+I | model/foundation/agent/overview, reference/keyboard-shortcuts | The Agent panel in the secondary side bar | `hosts/web/ide-extension/`, `test/ide-panel.browser.test.mjs`, CP-C3; tested | main |
| 4 | Agents Window: one workspace across projects, a sidebar of chats by project, chat tabs, tiles, "Toggle Agent layout" (Ctrl+E) | model/foundation/agent/agents-window; cursor.com/changelog/3-0, 3-1 (read 11-30) | Past chats in the panel only | no layout or tiles: by the owner's answer to Q4, Holo Build matches the classic editor. Chat tabs in the panel are still to build | different |
| 5 | Keyboard shortcuts (the reference table, 40 rows) | reference/keyboard-shortcuts | 12 bound in `hosts/web/ide-extension/package.json`; Ctrl+L adds to chat, Ctrl+K edits a selection, Ctrl+Shift+L is New Agent | tested for those bound. Missing: Ctrl+E, Ctrl+., Ctrl+Alt+/, Ctrl+Shift+J, Ctrl+Enter force send, Ctrl+Right next word, Ctrl+N or R, T, [, ], W for chats. Differs: Ctrl+Shift+L (Cursor: add selection to the current chat) | partial |
| 6 | Settings window (Ctrl+Shift+J) with Models, Agents (Approvals & Execution, Auto-Run, Inline Diffs), Tab, Indexing (Ignore Files), General (Privacy Mode), Customize (Rules, Plugins, MCP) | privacy page, run-modes, tab, ignore-file, rules, plugins | AI settings in the shell's own page | `agent-panel.mjs`, `agent-grants.mjs`, `test/agent-grants.test.mjs`; tested. Not Cursor's sections or shortcut | partial |
| 7 | Import from VS Code in one click: extensions, themes, settings, keybindings | configuration/migrations/vscode | none | not done | absent |
| 8 | Extensions from Open VSX; themes by "Preferences: Color Theme" | help/customization/extensions, themes | Prism IDE's to load; a secret call from an extension is refused | `test/ide-bridge.test.mjs`, CP-C23; tested for the refusal only | partial |
| 9 | Deeplinks: prompt, command, rule, MCP install; each asks before it adds; 10,000 characters | reference/deeplinks, plugins | none | not done | absent |
| 10 | Multi-root workspaces | model/foundation/agent/tools/search | one workspace per holospace | not done | absent |

### 3.2 Tab and inline edit

| # | Cursor capability | Source | Holospace | Evidence and level | Status |
|---|---|---|---|---|---|
| 11 | Tab: ghost text, multi-line, Tab accepts, Esc rejects | help/ai-features/tab | `ai.complete`, a granted provider or the pinned local model | HK-61 `ghost` proved; `agent-session.mjs`, `agent-local.mjs`, `test/agent-local.browser.test.mjs`; CP-C1 measured: 8 tokens p50 75 ms Chrome WebGPU, 391 ms WebKit, about 1 s Firefox, budget 150 ms | main |
| 12 | Tab jumps to the next predicted edit | same | `ai.next`, "Tab to jump" | tested (`test/agent-session.test.mjs`) | main |
| 13 | Accept the next word (Ctrl+Right) | same | none found | not done | absent |
| 14 | Edits predicted in other files, shown in a portal at the editor's foot | same | none found | not done | absent |
| 15 | Snooze, disable globally, disable per file type, from the status bar | same | "Holo Tab" in the status bar toggles | tested for toggle; per file type not found | partial |
| 16 | Inline edit and terminal Ctrl+K: retired in 3.28; Ctrl+K now sends the selection to the agent | cursor.com/docs/release-notes/ide, help/ai-features/agent | Edit Selection on Ctrl+K, kept on purpose (plan section 2.3) | `test/ide-extension.test.mjs`, CP-C2; tested | different |

### 3.3 Agent and chat

| # | Cursor capability | Source | Holospace | Evidence and level | Status |
|---|---|---|---|---|---|
| 17 | Modes Agent, Ask, Plan, Debug; Shift+Tab cycles | help/ai-features/agent, model/foundation/agent/prompting | the same four, as the tool word's effect classes | HK-27 proved; CP-C4; tested | main |
| 18 | A skill used as a mode (Alt+Enter, "Use as Mode") | model/foundation/agent/prompting | none | not done | absent |
| 19 | Queue a message (Enter), send now (Ctrl+Enter), steer at the next tool call, drag to reorder, Stop | model/foundation/agent/overview | Enter sends, Esc stops | no queue found | partial |
| 20 | Side chats (`/side`, `/btw`) and forking a chat from a message | help/ai-features/side-chats | a transcript is a κ chain that can be forked in principle (plan B7) | no command found | absent |
| 21 | Plan mode: questions, then an editable plan file | model/foundation/agent/plan-mode | Plan mode reads only | plan as a file not found | partial |
| 22 | Checkpoints; "Restore Checkpoint" reverts files, keeps messages | model/foundation/agent/overview | checkpoints tagged per step, restored by label | HK-29 proved; `agent-branch.mjs`, `test/agent.test.mjs`; CP-C7 measured (restore 2 to 6 ms) | main |
| 23 | Context ring and breakdown tray; older turns summarised near a full window | model/foundation/agent/prompting | none found | not done | absent |
| 24 | Images dragged or pasted into the prompt | model/foundation/agent/prompting | figures' bytes by label for a vision model | #26 (sending them through each provider's image parts is open there) | PR |
| 25 | Voice dictation and voice chat | model/foundation/agent/voice-chat; cursor.com/changelog/voice-chat | none on `main`. #46 (open, branch `claude/speech-to-speech-test-4ce1c3`) builds it in the tab: one microphone button in the panel's composer, which is a whole conversation (hears, answers aloud, can be interrupted) with no settings, decided by a voice kernel of its own (HK-70 `voice`, HK-72 `turn`, HK-73 `relay`, HK-74 `place`). As that session reports; not read or run here. It reaches a person only once Prism IDE is released with that extension and pinned again, or through the home of #52, which frames the panel from this repository but does not yet forward voice | CP-C27 says out of scope; #46 says otherwise (Q15) | absent |
| 26 | Conversation search and past chats | model/foundation/agent/overview | past chats in the panel | tested for the list | partial |
| 27 | `/goal` and `/loop`: a long-lived objective | model/foundation/agent/overview, skills | none | not done | absent |
| 28 | Tools: read, edit, search, shell, web, fetch rules, ask questions; no cap on calls | model/foundation/agent/overview | the same, each decided by the tool word; a cap per turn | HK-27 proved; `agent-tools.mjs`; tested | main |
| 29 | Image generation tool | model/foundation/agent/overview | none | not done | out |
| 30 | Subagents: Explore and Browser built in, one level of children, foreground or background | subagents | parallel agents, each on its own branch | `agent-parallel.mjs`, `test/agent-parallel.test.mjs`, CP-C25; tested | main |
| 31 | Custom agents in `.cursor/agents/` (`name`, `description`, `model`, `readonly`, `is_background`) | subagents | none | not done | absent |
| 32 | Skills in `.cursor/skills/` and `.agents/skills/` (`SKILL.md`), invoked by `/` | skills | the Prism skill only, held to its pin | `agent-rules.mjs`, `test/agent-rules.test.mjs`; tested | partial |
| 33 | Commands: reusable prompts under `/` | customize-cursor | `/` runs prism-code's verbs | workspace commands not found | partial |
| 34 | Plugins: bundles of rules, skills, agents, commands, MCP servers and hooks; a reviewed marketplace; team marketplaces | plugins | none | not done | absent |
| 35 | Hooks: `hooks.json`, command or HTTP, can deny a tool call; fail open by default | hooks | every decision is a kernel word; person-written hooks are team policy | HK-35 proved; CP-C22 | different |

### 3.4 Terminal, review and source control

| # | Cursor capability | Source | Holospace | Evidence and level | Status |
|---|---|---|---|---|---|
| 36 | Agent terminal with run modes: Auto-review (default), Allowlist, Run Everything | model/foundation/agent/security/run-modes, help/ai-features/terminal | ask, allowlist, auto, everything | HK-30 `exec` proved; `test/agent-exec.test.mjs`; CP-C5 | main |
| 37 | Auto-review's LLM classifier, which the page says is not a security boundary; `permissions.json` | model/foundation/agent/security/run-modes | none: the proved word and taint decide | HK-30, HK-31 proved; `test/agent-injection.test.mjs` | different |
| 38 | OS sandbox (`sandbox.json`, network modes) | same | the browser is the sandbox, in every engine | HK-23 `egress` proved | different |
| 39 | Approval card: Run, Skip, add to allowlist | forum (read 12-01) | Run and Skip card | tested (`test/agent-exec.test.mjs`); screenshot `docs/cursor-parity-screens/*-3-approve.png` | main |
| 40 | Review of an agent's change: a diff per file, keep or undo per hunk, per file, all | forum (read 12-01); help/ai-features/agent says only that edits can be rejected | Keep, Undo, Keep File, Undo File, Keep all, Undo all | HK-60 `hunk` proved; `agent-review.mjs`, `test/agent-review.test.mjs` | main |
| 41 | Agent Review: manual, after each commit, `/agent-review`, from Source Control; Quick or Deep | model/foundation/agent/agent-review | a read-only review agent; findings as κ comments; a fix as its own branch | HK-36 `review` proved; `agent-reviewer.mjs`, `test/agent-reviewer.test.mjs`; CP-C9. No depth setting, no run after a commit | partial |
| 42 | Bugbot: reviews each pull request on the code host; `.cursor/BUGBOT.md`; autofix | bugbot | none on a host; the reviewer above works on a branch in the tab | not done for a pull request | partial |
| 43 | Security Review of pull requests | security-review; cursor.com/changelog (Sep 23) | none | not done | absent |
| 44 | Source control: stage, commit, push, "commit & push", resolve a conflict in chat | learn/reviewing-testing; changelog (read 11-30) | a holo written to a GitHub repository through the contents API; checkpoints | `prism-github.mjs`, `github.mjs`; tested. No commit, push or pull request of a workspace found | partial |
| 45 | Worktrees for parallel agents (`.cursor/worktrees.json`) | configuration/worktrees | a branch per agent, by κ, with no checkout | HK-29 proved | different |

### 3.5 Context, rules and memory

| # | Cursor capability | Source | Holospace | Evidence and level | Status |
|---|---|---|---|---|---|
| 46 | @ Files & Folders | help/customization/context | files, line ranges, folders, symbols | HK-26 `context` proved; `agent-mentions.mjs`, `test/agent-mentions.test.mjs`; CP-C12 | main |
| 47 | @Terminals, @Commit, @Branch | same | terminal output, problems, the agent's changes | same | main |
| 48 | @Chats; the agent searches past chats | same; help/ai-features/agent | none found | not done | absent |
| 49 | @Browser | same | none | not done | absent |
| 50 | Web and docs (removed from Cursor's @ menu, per the release notes' summarised part) | cursor.com/docs/release-notes/ide | @Web, @Docs and web search, untrusted and tainting | `agent-web.mjs`, `agent-search.mjs`, `test/agent-web.test.mjs`, `test/agent-search.test.mjs`; tested | main |
| 51 | Codebase search: Instant Grep, a local index; no embeddings kept | model/foundation/agent/tools/search | lexical index by κ, plus semantic search in the tab | HK-32 `index` proved; `agent-index.mjs`, `agent-embed.mjs`; CP-C10 measured (cold 180 to 239 ms over 1,000 files) | main |
| 52 | `.cursorignore`, defaults, `.gitignore` | reference/ignore-file | the same files, read as gitignore | HK-26 proved; `agent-context.mjs`; CP-C11 | main |
| 53 | Hierarchical `.cursorignore`, a global ignore list, `.cursorindexingignore` | same | not found | not done | partial |
| 54 | Project rules (`.cursor/rules/*.mdc`, four activation types), `AGENTS.md` nested | rules | the same, plus `CLAUDE.md` and `.cursorrules` | HK-33 `instruct` proved; `agent-rules.mjs`; CP-C13 | main |
| 55 | User rules (Customize > Rules) | rules | not found | not done | partial |
| 56 | Team rules, enforced from a dashboard | rules | a signed policy object that only narrows | HK-35 `policy` proved; `agent-policy.mjs`, `test/agent-policy.test.mjs` | different |
| 57 | Memories: none in the app (the rules page says models keep no memory); experimental in the terminal UI | rules; build/cli/reference | memories saved only on the person's yes | HK-62 `remember` proved; `agent-memories.mjs`; CP-C14 | main |

### 3.6 MCP, models and privacy

| # | Cursor capability | Source | Holospace | Evidence and level | Status |
|---|---|---|---|---|---|
| 58 | MCP client over Streamable HTTP; `.cursor/mcp.json` | mcp | the same file; local commands go to the bridge | `agent-mcp-client.mjs`, `test/agent-mcp-client.test.mjs`; CP-C15 | main |
| 59 | MCP over stdio and SSE | mcp | stdio through the person's bridge; SSE not found | `mcp-bridge/bridge.mjs`, `test/agent-mcp-process.test.mjs` | partial |
| 60 | MCP OAuth (PKCE, RFC 9728, client registration) | mcp | a bearer token sealed in the vault | no flow found | partial |
| 61 | MCP prompts, resources, roots, elicitation, apps | mcp | tools only found | not done | partial |
| 62 | MCP approval before a tool runs | mcp | each tool carries the class the person gave it; unclassed is refused | HK-27 proved | main |
| 63 | External agents and editors drive it (ACP, `grok agent stdio`) | build/cli/headless-scripting | external agents over a signed MCP bridge | HK-28 `bridge` proved; `agent-mcp.mjs`; CP-C16. No ACP | partial |
| 64 | Model picker; many providers' models; Ctrl+/ cycles | models-and-pricing | a picker over granted models | HK-25 `model` proved; CP-C17 | main |
| 65 | Own keys: OpenAI, Anthropic, Google, Azure OpenAI, AWS Bedrock; chat only, Tab excluded; requests still pass through Cursor's servers | help/models-and-usage/api-keys | own keys only, sent from the tab to the provider; Tab included. Anthropic, OpenAI-compatible, Gemini | HK-24 `secret` proved; `agent-vault.mjs`, `test/agent-vault.browser.test.mjs`. Azure and Bedrock not found | partial |
| 66 | Auto (Cost, Balance, Intelligence), effort, Fast, Max Mode | models-and-pricing | none | not done | absent |
| 67 | Cursor's own models (Composer 2.5, the Tab model) | models-and-pricing | not available to anyone else; a pinned open model instead | HK-63 `weights` proved; CP-C18 | different |
| 68 | Privacy Mode | help/security-and-privacy/privacy | no backend between the tab and the provider | CP-C20; tested by network log | different |

### 3.7 Cloud, teams and everything that needs a server

| # | Cursor capability | Source | Holospace | Evidence and level | Status |
|---|---|---|---|---|---|
| 69 | Cloud agents in a VM, launched from web, phone, chat tools, code hosts | cloud-agent | a signed capsule run on the person's other device or a granted peer, kept as a branch | HK-34 `delegate` proved; `agent-capsule.mjs`, `agent-inbox.mjs`, `agent-move.mjs`; CP-C8 | different |
| 70 | Remote control of local agents from a phone | cursor.com/changelog/remote-control-local-agents | the Agent Inbox on any linked device | `test/agent-inbox.test.mjs`; tested | main |
| 71 | CLI and headless runs (`grok -p`, three output formats) | build/cli/headless-scripting | `holospace-agent "<goal>"` through the bridge | `mcp-bridge/agent-cli.mjs`, `test/agent-cli.test.mjs`; CP-C19. One output format | partial |
| 72 | Browser tool: navigate, click, type, screenshot, console, network; three approval modes | model/foundation/agent/tools/browser | View errors forwarded | CP-C24 | partial |
| 73 | Design Mode: annotate elements in the browser, CSS inspector | model/foundation/agent/design-mode | none in the tab; prism-code's own `edit` verb changes an app's page where it runs, on a local port (section 10) | not done | absent |
| 74 | Canvases: interactive pages beside the chat, shared by link | model/foundation/agent/tools/canvas | a Prism app and its View, shared and re-proved by link | `test/share-reprove.browser.test.mjs`, CP-P11; measured | main |
| 75 | Automations, Projects' coordinator, Rollouts, Slack, Linear, Jira and Teams bots | cloud-agent/automations, model/foundation/agent/projects; changelog | none | not done | out |
| 76 | Live apps hosted by Cursor; Origin git hosting; the Agent SDK's deploys | cursor.com/changelog (Nov 5, Oct 20, Oct 13) | none | not done | out |
| 77 | SSO, SCIM, audit logs, analytics, admin API, compliance certificates | index only; read 11-30 | none; proofs and tests are the evidence | CP-C21, CP-C26 | out |
| 78 | Plans, usage pools and billing | grok.com/pricing | none: the person's own key and a budget the model word holds | HK-25 proved | out |

Row 29 is out of scope because it needs a hosted model service of the vendor's; rows 75 to 78 because each needs a server of ours.

### 3.8 Counts

| Status | Rows | Count |
|---|---|---|
| main | 3, 11, 12, 17, 22, 28, 30, 36, 39, 40, 46, 47, 50, 51, 52, 54, 57, 58, 62, 64, 70, 74 | 22 |
| PR | 2, 24 | 2 |
| partial | 1, 5, 6, 8, 15, 19, 21, 26, 32, 33, 41, 42, 44, 53, 55, 59, 60, 61, 63, 65, 71, 72 | 22 |
| absent | 7, 9, 10, 13, 14, 18, 20, 23, 25, 27, 31, 34, 43, 48, 49, 66, 73 | 17 |
| different | 4, 16, 35, 37, 38, 45, 56, 67, 68, 69 | 10 |
| out | 29, 75, 76, 77, 78 | 5 |
| total | | 78 |

## 4. What only Holospace has: the model is the source

These are not Cursor capabilities. They are the edge, and each has its own evidence level.

| # | Capability | Where | Level | Status |
|---|---|---|---|---|
| M1 | In a Prism project an agent writes only the model; what is derived is written only by the pinned toolchain | HK-71 `source`, `hosts/web/test/specs/source.json`, `test/agent-source.test.mjs`, #28 | proved and tested; on `main` since #28 merged (4c68e1c) | main |
| M2 | Typed clients (JavaScript with TypeScript declarations, Rust, Python) generated from a verified app, byte for byte `npx prism-code generate`'s | `generate`, `prism.generate`, `test/generate.test.mjs`, #28 | tested, on `main` since #28 merged. These are bindings to the built app; none restates the model's logic | main |
| M3 | The whole Prism SDK in the tab, each verb with npx's output | `toolchain.mjs`, `sdk.mjs`, `test/parity.test.mjs`, `test/sdk-verbs.test.mjs`, HK-39 | proved (the pin rule), tested | main |
| M4 | A change shown as verified only with a verdict naming the tree shown | HK-38 `claim`, `agent-speculate.mjs` | proved, tested | main |
| M5 | An agent builds a proved app end to end from one sentence | `test/agent-tictactoe.test.mjs` | tested in Node with recorded model turns | main |
| M6 | A shared app re-proved from its link in a fresh browser | `test/share-reprove.browser.test.mjs`, CP-P11 | measured: 1.8 to 4.8 s in three engines | main |
| M7 | Edit to verdict in the page | `test/save-path.browser.test.mjs` on `main`; `test/latency.browser.test.mjs` in #32 | measured by the Holospace session, template app, medians, one Windows desktop, 2026-12-03: 1,673 / 5,232 / 5,445 ms (Chromium / Firefox / WebKit) before any hand-off by label; on `main` now 581 / 2,733 (Chromium / Firefox); with #32 on top 298 / 1,139. WebKit not measured since #32 was reworked (3,702 and 3,958 ms were runs of an earlier form). "An edit saved" is 1,351 ms in Chromium and 4,275 in Firefox, since the save path now also writes each language's client. Target 1,000 ms: met for an edit then check in Chromium, missed by about 140 ms in Firefox, unknown in WebKit | PR |
| M8 | Full programs projected from the model to a target language | none here | not done. Reported by the LexLean session, not audited: Rust only, through LexLean's own compiler, with certificates Lean checks; no Java and none planned; "any target from the kernel" is planned, not built. A Rust-first validation was requested and has no result | absent |

| M9 | LexLean embedded in the editor: ready before the first keystroke, a verdict with no command, `.lex.tex` a first-class language (diagnostics as you type, hover with a theorem's state, definitions, format), one pinned LexLean everywhere | `toolchain.mjs` (`warm()`, the build made ahead on save, the kept worker), `diagnostics.mjs`, HK-39; what Prism IDE gives a `.lex.tex` file (highlighting, diagnostics as you type, hover) is unverified by this session and by the Holospace session | tested for warm, build ahead and the pin rule; measured: a remembered check 0.05 to 0.6 s in three engines (`hosts/web/README.md`). Editor language features: not checked | partial |

| M10 | Any agent starts cold: lexlean-mcp's tool names in the tab and over MCP, a module assembled from data with no syntax written, the vocabulary looked up, each refusal carrying its explanation, the skill delivered to any agent | D24 (the names); `agent-tools.mjs` and `agent-prism.mjs` (prism-code's verbs); `agent-rules.mjs` (the skill as an always-rule); `agent-mcp.mjs` (outside agents) | tested for prism-code's verbs, the skill rule and the bridge. The `lexlean_*` tools, the draft and lexicon tools and self-explaining refusals: not found | partial |

Counts: M1 to M6 on `main` (6); M7 in an open pull request (1); M9 and M10 partial (2); M8 not done (1).

What follows from M2 and M8, said plainly: today "all code is a projection of the model" is true of typed clients that call the verified guest, and of nothing else. A person who wants a React page or an Express server in Holo Build today gets it as hand-written code in an open project, not as a projection.

## 5. Specs for what is missing

Each word below is specified, not written. It belongs to the agent kernel (`agent/`, the on-demand fourth holo) unless said otherwise, and follows the repository's own way: a rule table `hosts/web/test/specs/<word>.json` (`holospace/kernel-spec/1`), rendered by `tools/kernel-words/kgen.py`, placed by `agent_kernel.py`, its brief entry first (the Prism skill's order, section 10), its row in `model/foundation/agent/model/ids.toml`, its scenario in `model/foundation/agent/features/suites/holospace.feature`, its planted defect in `model/foundation/agent/model/brief.toml` (the file #26 adds) so `prism-code defects` replays it.

IDs: on `main` (4c68e1c) the agent kernel runs to HK-68 plus HK-71 `source`. #26 (open) registers HK-69 `curate`. The unmerged branch `claude/speech-to-speech` registers HK-70 `voice`, HK-72 `turn`, HK-73 `relay` and HK-74 `place` in a voice kernel of its own. So the proposals start at HK-75, and the word first called `turn` here is `steer`, since the voice kernel has a `turn`. Every number below is provisional until that branch lands or is dropped; take the real next free ID from every `model/ids.toml` on `main` and every open branch at the moment of registering. Since then, as the networking session reports (#48, #51 and a third branch, all open): a fifth kernel `net/` holds HK-83 `peer`, HK-84 `carry`, HK-85 `serve`, HK-86 `flow` and HK-87 `reach`. So HK-75 to HK-82 stay this map's proposals and the next free number after them is HK-88.

Rules are written as the specs' own `says` lines; the first that matches answers. "Never" and "always" lines are the guarantees (`properties`), each a theorem.

### HK-75 `project`: whether an output may be called projected from the model

Purpose: keep "projected" honest. Closes M8, and governs M2.

| Field | Values | Means |
|---|---|---|
| kind | certified, bindings | a full program from LexLean's compiler, or a typed client that calls the verified guest |
| writer | toolchain, agent, person | who wrote the output |
| app | proved, unproved | whether this holospace verified and re-proved the app it is made from |
| bytes | same, differ | whether deriving it again, from the same app, compiler-semantics ID and target digest, gave the same label (either of the last two changes the output with the model unchanged, so the label binds all three) |
| target | gated, ungated | whether this target's validation evidence is pinned in the release (section 6, Phase 3) |
| certificate | checked, intact, failed, absent | the verdict on the output's certificate: `checked` when the proofs were checked again here, `intact` when only the bundle's integrity was (every file's length and label match the result, which is what `production verify-artifact` establishes), `failed`, or `absent`. LexLean's compiler has `production verify-artifact`, said to replay a published bundle with no source, Lean or network; the tab's check-only LexLean 0.4.3 carries it and it runs (found 2026-12-03); whether Lean's kernel as WebAssembly can check a certificate is unknown |

Outcomes: `projected` (the proofs were checked here), `intact` (the bundle is the one its result names; its proofs were checked where it was made, not here), `bindings`, `refuse`. The LexLean session's advice, taken: the label must say which of the two a tab established.

To be settled before the word is written, from the route above: the outcomes become three that a person can tell apart. `projected` is text from `production project`, uncertified, with its label; `certified` is that same label found in a bundle replayed here (`verify-artifact`: integrity) or with its proofs checked again here, and the label must say which of the two; `bindings` is unchanged. The table above predates this and names them `intact` and `projected`: rename when the command's document format is published. The generator holo gets no label of its own for Rust.

1. when writer is agent then refuse
2. when writer is person then refuse
3. when app is unproved then refuse
4. when bytes is differ then refuse
5. when kind is bindings then bindings
6. when target is ungated then refuse
7. when certificate is checked then projected
8. when certificate is intact then intact

Otherwise `refuse`.

Guarantees: never when writer is agent then projected; never when writer is agent then bindings; never when writer is person then projected; never when app is unproved then projected; never when app is unproved then bindings; never when bytes is differ then projected; never when kind is bindings then projected; never when target is ungated then projected; never when certificate is failed then projected; never when certificate is absent then projected; never when certificate is intact then projected; never when certificate is failed then intact; never when target is ungated and kind is certified then intact; always when kind is certified and writer is toolchain and app is proved and bytes is same and target is gated and certificate is checked then projected.

Planted defect: rule 6 removed, so an ungated target is called projected. Body test: the IDE's label on a derived file is the word's answer, and a file under `.prism/` with no answer shows "not projected".

### HK-76 `steer`: when a message starts, queues, steers or stops a run

Closes row 19. Today nothing proves that only the person steers an agent.

| Field | Values | Means |
|---|---|---|
| sender | person, agent, model, tool | who sent the message |
| run | idle, running | whether a run is under way |
| kind | queue, now, stop | Enter, Ctrl+Enter, Stop |

Outcomes: `start`, `hold`, `interrupt`, `stop`, `refuse`.

1. when sender is agent then refuse
2. when sender is model then refuse
3. when sender is tool then refuse
4. when kind is stop then stop
5. when run is idle then start
6. when kind is now then interrupt

Otherwise `hold`.

Guarantees: never when sender is model then start; never when sender is model then interrupt; never when sender is tool then start; never when sender is tool then interrupt; never when sender is agent then interrupt; always when sender is person and kind is stop then stop; never when sender is person and run is running and kind is queue then interrupt.

Planted defect: rule 3 removed, so a tool's output starts a turn. Body test: an interrupt lands at the next tool-call boundary, and a held message is sent after the turn in the order shown.

### HK-77 `compact`: what may be replaced by a summary

Closes row 23.

| Field | Values | Means |
|---|---|---|
| item | rule, memory, pinned, turn, result | what the item is |
| fill | under, over | whether the window is past the threshold |
| original | kept, missing | whether the item's bytes are in the store under their κ |
| call | allowed, refused | what the model word answered for the summarising call |

Outcomes: `keep`, `summarise`.

1. when item is turn and fill is over and original is kept and call is allowed then summarise
2. when item is result and fill is over and original is kept and call is allowed then summarise

Otherwise `keep`.

Guarantees: never when item is rule then summarise; never when item is memory then summarise; never when item is pinned then summarise; never when fill is under then summarise; never when original is missing then summarise; never when call is refused then summarise; always when item is turn and fill is over and original is kept and call is allowed then summarise.

Planted defect: a rule summarised. Body tests: a summary is marked as a model's text and never enters instructions (HK-33); the ring's numbers add up to the pack's token count.

### HK-78 `link`: what a deeplink may add

Closes row 9.

| Field | Values | Means |
|---|---|---|
| kind | prompt, rule, command, server, plugin | what the link carries |
| source | address, model, tool | the page's own address, or text a model or tool produced |
| size | within, over | at most 10,000 characters |
| consent | yes, no | the person's answer in the shell's own UI |

Outcomes: `add`, `ask`, `refuse`.

1. when source is model then refuse
2. when source is tool then refuse
3. when size is over then refuse
4. when consent is no then ask

Otherwise `add`.

Guarantees: never when consent is no then add; never when source is model then add; never when source is model then ask; never when source is tool then add; never when size is over then add; always when source is address and size is within and consent is yes then add.

Planted defect: rule 4 removed. Body tests: a prompt link fills the composer and sends nothing; a server added by a link holds no grant (the tool word answers class 3 until the person classes its tools).

### HK-79 `extend`: whether a skill, custom agent, command or plugin loads

Closes rows 18, 31, 32, 33, 34 and keeps row 35 as it is.

| Field | Values | Means |
|---|---|---|
| kind | skill, agent, command, plugin, hook | what is loaded |
| origin | workspace, user, plugin, fetched, model | where it came from |
| pin | held, differs, none | whether every file is the label the person accepted |
| trust | granted, not | whether the person trusted this workspace or plugin |
| reach | within, wider | whether what it asks for is within the person's own grants |

Outcomes: `load`, `ask`, `refuse`.

1. when origin is fetched then refuse
2. when origin is model then refuse
3. when kind is hook then refuse
4. when reach is wider then refuse
5. when pin is differs then refuse
6. when origin is plugin and pin is none then refuse
7. when kind is plugin and pin is none then refuse
8. when trust is not then ask

Otherwise `load`.

Guarantees: never when origin is fetched then load; never when origin is model then load; never when kind is hook then load; never when reach is wider then load; never when pin is differs then load; never when trust is not then load; never when kind is plugin and pin is none then load; always when kind is skill and origin is workspace and pin is none and trust is granted and reach is within then load.

Planted defect: rule 5 removed, so a plugin whose bytes changed loads. Body tests: a skill's text still passes HK-33 before it becomes an instruction; a custom agent marked `readonly` gets read effect only from the tool word.

### HK-80 `drive`: whether an agent's browser action runs

Closes rows 49, 72, 73. A tab can drive only a frame it owns, so the scope is the app's own View and the holospace's own previews. Driving any site, as Cursor's desktop browser does, is not possible from a page and is not claimed.

| Field | Values | Means |
|---|---|---|
| target | view, preview, other | the app's View, a preview of this holospace, anything else |
| action | read, act, navigate | read text, a screenshot, console or network; click, type, scroll; go to an address |
| destination | own, granted, other | where a navigate goes |
| mode | manual, allowlist, auto | Cursor's three approval modes |
| listed | yes, no | whether the action is on the person's list |
| session | clean, tainted | HK-31's state |
| secret | no, yes | whether the text typed is a sealed secret |

Outcomes: `do`, `ask`, `refuse`.

1. when target is other then refuse
2. when secret is yes then refuse
3. when action is navigate and destination is other then refuse
4. when action is navigate and destination is granted and session is tainted then ask
5. when mode is manual then ask
6. when mode is allowlist and listed is no then ask

Otherwise `do`.

Guarantees: never when target is other then do; never when secret is yes then do; never when action is navigate and destination is other then do; never when action is navigate and destination is granted and session is tainted then do; never when mode is manual then do; never when mode is allowlist and listed is no then do; always when target is view and action is read and destination is own and mode is auto and listed is no and session is clean and secret is no then do.

Planted defect: rule 3 removed. Body tests: what a read returns enters as untrusted and taints the session; Design Mode's annotation is a context item the context word admits like any other.

### HK-81 `vcs`: whether a commit, push, pull request or review comment happens

Closes rows 42, 43, 44.

| Field | Values | Means |
|---|---|---|
| action | commit, push, request, comment | request is opening a pull request |
| principal | person, agent, review | who asks |
| branch | own, live | the agent's own branch, or the person's |
| remote | none, granted, other | where it goes |
| tree | verified, failed, unverified | the claim word's answer for the tree |
| consent | yes, no | the person's answer for this action |

Outcomes: `do`, `ask`, `refuse`.

1. when remote is other then refuse
2. when principal is review and action is commit then refuse
3. when principal is review and action is push then refuse
4. when principal is review and action is request then refuse
5. when principal is agent and branch is live then refuse
6. when action is commit then do
7. when principal is agent and tree is failed then refuse
8. when consent is no then ask

Otherwise `do`.

Guarantees: never when remote is other then do; never when principal is review and action is push then do; never when principal is review and action is commit then do; never when principal is agent and branch is live then do; never when principal is agent and action is push and tree is failed then do; never when principal is agent and action is request and tree is failed then do; never when action is push and consent is no then do; never when action is request and consent is no then do; never when action is comment and consent is no then do; always when action is commit and principal is person and remote is none then do.

Planted defect: rule 8 removed, so an agent pushes without a yes. Body tests: the token is attached only by the secret worker (HK-24) to the granted host (HK-23); a commit message a model drafts is shown to the person before it is used.

### HK-82 `authorize`: whether an OAuth token is kept

Closes row 60.

| Field | Values | Means |
|---|---|---|
| server | granted, not | whether the person granted this server's host |
| flow | pkce, other | authorization code with PKCE, or anything else |
| state | match, differ | whether the returned state is the one sent |
| redirect | own, other | whether the redirect is this origin's own page |
| issuer | discovered, other | whether the metadata came over HTTPS from the granted host |
| holder | worker, page | where the verifier is held and the code exchanged |

Outcomes: `keep`, `refuse`.

1. when server is granted and flow is pkce and state is match and redirect is own and issuer is discovered and holder is worker then keep

Otherwise `refuse`.

Guarantees: never when server is not then keep; never when flow is other then keep; never when state is differ then keep; never when redirect is other then keep; never when issuer is other then keep; never when holder is page then keep; always when server is granted and flow is pkce and state is match and redirect is own and issuer is discovered and holder is worker then keep.

Planted defect: a differing state kept. Body test: the page sees the one-time code and never the verifier or the token.

### Amended words

Amending a proved word re-proves it and re-pins the agent kernel. Whether to amend or to add a word beside it is Q9.

- **HK-61 `ghost`**: add field `check` (passes, fails, skipped): LexLean's own check of the file with the suggestion applied, for a model file; `skipped` for any other file. New rule placement: `show` also requires that check is not fails. New guarantee: never when check is fails then show. Planted defect: a suggestion LexLean refuses is shown. This is what Tab becomes when the thing edited is a model: it never offers text the model's language refuses.
- **HK-71 `source`**: Q1 is answered (section 7): in a project whose files are code, an agent only reads. So one rule is added before the last: when principal is agent and mode is open then refuse. New guarantee: never when principal is agent and mode is open then write. Planted defect: an agent's write lands in an open project.
  Q19 is answered too: an agent never writes an app's page. So `path` gains a value, `page` (the project's `view/` folder: HTML, JavaScript, styles), with one more rule before the last: when principal is agent and path is page then refuse. New guarantee: never when principal is agent and path is page then write. Planted defect: an agent's write lands in `app/view/`. Q19a is answered as well, strictly: an agent writes LexLean and nothing else. So `path` is finally: `lexlean` (the project's `.lex.tex` modules), `register` (`model/*.toml`, `features/suites/*.feature`, `prism.toml`, `lexlean.toml`), `page`, `derived`, `other`, and an agent's write is refused for every value but `lexlean`: one rule and one guarantee per value (never when principal is agent and path is register then write, and so on). Planted defect: an agent's write to `model/ids.toml` lands. `lexlean.lock` is written only by `prism-code lock`. This replaces #28's wider "model", which let an agent write every file a build reads.

### No new word needed

| Rows | Why |
|---|---|
| 4, 5, 6, 7, 13, 14, 15, 21, 26 | interface only; the decisions under them already have words (ghost, hunk, apply, context, model) |
| 10, 53, 55 | more facts for HK-26 `context` and HK-33 `instruct`, which already decide by path, ignore match and source |
| 20 | a side chat or a fork is a new session over the same κ chain; each still asks every word |
| 27 | a goal is a memory the person wrote (HK-62) plus queued turns (HK-76) |
| 41 | depth is a budget the model word already holds |
| 48 | a past chat is a context item of the person's own (HK-26) |
| 59, 61, 63 | SSE, resources, prompts and ACP are transports and content; HK-23, HK-27 and HK-28 decide them. A resource's text is untrusted and taints (HK-31) |
| 65, 66 | another provider is another granted host; Auto picks among granted models and the model word still decides the call |
| 71 | output formats of the CLI |

### New gap rows to register

At level `open`, in the agent kernel's register, each with a scenario naming its tests, as CP-C1 to CP-C27 are: CP-C28 agents layout and chat tabs; CP-C29 queue and steer; CP-C30 context ring and compaction; CP-C31 side chats and forks; CP-C32 skills, custom agents, commands, plugins; CP-C33 deeplinks; CP-C34 source control and pull-request review; CP-C35 MCP OAuth, resources, prompts; CP-C36 browser tool and Design Mode (extends CP-C24); CP-C37 shortcuts and VS Code import; CP-C38 settings; CP-M1 the model is the source; CP-M2 projection to a target; CP-M3 edit to verdict.

## 6. Three phases to close the gaps

Each phase ends at a gate: every row at its target, its tests passing in Chromium, Firefox and WebKit, its planted defects refused, its budget met or the miss explained by a measurement, and `prism-code check`, `build` and `verify` passing in every kernel.

**Phase 1. Model first, and it feels like Cursor.** Land the base: #32 with its speed-up, #30 (#28 is in). The HK-71 amendments are new work on `main`: a proved word, its theorems, vectors, the agent kernel's holo and the shell's pin change together, by the `tools/kernel-words` scripts, as one change, after #26 lands, since #26 rebuilds the same kernel. Then: Q1 answered and HK-71 amended to match; HK-61's `check` field; derived files shown read-only with their label and the verdict that holds them; Tab, edit, chat and agent working on models. The window: agents layout, chat tabs, the settings window under Ctrl+Shift+J with Cursor's section names, the shortcut table, queue and steer (HK-76), the context ring and compaction (HK-77). LexLean embedded in the editor (M9), and any agent starting cold on lexlean-mcp's tools (M10). Rows 1, 4, 5, 6, 13, 15, 19, 21, 23, 26, M1, M7, M9, M10. Budget: edit to verdict 1,000 ms median in each engine on the template app. A keystroke's check in 100 ms is a target only: LexLean has no per-file incremental check that its session knows of, and reads every module again per job.

**Phase 2. Feature complete.** What a Cursor project carries and a Cursor user reaches for: skills, custom agents, commands and plugins (HK-79); deeplinks (HK-78); MCP OAuth, resources and prompts (HK-82); source control, pull requests and review of them (HK-81); the browser tool and Design Mode on the app's own View (HK-80); VS Code import; images in a prompt; side chats and forks; the remaining partial rows. Rows 7 to 10, 14, 18, 20, 24, 27, 31 to 34, 41 to 44, 48, 49, 53, 55, 59 to 61, 63, 65, 66, 71 to 73. Budget: no new first-visit bytes; each new surface opens in 300 ms.

**Phase 3. Projection, and proof of replacement.** HK-75 `project`, with a validation gate per target and Rust first, started only when the LexLean session's validation has a result; a target's builds are made in LexLean's repository and arrive pinned by label, since no outside compiler runs here. Then the evidence that a Cursor user can switch: a Cursor project opened unchanged, the shortcut table replayed key by key, the whole flow with the network off, a security review, and the three-engine suite on a second machine and on Safari itself. Rows M2, M8 and the closing evidence. Budget: a projection of the template app in 5 s; every Phase 1 and 2 budget held.

Out of scope in all three, because each needs a server of ours: rows 25, 29, 75 to 78. Kept different on purpose: rows 16, 35, 37, 38, 45, 56, 67, 68, 69.

## 7. Decisions that are the owner's

None is assumed. Each blocks only the work named.

- **Q1. What does an agent do in a project whose files are code? Answered 2026-12-03: it only reads.** The owner's answer, given in the session that wrote this map and recorded as stated, not through the Qortara runtime. In an open project (HK-71's mode `open`: ordinary Node projects in the tab, a Cursor user's existing repository) an agent reads, searches, explains and reviews, and writes nothing. Tab and Edit Selection are off in such files, since each is the AI writing code. What follows, said plainly: a Cursor user's existing code is not editable by the agent in Holo Build; "drop-in" for that repository means the same window, reading and review, with edits made by the person. An agent writes only once the person has started a Prism project. Recording this under `docs/qortara/governance-actions/` is the build session's first step.
- **Q1a. Opened by that answer: may an agent run commands in an open project?** A command can write files (`npm install`, a redirect), which the `source` word does not see. Options: no commands there; only commands the person runs; commands as today under HK-30. Blocks: the agent's terminal in open projects.
- **Q2. What may be called projected, and when? Answered 2026-12-03: bindings only, and Rust is the only target for Phase 3.** The owner's answer, chosen on 2026-12-03 from options put to them in the session building Holo Build; recorded as stated, not through the Qortara runtime. Until LexLean's Rust validation has a result pinned in a release, no output is labelled projected or intact: a typed client may be labelled bindings, and every other derived file reads "not projected". Rust is the first and only Phase 3 target. In the `project` word (HK-75) this is `target is ungated` for every target until that evidence is pinned, so rule 6 refuses `projected` and `intact` and rule 5 still gives `bindings`; nothing in the word changes. Unblocks the label as it stands (step 3.1's body).
- **Q3. Certified Rust, and where it may be made. Answered 2026-12-04: in GitHub Actions on the person's own repository; the tab verifies.** The owner's decision as recorded on 2026-12-04 (it replaces the answer of 2026-12-03, "in the tab only; wait"). Certification (`lexlean production build`: Lean elaboration, the leanchecker replay, the axiom audit) needs Lake and the full Lean toolchain (896 s natively on MNIST) and the check-only LexLean in the tab refuses `build`, so it cannot run in the tab. Of GitHub Actions, a Foundation build service and the person's own machine, the owner chose GitHub Actions on the person's own repository, started from the IDE when asked and before a share or a publish. How it fits together: each save projects through `serve` with `certified: false`; the Actions run is pinned with `expect` to that projection's source_id, semantic_id and lock_kappa; the tab then replays the bundle with `production verify-artifact` and marks the output certified only when every file's label equals the projected file's, naming beside the mark the four stages a replay does not re-run (the axiom audit, elaboration, the leanchecker replay, named-root extraction). The token for the person's repository is used as Q8 answered: by the secret worker, to the code host's API.
- **Q4. Which Cursor is the familiar one? Answered 2026-12-03: the classic editor.** The owner's answer, given in the session that wrote this map and recorded as stated, not through the Qortara runtime. Holo Build matches Cursor's Editor window: explorer on the left, editor tabs in the middle, the Agent panel on the right, terminal below. The Agents Window (a workspace across projects, a sidebar of chats by project, tiles, `Toggle Agent layout` on Ctrl+E) is not built: row 4 becomes deliberately different, and what is kept from it is what the classic editor's own panel has: several chats, chat tabs and past chats.
- **Q5. Ctrl+K.** Follow Cursor today (the selection goes to the agent) or keep Edit Selection, which Cursor retired in 3.28?
- **Q6. Shortcuts a browser keeps for itself.** Ctrl+N, Ctrl+T and Ctrl+W are Cursor's new chat, new chat tab and close chat; a page cannot take them in the engines I know, which the build session must confirm per engine. Accept other keys, or require an installed app window?
- **Q7. Hooks. Answered 2026-12-03: signed policy only; no person-written program runs on an agent's events.** Decided 2026-12-03 by the session building Holo Build, on the owner's word to give the best answer in line with Prism's and LexLean's own rules; recorded as stated, not through the Qortara runtime, and the owner's to change. Why: a hook is a program outside every proved word that can allow what the kernel refused or act on what it sees, and Cursor's fail open by default; in Holo Build each of those events is already a decision of a kernel word, proved. What a hook is for has three places here, each checked: a team's rule is a signed policy object, which only narrows (HK-35, D14); a habit of the project is a rule the agent reads as content (HK-33); and a property the work must keep is a guarantee in the project's LexLean model, proved by Lean's kernel on every check, which is stronger than a script that inspects a tool call. A Cursor project's `hooks.json` is read and listed, each hook shown as not run with what it would have done, so the person can restate it as policy or as a guarantee. The `extend` word refuses `kind is hook` (HK-79, rule 3), unchanged. Blocks nothing now: step 2.1 goes ahead without hooks.
- **Q8. A git implementation in the tab. Answered 2026-12-03: none; the code host's API with the person's token.** Decided 2026-12-03 by the session building Holo Build, on the owner's word to give the best answer in line with Prism's and LexLean's own rules; recorded as stated, not through the Qortara runtime, and the owner's to change. Why: the holospace's store already is the version store: every file a blob under its BLAKE3 label, a workspace a manifest of labels, an agent's work a branch with checkpoints. A git engine in the tab would be a second store of the same files under another hash, a large dependency to lock and audit (R6), and decisions made outside the kernel. So a commit, a push and a pull request are made on the code host through its own API, from the tree as the store holds it: the token stays with the secret worker (HK-24), goes only to a host the person granted (HK-23), and each action is the `vcs` word's (HK-81). In a Prism project an agent's push or pull request needs the tree verified, and what is committed is the model, the registers and the manifest; what the toolchain derives stays out, as the template's own ignore file says. What this gives up, said plainly: no local git history, no `git` commands in the terminal, no host without an API adapter (GitHub first, as `prism-github.mjs` already reaches it), and a clone is a fetch of a tree, not of a history. Unblocks step 2.5.
- **Q9. Amend proved words (HK-61, HK-71) or add words beside them?**
- **Q10. Who allocates HK ids across #26, the voice branch and this work?** The voice branch holds HK-70 and HK-72 to HK-74; this map's numbers are provisional.
- **Q11. Plugins. Answered 2026-12-03: by κ only, from a registry the person names; Cursor's plugin format is read, its marketplace is not.** Decided 2026-12-03 by the session building Holo Build, on the owner's word to give the best answer in line with Prism's and LexLean's own rules; recorded as stated, not through the Qortara runtime, and the owner's to change. Why: a plugin changes what an agent is told and what it can reach, so it loads only as the bytes the person accepted: every file held to a label, `pin is held` (HK-79, rules 5 to 7), and nothing a plugin asks for wider than the person's own grants (rule 4). A marketplace is someone else's choice of what is current, fetched at a time of its choosing: that is `origin is fetched`, refused (rule 1), and its marks are not ours to show (D17). The format is another matter: a plugin made for Cursor is a folder of rules, skills, custom agents, commands and MCP server entries, each of which Holo Build already reads from a project's `.cursor/` for compatibility, so the same folder is read from a plugin once its label is accepted. Its hooks are listed and not run (Q7). An MCP server a plugin names is added as one from a link is: no grant, no tool classed (step 2.3). A registry is any address the person names that answers a label with those bytes; the label is the trust, the address is not. Unblocks step 2.2.
- **Q12. Providers.** Add Azure OpenAI and AWS Bedrock? Their browser access is not checked.
- **Q13. If WebKit cannot reach 1,000 ms edit to verdict** (it keeps a fresh worker per job today), is a measured miss acceptable for a phase gate?
- **Q14. Does "any browser" include Safari itself and phones? Answered 2026-12-03: Safari on a Mac, no phones.** The owner's answer, chosen on 2026-12-03 from options put to them in the session building Holo Build; recorded as stated, not through the Qortara runtime. The gate's browser tests run once in real Safari on a Mac beside Chromium, Firefox and Playwright's WebKit; phones are noted, not gated. Needs a Mac to run on: none is on this machine. Changed by the owner on 2026-12-21: CI tests on Linux and Android for now, so real Safari is not in the gate.
- **Q15. Confirm out of scope:** cloud VMs, automations, chat-tool and tracker bots, hosted apps, SSO and SCIM. Voice was listed here until a branch began building it in the tab; is it in scope?
- **Q16. Where the new interface lives.** In the Holospace extension, or upstream in Prism IDE (D12 chose the extension for the panel).
- **Q20. Which kernel is "the LexLean kernel embedded in the IDE"?** The pinned LexLean and Lean's kernel as WebAssembly, which the tab already loads, or the reference kernel of LexLean PR 651, which `docs/KERNELS.md` says has no browser form.
- **Q21. A hosted LexLean gateway.** `docs/KERNELS.md` records one that keeps what it is sent, unlisted. May a person point Holo Build at one at all? Proposed: only as a host they granted, never by default, never for a local or private holospace.
- **Q22. Is the home the agent-first window, with the editor behind an IDE link? Answered 2026-12-03: yes, build it.** The owner's answer, recorded as stated, not through the Qortara runtime. It sets decision D12 aside for the home: the agent's interface is drawn in the shell's own page there, and the editor's extension keeps it inside the editor. First built in pull request #52. After answering Q4 with the classic editor, the owner showed Cursor's Agents Window on 2026-12-03, noted that it opens the IDE from a link at its top right, and asked for the same experience. Read together: the home is agent-first (a sidebar of chats by project, a composer in the middle, `Start from scratch`), and the editor it opens is the classic one. In Holospace that home is the shell's own page, where the agent's session already lives. It reverses decision D12 for the home (D12 put the agent's interface in the editor's extension), so it needs the owner's word before it is built. Recorded screen by screen in `docs/cursor-parity-sources/cursor-ux.md`, section 10.
- **Q17. The name.** The pages say Holo Build; #28 says Hologram IDE; the extension says Holospace Agent. The owner wrote "Hologram IDE" and "Holospace IDE" on 2026-12-03.
- **Q18. Is a word's `refuse` answer a public failure under R5?** If so each needs `failure`, `negative`, a `@rejects` scenario and a vector answered with its exact text. The agent kernel's 26 rows on `main` register none.
- **Q19. May an agent write an app's page? Answered 2026-12-03: no, LexLean only.** The owner's answer, given in the session that wrote this map and recorded as stated, not through the Qortara runtime. `app/view/` is HTML and JavaScript inside a Prism project, and #28's `source` word lets an agent write it today; the amendment in section 5 refuses it. The page is the person's, by hand or with `prism-code edit`. What follows: Design Mode (row 73) and the browser tool can read and annotate a page for an agent, and the agent can change what the page shows only by changing the model; it cannot restyle or lay out the page.
- **Q19a. Do the registers count? Answered 2026-12-03: an agent never writes code, only LexLean.** The owner's words, recorded as stated; this map reads them strictly, so an agent writes the `.lex.tex` modules and no other file: not the registers (`model/ids.toml`, `model/brief.toml`, scenarios), not `prism.toml` or `lexlean.toml`. What follows, said plainly: R3 asks for a registered ID and a scenario before the model, and an agent can no longer write them, so an agent cannot add a capability on its own. Someone or something else writes the registers first.
- **Q19b. Who writes the registers? Answered 2026-12-03: the toolchain does, from what the agent says the model proves.** As the Holospace session reports it, decided on the owner's word to pick the best option, and built in pull request #38 (open, stacked on #26): a tool `prism.register` takes an ID, one line of statement and theorem names, and writes the `build` row and its scenario in the template's form as the toolchain's write, only for theorems the model states, never a failure row or another level. An agent still writes no file but a LexLean module. It begins a project with `prism.init`, which is also the toolchain's write, and cannot write a `.lex.tex` where there is no Prism project. Not read here: #38's code.

## 8. Checked with the LexLean session (2026-12-03)

Its answers, as reported by that session and not audited here:

- Rust only, no Java, "any target" not built: stands. The certificates are, per LexLean's README, a kernel-checked relation between each lowered program and its source denotation, plus a differential against rustc; that session has not yet run or audited them.
- The Rust-first validation has no result and no promised date. Its setup is done and it is queued behind two long runs for LexLean PR 651.
- HK-75's conditions are sound, with one addition taken into the `bytes` field: bind the label to the compiler-semantics ID and the target's digest as well as the app.
- No measurement exists for a one-file check under 100 ms.
- Run by the Holospace session in the tab: the LexLean that prism-code 0.11.14 ships is 0.4.3, check-only. `production targets` answers; `production build --request` is refused with LLC0205. So projecting to Rust in the tab is not available today. LexLean's session expects projection on an edit to come from an adapter from κ to Rust (a fragment at first, not fast yet), and release builds from a native or CI bundle that the tab replays with `verify-artifact`.
- First validation figures, from the LexLean session, native compiler built from release/v0.5: a production build of one small module exported 3 Rust packages in 4 min 51 s, Lean's verification included; each package is `Cargo.toml`, `src/lib.rs`, `package.json` and `provenance.json`; the project directory with build and verification outputs is 8 MB. Full results are still to come.
- Interim validation results from the LexLean session (2026-12-03; determinism, artifact replay, planted defects and other targets still running, so nothing is final). Run and passed, native compiler from release/v0.5 on Linux x86_64: the Holospace kernel word `HolospaceStart` projects to three Rust packages; they build with cargo unedited; the Rust and the model's verified Lean module give identical answers on 62 inputs. The model needed three changes first (production annotations on each definition; the allocation effect and the rust-std target for byte-string roots; removal of `startDispatch`'s declared axioms), so "any Prism model projects unchanged" is false today; what was shown is that a model projects after it is annotated as a production root. The command runs Lean's verification before it publishes, so there is no text-first mode and it cannot run in the tab as it is.
- The bundle: `.lexlean/production/<result id>/`, 2.1 MB for that module: `result.json` (certificates by role, with theorem name, file label and length, and the axioms), a package per profile (`Cargo.toml`, `src/lib.rs`, `package.json`, `provenance.json` with BLAKE3 labels), and `evidence/` (an attestation of 1.2 MB, the compiler input, the lowered programs, and certificates that are `.lex.tex` files of 12 to 163 KB). Whether the tab's LexLean can replay it with `production verify-artifact` is untested.
- Final validation results from the LexLean session (2026-12-03), for one module, `HolospaceStart`, on Linux x86_64. Passed: the Rust and the model's verified Lean module identical on 62 of 62 inputs, and the Rust and the pinned Holospace holo identical on 32 of 32 dispatch requests; a clean second build byte-identical, with the same result label; three Lean-checked certificates per output; `production verify-artifact` replays a bundle in 2.1 s with no source and no Lean, checking each file's length and label against the result, and by its own statement not re-running the axiom audit, elaboration or the proof replay; a hand-edited branch in the generated Rust refused (LLV7102), and a changed rule in the model changing the Rust at that branch and the result label; the packages compile unedited for wasm32-unknown-unknown, wasm32-wasip1 and aarch64-unknown-linux-gnu. Not shown, and not to be claimed: answers on wasm or ARM (compiled, not run); Windows; speed on an edit (each build is 4 to 5 minutes and needs the Lean toolchain); a second or larger app; the model unchanged across both toolchains.
- Rust on an edit: the route, as the LexLean session reports the owner decided it on 2026-12-03. It comes from LexLean's compiler through a new text-only command, `lexlean production project --request <file>`, on LexLean branch `claude/production-project` (local, not pushed, not measured). It renders the same packages `production build` publishes, runs no Lean, makes no certificate, writes nothing, and prints a document stating `certified: false` with each file's text and BLAKE3 label. It shares the rendering code with the certified build, so the bytes are the same by construction. It is designed to run in a check-only build; no WebAssembly build of it has been made or tried, so it does not run in the tab, and reaching the tab needs a new LexLean build and a prism-code release that pins it (the same release could carry UOR-Foundation/lexlean#666 and #667). The link to the certified bundle: each projected file's label is the one the bundle states for that path, so a file is "projected" on an edit and becomes "certified" when a bundle with the same labels is replayed. The reason given: the Verdant repositories named as the model get Rust from `lexlean production build` and use generator modules only for media formats.
- Measured on 2026-12-03, as the LexLean session reports, for one model (Holospace's `HolospaceStart`, three packages), on LexLean's draft pull request UOR-Foundation/lexlean#674 (`lexlean production project`, conformance row CL-29; a draft whose gate has not run, and whose name and document shape the maintainer may change): `production project` gives the 12 package files byte for byte as the certified bundle of `production build`. The certified build took 4 min 51 s with Lean; the projection about 0.6 s natively, and 0.44 s as the check-only WebAssembly under Node's WASI host, its document byte for byte the native one. In browser workers (the Holospace session's run: the module compiled once and kept, prism-code 0.11.14's runner, medians of 15, each edit a different model): Chromium 366 ms an edit, Firefox 375 ms, WebKit 3,165 ms. So Rust appears on a save, not on a keystroke. Nearly all of that is the whole-project check; the projection itself adds almost nothing, so its speed now rests on UOR-Foundation/lexlean#668 and #666.
- What stands between that and the IDE, each a blocker: it is not released (it needs a LexLean pull request, then a prism-code release that pins that LexLean); the WASI build's import of `fd_filestat_set_times`, which prism-code's host lacks, is removed in that pull request, as the LexLean session reports, though in no release yet; the request spec is `lexlean/production-request/2` and the pinned 0.4.3 has `/1`; and a model must be annotated as a production root (executable, effects, targets, exact axioms) before it projects.
- For the `project` word: an edit to one function changes `lib.rs`, `package.json` and `provenance.json` of every package whose root reaches it, and only `Cargo.toml` is stable. Key projected files by the project's semantic id until the compiler can report a root's closure.
- The earlier evidence, kept as evidence and as the pattern for targets the compiler lacks, not as the Rust path and not being widened: a Rust generator written only in LexLean, built as a Prism app, whose text for Holospace's `startJudge` is proved byte for byte equal to the compiler's (8 of 8 theorems), at about 1.6 ms a definition in Node, for a fragment of the language.
- Two findings from that run that touch this repository: a byte-string root must declare `effects: [allocation]` and targets rust-std only (LLT4005 otherwise); and `HolospaceStart.startDispatch`'s declared `axioms: [Quot.sound, propext]` is refused by that compiler (LLV7005, observed none), so the module does not verify unchanged under both the pinned 0.4.3 and release/v0.5. The Holospace session confirms the module verifies as committed under the pinned toolchain (`prism-code@0.11.14 check`: 67 of 67 theorems, with the axioms line in place). Its reading, an inference it did not trace: the check-only LexLean runs no Lean and so never observes a definition's axioms, while the full compiler does and refuses an over-declared list. So the kernels verify today, and their axioms lines need correcting before any kernel module becomes a production root.
- For an editor (row M9), read from the native compiler 0.4.0 and not yet called in the tab's check-only WebAssembly 0.4.3: diagnostics with code, file, line and column, and `fmt`, exist; hover and go to definition have no query, but `build` writes `declarations/<Module>.json` and `maps/<Module>.map.json`, which hold what both need; a module's κ is in no released LexLean.
- Q20: the reference kernel slice of PR 651 has no browser form; one is planned in that plan's third phase, with no date. The pinned LexLean plus Lean's kernel is the right meaning of "the kernel" for what the IDE can build on now.

### 8.1 The skill against the rule

A conflict the Holospace session raised on 2026-12-03, open until fixed. prism-code's skill, which pull request #39 makes an agent's always-on rule again, tells an author to write `model/ids.toml`, the scenario, `prism.toml` and the page by hand. Under the strict HK-71 (#38) each of those writes by an agent is refused with `agent.source`. A 42 KB skill that says one thing will outweigh a one-line system note that says another. What is needed, and not yet written: a short Holospace rule read after the skill that states the three differences (registers through `prism.register`; the page is the person's; `prism.init` is the only way to begin a project), and a test that an agent following the skill's steps literally gets the refusals and then succeeds by the tools. Agreed to land in #38 after #39, since it names tools only #38 has.

## 9. The two MCP repositories (read 2026-12-03)

| | UOR-Foundation/mcp | UOR-Foundation/lexlean-mcp |
|---|---|---|
| What it is | an MCP server protocol core (revision 2026-07-28) modeled in LexLean 1.2, stateless, exported to Rust | the LexLean tool layer over that core: a Rust gateway on the loopback interface |
| State, in its own words | no release; "passing the independent MCP conformance suite is not established here" | v0.1.0 (2026-11-12); "the model is broader than the currently demonstrated executable functionality" |
| Head | 2f307e2 (2026-11-24), the commit this repository measured on 2026-12-01 | bea7b6d (2026-11-24) |
| Runs in a tab | no browser build in the repository; built here to wasm32 on 2026-12-01: 251,929 bytes gzipped, a 100 KB `tools/call` in 20.4 ms (plan D19) | no: it is a server process with a native engine host |
| Use in Holo Build | D19 stands: own layer now; adopt on a release that meets D19's thresholds. Nothing changed upstream since that measurement | take the tool names, closed schemas and results (D24); serve them in the tab from the pinned LexLean. Not a dependency |

Why lexlean-mcp matters for an agent that knows no LexLean: its draft tools let an agent hand over a module as data and have LexLean's SDK write the notation; its lexicon tools answer what the closed vocabulary holds; `lexlean_explain` says what a diagnostic code means; every schema is closed, so a wrong call is refused in words a model can read. Together they remove the need to know the syntax before starting.

Not read: lexlean-mcp's `PROFILES.md`, `PRESENT.md`, `ATTESTATION.md`, `SECURITY.md` and source; the core's source.

Called on 2026-12-03 (`docs/HOLO-BUILD-PLAN.md`, section 2): the pinned module exports only `_start`, so the SDK calls are unreachable; `check`, `explain`, `snapshot` and `fmt --check` work (a warm check 48 ms median in Node on the template); `fmt`, `build` and `verify` are refused (LLV7010: the host has no file lock); `assemble` and `lexicon` are not commands. Before that call, what the LexLean session read from the source (release/v0.5): `check`, `fmt`, `explain`, `snapshot` and `build` are commands and reachable. The SDK calls behind the draft tools (`assemble`, `read_module`, `write_module`, `declaration_spans`) are compiled in but are library functions, reachable only if the pinned module exports them, which is unconfirmed. The lexicon reads are not known. So a module handed over as text, formatted and repaired from explained diagnostics, works with what is pinned; a module handed over as data does not yet rest on anything confirmed, and what is missing is a request to the lexlean-mcp or prism-code maintainers.

No new kernel word is needed: a `lexlean_*` call is a tool call (HK-27), a module it lands is a write the `source` word decides (HK-71), the skill is an instruction (HK-33) under its pin (HK-39), and a hosted gateway is a host (HK-23). New gap row to register: CP-M4, the cold start, at `open`.

### 9.1 Requests to upstream, so "no syntax to begin" rests on LexLean itself

Proposed 2026-12-03 and passed to the LexLean session, which found all six reasonable and rejected none. Its routing and order: U3, U1, U2 first (cheap, LexLean's own); U5 and U6 are tests to run on the Holospace side before they are requests; U4 is the largest, has no incremental check under it, and is tied to the per-module κ of the unmerged PR 651, so no 100 ms promise rests on it. Recommended route: LexLean gains commands for what its SDK already does, prism-code pins that LexLean, and the tab serves lexlean-mcp's tool names over them. One reader of the language, the same bytes in the tab and under `npx`, nothing reimplemented here.

| # | Request | Why | Unblocks |
|---|---|---|---|
| U1 | Commands (or exports) in the check-only build for `assemble`, `read_module`, `write_module`, `declaration_spans` | they are library functions today; a command-line WebAssembly module cannot reach them | `lexlean_draft_assemble`, `lexlean_draft_read`: a module handed over as data |
| U2 | A command that searches and reads a profile's lexicon | the vocabulary is closed and a guessed form is refused; no command reads it (a build writes `lexicons/<Module>.closure.json`, so a read may partly exist; a search does not) | `lexlean_lexicon_search`, `lexlean_lexicon_read` |
| U3 | `check`'s JSON diagnostics able to carry each code's `explain` entry | one result an agent can repair from, with no second call; a client can do it today with two calls, so it is a convenience, not a blocker | self-explaining refusals |
| U4 | A check of one changed module that does not read every module again | the 100 ms keystroke target has nothing under it | Tab's `check` field, diagnostics as you type |
| U5 | `declarations` and `maps` available without a full build, or `build` confirmed in the check-only module with its cost | hover and go to definition need them | row M9 |
| U6 | `production verify-artifact` confirmed in the check-only module, and a projection bundle's format and size | what a tab can check of a projection made elsewhere | HK-75, Phase 3 |

Filed on 2026-12-03, on the owner's word, after that reply: U3 as UOR-Foundation/lexlean#665, U1 as #666, U2 as #667, U4 as #668. U5's test was run the same day and failed (`build` and `fmt` are refused in the check-only module, LLV7010), so it is filed as UOR-Foundation/lexlean#669; the evidence that the module exports only `_start` is added to #666. U6 is not filed: `production verify-artifact` is in the module, and a replay of a real bundle is still to be tried.

What the data form does and does not remove: it removes spelling, since LexLean writes the notation. It does not remove modelling: an agent must still say which declarations, types and theorems it wants. The rest of the cold start is examples and feedback: the skill's reference and example apps, rule tables for decision words, and refusals that explain themselves.

## 10. Alignment with the Prism SDK

Checked 2026-12-03 against `npx prism-code@latest --help`, a fresh `npx prism-code@latest init` in a scratch folder, and the Prism skill that init wrote.

| Checked | Found |
|---|---|
| The release | `latest` is 0.11.14, published 2026-12-01, the release this repository pins. A bare `npx prism-code` on this machine runs an installed 0.11.13; name the version. |
| The template | init wrote 58 files of `UOR-Foundation/template`. Its `AGENTS.md`, `template.lock`, `TEMPLATE-CONTRACT.md` and `template-contract.json` are byte for byte this repository's and `agent/`'s. |
| Where the skill lands | `.claude/skills/prism` and `.agents/skills/prism`. The second is a folder Cursor reads skills from (row 32), so a Prism project is already a Cursor-shaped project; HK-79 `extend` must load that skill only when `prism-code skill verify` holds (HK-39 today). |
| Claim levels | `build`, `some-true`, `open`. This map's "proved" is `build`; "tested" and "measured" are `open`. Cursor's facts are quoted with their page, not registered. |
| Order of work | The skill puts a brief (`model/brief.toml`) before the model, and `manifest` before `build`. Section 5 now names the brief; the prompt gives the order. |
| Refusals | R5 asks each public failure to be registered. Section 5's words answer `refuse` and register no `failure` row, as the existing words do. Q18. |
| Verbs named in these documents | All ship in 0.11.14: `init`, `manifest`, `check`, `eval`, `build`, `verify`, `vectors`, `run`, `record`, `replay`, `lock`, `brief`, `defects`, `generate`, `inspect`, `design`, `skill verify`, `push`. `audit` is the shell's own, not prism-code's. |
| Projection | No verb projects a full program. `generate` writes "bindings and a typed client"; `export` writes a browser export. So M8 and HK-75's `certified` kind rest on LexLean alone, outside the SDK. |
| Outside compilers | The skill forbids one in a Prism project. A Rust target's wasm and ARM builds therefore cannot be made here; Phase 3 takes that evidence from LexLean's repository, pinned by label. |
| Design Mode (row 73) | prism-code has `edit`: it changes an app's page where it runs and writes each change to `view/`. That is the SDK's own answer to Design Mode, on a local port today; whether it runs in the tab was not checked. |
| An app's page | Built from the SDK's design system; `check` refuses `design.` violations. It is code inside a Prism project, and by Q19's answer an agent never writes it. |

Not checked: the skill's `design.md` and the six example apps were not read; `prism-code edit` and `dev` were not run.
