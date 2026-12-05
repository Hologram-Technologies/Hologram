# Q's harness: plugins, learned skills and helpers, each a LexLean model first

Written 2026-12-04 and 05. Builds on #83 (Featherless, the model picker, surfaces and `ui/`). *Read* means taken from a
file at the commit named; *measured* means run here; *unverified* means not checked.

## 1. The result

Q now has the three things the owner ranked first, each a LexLean model that Lean's kernel proved, then code that
answers it, then tests with a planted defect for each gate:

1. **Plugins are proved Prism apps** (DeepSeek Harness's "everything is a plugin", with proofs). A plugin is a `.holo`
   whose model answers `manifest` and its tools. Installing it is: the holo verifies, every vector replays, it asks for
   no more than the person granted, and the person says yes. The new `extend` kernel word (HK-79) decides that.
2. **Q learns skills and keeps them, and the gain is measured** (Hermes Agent's self-improvement, through models only).
   A skill is a LexLean module of the project. It is born only from a run whose checks passed, and kept only when it
   checks and builds and the person says yes. A scoreboard keeps each run's time, model calls, tool calls and checks
   passed by κ, with and without skills.
3. **Q coordinates helpers** (OpenCode's subagents, OpenClaw's tool policy). `agents.start` starts an explorer,
   modeller, reviewer or designer on its own branch. Each role is a LexLean record. The `delegate` word decides the
   start and the merge. A helper's class only narrows Q's, and its branch is merged only once its LexLean checks.

Nothing Q, a helper, a plugin or a skill writes is anything but LexLean: plugin writes are surface patches through the
one writer, skills are written by one writer, and every agent write still passes the source rule (HK-71).

## 2. The study (read through `gh api`, nothing cloned or run)

Commits studied, 2026-12-04:

| Repository | Commit |
| --- | --- |
| `deepseek-ai/deepseek-harness` | `841f76d3c51966375ebed9b25512ebce4ac02079` |
| `NousResearch/hermes-agent` | `4173608aa94528087ed15ebad6759be09349ede6` |
| `openclaw/openclaw` | `d88a6de749cb56b2d5d9b0b5f1ab4f3332e6aa03` |
| `anomalyco/opencode` | `c8581e7c41ac72b134b43a9a6485b33a40db4a3c` |

Full notes, with every path: the shared notes folder, files `study-*.md`.

**Licences (read).** The brief said GitHub reported no licence for any of the four. On 2026-12-04 `gh api repos/...`
reported MIT for all four. Each `LICENSE` file at the commit above begins "MIT License":
- DeepSeek Harness: Copyright (c) 2026 DeepSeek. `THIRD_PARTY_NOTICES.md` says the vendored Cordis packages are MIT.
- Hermes Agent: Copyright (c) 2025 Nous Research.
- OpenClaw: Copyright (c) 2026 OpenClaw Foundation.
- OpenCode: Copyright (c) 2025 opencode.

Even so, **no code was copied**: everything here was written from ideas, and nothing needs attribution.

**DeepSeek Harness (read).**
- A plugin is a Cordis module (`name`, `inject`, `apply(ctx)`), mounted by a config row (`docs/cordis-primer.md`).
- The unit shipped is an npm package with a `dsh` field in `package.json`: `bundle.patch`, `profile`, `client`
  (`docs/user/develop/basic/publish.md`, `packages/util/package-manifest/src/types.ts`).
- It may declare tools, model adapters, prompt sections, shell, filesystem and sandbox backends, commands, jobs,
  session stores, subagent providers and UI (`docs/architecture.md`).
- Lifecycle: compose from layered patches at boot, load by `inject`, enable or disable a row, install with
  `dsh plugin add`, hot reload through `@deepseek-ai/dsh-hmr` (`packages/boot/hmr/README.md`).
- Conflicts: listeners run in registration order, `prepend` goes first, and `ctx.tools.guard()` gives a final denial.
  The nearest scope wins for a tool name, and a duplicate in one scope fails with `ToolCompositionError`
  (`docs/subsystems/tools.md`).
- The core keeps the Cordis kernel, the launcher and the session log format; even the agent loop is a plugin.
- **Isolation: none.** Plugins run in-process, outside the sandbox (`packages/boot/plugin-manager/README.md`,
  `SAFETY.md`).

**Hermes Agent (read).**
- Memory: two capped Markdown files, `MEMORY.md` and `USER.md`, frozen into the prompt at session start
  (`tools/memory_tool.py`). Decay is manual: the cap forces the model to prune. Search across sessions is SQLite FTS5
  (`tools/session_search_tool.py`).
- Skills:
  - **Birth:** a prompt rule, plus a background review fork after enough tool-calling turns
    (`agent/background_review.py`, `agent/review_signals.py`).
  - **Format:** `SKILL.md` with YAML front matter (`tools/skill_manager_tool.py`).
  - **Evaluation:** static only, size checks and a security scan (`tools/skills_guard.py`). There is no test of whether
    the skill works.
  - **Reuse:** a compact index in the prompt, and the model loads a skill by name.
  - **Removal:** a weekly Curator archives unused ones (`agent/curator.py`). A ledger allows rollback
    (`tools/skill_ledger.py`).
- **Measuring improvement: none found.** There are usage counts (`tools/skill_usage.py`) and engineering evals under
  `evals/`, but no measure of whether a skill makes a task better.

**OpenClaw (read, mostly from its docs).**
- One gateway daemon owns every channel. A message is routed to a session key and queued one turn per session, and an
  `agent` RPC answers at once with a run id (`docs/concepts/agent-loop.md`, `queue.md`).
- Permissions come in three layers: the sandbox (where tools run), tool policy (which tools exist, allow and deny
  lists), and an elevated escape hatch. Exec approvals can only tighten config. DM pairing uses codes
  (`docs/gateway/sandbox-vs-tool-policy-vs-elevated.md`, `docs/tools/exec-approvals.md`, `docs/channels/pairing.md`).

**OpenCode (read).**
- Agents are Markdown with front matter. Build is the default; Plan denies edits outside a plan folder
  (`packages/core/src/plugin/plan.ts`). Explore allows only reading tools and shell.
- The `subagent` tool runs a child session in the background, at most one level deep
  (`packages/core/src/tool/plugin/subagent.ts`, `session/subagent-depth.ts`).
- Providers are plugins over a models.dev catalogue (`packages/core/src/models-dev.ts`).
- Session sharing is retired at this commit (`services/legacy/README.md`).
- LSP diagnostics are not wired at this commit (TODOs in `packages/core/src/tool/plugin/edit.ts`).
- Speed:
  - tool calls start while the model still streams, in parallel fibres (`packages/core/src/session/runner/step.ts`);
  - snapshots run beside the request;
  - prompt-cache breakpoints are placed on purpose (`packages/ai/src/cache-policy.ts`);
  - a kept WebSocket transport (`session/model-transport.ts`).

## 3. Mapping onto Hologram

| Candidate | The harness | Hologram had | Gap | Value to the goal | Cost | Kernel word |
| --- | --- | --- | --- | --- | --- | --- |
| Plugins | DeepSeek: everything a plugin, in-process | MCP servers by class (`agent-mcp-client.mjs`); project skills and agents (`agent-extend.mjs`, `extend` only a JS table) | No way to add proved tools; `extend` was not in the kernel | High: tools for building apps, shared as holos | Medium | **extend** placed (HK-79), with proof and consent |
| Learned skills | Hermes: skills from a review fork, kept as Markdown | Memories (`agent-memories.mjs`), project skills as Markdown | Q keeps nothing it learned; no measure | High: the same task gets cheaper | Medium | **extend** (origin agent) |
| Scoreboard | Hermes: none found | none | Improvement is claimed nowhere, so not measured | High: the owner's "measured, not claimed" | Low | none |
| Helpers | OpenCode subagent; OpenClaw tool policy | best-of-n (`agent-parallel.mjs`); `delegate` for devices and peers | No roles, no background helpers in the tab | High: "split this across helpers" | Medium | **delegate** gains `to=tab` |
| Parallel tool calls | OpenCode: fibres while streaming | calls run one after another (`agent-tools.mjs`) | latency | Medium | Low | none |
| Memory snapshot for prompt cache | Hermes, OpenCode | rules and memories read on each request | cost and latency | Medium | Low | none |
| Gateway across channels | OpenClaw | the MCP bridge, voice | none needed for this goal | Low | High | n/a |
| Session sharing | OpenCode: retired | `share` of holos | none | Low | n/a | n/a |
| LSP feedback | OpenCode: not wired | LexLean diagnostics returned in each tool result (`agent-tools.mjs` explain) | none | Low | n/a | n/a |

**Ranking:**
1. Plugins.
2. Learned skills with the scoreboard.
3. Helpers.
4. Parallel tool calls.
5. A frozen memory snapshot.

The defaults in the brief held against the evidence, so the top three are the brief's. One change, with its reason: a
plugin's network tools are refused at install in this slice. The guest has no capabilities, so a network tool would
need the host to fetch for it under the egress word, and that is not built yet. Refusing such a plugin plainly at
install is better than claiming network tools and failing on the call (R4).

## 4. The kernel changes

- **`extend` (HK-79), new in the agent kernel** (`shell/test/specs/extend.json` → `agent/app/src/HolospaceExtend*.lex.tex`).
  - **Fields:** kind, origin (adds `agent`), pin, trust, reach, and two new ones: proof (`checked` or `unchecked`) and
    consent.
  - **Rules:**
    - a plugin loads only checked, held to its label, and with the person's yes;
    - a skill the agent learned loads only checked and with the person's yes;
    - nothing fetched, no model's reply and no hook ever loads.
  - **Proofs:** 11 properties, each a theorem. The shell's tests hold the built kernel to the spec on all 1,440
    requests.
  - **Unchanged:** the project skills and agents of before are decided exactly as the old table decided them; the
    test holds all 300 old combinations.
- **`delegate` (HK-34), widened.**
  - `to` gains `tab`: a helper in this tab. It is sent and run only within Q's grant, and kept only as a branch and only
    once checked.
  - **Planted defect, caught:** the first version broke the existing guarantee "a result with no signature is never
    kept", because an in-tab helper has no signature. Lean's kernel refused `delegateInv005Holds` and
    `delegateInv006Holds`. Those guarantees now name device and peer, where a signature is meaningful, and four new
    ones cover the tab.
- **Build:** `prism-code@0.11.14 build` in `agent/` proved 221 theorems and replayed 399 vectors. The shell pins the new
  holo (`shell/kernels/kernel.json`, `kernel-modules.json`).
- **Two new proved models:**
  - `plugins/surface-kit` (KIT-01 `no_tool_reaches_the_network`, KIT-02 `an_unknown_tool_is_refused`, 6 vectors);
  - `ui/app/src/HelperRoles.lex.tex` (UI-01 `no_helper_reaches_the_network`).
  - **Planted defects:** a tool given the network class, and a role given class 2. Lean's kernel refuses each.

## 5. The three features

### 5.1 Plugins (`shell/agent-plugins.mjs`)

- **What a plugin is:** a Prism app made by `npx prism-code init`.
  - Its model answers `manifest` with JSON listing its name, its tools (each `read` or `write`, with a description),
    `hosts` and `surfaces`. It also answers each tool's request line.
  - The manifest is one of the holo's acceptance vectors, so the build seals what it says.
- **The first plugin, `plugins/surface-kit`:** `kit.card` and `kit.stat` add ready-made pieces to a surface, and
  `kit.guide` says where they fit. Its model is written by `tools/plugins/surface_kit.py`. CI builds and verifies it,
  and the shell ships the holo as `shell/plugins/surface-kit.holo`.
- **Install:**
  - **The holo:** `loadArchive` with `allowUnverified: false`, every vector replayed, and the manifest checked for its
    shape.
  - **The extend word:** asked with `kind=plugin`, `pin=held`, the reach (each class within the person's, each host
    one they granted), the proof, and the consent.
  - **Record:** kept as `{ label, name }` in the person's settings; the bytes are kept in the store by label.
  - **Each new page:** the plugin is opened and verified again.
- **Calls:**
  - Its tools are offered to Q beside the built-in ones, gated by the tool word with the manifest's class. A plugin
    with a write tool is refused in Ask mode.
  - A write tool answers surface patches. `$parent` is filled in, and the patches land on Q's branch as canonical
    LexLean through the one writer, so the source rule decides again.
  - The guest has no capabilities, so it can do nothing its answer does not say.
- **Q proposing a plugin:** `plugins.install({ holo })` proposes a holo from the workspace. The extend word answers
  `ask`, and the person's yes installs it.
- **On screen:** AI settings → Customize → **Plugins** (beside MCP servers, as Cursor puts integrations), in
  `AiSettingsSurface.lex.tex`. It offers *Add surface-kit*, *Add a plugin (.holo)*, and the list, each with Remove.
- **Measured:** a warm plugin tool call costs p95 0.1 ms in Node. In Chromium p95 is 0.2 ms; in Firefox and WebKit p95
  is 1 ms, the timer's resolution. The budget is 50 ms.

### 5.2 Learned skills and the scoreboard (`shell/skill.mjs`, `agent-session.mjs`, `agent-scoreboard.mjs`)

- **What a skill is:** `app/src/<Name>Skill.lex.tex`, written by one fixed writer and read back only in that form.
  - It holds `when`, `words`, and `steps` (tool calls whose inputs carry `{{variables}}`).
  - It holds `examples`: goals it must and must not fit. The writer replays them, so a skill whose words miss its own
    examples is never written (the planted defect).
- **Birth:** *Save as skill* appears under a run whose checks passed and that changed something.
  - The steps are the writes that ran, then the checks that passed. Refused tries and reads are left out, and
    consecutive patches of one surface are joined.
  - One model call names the skill and its variables, and gives two goals it fits and two it does not.
- **Adoption:**
  - `lexlean check` of the module, then `prism-code check` and `prism-code build` of the project with it. All three must
    pass.
  - Then the extend word, with `origin=agent`. It loads only checked and with the person's *Keep skill*.
  - The module and a record (`.holospace/skills/<label>`) are written to the live tree and the workspace. A skill
    module without its record is the project's own and is decided as one.
- **Use:**
  - The skills are said once at the head of each run's system prompt, fitting ones first, so a provider's prompt cache
    holds across turns.
  - `skill.run({ name, vars })` replays the steps. Each step is a tool call the tool word decides again, and the first
    refusal stops it.
- **Memory:** unchanged; memories stay `agent-memories.mjs`'s.
- **Scoreboard:** each run gives `{ ms, modelCalls, toolCalls, checksPassed, answered }`. These are kept as records in
  the store, chained under the κ of the task.
- **Measured** (recorded model, pinned toolchain, Lean proving in process; `test/q-skills.test.mjs`):

  | Run | Model calls | Tool calls | Checks passed | Time |
  | --- | --- | --- | --- | --- |
  | First time, no skill | 5 | 4 | 1 | 3.6 s |
  | Same kind of task, with the skill | 2 | 3 | 1 | 3.4 s |

  With a recorded model, the time is mostly the toolchain's. Against a real model, each saved model call is a saved
  round trip of about 2 s on GLM-5.3-Flash (section 6).

### 5.3 Helpers (`shell/agent-helpers.mjs`, `helper-roles.mjs`)

- **Tools:** `agents.start({ role, model, goal, class })` answers at once with an id, and the helper runs in the
  background. `agents.wait`, `agents.merge` and `agents.discard` follow. Starting several in one turn splits a task.
- **Roles:** records in `ui/app/src/HelperRoles.lex.tex`, projected by `ui-sync.mjs` into `ui-surfaces.mjs` as `ROLES`.
  - **explorer:** reads, on a fast model;
  - **modeller:** writes LexLean, on a strong model;
  - **reviewer:** runs checks and reads the diff;
  - **designer:** uses surface patches only.
- **A helper's session:**
  - It is offered and allowed only its role's tools, through the tool word's `scoped` fact.
  - Its class is the one asked for, within the role's and within Q's current mode (Plan mode cannot start a writer).
  - Its model must be granted.
  - It runs on a branch of Q's branch, with a Prism workspace of its own, and starts no helpers itself.
- **Merge:**
  - The delegate word keeps a helper's branch only when each LexLean module it changed passes `lexlean_check` on the
    helper's own branch.
  - A file Q changed since the helper started is a conflict.
  - The person still promotes Q's branch.
- **On screen:** Q's panel lists helpers as Cursor lists background agents, with role, model and progress. A finished
  helper with changes gets *Keep* (merge) and *Undo* (discard).
- **Measured:**
  - helpers started in 0 to 7 ms each (budget 200 ms): 1 and 0 ms in the fast test, 5, 4 and 7 ms on the pinned
    toolchain;
  - the whole split, run, merge and check took 4.3 to 5.4 s with a recorded model on the pinned toolchain
    (`test/q-helpers.test.mjs`).

## 6. Live run in the built-in browser

See section 6a below for what was run against the person's own key, and the times.

## 7. Tests

- **Node, recorded providers, no network and no key:**
  - `test/q-harness.test.mjs`: plugins and fast helper tests;
  - `test/q-skills.test.mjs` and `test/q-helpers.test.mjs`: on the pinned toolchain, Lean proving in process;
  - `test/kernels.test.mjs`: extend and delegate against their specs on every request;
  - `test/agent-extend.test.mjs`.
- **Browsers:** `test/q-harness.browser.test.mjs` in Chromium, Firefox and WebKit, covering the plugin flow under the
  shell page's Trusted Types policy, plus the helpers and skill cards.
- **Planted defects:**

  | Gate | Defect | Result |
  | --- | --- | --- |
  | delegate | the tab rules broke "never keep unsigned" | refused by Lean's kernel |
  | extend | a tampered holo | refused |
  | extend | a write plugin under a read grant | refused |
  | extend | no yes | answered `ask` |
  | tool word | a write plugin in Ask mode | refused |
  | KIT-01 | a network tool in the plugin | refused by Lean's kernel |
  | UI-01 | a role of class 2 | refused by Lean's kernel |
  | skill writer | a skill missing its own examples | refused |
  | delegate | an unchecked helper branch | not kept |
  | delegate | a helper in Plan mode asking to write | refused |
  | delegate | a helper on an ungranted model | refused |

## 8. Open decisions for the owner

1. **Plugins that reach the network.** Should the host fetch for a plugin's network tool, under the egress word, only
   to the hosts its manifest names and the person granted? Recommended: yes, as the next slice. Until then such a
   plugin is refused at install.
2. **Where plugins come from.** A plugin can be a holo file, or the shipped surface-kit. Should there be a catalogue
   (holos by label on IPFS or GitHub, as `share` publishes them)? Recommended: a list of labels the owner signs, as a
   team policy.
3. **Skill decay.** Hermes archives unused skills after 30 days. Should the scoreboard retire a skill whose runs are no
   cheaper than runs without it? Recommended: yes, as a rule in the extend word's facts.
4. **Helper model defaults.** `settings.helperModels` (`{ fast, strong }`) is read but has no form yet. Recommended: two
   choices in AI settings → Agents.
5. **Parallel tool calls and a frozen memory snapshot** (ranks 4 and 5): low cost, from OpenCode and Hermes. Recommended
   next.
