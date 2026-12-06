# Hologram desktop, on Tauri v2

Step 2a of `docs/prompts/TAURI-GPUI-PROMPT.md`: Hologram as a desktop app on the system's own webview and a Rust core. It replaces `desktop/` (Electron) at the cut-over in the brief's section 6.4, once its done-means pass.

What it does today, as `desktop/main.cjs` does on Electron:
- It shows Hologram (https://gethologram.ai, or `--dev` for a local build at http://localhost:4173) in one window.
- It navigates only within Hologram's origin. A link elsewhere, and any page's request for a new window, opens in the person's own browser.
- The page is remote and no capability names its URL, so Tauri gives it no IPC: it can call nothing in this core.

```
cd desktop-tauri/src-tauri
cargo test --release
cargo run --release              # or: cargo run --release -- --dev
cargo tauri build                # the installer
```

Not yet:
- the core's commands, each decided by the certified app words linked natively (step 1b);
- the bundled shell release served by κ, so it starts offline;
- the device permissions Electron's app grants (microphone and clipboard for Hologram only), which on WebView2 need its permission event;
- the Browser pane;
- the native machine (step 2d, wrapping `hologram-hv`).
