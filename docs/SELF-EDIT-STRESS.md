# Editing Hologram from inside Hologram: stress test

2026-12-05 to 2026-12-06. Branch `claude/self-edit-stress-352c21`.

The aim is to move all development of Hologram inside Hologram: a person or Q writes, checks, builds and ships a
Hologram feature from a running tab, mostly through the agents window (`shell/agents.html`). This report says how far
that is true today, with numbers, what was fixed here, and what still stands in the way.

## Summary

- Hologram itself now opens as a project from the agents window's start picker, read from its repository with every
  file held to its git id. Before, there was no way to open it: the first version of this test wrote the files in by
  hand.
- Q changes Hologram's interface model on its own branch. The change is drawn in a Preview tab before its check, the
  check answers, and the person keeps or undoes it. In Chromium a whole turn is under a second of Hologram's own
  time.
- The frozen core holds: every write to a kernel project or a template's bound file was refused, on the branch.
- Seven defects were fixed. Three were losses of the person's work or silent failures, four were time.
- Five things still block the aim. They are ranked at the end. Two need the owner's decision before any code.

## How it was measured

- `shell/test/self-edit.browser.test.mjs`, in Chromium, Firefox and WebKit (Playwright 1.56.1), on the local build
  (`npm run precache`). The project is Hologram's own model: the root kernel's files and every LexLean project of
  the repository, 629 files, 8.3 MB.
- The model is scripted behind the provider's address, so every time is Hologram's own (its tools, its branch,
  LexLean, Lean's kernel) and none is a model's. A real model adds its own turn on top: docs/AGENTS-INSIDE.md
  section 8b measured 31 to 63 s for one edit, most of it the model.
- GitHub's two addresses are answered from this checkout's own git, so the import is the real one (the tree, each
  file's git id, each file's bytes) and only the network is not. The first-open time is therefore this machine's,
  not GitHub's.
- One WebKit run of the second-tab test, at the end of a 25-minute run, waited more than 10 s for the store's lock
  to pass to the second tab and failed; five runs alone passed in 4 s each. The test now waits up to 40 s. Not
  explained.
- Each step is the median and worst of 10 rounds. Budgets are the ones the task set: a keystroke painted in 50 ms, a
  check in 300 ms, a kept change shown in 1 s, a project opened in 1 s warm and 5 s the first time.
- Hand edits in the embedded editor were driven with Playwright in Chromium only. The app's built-in browser was used
  to walk the pages and time what it could; it cannot type into the editor's frame, which is another origin.
- Not measured: any phone, Safari itself, a real provider, the published site beyond one page load.

## 1. The agents window, with Hologram itself as the project

Median, then worst, of 10 rounds, in ms unless said. Commit 9cdbb40.

| Step | Chromium | Firefox | WebKit | Budget | |
| --- | --- | --- | --- | --- | --- |
| agents.html ready | 254 | 665 | 359 | | |
| Hologram itself opened the first time (629 files; GitHub stood in for by this machine) | 11.6 s | 28.0 s | 20.9 s | 5 s | fail |
| The project opened again | 1.06 s | 7.06 s | 8.92 s | 1 s | fail |
| Send to the model's first request | 184, 379 | 502, 826 | 428, 710 | | |
| `surface.read` | 64, 86 | 227, 370 | 268, 353 | | |
| `surface.patch` | 76, 91 | 256, 459 | 304, 349 | | |
| The model's patch to the Preview drawn | 20, 26 | 77, 128 | 75, 98 | 50 | Chromium pass; others fail |
| `prism.check` after the patch | 364, 3782 | 906, 13203 | 3158, 7889 | 300 | fail |
| The whole turn, the model answering at once | 942, 4769 | 2159, 14922 | 4662, 9696 | | |
| Keep all to the person's project | 129, 183 | 450, 700 | 463, 527 | 1000 | pass |
| Undo after Keep all | 37 | 170 | 183 | 1000 | pass |
| A false theorem refused; its fix proved | 373; 528 | 1042; 950 | 3103; 3232 | | |

The worst check and the worst turn are the first of the session in every engine.

What the numbers say:

- Chromium meets the budget for the patch drawn, the kept change and, warm, the check. Opening the project does not.
- Firefox and WebKit are held back by the store, not by LexLean. One file read through the gated workspace costs
  2.6 ms in Chromium, 23 ms in Firefox and 31 ms in WebKit, of which the bytes by their label are 1.2, 12 and 15 ms and the rest is the store's tag and the capability gate's decision. Opening a project is one such read for each distinct file.
- The first check of a session is slow in every engine (3.8 s in Chromium, 13.2 s in Firefox, 7.9 s in WebKit): the whole project is copied into the
  agent's own project holospace before the first verb runs (`shell/agent-prism.mjs`).

### What was done, in order

1. Open Hologram itself from the start picker.
2. Ten times: Q reads the settings screen (`surface.read`), changes one word (`surface.patch`), checks the project
   (`prism.check`), and the person presses Keep all. Each tool is asked in a turn of its own, so its time is its own.
3. Undo after Keep all.
4. Nine writes Q must not make: LexLean modules of two kernel projects, a new surface in a kernel project, a kernel
   module's deletion, `template.lock`, `template-contract.json`, a README, a `prism.toml`, the app's page.
5. A theorem that is false, then its fix.
6. A change made by hand in the person's project, then a change by Q to the same file, then Keep all.
7. The editor's link, in a second tab.
8. A second tab on the same project, and a tab on another project.
9. A first message with no model granted.

### What held

| Held | How |
| --- | --- |
| Nothing reaches the person's project before Keep all | read from the stored project after each patch |
| Q's branch holds exactly the one changed LexLean module | `ai.review` |
| The frozen core is refused on the branch | four writes answered `agent.door`, "Hologram's frozen core … propose the change as its own pull request" |
| What is not a LexLean module is refused | five writes answered `agent.source` |
| A false theorem is not proved; its fix is | Lean's kernel, on the branch |
| The Preview draws Q's change before the check answers | the page's own clock |

## 2. Hand edits in the embedded editor (Chromium)

The pinned Prism IDE, framed from its own site, opened on Hologram's interface model (`ui/`, 84 files).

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
| A word the title's language does not know | its line and column | yes |
| Trailing spaces | their line and column | yes |
| A false theorem | the line that names the theorem | yes |
| An unknown name on line 12 | line 8, column 1, the definition's first line | no |
| A broken import on line 5 | `lexlean.toml`, line 1, column 1 | no |

The last two come from the pinned LexLean (docs/LEXLEAN-IDE-TEST.md holds them as to-do tests). Not measured here:
go to definition, rename, the editor offline, Firefox and WebKit. One run ended with the page crashed after a first
build of 4.8 s; it did not happen again and is not explained.

## 3. The app's built-in browser

| What | Measured | From |
| --- | --- | --- |
| agents.html, first paint, a later visit | 140 ms | local build |
| agents.html, first paint, first visit | 592 ms, 763 kB | https://gethologram.ai |
| The desktop's Code Editor, press to editor drawn | 21 s once, under 18 s once | local build |
| The same editor as a page of its own | 2.8 s | local build |

The desktop's window was far slower than the same editor in a tab of its own. That gap was seen twice and not
investigated.

## 4. What was fixed

| Defect | Cause | Fix | Before | After |
| --- | --- | --- | --- | --- |
| Hologram's own repository could not be opened | the picker listed only projects begun on the page | `agents.mjs` openSelf, `github.mjs` keep | none | one press |
| A change made by hand was not seen by Q and was written over by Keep all | the copy Q works on was read once, when the project opened (`agent-host.mjs`) | the copy is brought up to the project before each run and review, by label | lost | kept |
| After an Undo, Keep all kept nothing and said nothing | the review held each file to its label from before the undo (`agent-review.mjs`) | the review rebases | nothing kept | kept |
| A second tab opened an empty workspace and kept nothing | the store's lock was named for the app, and every project runs the same starter app (`space.mjs`) | the lock names the project; the same project's second tab reads the store and takes over when the first closes | empty | follows |
| A first message with no model said "the model word answered invalid" | the word's answer shown as it is (`agent-model.mjs`) | plain words and Customize first | cryptic | says what to do |
| A refused theorem reached Q with no file or line | prism-code's report gives `proof.rejected` none (`toolchain-job.mjs:316`) | the tool's answer carries `places` (`agent-tools.mjs`) | a name | file, line, column |
| A check by Q took 4 s | every file of the project read, twice, at each verb (`agent-prism.mjs`) | told apart by the workspace tree's labels | 3966 ms (Chromium) | 364 ms |
| Undo after Keep all took 5.8 s, over 15 s in Firefox | the whole project read from the store and written again (`agent-branch.mjs`, `agent-host.mjs`) | only what differs, by label | 5776 ms; over 15 s (Firefox); 7234 ms (WebKit) | 37 ms; 170 ms; 183 ms |
| Opening a project read every file | one gated read for each (`agent-host.mjs` mirrorOf) | each distinct label read once | 17.0 s (Firefox), 14.7 s (WebKit), 540 files | 7.1 s, 8.9 s, 629 files |
| Q's change was not drawn anywhere | nothing drew a surface in the agents window | a Preview tab draws the branch's surface as each patch lands (`agents-aside.mjs`) | not drawn | 20 ms after the model's answer (Chromium) |

## 5. What still blocks all development inside Hologram, ranked

1. **Hologram's own screens do not follow their model.** A kept change to `ui/` is drawn in the Preview and nowhere
   else: the settings screen is drawn from the projection built into the shell (`shell/agent-panel.mjs:59`,
   `shell/ui-surfaces.mjs`), so it changes only after `ui-sync`, a new bundle and a release. The renderer, the health
   window and a quarantine that survives a reload are already there. What is missing is a rule for who may redraw the
   screen where keys are typed. Proposed: only the project opened as Hologram itself, only what the person kept, only
   in this browser, only while the health window's probe holds. **Owner's decision.** Held as a to-do test.
2. **Q can change only the model, and most of Hologram is not model yet.** One screen (AI settings) is a surface. The
   rest of the shell is hand-written JavaScript that the source word keeps from an agent, by design
   (docs/AGENTS-INSIDE.md section 9). Until logic is projected from LexLean, most features cannot be built here.
   This is the largest gap and it is not a defect.
3. **No model without a key.** The first message now says what to do, but the only model that runs in the tab is the
   0.5B completion model for Tab (`shell/agent-local.mjs`), which cannot use tools. An in-tab model for Q has to be
   chosen, pinned and asked for once. **Owner's decision** (size, licence, quality). Nothing here ran a real model.
4. **The store costs 10 to 22 ms a file in Firefox and WebKit.** Every read is a request for the tag, a request for
   the bytes and a kernel decision, one at a time (`shell/workspace-store.mjs`, `shell/store.mjs`). A read of many
   files in one request, gated as a walk already is, would take most of it. WebKit also has no kept toolchain worker,
   so each check opens Lean's kernel again.
5. **The per-edit check waits on LexLean v0.5.** The pinned LexLean is 0.4.3, check-only: no kept check, no reuse of
   an unchanged module. Two tiers already exist (`ai.check` in 26 to 66 ms, the kernel's proof in about 0.3 s); the
   3 to 5 ms kept check arrives with the release, which is not cut.
6. **Hologram is read from GitHub.** It works and every file is verified, but it asks another host. The site
   publishing its own model by label would make it Hologram's own. **Owner's decision** (what the site publishes).
7. **A person's own repository cannot be opened from the picker.** `github.mjs` reads any public one the same way.
   Held as a to-do test.
8. **Shipping from inside.** Nothing here pushed a branch or opened a pull request from the tab. `github-push.mjs`
   exists and was not exercised.

## 6. From VerdantUI

docs/VERDANT-SELF-BUILD-STUDY.md, at commit 592353e. VerdantUI does not build itself in the tab: its own features are
TypeScript written in a checkout and shipped as a bundle. What it builds in the tab are small apps from a
declaration. Taken from it: every change as a closed operation on a declaration (Hologram's `surface.patch`), two
tiers of check, a first run that never asks for a key, a remediation with each refusal, sibling tabs that follow.
Not taken: facts stated by the proposer, an unsigned update manifest, a quarantine kept only in memory.

## 7. Tests

`shell/test/self-edit.browser.test.mjs` holds everything above. Still to-do in it, each with its reason: the
settings screen following its kept model, and a person's own repository in the picker.
