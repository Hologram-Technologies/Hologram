# Any GitHub repository as a Hologram app: design

Written 2026-12-08 by the holo-apps session. Owner's words: "explore the most ingeneous solution to make the most of
Hologram tech stack and hologram native Linux virtual machine to enable seamless booting and running of any github
application natively and seamlessly in Hologram runtime, without a need for any server ... Every app will be a
projection of lexlean model"; then "also study hologram-apps, see if any work on this has already been done, see
hologram forge"; then "it just works, for any github repo ... streaming it from its lexlean model ... if needed,
make use of hologram native linux virtual machine or IDE ... abstract all complexity and deliver simplicity".
Nothing was posted, pushed or committed. No binary was downloaded. Numbers marked **measured** were taken here
(RESULTS.md); **theirs** are another session's or repository's own measurement, read not rerun; **estimate** is mine.

## Answer

The person types a repository address and presses Open. That is the whole surface. Underneath, one LexLean model
per app decides how it runs; three ways of running sit under it, cheapest first; one store of pieces named by
BLAKE3 feeds all three.

1. **Page.** A static web app's files are pieces; a frame on the app's own origin shows them, each hashed before it
   is answered. No machine. Built and measured here: first start 0.71 to 0.87 s, repeat start 58 to 98 ms.
2. **Node in the tab.** A Node project runs on the Hologram app's existing Node layer (`hosts/web/node`, `install.mjs`,
   `@holospace/api`): npm packages straight from the registry, each tarball checked and kept by BLAKE3. Exists in the
   Hologram repository; not joined to a GitHub address or a model. Theirs: Vite install 1.5 s, server ready 0.47 s,
   reinstall from the lockfile 0.15 s (Chromium).
3. **The Linux machine.** Everything else (Rust, Go, Python, C, a Dockerfile, a compose file) builds and runs in
   hologram-hv inside the desktop app. Theirs: cold boot to first command 0.78 s (KVM) and 0.89 to 0.97 s (Windows),
   wake from a named sleep 0.10 to 0.13 s. A build's result is kept under the address of what went in, so a repeat
   start is a wake, not a build.

What makes it work with no server:

- **git already names every byte.** A commit's tree is a hash tree. The page reads the tree and the files from
  GitHub directly, rebuilds every folder's tree object and checks it up to the root tree id, then names each file
  again by BLAKE3. Two API calls for a first start, none for a repeat. Measured: 34 files, 603,765 bytes, checked in
  3 to 31 ms.
- **The lockfile is the piece list.** `package-lock.json`, `Cargo.lock`, `go.sum` and hashed Python requirements
  already carry a hash per dependency. Hologram fetches each dependency itself from the registry, checks it against
  the lockfile's hash, keeps it by BLAKE3, and gives the build a folder, not a network. So a build step can run with
  no network at all, and the model can say so.
- **A start has an address.** The plan (tree address, base image address, dependency pieces, steps) is a record;
  its BLAKE3 is the key under which the built result or the sleeping machine is kept. Same commit, same plan, same
  key: the second start looks the key up and wakes.
- **Build in the machine, run as pieces.** Most web projects need the machine only to build. Their output folder
  is a tree of pieces like any static app's, so after the first build they run on the page lane and the machine is
  not started again.

## What the person sees, and what streams from the model

- One field, one press. While it starts, plain sentences: "Reading 34 files from GitHub", "Getting Linux, this
  once", "Building". Then the app. No kind, lane, image or port is ever asked of the person; the model decides.
- A second press of the same address shows the app from the device in under 0.1 s (page lane, measured) or wakes
  it (machine lane, theirs: 0.1 to 1 s).
- The app's card, its status line and its frame are the model's view: a tree of nodes in the home page's
  vocabulary (CONTRACT.md), sent as pieces by address like every other Hologram surface, so a change in the model
  (a new commit, a host added, a limit raised) reaches the screen as only the changed pieces. The app's own
  surface is one `place` node inside that tree: a frame for a web app, the machine's screen for a windowed app, a
  terminal for a command-line app. What is inside the place is the application's own pixels and is not a
  projection.
- The IDE is the editing side of the same thing: "Edit" opens the app's model and its source tree (already pieces)
  in the Hologram IDE over the same file tree the Node layer uses. An agent edits the model; the plan, the policy
  and the card follow. Editing the application's own source gives a new tree, so a new manifest address and a new
  app address.
- Built here: the field, the sentences, the plan shown, the frame. Not built: the card as a streamed tree, the
  first-run question, the IDE link.

## What already exists (the owner asked)

| Where | What | State |
|---|---|---|
| `Hologram/shell/github.mjs` | `importGitHub`: a repository at one commit over the REST API and raw content, each file held to its git blob id, kept by BLAKE3. The same route this design uses | on main; "partial (local history, push)" by its own table |
| `Hologram/shell/node/`, `install.mjs`, `api.mjs`, `docs/WEBCONTAINERS-PARITY.md` | Node 22's built-ins on the browser's own engine, an npm installer, `@holospace/api` (the WebContainers surface), previews per port. 34 of 57 starter runs pass (Express, Fastify, Hono, Koa, NestJS, Vite family, SvelteKit); Next.js, Astro, Nuxt, Angular do not yet | on main; preview domain not named (their D2) |
| `hologram-compute/spaces/holospaces/src/import.rs`, `oci.rs`, `dockerfile.rs`, `compose.rs` | A repository's archive, its devcontainer.json, image layers from Docker Hub or ghcr checked by SHA-256, layers assembled into a bootable disk, Dockerfile `RUN` executed inside the emulated machine. Default image when a repository names none: `buildpack-deps:trixie-scm` | host side on main; `compose.rs` not read by me |
| `hologram-compute/crates/hologram-hv`, `hologram-hv-policy` | The native machine and its network policy, projected from a LexLean model (PR 193, merged 2026-12-06) | on main, in no release |
| `hologram-apps/apps/forge` (Holo Forge, 2026-06-10) | Compiles in the browser: its own C dialect to WebAssembly, TypeScript through esbuild as WebAssembly (11.9 MB, carried in the repository), two fixed Zig and C outputs shown beside. A service worker answers the app's files from a store by address and refuses a wrong byte; an "origin-free" switch. Addresses are SHA-256 (`did:holo:sha256`), BLAKE3 as a second name | on main; takes no repository address |
| `hologram-apps/apps/*/holospace.json` and `holospace.lock.json` | An app's record and its closure: every file with its address. About 150 app folders, most of them old operating systems on an emulator | on main; SHA-256 |

So: the import, the Node layer, the machine, the image assembly and the serve-from-checked-pieces idea each exist.
Nothing joins a repository address to a running app, nothing recognises a kind, and no app is described by a model.
This design is that join. It adds one check the existing import lacks (folders rebuilt up to the root tree id).
Forge's part in it: its esbuild-as-WebAssembly is a build tool that needs no machine, and its build receipt (inputs
and compiler by address, output by address) is the start key's shape; both would have to move to BLAKE3.

## From an address to a running app

### Fetching, with no proxy (headers read 2026-12-08)

| Endpoint | Readable from a page | Use |
|---|---|---|
| `api.github.com` | yes (`Access-Control-Allow-Origin: *`); 60 calls an hour for a network address with no sign-in | commit and root tree (1 call), recursive tree (1 call) |
| `raw.githubusercontent.com/<owner>/<repo>/<commit>/<path>` | yes; not counted in the 60 | every file |
| `codeload.github.com` (archives) | no: allows only `render.githubusercontent.com` | native app only |
| `github.com/<repo>.git` (git's own transport) | no header at all | native app only |
| `cdn.jsdelivr.net/gh/...` | yes | not used: a third party between the person and GitHub |

A first start costs 2 calls, so 30 different repositories an hour per network address without a sign-in; a repeat
start costs none. A repository with more than 100,000 entries, or a listing over 7 MB, comes back cut short: then
the tree is walked one folder per call (not built), or the desktop app, which is not bound by the page rule, reads
the archive. Git LFS files arrive as pointers; submodules are not followed. A private repository needs the
person's own token, kept on the device (the app's import takes one; not built here).

### Recognising the kind

Fixed code reads ten facts from the root of the tree (is there an `index.html`, a `package.json`, does it have a
`build` or `start` script, `Cargo.toml`, `go.mod`, Python project files, a `Makefile`, a `Dockerfile`, a compose
file). The model's rule `kind` decides from the facts, and `lane` decides from the kind. Order: a compose file
wins over a Dockerfile, which wins over a language's own files; a `devcontainer.json`, where present, should win
over all (hologram-compute already reads it; not in the rule yet).

| Kind | Lane | Build and start | State |
|---|---|---|---|
| Static web app | page | none; show the entry file | built here |
| Node with a build script (Vite and the like) | Node in the tab; falls to the machine if the Node layer refuses | install from the lockfile, build, then the output folder runs on the page lane | parts exist (Hologram shell); not joined |
| Node server (Express and the like) | Node in the tab | install, `npm start`, show the port | parts exist; not joined |
| Rust, Go, C or make | machine | toolchain image, dependencies as pieces, build with no network, start, show the port or the screen | not built |
| Python | machine (a WebAssembly Python in the tab is possible for pure-Python projects; it would be a download, not explored) | same | not built |
| Dockerfile | machine | hologram-compute's image assembly, then start | parts exist (hologram-compute); not joined to hologram-hv |
| compose file | machine | every service as a process group in one guest, on the guest's own loopback | not built; `compose.rs` unread |
| Not recognised | refused, with the facts shown | | built here |

### Showing it

A page-lane app is a frame. A machine app with a web port is the same frame pointed at the machine's forward on
`127.0.0.1` (theirs: a forwarded port answered in 25.8 ms on Windows). A machine app with a window is the guest's
screen, drawn as the Linux desktop is today. A command-line app is a terminal on the agent.

## κ addressing

| Thing | Named by | Checked when | State |
|---|---|---|---|
| Each source file | BLAKE3 of its bytes; its git blob id is kept beside it | at import against git's id; at every read from the store against BLAKE3 | built |
| The tree | the manifest, one piece listing path, address, size, mode; plus git's root tree id | folders rebuilt to the root tree id at import | built |
| The app | the record `hologram/app/1`: repository, commit, tree, manifest, model's source id, projected code's address | on every repeat start, record and code are re-hashed | built |
| The model and its projected code | BLAKE3 of the text and of the code | on read | built |
| Dependencies | BLAKE3, tagged with the lockfile's own hash | against the lockfile's hash when fetched | theirs for npm; not built for others |
| Toolchain and base image | BLAKE3 pieces of 1 MiB (hologram-store's piece table); OCI layers also by their SHA-256 | each piece on read | theirs |
| Build output | a manifest like the source tree's | on read | not built |
| A sleeping machine | one address (hologram-hv's manifest of 4 KiB pages and blocks) | each page on first touch | theirs |
| The start key | BLAKE3 of the plan record (tree, image, dependency pieces, steps, limits) | it is the lookup key | not built |

One honest limit. A piece is safe from anyone, because it is checked against its name. The line "this plan gives
this output" is not checkable by hashing: only doing the build again shows it. So that line is trusted only when
this device made it, or when someone the person chose has signed it. Fetching built pieces from strangers by start
key is not safe without that.

### Times

| Start | Time | Source |
|---|---|---|
| Static app, first | 0.71 to 0.87 s for 34 files, 604 KB (GitHub 0.25 to 0.27 s, model projected 0.12 to 0.14 s) | measured, 3 runs; a fourth took 17.7 s, 16.2 s of it waiting for GitHub's first answer |
| Static app, repeat | 58 to 98 ms, nothing fetched | measured, 12 runs |
| Node project, first | import, then install 1.5 to 14 s and server ready in 0.3 to 1.3 s | theirs (WEBCONTAINERS-PARITY.md), per starter |
| Node project, repeat | about 0.2 to 0.7 s: reinstall from kept tarballs 0.15 to 0.72 s | theirs for the reinstall; the whole is an estimate |
| Machine, first ever | the image once (Alpine: 305 MB packed, 1.6 GB on disk), then boot 0.8 to 1.0 s, then the project's own build | theirs for image and boot; build time is the project's (estimate: tens of seconds to minutes) |
| Machine, repeat | wake 0.10 to 0.13 s warm, 0.74 to 0.91 s with a cold file cache; on Windows a wake reads every page first | theirs |
| Machine, first sleep / later sleeps | writes 194 MB / 5.5 to 8.8 MB | theirs |

## The model of an app

Canonical: one LexLean model per app (`example/Model.lex.tex`). It holds two things.

**Rules**, the same text in every app's model today (`rules.lex.txt`; one shared module once LexLean can share a
module between projects):
- `kind`: ten facts to a kind. `lane`: a kind to a lane (0 refused, 1 page, 2 Node in the tab, 3 machine).
- `planOf`: lane, kind, tree address, entry, memory and disk to a list of steps.
- `granted`: what was asked for, cut to the cap (4,096 MiB memory, 8,192 MiB disk).
- `listed`: every step that names a host names one inside the host list. `machines`: how many steps need a machine.

**Facts of this app**: owner, name, commit, git root tree id, manifest address, entry file, the ten facts, the
hosts the running app may reach (by name), memory and disk asked for.

Steps (type `Step`): `hold` (have every piece of this manifest, checked), `page` (show this entry at this size),
`machine` (image, memory, disk), `fetch` (from host number n, what), `run` (network: 0 none, else up to host n;
command), `keep` (keep the result under the start key), `port`, `refuse`.

**Projected from it** (four roots, ts-std): `app` (the record's facts with the kind, lane and granted limits
worked out), `plan` (the steps), `hosts` (the list), `sound` (the model's own check that this plan names only
listed hosts; the runner works it out on the device and starts nothing unless it is true. That is a checked
decision, not a proof). The plan is the model's effects returned as data: the host performs or refuses each step. The fixed runner does what the plan says and nothing else;
the frame's policy header is written from `hosts`; the machine's allow-list (`Config.allow` in hologram-hv) would
be the same list. The card and window are a view of `app` as said above.

The model is written by fixed code at the first start (from the import's facts) and is from then on the thing an
agent or a person edits. It does not list files: it holds one address, the manifest's, so its size does not grow
with the repository.

### What a kernel can judge, and what it cannot

Judged here by Lean 4.32.2's kernel as WebAssembly (the one the home page prototype carries), 7 of 7, and a planted
false claim was refused:

| Claim | About |
|---|---|
| A page app's plan starts no machine | the rule |
| An unknown kind is refused | the rule |
| A folder with only a page is a page app | the rule |
| A grant never passes the cap, for every asked amount and every cap | the rule, all inputs |
| A build step names no host | the rule |
| A step naming a host outside the list is not listed | the rule |
| This app's plan reaches only listed hosts | this app's own plan |

What these do and do not mean:
- They are statements about the model. "An app reaches no host its model does not name" holds on the device only
  if the fixed parts enforce the plan: the frame's policy header (browser-enforced), hologram-hv's egress proxy
  (Rust, its deciding words projected from its own LexLean model). Those parts are hand-written or projected, and
  tested, not proved.
- "A start never uses a piece whose hash differs from its address" is a property of the store and the service
  worker, which are hand-written. It was tested (a spoiled piece was refused), not proved. To have a kernel judge
  it, the comparison must be a model word the store calls, and BLAKE3 itself stays outside any proof.
- The application's own code is not a LexLean model and is judged by nobody. The app is "projected" in this sense
  only: its plan, policy and card are projections of its model. Never "proved" or "certified".
- The projection is from the unreleased build 8cc842abbc with no certificate, and the kernel path reads a relabelled
  snapshot (format 4 read as 2). Until LexLean and prism-code are tagged together, the honest words on screen are
  "projected; claims judged in this tab". The LexLean coordinator's wording for the plan is "derived from a checked
  model", which is the most that can be said today.
- Claims here are closed terms or linear arithmetic, which this kernel path decides. A claim over every possible
  plan ("for all lists of steps ...") needs induction, which the in-tab prover refuses (LexLean coordinator); it
  would need Lean outside the tab.

## hologram-compute's part

| Piece | Where it sits |
|---|---|
| `hologram-hv` | The machine lane itself: boot, agent (run a command, exit code, output), `/workspace` over 9p (the source tree goes in as files), forwards, sleep and wake by address |
| `hologram-hv-policy` | The allow-list words. The app model's `hosts` is their input, so one list decides both the frame's and the machine's reach |
| `holospaces` import, OCI, Dockerfile | Turning a Dockerfile or devcontainer into a bootable disk from layers checked by hash. Today it feeds the emulator; it needs a path into hologram-hv |
| `hologram-store` | The one store: 1 MiB piece tables, resumable large pieces, an OPFS backend for the tab. The prototype uses the same stand-in as the home page (Cache Storage `hologram.kappa`) |
| `hologram-net` `http` | Reading pieces by address from any plain host that serves `/cas/<address>`, several sources at once, each range checked: how a base image or a built tree can come from any static host with no trust in it |
| The memo idea (same inputs: look up, do not recompute) | The start key. I found no general API in the repository that keeps an arbitrary result under the address of its inputs and operation; it exists inside the tensor executor only |
| The tab emulator (`X64Workspace`) | Not on the recommended path: 25 to 54 million guest instructions a second, one processor, no internet without an extension or relay, and the coordination map records it as to be retired |

## Safety

This runs strangers' code. Checked before anything of the app executes: every file against git's id and the root
tree id; every piece against its BLAKE3 address, again at each read; the app record and projected code against
their addresses; the model's `sound` check of the plan; and, for anything with a host or a machine, the person's
answer. What holds it while it runs:

- **Page lane.** The app runs on an origin that is not Hologram's, so it cannot read Hologram's storage. Every
  response carries a policy header naming only its own origin and the model's hosts; measured: a fetch to an
  unnamed host was refused by the browser. The frame is sandboxed (no popups, no navigating the top window). A file
  the manifest does not list is never served (measured: refused by the worker, no request to any server).
  Open: the prototype uses one origin for all apps, so two apps could read each other's storage; the product needs
  an origin per app (a wildcard static host, the open D2 decision, or a custom scheme in the desktop app). An app
  can still navigate its own frame to an outside address and carry data in that address; the desktop app's webview
  can refuse such a navigation, a browser tab cannot fully.
- **Node lane.** Same origin rule; the Hologram app's kernels already decide package admission and run no package
  scripts. Its outbound network is "missing" by its own table, which is safe and limiting.
- **Machine lane** (theirs, read not tested): hardware virtualisation; no bridge to the device's network; a
  connection leaves only to a name on the allow-list, on port 80 or 443, to a public address; nothing inbound
  except a forward on `127.0.0.1`; only Hologram's own window may call the machine; the guest sees `/workspace`
  and nothing else of the device. Linux hosts add a system-call filter; Windows has none.
- **Before a first run** the person is shown: the repository and commit, its licence, the kind and lane, every
  host it may reach in each phase, the memory and disk it gets, and the sentence that this is someone else's code,
  checked for being the bytes the commit's tree names and for nothing else. A page app with no hosts could start
  without the question; anything with a host or a machine asks once per app address. Not built.
- A model edit that adds a host or raises a limit changes the app's address, so the question is asked again.

## What cannot work without a server, and the best answer without one

| Need | Why not | Best serverless answer |
|---|---|---|
| A database service | nothing to host it | compose services in the same guest on its loopback; SQLite or Postgres built to WebAssembly for the tab lane; data stays on the device |
| Inbound connections, a public address | a device behind a router has none; a relay is a server | loopback forward on the device only, and say so. Peer links with out-of-band signalling exist in hologram-compute but are not a public address |
| Hosts that do not answer a page (Docker Hub, ghcr, Alpine and Debian mirrors: no header, checked) | the browser's rule | the desktop app is not bound by it; in a tab, the page and Node lanes only |
| Ports other than 80 and 443, raw TCP, SSH remotes | hologram-hv refuses them today | a model word for a named host and port; maintainers' call |
| Private repositories and registries | need a secret | the person's own token on the device, never in the model or a record |
| Licences that forbid passing on built pieces | sharing a built tree is redistribution | built pieces stay on the device unless the repository's licence allows and the person asks; the licence is a model fact |
| A project with no lockfile | the piece list is unknown | one resolve step with the registry hosts allowed, which writes a lockfile; every later start is offline |
| More than 60 GitHub calls an hour | GitHub's limit | 2 calls per first start, 0 per repeat; the person's token lifts it |
| GPU, more than 3 GB of memory, arm64, macOS, phones | no engine or no path today (theirs) | page and Node lanes there; machine lane on Linux and Windows |
| Next.js, Astro, Nuxt, Angular on the Node lane | fail in the Node layer today (theirs) | fall to the machine lane |

Registries a page can read (headers checked): npm, PyPI's index, crates.io's file host, Go's module proxy.

## Two other whole approaches, and why not

| | A. Lanes under one model (recommended) | B. Everything in the Linux machine | C. Everything in a browser tab |
|---|---|---|---|
| Static app, repeat start | 58 to 98 ms, measured | a wake plus a forward: 0.1 to 1 s, and a machine's memory held (theirs: guest holds 628 MB after boot) | as A |
| Works in a plain browser tab | page and Node lanes | no: the machine is in the desktop app only | yes |
| Runs a Dockerfile, Rust, compose | yes, on the machine lane | yes | only on the emulator: 25 to 54 M instructions a second, no network without an extension, being retired |
| First download | none for page and Node; the image once for the machine | the image (305 MB) before anything runs | the emulator and a snapshot (180 to 700 MB) |
| One rule for every repository | no: three runners to keep | yes: a devcontainer for everything | yes |
| Phones, macOS | page and Node lanes | nothing | yes, slowly |

A is recommended because the commonest kinds (static sites, Node projects) need no machine and start in under a
second where B holds a machine for them, and because A alone works both in a tab and in the app. Its cost is three
runners and a rule that picks between them; that rule is small, in the model, and judged. B is the right fallback
inside A, not the whole. C fails on speed and network and rests on a part being retired.

Trade-offs of A: a kind can be recognised wrongly (the facts are shallow; correcting the kind is a model edit); the
Node lane is not real Node, so a project can pass there and differ from its author's machine; the lanes share
nothing at run time except the store.

## Build order, if the owner wants it built

1. Join `importGitHub` to an app model and the page lane in the Hologram shell (this prototype, on the app's own
   store and service worker). Needs the per-app origin decision.
2. The Node lane: the plan's `run` steps call `@holospace/api`; the build output becomes a tree and moves to the
   page lane.
3. The machine lane on Alpine: source tree into `/workspace`, dependencies as pieces, `run` through the agent,
   forward the port, sleep under the start key.
4. Dockerfile and compose through hologram-compute's assembly into hologram-hv.
5. The card as a streamed tree on the home page, the first-run question, and Edit into the IDE.

## Machine lane as built (2026-12-08)

`machine.mjs` is the page lane's shape with the machine in place of the frame. The same import and the same model;
the plan's steps map to the machine as follows. `hold`: the files go into the guest and each is hashed there again
to its git id before anything runs. `machine`: the base machine is woken by its snapshot address (the memory and
disk the model grants are recorded; a wake cannot change the snapshot's 2,048 MiB). `run 0 <entry>`: the command, with
no host allowed. `keep`: the machine sleeps, and the snapshot's address is kept under the start key, which is the
address of (manifest, model, base snapshot, command). A repeat start is that snapshot and the command. A new kind,
"shell program" (10), is the only machine kind that needs no download, so it is the one that can run today; see
RESULTS.md: it ran, first start 1.75 s, repeat start 0.39 to 0.48 s.

## Operations as a model (2026-12-08, later)

What a person would otherwise do by hand for each repository (work out the kind, pick the install, build and start
commands, decide which hosts to open and when, size the machine) is now seven definitions in the rules text: `kind`,
`lane`, `hostsOf`, `installOf`, `buildOf`, `startOf`, `planOf`. An app's model is those rules plus its facts; its
plan, its host list and its check are projections of that model. The fixed code only carries steps out and refuses
what it cannot do. Adding a kind, or changing what a kind may reach, is an edit to one table, and the claim over
every kind is judged again. `open.mjs` is the single entry: address in, plain sentences and a start out.

## Node lane and the Hologram IDE (2026-12-08, later)

The Hologram IDE page already does most of this. `hosts/web/project.html?github=owner/repo` boots a container, imports
the repository with `importGitHub`, draws the file tree, the editor, the terminal and the preview pane, then runs a
fixed recipe: `npm install`, then the start script. The lean join is to replace that fixed recipe with the model's
plan, and nothing else:

| Today in `project.mjs` | With the model |
|---|---|
| `importGitHub` then a hard-wired "npm install, then start" | `importGitHub`, the app's model projected, `runPlan(container, read, { gate, say })` from `plan.mjs` |
| the installer may reach the registry by default | `WebContainer.boot({ install: { fetch: gate.fetch } })`: only the model's hosts, only during install |
| the terminal shows npm's output | the same terminal shows each step's sentence first ("npm install, may reach registry.npmjs.org"), then its output |
| a reload installs again from the package cache | `persist: { name: <start key> }`: the built tree is restored and only the start step runs (about 0.2 s measured in Node) |
| a non-Node project: "this page does not bundle others" | the model's lane says where it goes: the page lane, the machine lane, or a refusal by name |

So the person's view is the IDE they already have: files on the left, the app's own source open, the terminal
showing the few plan steps, the preview showing the app. Editing a file and seeing the server restart is the shell's
existing behaviour. What is new is that no step, host or command on that screen was chosen by fixed code.

Three places the change touches in the shell (the Hologram core session's files; not edited by me): `project.mjs`
`start()` (about 10 lines), the boot options (the gate and the persist name), and the note for non-Node projects.
`plan.mjs` has no import of its own and runs unchanged in the page.

Speed, in order of what it saves: the kept tree under the start key (1.6 s to 0.2 s), the package cache by address
that the shell already has (a different app with the same packages installs from the store), the model's projection
kept by address (0.3 s to nothing), and GitHub read once per commit.

## What is kept by address, and what each start then skips (2026-12-08, later still)

The rule behind the speed: anything a start works out is a function of pieces that have addresses, so it is kept
under the address of its inputs and never worked out twice, on this device or (where sharing is allowed) any other.

| Kept piece | Its key | Skips |
|---|---|---|
| a repository's files and manifest | git tree id, then BLAKE3 | GitHub, on every start after the first for a commit |
| the rules' projection | the rules model's address | LexLean on the device, for every app |
| an app's decision (kind, lane, hosts, plan) | rules address + facts | nothing left to skip: it is 0.35 ms |
| packages | BLAKE3 of the tarball, tagged by the registry's integrity (the shell's own store) | the download, for every app that shares a package |
| a resolution | BLAKE3 of package.json | every question to the registry |
| a built tree, or a sleeping machine | the start key | install, build, boot |

This is the hologram-apps idea applied to a repository: there an app is "one κ" whose closure holds everything it
needs to boot, and the catalogue indexes addresses, not locations. A GitHub app's start key is that one κ. A
catalogue entry for it (address, repository, commit, tree, model, rules, start key) would let a second person boot
the same app from pieces alone; whether built pieces may travel between people is the owner's decision 5.
hologram-apps writes its addresses as `did:holo:sha256:…`; this prototype writes `blake3:…`; the shell's rule (a
record carries both) decides the product's form.
