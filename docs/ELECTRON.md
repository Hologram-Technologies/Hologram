# Electron apps in a tab

2026-12-06. Unmodified Electron apps run in Hologram entirely in the browser: no Electron binary, no native code, no server. Shown in Chromium, Firefox and WebKit by `shell/test/electron.browser.test.mjs`.

## How it maps

An app is content in the store under one κ (BLAKE3) label. That label names either a folder (a workspace manifest: one blob per file, so two apps or two versions that share a file share its bytes) or a packed `.asar`. `shell/electron/host.mjs` mounts it read-only at `/app` of a container of its own and puts Electron's module (`shell/electron/main.cjs`) at `/node_modules/electron`. The app's own `require("electron")` then finds that module as Node finds any package, and the app's files are not changed.

The main process is the app's `main` script on holonode (`node-host.mjs`, `node/runtime.mjs`), in a worker of its own. It talks to the tab over a MessagePort that `spawnNode` now takes (`channel`).

Each `BrowserWindow` is a frame sandboxed to scripts only, inside Hologram's window manager (`wm.mjs` `openView`). The frame's page (`shell/electron/window.html`) runs the preload first, then writes the app's HTML with its files as `blob:` URLs. Its one way out is its own MessagePort.

`ipcMain`, `ipcRenderer`, `contextBridge` and `webContents.send` are messages on those two ports, routed by the host. `dialog.showOpenDialog` and `dialog.showSaveDialog` open Hologram's file picker over the person's files. A picked file is copied into `/files`, so the app reads it with `fs` as it would on a desktop. `shell.openExternal` and `net.fetch` go out only after the decision.

## The one decision

`shell/electron/decide.mjs` holds the only decision: `decide(request, capabilities)` answers allow or a named refusal. The app's `hologram` block in package.json is its whole authority:

```json
"hologram": { "windows": 1, "files": ["open", "save"], "network": ["https://api.example.org"], "external": ["https://example.org"] }
```

An app without the block may open up to 8 windows on its own files, and nothing more.

| Request | Facts | Refusals |
|---|---|---|
| `window.open` | windows open | `window.limit` |
| `window.load` | app, outside, remote | `window.outside`, `window.remote` |
| `file.open`, `file.save` | | `file.not-granted` |
| `file.write` (leaving the container) | picked | `file.not-granted`, `file.not-picked` |
| `file.app` (a write to the app's own files) | | `file.read-only` |
| `network.fetch`, `external.open` | origin listed | `network.not-granted`, `external.not-granted` |
| `ipc.sync`, `protocol.custom`, `updater.auto`, `tray`, `shortcut.global`, `menu.native`, `addon.native` | | `unsupported.*`, always |

The table is a stand-in for a proved LexLean kernel word, `electron`, which the LexLean session is writing along with the capability schema and refusal names. That word will be pinned in `shell/kernels/kernel.json` like the others. Each request is one kernel line (`lineOf`), field for field, so swapping the word in changes the body of `decide` and nothing that calls it. The word's model ID and scenario (AGENTS.md R3) arrive with the word. Until then this is an open item, not a proved claim.

## What is refused, by name

These are never stubbed: `ipcRenderer.sendSync` and the `*Sync` dialogs (`unsupported.sync-ipc`), custom protocols (`unsupported.protocol`), `autoUpdater` (`unsupported.auto-updater`), `Tray` (`unsupported.tray`), `globalShortcut` (`unsupported.global-shortcut`), native menus (`unsupported.native-menu`; `Menu.setApplicationMenu(null)` is granted, since no menu is what a window here has) and native addons (`unsupported.native-addon`: holonode now refuses any `.node` file with `ERR_DLOPEN_FAILED`, never reading it as JavaScript).

## Known limits

The window's policy replaces the page's own, which makes it stricter. A renderer has no network (`connect-src 'none'`) and no inline event-handler attributes.

Preload and page share one JavaScript world, so `contextBridge` hands the page the preload's own object. The isolation that matters, from the shell and from the tab's storage, is the sandbox.

`nodeIntegration: true` renderers and module scripts with relative imports are not supported yet. A `loadURL` to a remote page is refused (`window.remote`).

`process.versions.chrome` reports the engine's own name and version outside Chromium (for example `Firefox 142.0`). `process.versions.electron` is `45.5.0`, the version electron-quick-start declares. The shim follows that version's API for the parts listed above.

Each window gets the app's files once. A large `.asar` is read whole. hologram-compute's piece tree (`crates/hologram-space/src/piece.rs`: 1 MiB pieces, each verified against the same `blake3:` label) would allow verified range reads instead. It has no JS build yet.

## Measured

Local run, 2026-12-06, Windows. This is the time from launch to the quick-start's versions showing on screen, including mounting from the store and starting the worker:

| Engine | Time |
|---|---|
| Chromium 141 | 229 ms |
| Firefox 142 | 412 ms |
| WebKit 26 | 569 ms |

## Gates and a planted defect

`shell/test/electron.test.mjs` (Node) checks several things. Every request kind is decided and every refusal is reachable. Request lines are one-to-one. The window policy admits exactly its one script by hash. The quick-start fixture matches upstream byte for byte (`fixtures/electron/quick-start.source.json`, commit `93b3134`, CC0-1.0). Mounting works from a κ folder and from an asar. The main-process refusals hold, and so do the read-only and picked-only writes.

Planted defect: the `tray` row was removed from the unsupported table in `decide.mjs`. Two tests then failed ("decide answers every request kind…", "in the main process, each feature…"). The row was restored and all 8 pass.
