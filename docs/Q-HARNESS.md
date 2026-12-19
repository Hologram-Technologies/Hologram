# Q's harness: plugins, learned skills and helpers, each a LexLean model first

Written 2026-12-04 and 05. Builds on #83 (Featherless, the model picker, surfaces and `model/foundation/interface/`). *Read* means taken from a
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

4. **Q verifies, improves and prompts itself** (section 8, from the owner's direction of 2026-12-05).
   - A new kernel word, `improve` (HK-93), decides whether a change to Q's own harness is kept.
   - A learned skill is measured on held-out tasks Q never saw before it is kept.
   - `run({ until: "built" })` turns one intent into a spec first, and Q pushes itself on until `prism-code build`
     passes.
   - Every run counts the person's gates.
5. **One catalogue** (section 9): Skillz and the Hermes Agent marketplace, 3,659 records, one search.
   - Each record says plainly where it runs.
   - A skill that runs here is added in one click, pinned and held to its blob.

Nothing Q, a helper, a plugin or a skill writes is anything but LexLean: plugin writes are surface patches through the
one writer, skills are written by one writer, and every agent write still passes the source rule (HK-71). A skill the
person adds from the catalogue is data they keep, never written by an agent.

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
    (`model/foundation/agent/background_review.py`, `model/foundation/agent/review_signals.py`).
  - **Format:** `SKILL.md` with YAML front matter (`tools/skill_manager_tool.py`).
  - **Evaluation:** static only, size checks and a security scan (`tools/skills_guard.py`). There is no test of whether
    the skill works.
  - **Reuse:** a compact index in the prompt, and the model loads a skill by name.
  - **Removal:** a weekly Curator archives unused ones (`model/foundation/agent/curator.py`). A ledger allows rollback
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

- **`extend` (HK-79), new in the agent kernel** (`hosts/web/test/specs/extend.json` → `model/foundation/agent/app/src/HolospaceExtend*.lex.tex`).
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
- **`improve` (HK-93), new:** whether a change to Q's own harness is kept (section 8). 9 properties, each a theorem.
  - **Planted defect:** dropping its "seen" rule fails its own examples before Lean runs.
- **`door` (HK-92, from #83):** now in the pinned kernel too, since this branch merges #83, so the kernel answers it.
- **Build:** `prism-code@0.11.14 build` in `model/foundation/agent/` proves 236 theorems and replays 434 vectors.
  - The shell pins the new holo (`hosts/web/kernels/kernel.json`); its modules' labels are derived from it (`hosts/web/kernel-modules.mjs`), never stored.
  - `test/kernels.test.mjs` holds every word to its spec on every request (194 tests).
- **Two new proved models:**
  - `model/foundation/ui-kit` (KIT-01 `no_tool_reaches_the_network`, KIT-02 `an_unknown_tool_is_refused`, 6 vectors);
  - `model/foundation/interface/app/src/HelperRoles.lex.tex` (UI-01 `no_helper_reaches_the_network`).
  - **Planted defects:** a tool given the network class, and a role given class 2. Lean's kernel refuses each.

## 5. The three features

### 5.1 Plugins (`hosts/web/agent-plugins.mjs`)

- **What a plugin is:** a Prism app made by `npx prism-code init`.
  - Its model answers `manifest` with JSON listing its name, its tools (each `read` or `write`, with a description),
    `hosts` and `surfaces`. It also answers each tool's request line.
  - The manifest is one of the holo's acceptance vectors, so the build seals what it says.
- **The first plugin, `model/foundation/ui-kit`:** `kit.card` and `kit.stat` add ready-made pieces to a surface, and
  `kit.guide` says where they fit. Its model is written by `tools/plugins/surface_kit.py`. CI builds and verifies it,
  and the shell ships the holo as `hosts/web/plugins/surface-kit.holo`.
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

### 5.2 Learned skills and the scoreboard (`hosts/web/skill.mjs`, `agent-session.mjs`, `agent-scoreboard.mjs`)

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
- **Scoreboard:** each run gives `{ ms, modelCalls, toolCalls, checksPassed, answered, gates }`. These are kept as
  records in the store, chained under the κ of the task.
  - **What counts as a tool call:** each step a skill runs. The `skill.run` call that names the steps is not counted
    again.
- **Measured** (recorded model, pinned toolchain, Lean proving in process; `test/q-skills.test.mjs`):

  | Run | Model calls | Tool calls | Checks passed | Time |
  | --- | --- | --- | --- | --- |
  | First time, no skill | 5 | 4 | 1 | 4.6 to 5.4 s |
  | Same kind of task, with the skill | 2 | 2 | 1 | 3.4 to 4.0 s |

  With a recorded model, the time is mostly the toolchain's. Against a real model, each saved model call is a saved
  round trip of about 2 s on GLM-5.3-Flash (`docs/AGENTS-INSIDE.md` section 6b).

### 5.3 Helpers (`hosts/web/agent-helpers.mjs`, `helper-roles.mjs`)

- **Tools:** `agents.start({ role, model, goal, class })` answers at once with an id, and the helper runs in the
  background. `agents.wait`, `agents.merge` and `agents.discard` follow. Starting several in one turn splits a task.
- **Roles:** records in `model/foundation/interface/app/src/HelperRoles.lex.tex`, projected by `ui-sync.mjs` into `ui-surfaces.mjs` as `ROLES`.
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

## 6. Live run in the built-in browser (2026-12-05, `localhost:5791`, the person's Featherless key)

This branch's shell was served on the origin where the person's key is sealed, and driven in the built-in browser. All
times are wall clock from request to answer, *measured*. The person raised the daily token budget to 2,000,000 for this
run.

**Plugin.**
- *Add surface-kit* in AI settings: the holo was verified in the page, every vector replayed, and the extend word
  answered `load`.
- Q on GLM-5.3-Flash then called `kit.stat` through the plugin's guest. The patch landed on its branch as LexLean, and
  `prism.check` passed: 3 model calls, 2 tool calls, 11.2 s, no gate.

**Helpers.**
- "Split this across helpers": Q on GLM-5.3-Flash wrote both goals itself and started an explorer and a designer in
  one turn, in 9 ms and 22 ms.
- The explorer read `app/src` in 41 s. The designer wrote `HomeSurface.lex.tex` by `surface.patch` in 58 s.
- Q waited, then merged the designer's branch. The delegate word kept it once its LexLean checked, and Q read the
  surface back.
- In all: 5 model calls, 79 s, no gate.
- **Fixed after this run:** the helpers ran on "Auto", the session's default model, not on the model Q was using. A
  helper with no model named now runs on Q's.

**Learning a skill, and using it.**

| Run | Model calls | Tool calls | Check | Gates | Time |
| --- | --- | --- | --- | --- | --- |
| First time: start a surface, add a card with `kit.card`, check | 4 | 3 | passed | 0 | 23.4 s |
| *Save as skill*: Q named it and its variables | 1 | | | | 32.9 s |
| *Keep skill*: lexlean check, prism-code check and build, extend word | | 3 | all passed | 1 (the person's yes) | 3.8 s |
| Same kind of request, the skill kept, after a reload | 2 | 3 (the skill's steps) | passed | 0 | 24.2 s |

- The skill is `SurfacePageCardSkill`, with steps `surface.patch`, `kit.card` and `prism.check`, and variables `module`
  and `path`. It was kept as `app/src/SurfacePageCardSkill.lex.tex`, read back after a reload, and offered to Q.
- With it, Q made half the model calls.
- The time did not fall on GLM-5.3-Flash: its time per call grows with what it is sent, and the skill's first call
  carries the skill. That is a gain in calls, not in time, and the scoreboard keeps both.

**What failed live, and what was changed for it:**
- **The model's skill reply.**
  - Learning first failed twice: GLM-5.3-Flash wrapped its JSON in words, then named multi-word phrases.
  - Now the object is read from anywhere in the reply, with room for a reasoning model's tokens. Its words are held to
    single lower-case words of the request, and the writer still refuses a skill that misses its own examples.
- **Re-checking after a skill.**
  - The first run with the skill kept re-checking after it had already passed: 8 model calls, 132 s.
  - Now `skill.run` says, when every step and check passed, that the work is done. The next run took 2 model calls.
  - This is the case the held-out trial and the `improve` word exist for: a skill measured worse is not kept.
- **Building a proved app from one intent, with open models.**
  - On GLM-5.3-Flash, the stock loop spent all 12 turns reading the template and wrote nothing. That run used about
    196,000 tokens.
  - With self-prompting (`until: "built"`) it wrote the spec first (scenario, ids, then the model). It used 24 turns,
    435 s, about 308,000 tokens and 3 gates (its `run_command` asks, declined), without a passing build.
  - GLM-5.3 continued: one self-push, `prism.check` and `prism.build` called, 20 turns, 184 s, about 280,000 tokens.
    Every build exited with status 2.
  - So one intent to a proved app is shown end to end only with recorded turns (section 8). Today's open models on
    Featherless did not get there live; Claude Opus 5.5 was not tried (no Anthropic key).

## 7. Tests

- **Node, recorded providers, no network and no key:**
  - `test/q-harness.test.mjs`: plugins, fast helper tests and the catalogue;
  - `test/q-skills.test.mjs`, `test/q-helpers.test.mjs` and `test/q-intent.test.mjs`: on the pinned toolchain, Lean
    proving in process;
  - `test/kernels.test.mjs`: extend, delegate, door and improve against their specs on every request;
  - `test/agent-extend.test.mjs`, `test/host.test.mjs`.
- **Browsers:** `test/q-harness.browser.test.mjs` in Chromium, Firefox and WebKit, 9 tests:
  - the plugin flow under the shell page's Trusted Types policy;
  - Skills in the settings: search, Add, Remove and self-improvement;
  - the helpers and skill cards.
  - Also run in the three browsers: `agent-panel`, `agents`, `ide-panel`, `agents-side` and `csp`.
- **Planted defects:**

  | Gate | Defect | Result |
  | --- | --- | --- |
  | delegate | the tab rules broke "never keep unsigned" | refused by Lean's kernel |
  | extend | a tampered holo | refused |
  | extend | a write plugin under a read grant | refused |
  | extend | no yes | answered `ask` |
  | extend | a changed SKILL.md from the catalogue | refused |
  | tool word | a write plugin in Ask mode | refused |
  | KIT-01 | a network tool in the plugin | refused by Lean's kernel |
  | UI-01 | a role of class 2 | refused by Lean's kernel |
  | improve | its "seen" rule dropped | refused by its own examples |
  | improve | a held-out task Q had seen (the one it learned from) | refused |
  | skill writer | a skill missing its own examples | refused |
  | delegate | an unchecked helper branch | not kept |
  | delegate | a helper in Plan mode asking to write | refused |
  | delegate | a helper on an ungranted model | refused |

- **The full `npm test`:** run on this branch while the machine was loaded.
  - **Load, not defects:** many files failed with spawn and memory errors, and passed when run alone.
  - **Fixed here:** `host.test.mjs` needed the new kernel words in its list.
  - **#83's own, not this branch's:** the six below fail the same way on #83's head (0831d84), *measured*, except the
    last, which is *unverified*:
    - `agent-cold`, `agent-explain`, `agent-lexlean`, `agent-prism` and `agent-speculate` start with an agent's
      `prism.init`. HK-92's frozen core refuses an agent's write of a template's bound files, so that init fails.
    - `agent-tictactoe` also starts with an agent's `prism.init`. It is *unverified* on #83's head, but very likely the
      same failure.
  - **Also failing on #83's head, cause not traced:** `compat.test.mjs` and `sdk-verbs.test.mjs`.

## 8. Self-verifying, self-improving, self-prompting

The owner's direction (2026-12-05): use the LexLean kernel so that Q verifies, improves and prompts itself, toward one
intent becoming a verified app end to end.

**The research it rests on** (each arXiv page opened 2026-12-05; I read its abstract, not the full paper):
- **Harness² (arXiv:2610.14224):** an agent's capability depends on its harness as well as its model. With no
  ground-truth verifiers it guides harness edits by a contrastive Propose-Probe-Compose step.
- **AIDE² (arXiv:2609.26457):** an agent proposes changes to its own code, benchmarks them, and keeps those that
  perform best on hidden evaluations.
- **Waiting for Gödel (arXiv:2612.06167):** it separates the editor making a change from the target changed.
  Benchmark gains do not show that an agent got better at improving.
- **What Improves, Who Drives It (arXiv:2611.37168):** a roadmap for reliable recursive self-improvement.
- **Grounded recursive self-improvement of robot agents (arXiv:2611.39595):** only the harness changes. A static gate
  and paired validation decide, and gains are measured on task families the procedure never sees.
- **From Software Factory to Solution Factory (arXiv:2611.38501):**
  - a production loop of human-gated rules: 104 rules and 96 proposals;
  - weak evidence that the rules transfer;
  - the deterministic gates guarding the loop had defects.
- Meta-Harness, Exo and Cline's harness gain were named in the direction given to me. I did not open them, so they
  are *unverified* and nothing here rests on them.

**What was built, the smallest slice that runs end to end:**
1. **Self-verifying: the `improve` word (HK-93).** A change to Q's harness, a learned skill today, is kept only when:
   - it checked and built;
   - it was never measured on tasks its proposer could see (AIDE²);
   - it never measured worse;
   - it is not the agent's change to its own improver (Waiting for Gödel's editor and target);
   - and the person said yes, or the person turned self-improvement on and it measured better.
   The word has 9 properties, proved by Lean's kernel.
2. **Self-improving, measured:** `trial()` runs held-out tasks without and with the candidate, each in a session of its
   own on a fresh branch.
   - **The tasks:** the person's, kept in the store and never in the workspace. The task the skill was learned from
     does not count, and the trial marks it `seen`.
   - **The verdict:** *better* only when no check is lost and neither model calls nor tool calls rose while one fell;
     *worse* when they only rose; else *same*, and the person decides.
   - **The record:** the scoreboard keeps every run by κ.
   - **The setting:** AI settings → Agents → "Q keeps a skill it learned": *when you say Keep skill* (the default) or
     *when it measured better on tasks Q never saw*. That second choice is the person's standing yes, and it is what
     lets the gate load fall.
3. **Self-prompting:** `run(goal, { until: "built" })`.
   - **Spec first:** the model is told to write the spec first: rows in `model/ids.toml`, a scenario each, then the
     LexLean model with the theorems the rows name.
   - **Pushed on:** when it stops before `prism-code build` has passed, Q prompts itself on with what is missing, up to
     three times. The spec is the prompt, and done is when Lean's kernel accepts it.
   - **Gates:** every run counts the person's gates (each time the person was asked).
4. **Measured end to end** (`test/q-intent.test.mjs`, recorded model turns, pinned toolchain):

   | Run | Model calls | Tool calls | Checks passed | Gates | Time |
   | --- | --- | --- | --- | --- | --- |
   | First intent (one self-push) | 4 | 5 | 1 | 0 | 4.7 s |
   | Held-out task, without the skill | 3 | 5 | 1 | 0 | 3.5 s |
   | Held-out task, with it | 2 | 5 | 1 | 0 | 3.6 s |
   | Next intent, with the skill kept | 2 | 5 | 1 | 0 | 2.5 s |

   - The first intent's run built a proved app. Its two theorems were proved by Lean's kernel.
   - The skill measured better on the held-out task, and was kept by the `improve` word with no click, because
     self-improvement was on.
   - The next intent took half the model calls, with the same check passing.
   - **Not yet shown:** that the improver itself improves (point 4 of the direction). The `improve` word forbids the
     agent changing its improver, and measuring editor quality is left as a next step.

## 9. One catalogue: Skillz and the Hermes Agent marketplace

**Skillz (`Knapp-Kevin/skillz` at `8498f81`, read through `gh api`, nothing run):**
- **Licence:** MIT ("MIT License", Copyright (c) 2026 Kevin Knapp). Third-party content keeps its own terms.
- **Authored skills:** 44, under `skills/authored/`.
  - Each is released as a ZIP in a GitHub release tagged `authored-<commit>`, and `authored-download-manifest.json`
    gives the SHA-256 of each ZIP.
  - Each `SKILL.md` is also pinned by its git blob in `registry/authored-skills-index.json`.
- **Indexed:** 995 third-party skills across 23 sources in `registry/governed-review-name-index.json`.
  `registry/capability-directory.json` links 133 skills to capabilities, 79 of them third-party.
- **Scripts:** 19 of the 44 authored skills carry `.py`, `.sh` or `.js` files. These are never run here; Q reads only
  the `SKILL.md`.
- **Its consumer lifecycle** (`docs/consumer-discovery-and-installation.md`): discover, qualify the whole package,
  choose (adopt, adapt, compose, create or none), install only with consent, and verify in the host.
  - Hologram's catalogue keeps that shape: the search is discovery; the record is the qualification (pin, licence,
    where it runs); the person's Add is the choice and the consent; the extend word is the verification.

**The Hermes Agent marketplace** (hermes-agent.nousresearch.com/marketplace, read 2026-12-05 from the page's own data;
no public JSON API was found):
- **3,615 entries:** 54 MCP connectors, 2,850 plugins and 711 skills, *measured*.
- **MCP connectors:** all 54 are hosted connectors on Nous Research's portal (Composio). None is an MCP server with a
  repository.
- **Plugins:** 2,850 from 2,697 repositories, Python. 435 mention MCP in their description.
- **Skills, by source:**
  - NVIDIA/skills 430, Apache-2.0;
  - NousResearch/hermes-agent 44 built-in, MIT;
  - openai/skills 44, no licence stated for the repository;
  - huggingface/skills 25, Apache-2.0;
  - anthropics/skills 19, no licence stated for the repository;
  - 149 whose files the marketplace does not locate.
- **Plugin licences:** the largest plugin repositories are MIT (hermes-official-plugins, hermes-labs-plugins and
  others). Each plugin's licence is its repository's.

**Built:**
- **`hosts/web/catalogue.json`** (`tools/catalogue/build.py`): 3,659 records, each with its kind, what it does, its
  source, its pin (a commit; for Skillz also the blob), its licence, and where it runs:

  | Kind | Runs here (tab) | Needs an account | Through the bridge | Needs your machine | Not located |
  | --- | --- | --- | --- | --- | --- |
  | Skills (755) | 606 | | | | 149 |
  | MCP (54) | | 54 | | | |
  | Plugins (2,850) | | | 435 | 2,415 | |

  Hermes plugins are Python, so none runs in a tab. This gap is shown, not hidden.
- **Pins checked:** 77 of 80 sampled skill paths resolved at their pinned commits, *measured*. The 3 misses are in
  huggingface/skills, whose `SKILL.md` files sit elsewhere.
- **Q's tool `catalogue.search`** (read only, in every mode): "find me a tool for X" answers with each record's brief.
- **AI settings → Customize → Skills**, where Cursor keeps Rules and Skills:
  - one search, each result saying where it runs;
  - *Add* for a skill that runs here;
  - the list of skills added, with *Remove*.
- **Adding a skill:**
  - **The fetch:** the pinned `SKILL.md` is fetched from raw.githubusercontent.com (which answers any origin). The
    egress word decides it, with the person's Add as the grant for that one pinned file.
  - **The pin:** the file is held to its blob where the source gives one. A changed file is refused (the planted
    defect).
  - **The decision:** the extend word, with the person as origin.
  - **Use:** Q is offered the skill by its description and reads it by name, as Cursor does.

**Not built yet:**
- the Hermes connectors (an account and key with Nous Research's portal, added as remote MCP servers);
- bridged plugins added through holospace-mcp-bridge;
- a LexLean contract per added skill (the classes and hosts it may use);
- exporting a learned skill as a Skillz-shaped package for the person to submit.

## 10. Open decisions for the owner

1. **Self-improvement on by default?** Recommended: off, as now. The person turns it on once, in Agents, and from then
   on a skill measured better on held-out tasks is kept with no click.
2. **Which tasks are held out?** Today they are the person's own, kept in the store. Recommended: the scoreboard's past
   intents, minus the one a skill was learned from, chosen by the shell and never shown to Q.
3. **Raising the default token budget.** One unfocused run on an open model spent 196,000 of 200,000 tokens.
   Recommended: keep the cap, and make the self-prompting run the home page's default for a new app, since it writes
   instead of reading on.
4. **Plugins that reach the network:** should the host fetch for them, under the egress word, to the hosts their
   manifest names? Recommended: next.
5. **Hermes connectors and bridged plugins:** add them next, through the MCP list and holospace-mcp-bridge, each with
   the person's key and yes.
6. **The editor apart from the target** (Waiting for Gödel): measure whether a change to how Q proposes skills makes
   better skills, on held-out tasks, before allowing any. Recommended: a person-only change for now, as the `improve`
   word already requires.
7. **#83's frozen core refuses an agent's `prism.init`:** five of the shell's own tests fail on #83's head for this.
   It needs a fix in #83: allow the template's bound files when init writes them, or run init as the person.
8. **Helper model defaults** (`settings.helperModels`) need a form in Agents. **Parallel tool calls** (OpenCode) are
   still worth doing.

## 11. The skill record, `hologram.skill/1` (`hosts/web/q-skills.mjs`; SKILL-06, open)

A second form of skill beside 5.2's project module: a record of words with holes and the tool calls they stand for,
made from two runs of one shape or asked for with `skill.save`, and run with no model. This section says what is on
main and what was measured; nothing more is asserted.

- **On main:** the module (`hosts/web/q-skills.mjs`) and its tests. **Not on main:** Q's use of it. No page imports it
  yet; the session's `keptSkills` setting and the tabs' wiring are in pull request 274.
- **The form.** `lexleanOf(record)` writes one module text; `recordOfLexlean(text)` reads back only a text the writer
  would write, byte for byte. The label a skill is kept under is the BLAKE3 of the text's UTF-8 bytes. `putSkill`
  keeps the same text as one DAG-CBOR block `{ data }` (a chain past 262,144 bytes, which a 4,096-byte record never
  reaches) named by its CID. The CID names the block's bytes and the label the text's: they are different digests.
- **Measured** (`test/q-skill-schema.test.mjs`, 5 tests; `test/q-skill-records.test.mjs`, 21 tests; node 22): one
  record, its exact 1,505-byte text, its label, its CID and its 1,514-byte block are held as a vector.
- **Accepted by LexLean, in a project with the lexicon.** The text names `prism.arch@1.0.0`, whose phrase its
  `\title` is, as 5.2's writer does. `prism-code@0.11.14 check` accepts one skill text added to a fresh
  `prism-code init` project (run by hand, 2026-12-11). Without that line the same check refused it (`LLL1004`); the
  line was added on the owner's word before any skill was published, so labels made by pull request 274's builds
  before it are not read. No test of the shell runs LexLean on a skill text.
- **Admission is not the proved model's.** `shapeOf`, `silentOk`, `callAsks` and `needsConfirm` are a hand-written
  mirror of `model/network/hub/app/src/Skill/QSkill.lex.tex`, as the module's header says. The skill kernel is built and verified in CI
  and nothing in the shell opens it. No test compares the mirror with the kernel on generated records.
- **Planted defects** (each applied to `q-skills.mjs`, run with `node --test test/q-skill-schema.test.mjs
  test/q-skill-records.test.mjs`, then restored to 26 of 26 passing):
  - `madeBy` written before `calls`: 3 fail, all in the schema test (text, label, CID). The records test alone
    passes this defect, since it reads back what it wrote.
  - the reader's last line removed (`not the canonical form`): 2 fail, one in each file.
  - SKILL-06 registered with `CONFORMANCE.md` left as it was: `prism-code check` in `model/foundation/skill/` exits 1 with
    `contract.conformance`; after `prism-code build`, 0 violations, 30 of 30 theorems, 8 of 8 vectors.

### 11.1 Skills read from a hub's bucket (SKILL-07, open)

`hosts/web/q-skills-hub.mjs` reads the executable skills a hub keeps in one bucket (`hologram/skills`, keys
`modules/<64 hex>.lex.tex`) through `openStorage` (`kappa-storage.mjs`). What `node --test
test/q-skills-hub.test.mjs` measures, 5 of 5 passing on 2026-12-11:

- Every block is checked against its CID by `openStorage`; a source that sends other bytes is struck and the same
  skills come back from the next source.
- A text is taken only when its BLAKE3 is the hex in its key, it is exactly the text `lexleanOf` writes, and its
  record is shaped against this device's tools. Each refusal is listed with its code: `skill.key`, `skill.text`,
  `skill.tool`, `skill.received`, `skill.size`. A text over 65,536 bytes is refused from its bucket entry, before any
  of its blocks is asked for.
- The hex in a key is a key and a check. A skill's address is the CID of its chain's first block, given as `cid`
  (the owner's "Chain only", 2026-12-11).
- `keepFromHub` keeps a skill with `received: true`, so it is listed and its words run nothing.
- `holohubSources(base)` gives a hub's two routes as sources: `GET <base>/_hologram/containers/buckets` names a
  bucket's version, `GET <base>/_hologram/containers/ipfs/<cid>?format=raw` gives a block.

What it does not show:

- **No live hub was read.** The fifth test answers the two routes from memory. The hub's cross-origin header for the
  block route is on hub pull request 116, not deployed, so a tab cannot yet read holohub.io's blocks.
- **The version a hub names is believed for "which is newest".** Its bytes are checked against its CID, so a hub
  cannot alter a bucket, but it can name an older one. A signed statement beside each version is agreed as an interim
  (owner, 2026-12-11) and is not built on either side.
- **No page loads this module.** Nothing in Q's frame calls it, and nothing offers a person a hub's skill.
- **Admission is still the hand-written mirror's** (section 11).
- **Planted defects** (each applied to `q-skills-hub.mjs`, then restored to 5 of 5): the key check switched off, 4
  fail; `received: true` dropped in `keepFromHub`, 1 fails. SKILL-07 registered with `CONFORMANCE.md` left as it was:
  `prism-code check` in `model/foundation/skill/` reports `contract.conformance`; after `prism-code build`, 7 IDs, 0 violations.
