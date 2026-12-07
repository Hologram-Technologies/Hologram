# Hologram desktop, on Tauri v2

Step 2a of `docs/prompts/TAURI-GPUI-PROMPT.md`: Hologram as a desktop app on the system's own webview and a Rust core. It replaces `desktop/` (Electron) at the cut-over in the brief's section 6.4, once its done-means pass.

What it does today, as `desktop/main.cjs` does on Electron, every decision made by Hologram's window model (`ui/app/src/HologramWindow.lex.tex`, UI-03) linked as LexLean's certified Rust (`src-tauri/generated/hologram_window_judge`, held byte for byte to LexLean's output by `projections.yml`'s `window-judge` job):
- It shows Hologram in one window: the shell release it carries, served by κ on its own scheme (`hologram://localhost`, `http://hologram.localhost` on Windows), so it opens offline on the same shell the site serves. `--site` opens https://gethologram.ai instead, and `--dev` a local build at http://localhost:4173.
- The release is `dist/`, written by `release.mjs` from the files the site's service worker keeps offline (`shell/precache.json`), with `dist/release.json` naming each by its BLAKE3 label. `build.rs` takes that manifest's κ as the release root. The core serves a file only when the manifest names it and its bytes have the named κ; any other path is not found (`src-tauri/src/release.rs`). A build with no release opens the site.
- It navigates only within Hologram's origin. A link elsewhere, and any page's request for a new window, opens in the person's own browser.
- Hologram's Browser: one child webview per Browser tab inside the window, placed where the page says (`src/browser.rs`), each decision made by Hologram's Browser judge (`ui/app/src/HologramBrowser.lex.tex`) linked as certified Rust (`generated/hologram_browser_judge`). No page but the web's loads in a tab, no tab is given a device, a popup becomes a Hologram tab or nothing, and Q goes only to hosts the person granted, asking first when tainted. Tabs keep their own profile, apart from Hologram's storage.
- Q's hands in a tab: on Windows, WebView2's own DevTools protocol (`src/cdp.rs`), as Electron's are Chromium's, so the snapshot is the engine's accessibility tree and input is trusted. On macOS and Linux, a page agent (`src/browser_agent.js`): the page as Playwright's ARIA snapshot with `[ref=eN]`, and click and type at a ref, refusing password fields. Unlike CDP, the agent reads the DOM rather than the engine's accessibility tree, and its input is DOM events, so a page that checks `isTrusted` sees script.
- Only the release's own page, labelled `main` on its local origin, may call the Browser's commands (`capabilities/hologram.json`); each command checks its caller again. The site, every Browser tab and any other page get no IPC.
- Hologram's page may use the microphone and read the clipboard (`may_use`). Every other device request, and any other page's, is denied. Clipboard reading is decided on Windows only; the other platforms' webviews keep their own default, since Tauri does not yet report it there.

```
(cd shell && npm run precache) && node desktop-tauri/release.mjs   # the release (dist/)
node desktop-tauri/probe.mjs <built binary> 180 https://example.com/   # the exit test: the release opens, its script runs, its Browser reads a page
cd desktop-tauri/src-tauri
cargo test --release
cargo run --release              # or: cargo run --release -- --dev
cargo tauri build                # the installer
```

Not yet:
- the core's commands, each decided by the certified app words linked natively (step 1b);
- the native machine (step 2d, wrapping `hologram-hv`).
