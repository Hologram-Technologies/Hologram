# Hologram desktop

Hologram as a desktop app: the site in a window of its own, with its Browser as **real Chromium**, one view per
Browser tab, as Claude Desktop embeds its browser.

- `main.cjs` opens Hologram (https://gethologram.ai, or `--dev` for a local build at http://localhost:4173) in a
  sandboxed window. The window navigates only within Hologram's origin, opens links elsewhere in the person's own
  browser, and grants Hologram's page only the microphone and the clipboard.
- `browser-views.cjs` draws each Browser tab's page as a `WebContentsView` over the panel, in a sandboxed partition of
  its own (`persist:hologram-web`), and gives Q its hands through Chromium's own debugging protocol (the accessibility
  tree as Playwright's ARIA snapshot; real mouse and key input). What a view may do is the judge of
  `ui/app/src/BrowserViews.lex.tex`, whose guarantees Lean's kernel proves; `shell/test/browser-views.test.mjs`
  holds this file's judge equal to it.
- `preload.cjs` gives Hologram's page one bridge, `hologramBrowser`; the panel (`shell/agents-aside.mjs`) uses it when
  it is there, and otherwise the router extension's live frame, or the reader view.

- It keeps itself current. A new release is downloaded in the background and installed when the app quits
  (electron-updater). It reads the release `desktop-latest`, where each `desktop-v<version>` tag's workflow puts its
  update manifests and copies of its installers under names without a version. Those are the Download links on
  gethologram.ai (`shell/get-app.mjs`). Windows and Linux update unsigned; macOS needs the app signed first.
- A `hologram://open/<page>` link opens Hologram's page in the app that is already running (`links.cjs`: Hologram's own
  origin only). The site's Download button becomes "Open app" on a browser that has downloaded it.

This is the opposite direction of `shell/electron/`, which runs Electron apps *inside* Hologram, in a tab.

```
npm install --prefix desktop
npm start --prefix desktop
```
