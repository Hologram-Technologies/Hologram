# Hologram desktop, on Tauri v2

Step 2a of `docs/prompts/TAURI-GPUI-PROMPT.md`: Hologram as a desktop app on the system's own webview and a Rust core. It replaces `desktop/` (Electron) at the cut-over in the brief's section 6.4, once its done-means pass.

What it does today, as `desktop/main.cjs` does on Electron, every decision made by Hologram's window model (`ui/app/src/HologramWindow.lex.tex`, UI-03) linked as LexLean's certified Rust (`src-tauri/generated/hologram_window_judge`, held byte for byte to LexLean's output by `projections.yml`'s `window-judge` job):
- It shows Hologram (https://gethologram.ai, or `--dev` for a local build at http://localhost:4173) in one window.
- It navigates only within Hologram's origin. A link elsewhere, and any page's request for a new window, opens in the person's own browser.
- The page is remote and no capability names its URL, so Tauri gives it no IPC: it can call nothing in this core.
- Hologram's page may use the microphone and read the clipboard (`may_use`). Every other device request, and any other page's, is denied. Clipboard reading is decided on Windows only; the other platforms' webviews keep their own default, since Tauri does not yet report it there.

```
cd desktop-tauri/src-tauri
cargo test --release
cargo run --release              # or: cargo run --release -- --dev
cargo tauri build                # the installer
```

Not yet:
- the core's commands, each decided by the certified app words linked natively (step 1b);
- the bundled shell release served by κ, so it starts offline;
- the Browser pane;
- the native machine (step 2d, wrapping `hologram-hv`).
