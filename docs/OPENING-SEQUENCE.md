# The opening sequence: Grok Build as observed, Hologram as measured

Recorded 2026-12-03 on one Windows desktop. Observation and measurement only: nothing here is built yet, and the
numbers are one machine's, not benchmarks. The aim the owner set: the published page should open the way Grok Build
does, in Hologram's own name and mark, 100% in the browser, lean and fast.

## Grok Build, as it opens (the installed desktop app, observed by screenshots)

| When | What is on screen |
|---|---|
| 0 to about 2 s | nothing: the window has not appeared |
| about 2 to 10 s | a splash: one flat dark window, the product's mark alone in the centre, no text, no progress bar; only the window's three controls |
| about 10 s | the home, whole, in one step: no skeleton, no parts arriving one by one |

The home is an agent window, not an editor:

- **Left rail**: New Chat, Automations, Customize; a list of repositories with their chats; the person at the bottom, with a small "getting started" card above.
- **Centre**: one prompt box, "Plan, Build, / for skills, @ for context", vertically centred. Above it two quiet pickers: where the work starts ("Start from scratch") and where it runs ("This PC"). In it: add, the model's name, a microphone. Under it one suggestion chip.
- **Top right**: "IDE", which opens the editor.

The editor, reached by that link, took about 5 s to draw. Its start view is the mark, the name in capitals, the plan under it, and three cards in a row: Open project, Clone repo, Connect via SSH. Menus: File, Edit, Selection, View, Go, Run, Terminal, Help; a centred search box; four small buttons at the right.

What makes it feel the way it does: one thing on screen at a time; the mark is the only thing shown while it loads; nothing moves once it is drawn; the first thing a person can do is type what they want.

## Hologram today, measured (the landing branch, #30; Chromium, served from 127.0.0.1)

| | First visit | Second visit |
|---|---|---|
| root to `space.html` | 0.2 s | 0.2 s |
| app verified by the kernel | 5.3 to 5.4 s | 5.8 s |
| Holo Build's start view drawn | 5.4 to 15.2 s (two runs) | 5.8 s |
| requests to our own site | 191 | 9 |
| bytes from our own site | 26.6 MB | 0.26 MB |
| bytes from the IDE's site | 12 to 13 MB | 19 MB (not reused between the two visits here) |

Where the first visit's 26.6 MB goes: the four kernels 14.8 MB (the agent kernel alone 6.3 MB), the bundles 5.1 MB, Lean's kernel and its library 3.6 MB, vendored modules 1.2 MB, the rest 1.6 MB. The Holospace kernel (1.9 MB) and `space.bundle.mjs` (1.3 MB) are each fetched twice: once by the page and once by the service worker's precache. All of it had arrived within 3 s from a local server; over a real connection it would not.

What the numbers say:

- A return visit (5.8 s) is already quicker than Grok Build's cold start (about 10 s). A first visit is not, on any real connection: 39 MB before the start view.
- The start view needs one kernel word (`start`, HK-16) and no agent, runtime or work kernel, no Lean, and no toolchain. Today all of them are fetched before or beside it.
- About 2.4 s of the 5.4 s is not download: every byte had arrived by 3 s. That is the kernel opened and the starter app judged.
- The loading screen (#23) shows the mark, as Grok Build's splash does. It was not timed here: the probe looked for the wrong element.

## What is not the same, and should be

1. **What opens.** Grok Build opens on an agent's prompt, with the editor one link away. Hologram's root opens the editor's start view (#30). The agent home is being built by another session as `agents.html` (#52, not merged). When it lands, the root should open it, and its "IDE" link should open Holo Build.
2. **Weight before first use.** Only what the first screen needs should be fetched before it: the page, the mark, one kernel. Everything else by label, when first asked for, and kept by label after.
3. **One step, not several.** The mark, then the whole home. No bar, no parts arriving.

## Proposed, not built

- **Lean first screen**: the root page carries the mark inline and nothing else; the Holospace kernel is asked for by its label at once; the agent, runtime and work kernels, Lean and the toolchain are fetched after the home is drawn, in the background, each held to its label. The service worker takes what the page already fetched and does not fetch it again.
- **A budget, held**: first visit to the home drawn, and return visit to the home drawn, each a tested number in three engines, as `test/latency.browser.test.mjs` holds edit to verdict. Proposed: 2 s on a return visit; first visit under 3 MB before the home is drawn.
- **Content addressing**: every part is already named by its BLAKE3 label, so a part held from an earlier visit, another holospace or another tab is never fetched again. `hologram-compute` (inference by precomputed lookup tables) was named by the owner as something to use here; it has not been read for this note, so nothing is claimed about it.
- **The Prism SDK's beginning**: "Start from scratch" is `prism-code init`, the template byte for byte, as #52 already does it.

## Not observed

Grok Build's sign-in and first-run screens (the app was already signed in), its settings, its chat once a message is sent, and anything behind a click other than "IDE". No asset, name or mark of Grok Build is to be used: the flow and the proportions are what is followed.
