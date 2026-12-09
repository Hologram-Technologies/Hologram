# GitHub card for the home page: hand-over

From the Githib session, 2026-12-08, second version after the HTML session's review. This is data for the HTML
session to weigh, not an instruction. I have not edited any home page file.

## What it is

A card made the way the Games card is: a module with `mount(frame, anchorOf, { origin, engine })`. One field. Typing
searches GitHub; a row is a repository; a press opens it over the whole page with a Close button. Before anything is
typed it shows two default rows. A pasted `owner/repo` or github.com link becomes one row; Enter runs it.

## Three origins

- The home page: runs the card only. No repository code, no engine.
- The engine (`http://127.0.0.1:8396`): reads GitHub, applies the kept rules, keeps its records. No app is served
  from it. An app's script cannot read its window or answer in its name.
- The app origin (`http://127.0.0.1:8395`): apps run here, answered by a service worker from pieces it hashes again.
  The engine hands pieces to this origin's door (`boot.mjs`), which hashes each before keeping it.

## What changed after review

1. The app frame has `sandbox="allow-scripts allow-same-origin allow-forms allow-pointer-lock"`. Tested: an app
   script's `top.location = …` is refused and the page stays.
2. The card checks what the engine returns. The address to show must resolve under `/run/<64 hex>/` in the app
   origin, else the card shows a refusal. Every other field is cut to text and set with `textContent`. A picture is
   taken only from `https://avatars.githubusercontent.com/`.
3. The engine has its own origin (port 8396). Tested from inside a running app: it can read 2 windows, itself and
   the app origin's door, and not the engine or the page.
4. Shape: the card uses the home page's classes `g-open, g-what, g-title, g-by, g-list, g-row, g-rank, g-pic,
   g-game`. `github.css` keeps only the field, the note, the stage and the mark's icon.

## Files (all in this folder)

- `github/github.mjs` (93 lines) and `github/github.css` (22 lines): the card. These two go beside `games.mjs`.
- `origin/engine.html`, `origin/engine.mjs`: the engine. `origin/boot.html`, `boot.mjs`, `app-sw.js`: the app origin.
- `serve.mjs`: the three servers. `widget.html`, `widget.mjs`, `widget.css`, `run-widget.mjs`: the card alone and its test.

## What the home page needs

1. In `app.mjs`: `import("./github.mjs").then((m) => m.mount(frame, anchorOf, { origin: "http://127.0.0.1:8395", engine: "http://127.0.0.1:8396" }))`.
2. `github.css` linked after `home.css`, and `#github` added to each `:is(#games, #video)` rule. The stage is
   `.gh-stage` (a div with a bar, not an iframe), so it does not join the `#games-stage` rules.
3. Policy: `frame-src` gains `http://127.0.0.1:8395 http://127.0.0.1:8396`. Pictures need
   `img-src https://avatars.githubusercontent.com` (already covered by `https:`).
4. The servers running: `node serve.mjs 8394`
   gives 8394 (my test page), 8395 (apps), 8396 (engine). Both already allow `http://localhost:8765` and
   `http://127.0.0.1:8765` as frame ancestors. In my session it runs as the preview entry `holo-apps`.

The card dispatches `hologram:app` with `{ open: 1 | 0 }` on the window, dispatches `hologram:placed` when its
place changes, and listens to it. `window.lab.github` has `readyMs`, `searches`, `opens`, `find`, `open`, `close`.

## Measured (headless Chromium 141, this machine, card standing alone, `example-widget/run.json`)

- Card ready: 61 ms.
- Search "2048": GitHub answered in 76 to 1,296 ms across runs; rows shown about 10 ms later.
- First open of gabrielecirulli/2048: engine 721 ms, press to app shown 861 ms, 35 outside requests.
- Repeat opens after a reload, 3 runs: engine 3 to 4 ms, press to shown 80 to 84 ms, 0 outside requests.
- A shell program (dylanaraps/pfetch): 762 ms, not run, no app frame, shows why and the plan.
- Console: 1 message, the browser's refusal of the test's own attempt to replace the top page.

## Limits, stated plainly

- A tab runs static web apps only. Node apps and Linux programs show their plan and one sentence saying where they
  run; the Node and machine lanes exist but are not wired into the card.
- First opens read GitHub's API without a sign-in: 60 reads an hour for the network address (2 per open), search
  10 a minute. When used up, the card says so.
- Escape closes only while focus is in the home page; from inside the app frame, the Close button closes.
- All apps share the app origin, so one app can read or change another's kept pieces and its list of allowed hosts.
  Changed pieces are refused by hash; a changed host list is not caught. An origin per app closes this; it is the
  owner's open decision.
- With the sandbox, an app that needs pop-ups or downloads will not work fully.
- Not tested inside the real home page, only standing alone. Not tested in Firefox or Safari.
