# GitHub repositories as Hologram apps: a prototype

A prototype, kept as a document. It registers no capability and claims none: nothing here is wired into the shell, no
kernel judged any of it, and its results are measurements, not proofs. Where a model's output is used it is
"projected", never "proved".

The scripts and pages named here were removed on 2026-12-27. They are in git's history, last at commit
`f4efa695a3a764a95099cf8108234cf8c912fad8`. The notes and results stay.

## What it does

Given `owner/repo`, it reads the repository's files from GitHub in the tab, names each piece by its κ address
(`blake3:` + 64 hex), writes one LexLean model for that app from a closed set of facts (`import.mjs`) and shared rules
(`rules.lex.txt`), and carries out the plan that model projects: show a static app as a page, or install and build it
in the shell's container and show what was built. No hosted server takes part.

- `import.mjs`: reads a repository and its facts. `model.mjs`: the per-app model and its projection.
- `origin/engine.mjs`, `origin/builder.mjs`, `origin/stage.mjs`, `origin/boot.html`: the engine, the builder and the
  page an app is shown in, each on its own origin (`serve.mjs` serves four origins from one port base).
- `github/`: the card that searches GitHub and runs an app.
- `RESULTS.md`: every measurement, in order, with what was not verified. `SHELL-GAPS.md`: 30 things the shell's Node
  layer did not do for real build tools. `NEEDS.md`, `DESIGN.md`, `GITHUB-CARD.md`: notes.

## Where it stands (2026-12-09, embedded Chromium)

- Static apps: 52 of 52 open, 3 with script errors of their own.
- Apps with a build step: 15 of 40 install, build and run. The other 25 fail on causes listed in `RESULTS.md`.
- A repeat start of a built app skips install and build: 177 ms against 2,973 ms on the one measured.

## What is not here, so it does not run from this folder as is

- The LexLean compiler build it loads (`lexlean-8cc842abbc.wasm`), expected at `../html-projection/page/`.
- The copy of `shell/` it serves to the builder (`shell-built/`), taken at commit 5b6725ba and patched. The patches are
  `shell.patch` (111 changed lines in `install.mjs` and four files under `node/`). They are not applied to `shell/`.
  Some go against decisions made in the shell on purpose (`v8.serialize`, a conflicting peer left unmet): they are for
  the shell's owner to accept, change or refuse.
- The kept pieces of the 40 test repositories (`stress/`): other people's code, not republished here.

## Safety rules it follows, and which are enforced by tested code

See "Build lane safeguards" in `RESULTS.md`. In short: a build runs only in the tab's container; install scripts are not run; the
install step may reach `registry.npmjs.org` only and a built app only the data hosts its model lists (both tested);
licences are not yet recorded per app.
