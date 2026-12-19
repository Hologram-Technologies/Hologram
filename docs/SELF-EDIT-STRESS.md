# Editing Hologram from inside Hologram: stress test

2026-12-05 to 2026-12-06. Branch `claude/self-edit-stress-352c21`.

The aim is to move all development of Hologram inside Hologram: a person or Q writes, checks, builds and ships a
Hologram feature from a running tab, mostly through the agents window (`hosts/web/agents.html`). This report says how far
that is true today, with numbers, what was fixed here, and what still stands in the way.

## Summary

- Hologram itself opens as a project from the agents window's start picker. The site publishes Hologram's own model
  by content (`self/index.json` and `self/kappa/<hex>`), and the page holds every file to its BLAKE3 label: no other
  host is asked. First open: 1.4 s in Chromium, 2.3 s in WebKit.
- Q changes Hologram's interface model on its own branch. The change is drawn in a Preview tab before its check, the
  check answers, and the person keeps or undoes it. Kept, it redraws Hologram's running settings screen in this
  browser with no build and no release, once LexLean accepts it and the door word says go.
- The frozen core holds: every write to a kernel project or a template's bound file was refused, on the branch.
- Q has a model that runs in the tab with no key: Qwen2.5-Coder-1.5B-Instruct, pinned by its piece table, fetched
  once on the person's grant, given only the tools a change to a model needs.
- Thirteen defects were fixed: three were losses of the person's work or silent failures, the rest time or place.
- What still blocks the aim is ranked at the end. The largest is that most of Hologram is not model yet.

## How it was measured

- `hosts/web/test/self-edit.browser.test.mjs`, in Chromium, Firefox and WebKit (Playwright 1.56.1), on the local build
  (`npm run precache`). The project is Hologram's own model: the root kernel's files and every LexLean project of
  the repository, 629 files (287 distinct), 8.3 MB.
- The model is scripted behind the provider's address, so every time is Hologram's own (its tools, its branch,
  LexLean, Lean's kernel) and none is a model's. The model in the tab is measured apart
  (`hosts/web/test/agent-local-chat.browser.test.mjs`).
- Each step is the median and worst of 10 rounds. Budgets are the ones the task set: a keystroke painted in 50 ms, a
  check in 300 ms, a kept change shown in 1 s, a project opened in 1 s warm and 5 s the first time.
- Hand edits in the embedded editor were driven with Playwright in Chromium only. The app's built-in browser was used
  to walk the pages; it cannot type into the editor's frame, which is another origin.
- One WebKit run of the second-tab test, at the end of a 25-minute run, waited more than 10 s for the store's lock
  to pass and failed; it has not failed since. The test waits up to 40 s.
- Not measured: any phone, Safari itself, a real provider.

## 1. The agents window, with Hologram itself as the project

Median, then worst, of 10 rounds, in ms unless said. Commit a152464.

| Step | Chromium | Firefox | WebKit | Budget | |
| --- | --- | --- | --- | --- | --- |
| Hologram itself opened the first time, from the site by label | 1.4 s | 19.3 s | 2.3 s | 5 s | Firefox fails |
| The project opened again | 0.50 s | 3.97 s | 0.75 s | 1 s | Firefox fails |
| The model's patch to the Preview drawn | 22, 36 | 101, 160 | 83, 102 | 50 | Chromium only |
| `prism.check` after the patch | 421, 1878 | 1142, 3281 | 3305, 7785 | 300 | fail |
| Keep all to the person's project | 146, 166 | 611, 1038 | 488, 651 | 1000 | pass |
| Keep all to Hologram's running screen redrawn | 309 | 985 | 1571 | 1000 | WebKit fails |
| Undo after Keep all | 58 | 239 | 174 | 1000 | pass |

What the numbers say:

- Chromium meets every budget but the check, which is about 0.4 s against 0.3 s.
- Firefox is held back by writing into its store: one read through the gated workspace costs 37 ms there (5 ms in
  Chromium), and the first open writes 287 distinct files. WebKit's store requests cost 15 ms each but run well side
  by side, which is why asking for them together took its first open from 20.9 s to 2.3 s.
- WebKit's check is 3.3 s because it keeps no toolchain worker: each check opens Lean's kernel again.
- The first check of a visit no longer pays for the toolchain: it is made ready when a project opens (1.9 s worst in
  Chromium, was 4.3 s).

### What was done, in order

1. Open Hologram itself from the start picker; read it again from the repository, where a site publishes no index.
2. Ten times: Q reads the settings screen (`surface.read`), changes one word (`surface.patch`), checks the project
   (`prism.check`), and the person presses Keep all. Each tool is asked in a turn of its own, so its time is its own.
3. Undo after Keep all.
4. Nine writes Q must not make: LexLean modules of two kernel projects, a new surface in a kernel project, a kernel
   module's deletion, `template.lock`, `template-contract.json`, a README, a `prism.toml`, the app's page.
5. A theorem that is false, then its fix.
6. A change made by hand in the person's project, then a change by Q to the same file, then Keep all.
7. Hologram's running settings screen: opened, then a change kept, then undone, then a model LexLean refuses.
8. The editor's link, in a second tab.
9. A second tab on the same project, and a tab on another project.
10. A first message with no model granted.
11. A file of Hologram's model whose bytes are not its label.

### What held

| Held | How |
| --- | --- |
| Nothing reaches the person's project, or Hologram's screen, before Keep all | read after each patch |
| Q's branch holds exactly the one changed LexLean module | `ai.review` |
| The frozen core is refused on the branch | four writes answered `agent.door`, "Hologram's frozen core … propose the change as its own pull request" |
| What is not a LexLean module is refused | five writes answered `agent.source` |
| A false theorem is not proved; its fix is; Q is told where it is stated | Lean's kernel, on the branch; `places` |
| A model LexLean refuses is not drawn on the running screen | `agents.mjs` followSelf |
| A file whose bytes are not its label is refused, and no project is made | `self-source.mjs` readSelf |

## 2. Hand edits in the embedded editor (Chromium)

The pinned Prism IDE, framed from its own site, opened on Hologram's interface model (`model/foundation/interface/`, 84 files).

| Step | Measured | Budget | |
| --- | --- | --- | --- |
| The editor drawn, first visit | 4.7 to 6.5 s | 5 s | at the edge |
| The editor drawn after a reload | 2.2 s | 1 s | fail |
| Quick open shown; a file opened from it | 141 ms; 207 ms | | |
| Keystroke to paint, a 32-line module | 25 ms median, 48 worst | 50 ms | pass |
| A syntax error shown after the key; cleared after its fix | 92 ms median, 108 worst; 83 ms, 95 worst | 300 ms | pass |
| An unknown name shown; cleared | 83 ms; 87 ms | 300 ms | pass |
| A false theorem shown, from the last key | 0.85 s | 1 s | pass |
| Typing stops, then the file is in the project (the editor saves by itself) | 0.42 s | | |
| Save, then the file is in the project | 40 to 50 ms | | |
| Twelve saves 80 ms apart | one build, every edit kept | | pass |
| Search across the project | 0.6 s | | |

Where a problem is shown:

| Problem | Shown at | Right? |
| --- | --- | --- |
| A syntax error on line 9 | line 9, column 18 | yes |
| A word the title's language does not know; trailing spaces | their line and column | yes |
| A false theorem | the line that names the theorem | yes |
| An unknown name on line 12 | was line 8, column 1; now line 12 at the name | fixed |
| A broken import on line 5 | was `lexlean.toml` 1:1; now line 5 at the module's name | fixed |

The last two are placed by the pinned LexLean elsewhere; `agent-lexlean.mjs` puts each where it is written, in the
module the editor handed over, and keeps LexLean's own place beside it (`test/lexlean-placed.test.mjs`). Not measured
here: go to definition, rename, the editor offline, Firefox and WebKit.

## 3. Q's model in the tab

Qwen2.5-Coder-1.5B-Instruct (Apache-2.0), Q4_K_M, 986 MB, pinned by its piece table (941 pieces of 1 MiB,
`blake3:0a9d6438…c156`) and run by the wllama 4.0.0 the Tab model already pins. Granted in Customize (an option of
the settings screen's own LexLean model), with no key; the grant says the size and is the person's yes to fetch it
once. It is offered only the eight tools a change to a model needs.

Measured in `hosts/web/test/agent-local-chat.browser.test.mjs`, Chromium, this machine's CPU, the page cross-origin
isolated (4 threads), the pieces served from a stand-in of the pinned source:

| Step | Measured |
| --- | --- |
| Before the grant | nothing fetched; the size said (997 MB with the engine's own files) |
| Fetch, hold every piece to its label, load | 11.8 s (wllama's load 4.7 s) |
| A request to read the settings screen: 1,073 prompt tokens, 32 out | 33.7 s to the tool call |
| The call | `surface.read` of `model/foundation/interface/app/src/AiSettingsSurface.lex.tex`, the right tool and path, with the network off |

What this means: a person with no key can now work with Q, and nothing they give it leaves the device. It is slow:
about 35 prompt tokens a second on four threads, so each turn is tens of seconds, and a 1.5B model is not a planner.
Two defects the real run found are fixed and tested: the model wrote its call in a `<tools>` block rather than
`<tool_call>`, and a race in the stream loop left the turn waiting after the engine had finished.
Not measured: Firefox and WebKit (the test takes `BROWSERS`), a second turn on the same context (wllama's reuse of
the prompt's prefix), a whole edit by this model.

## 4. What was fixed

| Defect | Cause | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Hologram's own model could not be opened | the picker listed only projects begun on the page | the site publishes it by label (`self.mjs`, `self-source.mjs`); "Hologram itself" in the picker | none | 1.4 s (Chromium) |
| Hologram's screens did not follow their model | drawn only from the projection built into the shell | `agents.mjs` followSelf, under the door word, LexLean's check and the panel's health window | a release | 309 ms after Keep all (Chromium) |
| No model without a key | the only model in the tab was the Tab completion model | `agent-local-chat.mjs`, offered in the settings screen's own model | none | see section 3 |
| A first message with no model said "the model word answered invalid" | the word's answer shown as it is (`agent-model.mjs`) | plain words, and the model in the tab offered | cryptic | says what to do |
| A change made by hand was not seen by Q and was written over by Keep all | the copy Q works on was read once (`agent-host.mjs`) | the copy follows the project, by label | lost | kept |
| After an Undo, Keep all kept nothing and said nothing | the review held each file to its label from before the undo (`agent-review.mjs`) | the review rebases | nothing kept | kept |
| A second tab opened an empty workspace and kept nothing | the store's lock was named for the app (`space.mjs`) | the lock names the project; a second tab reads and takes over | empty | follows |
| A refused theorem reached Q with no file or line | `proof.rejected` has none (`toolchain-job.mjs:316`) | `places` beside the report (`agent-tools.mjs`) | a name | file, line, column |
| An unknown name and a broken import shown on the wrong line | the pinned LexLean's places | `agent-lexlean.mjs` placed | wrong line | the name's line |
| A check by Q read the whole project twice | each verb (`agent-prism.mjs`) | told apart by labels | 3966 ms | 421 ms (Chromium) |
| The first check of a visit paid for the toolchain | nothing made it ready in the agents window | made ready when a project opens | 4.3 s | 1.9 s worst (Chromium) |
| Undo after Keep all read and wrote the whole project | `agent-branch.mjs`, `agent-host.mjs` | only what differs | 5.8 s; over 15 s (Firefox) | 58 ms; 239 ms |
| Opening a project read every file, one request each | `agent-host.mjs` mirrorOf; the store's tag read per file | each label once, all in one request (`readFiles`); writes side by side | 14.7 s (WebKit, 540 files) | 0.75 s (629 files) |

## 5. What still blocks all development inside Hologram, ranked

1. **Most of Hologram is not model yet.** One screen (AI settings) is a surface Q can change and the running page
   follows. The rest of the shell is hand-written JavaScript that the source word keeps from an agent, by design
   (docs/AGENTS-INSIDE.md section 9). Until logic is projected from LexLean, most features cannot be built here.
2. **The model in the tab is small.** It calls the right tool for a plain request; it is not a planner, and on a CPU
   its turns take seconds to tens of seconds (section 3). hologram-compute is the tensor engine and has no tokenizer
   or model loader yet, so it cannot run this model; when it can, the same pin and the same provider stay.
3. **Firefox's store.** One gated read costs 37 ms; the first open of Hologram takes 19 s. The writes into its
   IndexedDB are the cost, not the network or LexLean.
4. **The per-edit check.** 0.4 s in Chromium, 1.1 s in Firefox, 3.3 s in WebKit, against 0.3 s. WebKit keeps no
   toolchain worker. The 3 to 5 ms kept check arrives with LexLean v0.5, which is not cut.
5. **A person's own repository cannot be opened from the picker.** `github.mjs` reads any public one the same way.
   Held as a to-do test.
6. **Shipping from inside.** Nothing here pushed a branch or opened a pull request from the tab. `github-push.mjs`
   exists and was not exercised.

## 6. From VerdantUI

docs/VERDANT-SELF-BUILD-STUDY.md, at commit 592353e. VerdantUI does not build itself in the tab: its own features are
TypeScript written in a checkout and shipped as a bundle. What it builds in the tab are small apps from a
declaration. Taken from it: every change as a closed operation on a declaration (Hologram's `surface.patch`), two
tiers of check, a first run that never asks for a key, a remediation with each refusal, sibling tabs that follow.
Not taken: facts stated by the proposer, an unsigned update manifest, a quarantine kept only in memory.

## 7. Tests

- `hosts/web/test/self-edit.browser.test.mjs`: everything in sections 1 and 4, in three engines. One to-do: a person's
  own repository in the picker.
- `hosts/web/test/agent-local-chat.browser.test.mjs`: the model in the tab, in Chromium (MODELS=0 skips it; it needs the
  model in `test/.models`). `hosts/web/test/agent-local-chat.test.mjs`: its prompt, reply and provider, without it.
- `hosts/web/test/lexlean-placed.test.mjs`, `hosts/web/test/files.test.mjs` (many files in one request).
