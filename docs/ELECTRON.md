# Electron apps in a tab

2026-12-06. Unmodified Electron apps run in Hologram entirely in the browser: no Electron binary, no native code, no server. Shown in Chromium, Firefox and WebKit by `hosts/web/test/electron.browser.test.mjs`.

## How it maps

An app is content in the store under one κ (BLAKE3) label. That label names either a folder (a workspace manifest: one blob per file, so two apps or two versions that share a file share its bytes) or a packed `.asar`. `hosts/web/electron/host.mjs` mounts it read-only at `/app` of a container of its own and puts Electron's module (`hosts/web/electron/main.cjs`) at `/node_modules/electron`. The app's own `require("electron")` then finds that module as Node finds any package, and the app's files are not changed.

The main process is the app's `main` script on holonode (`node-host.mjs`, `node/runtime.mjs`), in a worker of its own. It talks to the tab over a MessagePort that `spawnNode` now takes (`channel`).

Each `BrowserWindow` sits inside Hologram's window manager (`wm.mjs` `openView`), as one of two kinds. Both run the same renderer (`hosts/web/electron/renderer.js`):

- **On a preview origin of the app's own.** This is used when a preview zone is given (`launchElectron({ preview: { zones } })`). Every path of that origin is answered by `preview-host.mjs`'s relay from the app's κ-mounted files, so nothing is copied into the window. The page loads as it would in Electron: relative imports and module scripts work, and the app's own Content-Security-Policy stays in force. The host adds `/__electron/renderer.js` first in the head; it is same-origin, so `script-src 'self'` admits it. The renderer then runs the preload before any of the page's scripts. Each answer carries a policy (`connect-src 'self'`, and so on) that the browser applies together with the app's own, so a renderer's network still goes through its main process and `decide()`. Storage and cookies belong to that origin, never to the shell's.
- **In a frame sandboxed to scripts only.** This is used while no zone is named. `hosts/web/electron/window.html` is a loader that its own policy admits by hash. It takes its port, runs the renderer from a `blob:` URL, and the renderer builds the page from the files the host sends. The page is built with the DOM, scripts recreated in order with the preload first, then `DOMContentLoaded` and `load` fired. An earlier version used `document.write`, and Firefox did not always continue past a parser-blocking `blob:` script.

On gethologram.ai the first kind waits on owner decision D2: naming the preview zone (`hosts/web/preview/zones.mjs` `DEFAULT_ZONES` is empty). That is recorded as an open owner action, and until it is decided windows are the second kind.

`ipcMain`, `ipcRenderer`, `contextBridge` and `webContents.send` are messages on those two ports, routed by the host. `dialog.showOpenDialog` and `dialog.showSaveDialog` open Hologram's file picker over the person's files. A picked file is copied into `/files`, so the app reads it with `fs` as it would on a desktop. `shell.openExternal` and `net.fetch` go out only after the decision.

## Opening an app by its κ

`gethologram.ai/run.html#blake3:<hex>` opens the app that label names (`hosts/web/electron/open-app.mjs`, `hosts/web/run.html`). The κ is in the hash, so no server sees which app was opened. The page is static because the site may be served under a path and its root also holds the kernel's files; a `/app/<κ>` path would need a server.

If this browser's store holds the app, it opens from there with no network. Otherwise the app is pulled from the Prism registry (`registry.uor.foundation`, a kappa-registry that any origin may read; namespace `hologram/apps`) by `kappa-remote.mjs`'s `pullObject`. That fetches the manifest and each blob it names, and hashes every byte again on arrival, so a registry serving wrong bytes is refused (`kappa.mismatch`). Blobs already held are skipped, so a second visit, or a new version that shares files, costs only what changed.

Measured locally on quick-start (`hosts/web/test/electron-run.browser.test.mjs`):

| Engine | First visit (9 objects pulled and verified) | Second visit (nothing fetched) |
|---|---|---|
| Chromium | 204 ms | 101 ms |
| Firefox | 622 ms | 189 ms |
| WebKit | 802 ms | 329 ms |

Open: nothing is published under `hologram/apps` on the Prism registry yet. Publishing needs the registry's write credentials, so it is the owner's step; reading needs nothing.

## The one decision

`hosts/web/electron/decide.mjs` holds the only decision: `decide(grant, picks, windowsOpen, request)` answers `allow` or `refuse(reason)`. It is shaped to LexLean's contract for the word `app` (module `Kernel.App`). The app's `hologram` block in package.json, parsed into a Grant, is its whole authority. A malformed block is refused before launch:

```json
"hologram": { "roots": ["/Documents"], "origins": ["https://api.example.org"], "channels": ["file:open"], "dialogs": true, "external": true, "windows": 1 }
```

An app without the block gets the minimal grant (`Grant.minimal`): up to 4 windows on its own files (origin `app://self`), and nothing more. That is how electron-quick-start runs unchanged. Each window of such an app shows a line saying it runs on the minimal grant, so a person sees the authority it has.

| Request | Allowed when | Otherwise |
|---|---|---|
| `windowOpen(origin)` | origin declared (`app://self` always is), fewer windows open than `windows` | `undeclaredOrigin`, `tooManyWindows` |
| `dialogOpen`, `dialogSave` | `dialogs` | `dialogsNotDeclared` |
| `fsRead(path)`, `fsWrite(path)` | the path, normalised as HK-21 does, lies under a root or is a pick | `undeclaredRoot`, `pathEscapesRoot` |
| `netFetch(origin)` | origin declared | `undeclaredOrigin` |
| `shellOpenExternal(url)` | `external` | `externalNotDeclared` |
| `ipc(channel)` | channel declared (renderer send and invoke, `webContents.send`) | `undeclaredChannel` |
| `notSupported(api)` | never | `notSupported(api)` |

fsRead and fsWrite are about the person's files, the only files that leave the container. The paths the person picks in a dialog this run are the decision's `picks` input, the exact path and nothing under it; a folder counts only when it came from a folder picker. Their pick is the grant. The app's own files are a read-only mount, so a write to them is refused as a read-only file system refuses it (`EROFS`), not by a decision.

The decision is proved. The runtime kernel's seven words, HK-984 to HK-990, are pinned in `hosts/web/kernels/kernel.json` with the runtime kernel (blake3 `10c4ee3a…`, 977 vectors). Each ID's row lists its theorems and the ones that cover the minimal grant:

| Word | Decides |
|---|---|
| `appwindow` | windows |
| `appdialog` | dialogs |
| `appfile` | the person's files |
| `appfetch` | fetches |
| `appexternal` | links out |
| `appipc` | ipc channels |
| `appapi` | the features a browser cannot give |

`decide.mjs` gathers their answers to every request once per launch (`appAnswers`, 49 lines) and answers from those and nothing else (`decisionOf`). What the words decide on are labels. Turning the grant, the person's picks, the windows open and the request into labels (`factsOf`), and choosing the word (`DISPATCH`), is the host's JavaScript and the one step not proved. `tools/kernel-words/app_specs.py` holds that step: the dispatch plus the seven words equal the one wide table on all 17,664 requests, and under the minimal grant's labels only the app's own window opens. `hosts/web/test/electron.test.mjs` holds `DISPATCH` to `app-dispatch.json`. How the words were written, split and reviewed is in `tools/kernel-words/README.md`.

## Agents drive an app as a person does

`launchElectron` returns, beside `exit`, `grant`, `minimal` and `refusals`:

| Call | What it does |
|---|---|
| `windows()` | each window's number, title and the app's κ label |
| `snapshot(win)` | the window's accessibility tree in the ARIA snapshot form Q reads every screen in (`- role "name" [ref=eN]`), named by the κ of its text |
| `click(win, label, ref)`, `type(win, label, ref, text)` | act on that snapshot; one the window has changed since is refused (`snapshot.stale`) |
| `ipc({ win, channel, args, invoke })` | sent as a renderer sends it, decided as `ipc(channel)` |

The MCP session builds the `app_*` tools on these, so an agent has exactly the app's grant and no more.

## What is refused, by name

These are never stubbed, and each refusal message is the reason's name:

| Feature | Refusal |
|---|---|
| `ipcRenderer.sendSync` and the `*Sync` dialogs | `notSupported(sendSync)` |
| custom protocols | `notSupported(protocol)` |
| `autoUpdater` | `notSupported(autoUpdater)` |
| `Tray` | `notSupported(tray)` |
| `globalShortcut` | `notSupported(globalShortcut)` |
| native menus | `notSupported(menu)` |
| `app.requestSingleInstanceLock` | `notSupported(singleInstance)` |
| native addons | `notSupported(nativeAddon)` |

`Menu.setApplicationMenu(null)` is granted, since no menu is what a window here has.

`nativeAddon` is added to LexLean's Api list. holonode now refuses any `.node` file with `ERR_DLOPEN_FAILED` and never reads it as JavaScript.

## Known limits

In a sandboxed frame, the frame's policy replaces the page's own, which makes it stricter: no network (`connect-src 'none'`) and no inline event-handler attributes. On a preview origin the page's own policy holds, with the host's added.

Preload and page share one JavaScript world, so `contextBridge` hands the page the preload's own object. The isolation that matters, from the shell and from the tab's storage, is the window's origin: a preview origin of its own, or the sandbox's opaque one.

`nodeIntegration: true` renderers are not supported. Module scripts with relative imports work on a preview origin, not in a sandboxed frame. A `loadURL` to a remote page is decided as `windowOpen(origin)` and, even when allowed, fails (`ERR_HOLOSPACE_REMOTE_WINDOW`), because a tab cannot frame another site's page.

`process.versions.chrome` reports the engine's own name and version outside Chromium (for example `Firefox 142.0`). `process.versions.electron` is `45.5.0`, the version electron-quick-start declares. The shim follows that version's API for the parts listed above.

In a sandboxed frame each window is sent the app's files; on a preview origin each file is served when the page asks for it. A large `.asar` is still read whole when mounted. hologram-compute's piece tree (`crates/hologram-space/src/piece.rs`: 1 MiB pieces, each verified against the same `blake3:` label) would allow verified range reads instead. It has no JS build yet.

## Measured

Preview-origin windows, first launch in a fresh browser, including checking the zone's pinned files and starting its service worker: Chromium 890–925 ms, Firefox 353–433 ms, WebKit 1031 ms. Sandboxed frames: Chromium 183 ms. Both kinds pass the same three gates in all three engines (18 of 18).

Earlier measurements, sandboxed frames:

Local run, 2026-12-06, Windows. This is the time from launch to the quick-start's versions showing on screen, including mounting from the store and starting the worker. The second run came after the contract reshape, on a busier machine:

| Engine | First run | Second run |
|---|---|---|
| Chromium 141 | 229 ms | 309 ms |
| Firefox 142 | 412 ms | 392 ms |
| WebKit 26 | 569 ms | 458 ms |

## Gates and a planted defect

`hosts/web/test/electron.test.mjs` (Node) checks the following:

| What | Check |
|---|---|
| The grant | parsed from the block; a malformed one refused |
| decide | every answer of the contract, and every reason reachable |
| The theorems | stated as executable checks |
| Request lines | one per request |
| Window policy | admits exactly its one script, by hash |
| quick-start fixture | upstream's files byte for byte (`hosts/web/test/electron-apps/quick-start.source.json`, commit `93b3134`, CC0-1.0) |
| Mounting | from a κ folder and from an asar |
| Main process | each refusal holds |
| Writes | the read-only mount and root-only writes hold |

The app fixtures sit under `hosts/web/test/`, so the site does not publish them. `hosts/web/electron/` is published with the shell.

Two planted defects were each caught, then restored:

| Defect | Caught by |
|---|---|
| the first table, `tray` removed from the unsupported list | decide test and main-process test |
| the contract's table, `windowOpen` ignoring the window limit | 3 tests ("decide gives each answer", the capability theorem, the main-process refusals) |

All 12 pass with the defects restored.
