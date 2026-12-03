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

## Hologram today, measured (the landing branch, #30; Chromium)

A first version of this section gave 5.4 to 15.2 s to the start view and 5.3 s to the verdict. Both were wrong: the probe itself waited 5 s for an element that is not there. These are the corrected numbers, from the page's own marks.

| | First visit | Return visit |
|---|---|---|
| root to `space.html` | 0.2 s | 0.2 s |
| app verified by the kernel | 0.3 to 0.5 s | 0.3 to 0.4 s |
| Holo Build's start view drawn, local server | 3.6 to 8.8 s | 1.9 to 2.3 s |
| the same, this site at 20 Mbit/s | 11.7 to 12.8 s | about 2 s |
| bytes from our own site before it is drawn | 26.6 MB (29 to 33 MB at 20 Mbit/s) | 0.5 MB |
| bytes from the editor's own site | 12 to 18 MB | 6 to 16 MB |

Where the first visit's 26.6 MB goes: the four kernels 14.8 MB (the agent kernel alone 6.3 MB), the bundles 5.1 MB, Lean's kernel and its library 3.6 MB, vendored modules 1.2 MB, the rest 1.6 MB. Most of it is the service worker keeping the whole release for offline use, started as the page starts.

What the numbers say:

- The kernel's verdict is not the wait: under half a second. The wait is the editor being drawn, and on a first visit the bytes that travel beside it.
- A return visit (about 2 s) is far quicker than Grok Build's cold start (about 10 s). A first visit on a 20 Mbit/s line is slower (about 12 s).
- The first screen needs one kernel of four, and no Lean and no toolchain.
- The loading screen (#23) shows the mark, as Grok Build's splash does. It was not timed.

Done since, in #56: the release is kept for offline only once the first screen is drawn, and the toolchain's warm-up waits too. Same conditions, three runs: 5.6, 6.8 and 9.1 s to the start view (from 11.7 to 12.8 s), with 6.7 MB from this site before it (from 29 to 33 MB). A test holds a first visit to 5,000 KB before the first screen in three browsers.

## What is not the same, and should be

1. **What opens.** Grok Build opens on an agent's prompt, with the editor one link away. Hologram's root opens the editor's start view (#30). The agent home is being built by another session as `agents.html` (#52, not merged). When it lands, the root should open it, and its "IDE" link should open Holo Build.
2. **Weight before first use.** Only what the first screen needs should be fetched before it: the page, the mark, one kernel. Everything else by label, when first asked for, and kept by label after.
3. **One step, not several.** The mark, then the whole home. No bar, no parts arriving.

## Proposed, not built

- **Lean first screen**: the root page carries the mark inline and nothing else; the Holospace kernel is asked for by its label at once; the agent, runtime and work kernels, Lean and the toolchain are fetched after the home is drawn, in the background, each held to its label. The service worker takes what the page already fetched and does not fetch it again.
- **A budget, held**: bytes before the first screen on a first visit are held by `test/open.browser.test.mjs` (#56). Still to hold: the time to the home drawn on a return visit, proposed at 2 s, in three engines.
- **Content addressing**: every part is already named by its BLAKE3 label, so a part held from an earlier visit, another holospace or another tab is never fetched again. `hologram-compute` (inference by precomputed lookup tables) was named by the owner as something to use here; it has not been read for this note, so nothing is claimed about it.
- **The Prism SDK's beginning**: "Start from scratch" is `prism-code init`, the template byte for byte, as #52 already does it.

## Not observed

Grok Build's sign-in and first-run screens (the app was already signed in), its settings, its chat once a message is sent, and anything behind a click other than "IDE". No asset, name or mark of Grok Build is to be used: the flow and the proportions are what is followed.
