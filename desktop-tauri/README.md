# Hologram desktop, on Tauri v2

Step 2a of `docs/prompts/TAURI-GPUI-PROMPT.md`: Hologram as a desktop app on the system's own webview and a Rust core. It replaced Electron's `desktop/` at the cut-over in the brief's section 6.4.

What it does, as Electron's `desktop/main.cjs` did, every decision made by Hologram's window model (`ui/app/src/HologramWindow.lex.tex`, UI-03) linked as LexLean's certified Rust (`src-tauri/generated/hologram_window_judge`, held byte for byte to LexLean's output by `projections.yml`'s `window-judge` job):
- It shows Hologram in one window: the shell release it carries, served by κ on its own scheme (`hologram://localhost`, `http://hologram.localhost` on Windows), so it opens offline on the same shell the site serves. `--site` opens https://gethologram.ai instead, and `--dev` a local build at http://localhost:4173.
- The release is `dist/`, written by `release.mjs` from the files the site's service worker keeps offline (`shell/precache.json`), with `dist/release.json` naming each by its BLAKE3 label. `build.rs` takes that manifest's κ as the release root. The core serves a file only when the manifest names it and its bytes have the named κ; any other path is not found (`src-tauri/src/release.rs`). A build with no release opens the site.
- It navigates only within Hologram's origin. A link elsewhere, and any page's request for a new window, opens in the person's own browser.
- Hologram's Browser: one child webview per Browser tab inside the window, placed where the page says (`src/browser.rs`), each decision made by Hologram's Browser judge (`ui/app/src/HologramBrowser.lex.tex`) linked as certified Rust (`generated/hologram_browser_judge`). No page but the web's loads in a tab, no tab is given a device, a popup becomes a Hologram tab or nothing, and Q goes only to hosts the person granted, asking first when tainted. Tabs keep their own profile, apart from Hologram's storage.
- Q's hands in a tab: on Windows, WebView2's own DevTools protocol (`src/cdp.rs`), as Electron's are Chromium's, so the snapshot is the engine's accessibility tree and input is trusted. On macOS and Linux, a page agent (`src/browser_agent.js`): the page as Playwright's ARIA snapshot with `[ref=eN]`, and click and type at a ref, refusing password fields. Unlike CDP, the agent reads the DOM rather than the engine's accessibility tree, and its input is DOM events, so a page that checks `isTrusted` sees script.
- Only the release's own page, labelled `main` on its local origin, may call the Browser's commands (`capabilities/hologram.json`); each command checks its caller again. The site, every Browser tab and any other page get no IPC.
- No system title bar: on Windows and Linux the window has no decorations, and on macOS an overlay title bar keeps the system’s own three buttons (`src/window.rs`). The frame’s tab row is the window’s top; `window.hologramWindow` tells the page so (`bare`, `buttons`) and moves the window with Tauri’s own window commands, granted to that page alone (`capabilities/window.json`). Dragging is Tauri’s drag script over `data-tauri-drag-region`. Not yet: Snap Layouts on the frame’s maximise button.
- Hologram's page may use the microphone and read the clipboard (`may_use`). Every other device request, and any other page's, is denied. Clipboard reading is decided on Windows only; the other platforms' webviews keep their own default, since Tauri does not yet report it there.

```
(cd shell && npm run precache) && node desktop-tauri/release.mjs   # the release (dist/)
node desktop-tauri/probe.mjs <built binary> 180 https://example.com/   # the exit test: the release opens, its script runs, its Browser reads a page
cd desktop-tauri/src-tauri
cargo test --release
cargo run --release              # or: cargo run --release -- --dev
cargo tauri build                # the installer
```

- A `hologram:` link from the person's system opens that page of Hologram's origin and nothing else (`src/links.rs`), and a second start brings the window forward, as Electron's app did.
- A `desktop-v<version>` tag publishes the installers, and copies under the names the site's "Get the app" downloads into the release `desktop-latest` (`desktop-tauri.yml`): Windows x64 and arm64, macOS universal, Linux x86_64 and arm64.
- The same core on phones (step 2c): `src/lib.rs` `run` is the entry on every OS. `mobile.yml` builds an Android APK (arm64 and x86_64) and the core for iOS. The Browser pane and the single window are the desktop's only.

Not yet:
- an iOS app bundle (it needs a signing team), and a phone running the shell's vectors in CI;
- updating itself: Tauri's updater checks each update against a signing key, which the owner must create and keep as a repository secret. Until then a new version is a new download, and Electron installs keep their last version: they do not move to this app by themselves;
- the core's commands, each decided by the certified app words linked natively (step 1b);
- the native machine (step 2d, wrapping `hologram-hv`).

## Real phones

`mobile.yml` runs the app on Android emulators and iOS simulators on every change (`phone-probe.mjs`). Real phones run
only when asked by hand: Actions, mobile, Run workflow, with `phones` set to Firebase Test Lab device ids
(`model=shiba,version=34 model=oriole,version=33`; the run lists the phones on offer). A probe build of the app then
writes its answers to each phone's log, and the run reads them into the same table, marked "a real phone's answer".

The owner sets this up once. Nothing here is a secret: the repository signs in to Google Cloud with GitHub's own token
for each run (workload identity federation), so no key is kept anywhere.

1. A Google Cloud project with Firebase added (console.firebase.google.com). Test Lab's free plan gives a few physical
   phone runs a day; more needs the Blaze plan, billed per phone-minute.
2. In that project (`PROJECT` its id, `NUMBER` its number):
   ```sh
   gcloud services enable testing.googleapis.com toolresults.googleapis.com iamcredentials.googleapis.com sts.googleapis.com
   gcloud storage buckets create gs://PROJECT-testlab --location=US
   gcloud iam service-accounts create hologram-testlab
   SA=hologram-testlab@PROJECT.iam.gserviceaccount.com
   gcloud projects add-iam-policy-binding PROJECT --member="serviceAccount:$SA" --role=roles/cloudtestservice.testAdmin
   gcloud projects add-iam-policy-binding PROJECT --member="serviceAccount:$SA" --role=roles/firebase.analyticsViewer
   gcloud storage buckets add-iam-policy-binding gs://PROJECT-testlab --member="serviceAccount:$SA" --role=roles/storage.objectAdmin
   gcloud iam workload-identity-pools create github --location=global
   gcloud iam workload-identity-pools providers create-oidc hologram --location=global --workload-identity-pool=github \
     --issuer-uri=https://token.actions.githubusercontent.com \
     --attribute-mapping=google.subject=assertion.sub,attribute.repository=assertion.repository \
     --attribute-condition="assertion.repository=='Hologram-Technologies/Hologram'"
   gcloud iam service-accounts add-iam-policy-binding "$SA" --role=roles/iam.workloadIdentityUser \
     --member="principalSet://iam.googleapis.com/projects/NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/Hologram-Technologies/Hologram"
   ```
3. Four repository variables (Settings, Secrets and variables, Actions, Variables):
   `HOLOGRAM_TESTLAB_PROJECT` = PROJECT,
   `HOLOGRAM_TESTLAB_PROVIDER` = `projects/NUMBER/locations/global/workloadIdentityPools/github/providers/hologram`,
   `HOLOGRAM_TESTLAB_ACCOUNT` = the service account's address,
   `HOLOGRAM_TESTLAB_BUCKET` = `PROJECT-testlab`.

Until they are set, a run asked for real phones stops at "Test Lab is set up" and names the missing variable.
