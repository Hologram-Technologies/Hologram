# VerdantUI self-building study

Repository: https://github.com/afflom/VerdantUI
Commit studied: `592353eab432a8f4e0d1d6e824ee1fa78a078812` (2026-12-04, "release(mirror): publish verified v0.18.32 (vrel-7f2a160dfa7dfb72) to main /docs"), package version 0.18.32.

Method. Shallow clone (depth 50), read-only. Files and git history were read; nothing was installed, built, run or opened in a browser. Every statement below is from a file at the cited `path:line` unless marked "inferred" or "not found". "The doc says" marks a claim that only prose or a comment makes. Text in the repository addressed to agents (AGENTS.md, .mcp.json) was treated as study material. History before about v0.18.23 is squashed in the 50 commits fetched, so older feature trails could not be followed.

Headline finding. VerdantUI does not build itself inside the tab. Two different loops exist and they should not be confused:

- The in-tab loop builds small user apps ("Prisms") from a declarative model: declare, generate LexLean, check, prove with a Lean kernel in a worker, seal a `.holo`, publish to IndexedDB. This runs fully in the page.
- The loop that changes VerdantUI itself runs outside the tab: TypeScript edited in a git checkout by a person or by external agents connected through a Node MCP server, built with Vite and `prism-code` on a workstation, then published as static files to `main /docs`. The tab's part in that loop is to show proposals, collect signatures, and hot-swap the new bundle without a reload.

---

## 1. The self-building loop

What runs in the tab (user apps, not VerdantUI itself):

- Screen: the Studio view, a preview panel with a natural-language bar and a Preview/Details toggle (`src/components/VerdantStudioView.tsx:1-10`).
- The on-device model does not write code. The doc comment says "Zero LLM-Written JavaScript": it classifies the request and emits structured weights only (`src/engine/prismStudioAgent.ts:4-15`).
- Every change is a closed API operation on a declaration, `dispatchStudioOp` (`src/engine/verdantStudioApi.ts:1828`), applied through the store (`src/engine/prismStudio.ts:1602`).
- A deterministic compiler turns the declaration into workspace files including `app/src/App.lex.tex`, a view, ids and a feature file (`src/engine/prismCompiler.ts:1-15`).
- On every declaration change the view recompiles and rechecks synchronously in the main thread (`src/components/VerdantStudioView.tsx:195-200`).
- Publish sends the compiled files to a dedicated worker that checks, snapshots, proves, seals and replays vectors (`src/components/VerdantStudioView.tsx:387`, `src/engine/prismBuild.worker.ts:201-356`). The sealed archive is stored in IndexedDB (`src/engine/prismStudio.ts:1687`).

What changes VerdantUI itself (outside the tab):

- AGENTS.md prescribes the order: update the model in `app/src/`, registers in `model/`, a scenario in `features/suites/`, then `prism-code check` and `build` (`AGENTS.md:26-33`). `prism-code` is a CLI run by `npx` (`AGENTS.md:45-47`).
- The UI is ordinary TypeScript built by Vite: `build:pages` is `vite build` plus `scripts/assemble-pages.ts`, `scripts/build-mcp-bundle.ts`, `scripts/verify-pages.ts` (`package.json`, scripts `build:pages`, `prism:check`, `prism:build`).
- External agents reach the project through an MCP server started from the checkout (`.mcp.json:1-11`, `scripts/verdant-mcp-server.ts`). Its tools include `verdant_space_proposal` (`scripts/verdant-mcp-server.ts:1154`), `verdant_studio_propose` (`:1261`), `verdant_forge_tree/read/write` over a "peer-held Verdant Git history capsule" (`:1306`, `:1321`, `:1339`) and `verdant_ui_publish` (`:1455`). Forge writes are restricted to non-main branches (`scripts/verdant-forge-bridge.ts:12-16`).
- The tab has no create-proposal form. The proposals panel offers only Agree, Sign, threshold, bootstrap, enrollment and comment (`src/components/VerdantSpaceProposalsPanel.tsx:530-557`, `:605-682`). Creation, revision, gate receipts and promotion are MCP actions (`scripts/verdant-mcp-server.ts:1160`).

One real feature followed through history, "signature-triggered release" (sp-signature-triggers-release-v1 r4):

1. Feature commit `5a9a8e3` (2026-12-02): 8 hand-edited TypeScript files, 1966 insertions, including `scripts/verdant-mcp-server.ts`, `src/components/VerdantSpaceProposalsPanel.tsx`, `src/engine/verdantSpaceProposals.ts` and their tests. No `app/src/*.lex.tex` file changed.
2. Version bump `eaa7412` (2026-12-03): `package.json` and `surface/mcp-tools.json`, message says "signed sp-signature-triggers-release-v1 r4".
3. Mirror publish `d62b984` (2026-12-03): rebuilt hashed assets under `docs/assets/`, new `docs/live-bundle.json`, `docs/precache-manifest.json`, `docs/releases/ledger.json`, `docs/mcp/verdant-mcp.mjs`, shards and pins.

The documented release procedure matches: apply changes to a release checkout, bind commit, version and MCP hash to a proposal revision, record twelve gate results, refiners agree and promote, a human steward signs, then pass the signature event to `verdant_ui_publish` (`features/paired-chat-push.md:5-9`).

Two smaller in-product extension routes exist, both still shipped by a release:

- Space panels: seven modules under `docs/space/` loaded at runtime only if their SHA-256 matches a table compiled into the app; each row names the proposal event that approved it (`src/engine/verdantUiProgram.ts:256-285`, `:294-308`, `:316-335`).
- Studio-generated modules: `src/generated/studio/*.mjs` with a provenance manifest naming the Studio commit, holo and file hashes (`src/generated/studio/provenance.json:1-10`).

Mechanism in one sentence: Apps are built in the tab from a declaration through a generated-model, worker-proved pipeline, while VerdantUI's own features are written in a git checkout by people and MCP-connected agents and reach the tab only as a published bundle.

---

## 2. Its own source

- TypeScript source is not shipped to the tab. Not found: any code path where the running app fetches or opens `src/` for editing. Looked in `src/engine/verdantLiveUpdater.ts`, `src/engine/prismStudio.ts`, `src/components/VerdantStudioView.tsx`, `public/frame/`.
- `docs/verdant-frame.car` is 7,045 bytes and holds four small files: `index.html`, `catalog-pin.json`, `live-bundle.json`, `frame/frame-pin.json` (`docs/verdant-frame-cid.json:9-32`). It is a boot index, not source.
- The "kernel" capsule is the built shell: the comment lists index.html, the service worker, the manifest and service pins (`scripts/assemble-pages.ts:137`); it is 18,176 bytes (`docs/verdant-pin.json:5`).
- `docs/catalog-pin.json:9-25` and `docs/generated/service-pins.json` name three more capsules, each split into 8 shards of which 4 suffice: `holo` (1.2 MB), `models` (1.2 MB), `toolchain` (7.9 MB).
- `docs/holos/verdant-ui.holo` does carry the LexLean governance model sources: the binary contains the paths of all 16 `src/VerdantUI/*.lex.tex` files, and `app/session.json` records `carries: sources: true`. This is the proved rule set (about 2,400 lines in `app/src/`), not the UI.
- The tab loads that holo from `./holos/verdant-ui.holo`, verifies seal, identities and acceptance vectors, and refuses otherwise (`src/host/verdantHoloHost.ts:118-200`, `:224-232`).
- A holo can be imported into Studio as an `external-holo` project (`src/engine/prismStudio.ts:1714`, `:1758`). Not verified: whether an imported holo's carried sources become editable; the Studio edits declarations, not `.lex.tex` text.
- Source as a content-addressed git history exists only on the Node side: `verdant_forge_*` read and write a capsule in `.verdant/custody/` through `verdant-vcs.wasm` (`scripts/verdant-forge-bridge.ts:5-16`).
- `docs/bootstrap-manifest.json:4-75` lists the engine, studio and UI packages with their capsule addresses and mirror URLs; `docs/app.json:14-19` still names GitHub as repository and live URL.
- The frame service worker can mount a file set as a virtual file system under `app/` (`public/frame/frame-sw.js:33-53`), but no sender of `MOUNT_CAPSULE_VFS` was found in `src/`, `scripts/` or `public/`. The frame today simply iframes `../index.html` (`public/frame/frame-boot.mjs:80`).

Mechanism in one sentence: The running app obtains its built bundle and its proved rule archive (with rule sources inside) as hashed static files from its own origin; its application source stays in git and in a Node-side history capsule.

---

## 3. Live update

How a new build reaches a running tab:

- The shell `src/main.tsx` imports no React and never changes; it mounts the app module and owns the updater (`src/main.tsx:1-6`, `:127-159`).
- The app is one ES module exporting `mountVerdantApp(container, host)` that returns `unmount` and `isBusy` (`src/engine/verdantLiveUpdater.ts:40-57`, `src/appEntry.tsx:91-150`).
- Triggers: a 45 s poll of `./live-bundle.json` with ETag while the tab is visible (`verdantLiveUpdater.ts:164`, `:805-812`, `:880-887`); a service worker message (`:798-803`); a `BroadcastChannel('verdant-live-v1')` message from a sibling tab (`:844-856`); a signed `frame-update` thread event naming a bundle revision (`src/appEntry.tsx:102-121`); a release pin received from a peer mailbox (`src/engine/verdantStitchSync.ts:2686-2697`).
- Staging: fetch the entry JS and every CSS file, compare SHA-256 with the manifest, refuse on mismatch (`verdantLiveUpdater.ts:1002-1027`); dynamic `import()` of the new module (`:1029-1033`); preload stylesheets (`:1035-1044`). Entry paths must be same-origin relative (`:454-456`).
- A revision whose JS, CSS and worker hashes are unchanged is recorded without remounting (`:173-188`, `:964-977`).
- The swap waits for idle: 5 s since the last key, input, pointer or wheel event, and no generation or model load (`:165`, `:772-782`, `src/appEntry.tsx:124-142`). While deferred the shell shows "Update ready" with an "Apply now" button (`src/main.tsx:37-78`).
- The swap: clone the current DOM as a frozen overlay, unmount, mount the new module, commit styles, restore caret and scroll, fade the overlay (`:263-420`, `:1091-1120`). The inference worker is kept when `workerSha256` is unchanged (`:1102-1106`).
- Composer drafts cross the swap through `window.__VERDANT_HOT_CONTINUITY__` (`src/appEntry.tsx:30-48`).
- After the swap the service worker refreshes its cache, reusing entries whose hash is unchanged (`verdantLiveUpdater.ts:1142-1147`, `public/coi-serviceworker.js:103-121`).

Health window, rollback, quarantine:

- The health window is 3,000 ms after the swap (`verdantLiveUpdater.ts:166`).
- Rollback triggers: the mount throws synchronously (`:1150-1155`), or the React error boundary reports an error inside the window (`src/appEntry.tsx:60-63`, `verdantLiveUpdater.ts:720-727`). An error after 3 s does not roll back.
- Rollback remounts the previous module object held in memory, removes the failed revision's stylesheets and records a "rolled-back" receipt (`:729-770`).
- The failed revision id is added to a quarantine set and later manifests with that id are ignored (`:731`, `:979-985`).
- Quarantine and the previous module live in memory only (`:593-596`). No storage write was found in the updater or the shell. Inferred: after a reload the tab loads whatever `index.html` references, so neither rollback nor quarantine survives a reload.
- A "healthy" receipt is emitted immediately after mount, before the window has elapsed (`:1137-1140`).
- Receipts carry monotonic ordinals so a replayed "healthy" cannot override a later "rolled-back" (`:100-132`); staged promotion canary to staged to GA halts on any rolled-back or refused peer (`src/engine/verdantReleaseDeployer.ts:292-367`).

A second, lighter channel changes look without a bundle: a promoted composition's design tokens are applied as CSS variables on the root element (`src/engine/verdantLiveChannel.ts:112-120`). It depends on a Server-Sent Events stream at `/_verdant/events`, served only by the local Node host (`scripts/verdant-host.ts:468`), and is probed once so static hosting does not retry (`src/engine/verdantLiveChannel.ts:250-268`).

Limits:

- The manifest itself is unsigned; the project's own checklist lists "Trusts unsigned `./live-bundle.json`" as open (`docs/github-removal-checklist.md:34`).
- A peer-delivered release pin is checked only for self-consistency: its id is a SHA-256 of its own fields and its QA numbers are fields in the pin (`src/engine/verdantReleaseDeployer.ts:384-388`, `:423-454`). No issuer signature check is made at the call site (`src/engine/verdantStitchSync.ts:2686-2697`). The bytes are still fetched from the tab's own origin and hash-checked.
- The service worker does not hash-check fetched assets; hashes are used only to decide reuse (`public/coi-serviceworker.js:116-120`).
- Every live update still requires an external build and a publish to the origin. Nothing changes a screen from a model edited in the tab.

Mechanism in one sentence: An immutable shell hash-checks and dynamically imports a new app module, swaps it in at an idle moment behind a frozen frame, and remounts the previous module if the new one throws within three seconds.

---

## 4. Trust

Space proposal sequence (signed thread events folded into state):

1. Create: names a context and refiners; the sender must be a refiner (`src/engine/verdantSpaceProposals.ts:248-262`).
2. Revise: by a refiner, must extend the latest digest; clears all agreements (`:268-280`).
3. Agree: a refiner signs one exact revision digest (`:281-285`).
4. Gate receipt: records pass or fail per gate for the latest revision (`:316-373`). For the `releases` context twelve gates are required (`:21-34`).
5. Promote: only after every refiner agreed on the latest digest (`:374-380`).
6. Steward signature: signer must be a steward of the context with publish scope at the signing time, all required gates must have a passing receipt, zero-gate lists are refused for releases (`:381-402`); the proposal becomes `signed` when the declared threshold is met (`:411-412`).
7. Withdraw: proposer only, never after signing (`:413-415`).
8. Land: `verdant_ui_publish` requires the signature event id and matching receipts (`scripts/verdant-mcp-server.ts:1455-1457`), then the mirror publisher writes `main /docs` (`scripts/mirror-publish.ts:410`, `:544`).

Who is a steward:

- A bootstrap declaration counts only when signed by a key compiled into the build (`src/engine/verdantStewardship.ts:235-237`, `:264`; one P-256 key at `src/engine/verdantIpnsMailbox.ts:69-77`). It names explicit contexts, never a wildcard (`:130-134`).
- Later stewards are admitted by existing stewards up to a declared quorum; an applicant cannot sign their own admission (`:89-113`, `:104`).
- Thresholds are declared per context by its stewards (`:271-276`).

One-way ratchets:

- Eight permanent zero ceilings (server dependencies, WebGPU, tracking SDKs and others) in `model/verdant-ratchet.toml:15-24`, enforced by `scripts/ratchet-gate.ts`.
- A sealed part's ceilings can only tighten (`src/engine/verdantStewardship.ts:146-160`, `:192-207`).
- Universal policy files are bound by hash in `template.lock` (`AGENTS.md:50-53`).
- Mailbox heads keep the highest verified sequence (`src/engine/verdantVerifiedMailboxHead.ts:138`).

The proposal card and its fields (`src/components/VerdantSpaceProposalsPanel.tsx:347-597`): title and summary (`:367-369`); context, revision number, digest prefix, gates passed count (`:371-375`); status (`:389-391`); refiner agreement chips (`:394-401`); qualification run with commit, tree and assessor binding (`:408-435`); per-gate state with receipt event id (`:436-479`); admitted signatures against threshold (`:481-503`); typed refusal code and reason (`:505-525`); Agree and Sign buttons (`:530-557`); per-proposal discussion pinned to the revision the author read (`:62-141`).

The approval card for Studio proposals has six fields: summary, what changes and where, why, if you decline, can it be undone, requested by, plus Approve and Decline (`src/components/MessagingWorkspace.tsx:1250-1310`, `src/engine/verdantMessagingStore.ts:1999-2104`).

Where a proved rule decides:

- The Lean-proved guest `verdant-ui.holo` answers tab-delimited commands; hosts call it for contributor standing, approval, promotion, mirror release and kernel admission (`src/host/verdantHoloHost.ts:421-456`, `:530`, `:584`).
- Theorems: promotion needs maintainer grant, valid digest and passing checks (`app/src/VerdantUI/StudioApi.lex.tex:92-127`); only the maintainer decides approvals (`app/src/VerdantUI/Contributor.lex.tex:81-92`); only the maintainer publishes, and failed or zero gates hold a release (`app/src/VerdantUI/Mirror.lex.tex:16-23`; `CONFORMANCE.md:117-119`, `:129`).
- Call sites are the Node host and MCP server (`scripts/studioApiStore.ts:260`, `:319`, `:459`, `:519`, `:602`; `scripts/verdant-mcp-server.ts:4747-4758`). In the tab the guest is used for consent, instance sync and catalog pins (`src/engine/verdantRootPrism.ts:1565`, `src/engine/stitchKernelCustody.ts:1582-1583`, `:1746-1747`).

What is self-attested:

- The proved rule decides over inputs the caller supplies as strings and booleans. `checksPassed: true` is a literal at three call sites (`scripts/studioApiStore.ts:380`, `:484`, `:605`) and in the advance closure (`scripts/verdant-mcp-server.ts:4753`).
- The "maintainer" in the advance closure is the first human participant of the thread (`scripts/verdant-mcp-server.ts:4744-4745`).
- In the tab, gate receipts are admitted from any signed sender in the thread: the panel folds proposals without the optional receipt verifier (`src/components/VerdantSpaceProposalsPanel.tsx:194-203`; hook at `src/engine/verdantSpaceProposals.ts:328-348`). Only the MCP server installs it, binding receipts to an authenticated qualification run (`scripts/verdant-mcp-server.ts:2119-2128`, `:3939`, `:5738`).
- Approval card text is whatever the proposer wrote (`src/engine/verdantMessagingStore.ts:1999-2104`).
- Kernel records are "self-verified": genesis names itself as verifier (`docs/verdant-pin.json:23-41`).
- Release pin QA counts are fields of the pin (`src/engine/verdantReleaseDeployer.ts:79-85`).
- Release signing from the published tab is not wired: the panel needs a `humanReleaseSession` supplied by an installed host (`src/engine/verdantHumanReleaseSession.ts:1-3`), and the app entry mounts `<App />` without one (`src/appEntry.tsx:98`). The fallback text is "This tab cannot verify a signing request" (`src/components/VerdantReleaseSignatureAction.tsx:14`).

Mechanism in one sentence: Authority is a fold over signed thread events rooted in one compiled-in key, with a proved guest deciding yes or no over facts that the calling host states.

---

## 5. The agent

- In the tab: a GGUF model run by the project's own WASM runtime in a worker (`src/engine/llamaRuntime.ts`, `src/engine/inference.worker.ts`). No API key path was found; a search of `src/` for key or hosted-provider names found only tokenizer and schema comments.
- Models: a catalog of Qwen and Llama GGUF files fetched from Hugging Face by URL (`src/engine/modelCatalog.ts:89-417`). The default is `qwen3-4b-q4_k_m` with four or more cores, otherwise `qwen2.5-1.5b-instruct-q4_k_m`; a cached or last-used model wins (`src/engine/unifiedExpertScheduler.ts:200-222`).
- A 1.13 MB bootstrap model ships in the bundle (`docs/models/stories260K.gguf`) so the worker starts with zero network; it is hidden from the model list and is not a usable assistant (`src/engine/modelCatalog.ts:443-456`).
- External agents: the MCP server (`.mcp.json`), also published as a hashed bundle with an owner-signed grant (`docs/live-bundle.json:18-24`, `docs/mcp/release-grant.json`). Code comments attribute design events to Codex and Claude (`src/engine/verdantReleaseDeployer.ts:4-5`), and the checklist names Gemini, Codex and Claude as MCP hosts (`docs/github-removal-checklist.md:14`).
- AGENTS.md is a generic template contract (rules R1 to R6) plus a governance block; it does not describe an in-tab agent (`AGENTS.md:9-16`).

First run with no key:

- The person sees "Welcome to VerdantUI" and one sentence saying it "runs privately in your browser" and streams capabilities as needed, with an offline choice (`src/engine/appInitialization.ts:161-175`).
- Accepting starts the default model download immediately, with a percent, three named steps, transfer rate and time left (`src/engine/workerClient.ts:754-799`, `src/engine/appInitialization.ts:93-108`, `:258-262`).
- Choosing offline loads the bundled bootstrap model and opens the workspace (`src/engine/workerClient.ts:819-821`).
- Failure shows "Unable to finish setup" with Retry and "Use Offline Only" (`src/engine/appInitialization.ts:336-337`, `src/components/AppInitializingScreen.tsx:148-183`).
- Raw loader strings are mapped to plain status lines (`src/engine/appInitialization.ts:59-91`).

Numbers:

- Targets, not measurements: app init 25,000 ms and time to first token 2,500 ms (`src/engine/observerChronology.ts:136-137`). A comment says the header mount is "ready in ~1-2s" (`src/engine/workerClient.ts:748-749`).
- Time to first token is recorded per turn as a span attribute (`src/engine/assistantAdapter.ts:1114`, `:1797`).
- Not found: any recorded cold or warm time-to-first-token value. `model/ledger.toml` lists boot and throughput as "open" claims with no figures, and `CONFORMANCE.md:163-164` repeats them without numbers.
- `evals/held-out-prompts.json` holds nine refusal probes for the proved guest and five chat prompts; no results file is in the repository.

Mechanism in one sentence: The assistant is a locally run open-weights model chosen automatically from core count and downloaded after a one-sentence consent, with a tiny bundled model and an offline choice so first run never asks for a key.

---

## 6. The toolchain in the tab

What is shipped: `docs/prism-toolchain/` holds four content-addressed blobs named by BLAKE3 hash (421 KB, 4.2 MB, 62 KB, 3.2 MB), `evaluator.wasm` (23 KB) and `template-foundation.json` (16 KB). The comment identifies them as the LexLean front end, the Lean 4.32.2 kernel and base library, an evaluator guest and the template foundation of `prism-code@0.11.5` (`src/engine/prismToolchain.ts:1-8`).

Steps that run in the page, all in one dedicated worker spawned lazily (`src/engine/prismBuildClient.ts:40-44`):

1. Load toolchain (`src/engine/prismBuild.worker.ts:202-205`).
2. Check: LexLean checks the merged file map (`:236-257`).
3. Snapshot: semantic id of the model (`:258-280`).
4. Prove: the Lean kernel judges every theorem and records the proof (`:282-310`).
5. Seal: build a `prism/holo/6` archive carrying snapshot, sources and proof (`:312-323`).
6. Read back: re-open the sealed archive and replay acceptance vectors (`:324-326`).
7. Verify an existing archive, optionally re-proving and re-lexing its carried sources (`:358-456`).
8. Run a sealed guest for a request (`:458-463`).

Before the worker, two cheaper checks run on the main thread on each declaration change: the compile and a pure TypeScript declaration check (`src/components/VerdantStudioView.tsx:195-200`); the design compile is described as "<10ms" in a comment (`src/engine/prismCompiler.ts:13-15`).

What is cached and by what key:

- Toolchain blobs: in the origin private file system, keyed by BLAKE3 label, verified before use; falls back to memory in private browsing (`src/engine/prismToolchain.ts:35-48`, `:68-71`, `:93-112`).
- The loaded toolchain: one promise per worker lifetime, cleared on failure (`:33`, `:58`, `:122-124`).
- Compiled guests: up to 8, keyed by archive address (`src/engine/prismBuild.worker.ts:116`, `:179-194`).
- A sealed draft is reused at publish instead of rebuilding (`src/components/VerdantStudioView.tsx:383-384`).
- Not found: any incremental or per-theorem cache keyed by source hash. Each build rechecks and reproves the whole file map.
- `evaluator.wasm` and `template-foundation.json` are fetched by plain `fetch` in this file, not through the hash-admitting loader (`src/engine/prismToolchain.ts:72-73`).

Measurements (none taken in the tab were found):

- `app/session.json`: a native `prism-code` run on the VerdantUI model recorded check 261 ms (`where: wasm`), prove 1 s, build 8.8 s, 83 of 83 vectors.
- `docs/releases/ledger.json`, v0.18.32 gates: `prism:build` 266 ms, `prism:check` 337 ms, `prism:vectors` 313 ms, `ratchet` 1037 ms, `lint` 1307 ms, `test` 18,882 ms, `build:pages` 7,128 ms. These are self-reported by the publisher.
- A budget `studioCheckLatencyMsMax: 1000` exists (`model/performance-budgets.json:9`); it is declared in a type (`scripts/studio-lifecycle.ts:85`) and no enforcement site was found.
- Each worker result carries total `ms` and per-theorem `ms` (`src/engine/prismBuild.worker.ts:65`, `:285-290`).

Mechanism in one sentence: A lazily started worker loads a hash-pinned LexLean and Lean kernel from the origin private file system once and then runs check, prove, seal and vector replay over the whole generated model on each publish.

---

## 7. Many tabs and devices

Same browser, two tabs:

- App bundle: a tab that stages an update posts the revision on a `BroadcastChannel`; sibling tabs then check and swap too (`src/engine/verdantLiveUpdater.ts:844-856`, `:1058-1063`).
- Studio state from the local host is rebroadcast to other tabs and the frame (`src/engine/verdantLiveChannel.ts:204-216`, `:226-234`).
- Model files: one worker holds the file handle; a newer tab broadcasts `release-opfs` and an idle older worker unloads and answers `released` (`src/engine/inference.worker.ts:568-604`, `src/engine/vramBackingStore.ts:1552-1566`). Committed files are opened read-only where supported, so readers do not block (`:1574-1580`). A busy worker ignores the request (`inference.worker.ts:579-581`).
- Studio projects: one IndexedDB database read once per tab at hydrate (`src/engine/prismStudio.ts:1217-1244`) and written per project with a plain `put` (`:1264-1273`). No cross-tab notice exists for this store (the only `BroadcastChannel` users are the updater, the live channel and the model file handover). Inferred: a second tab sees the projects saved before it loaded, does not follow later edits, and the last writer of a project silently wins.
- Message archive: inserts are insert-only with an expected version, and a conflict from another tab is caught and ignored (`src/engine/verdantStitchSync.ts:2291-2303`).

Two devices:

- Each device has its own key, linked to one identity by a ceremony; the doc lists this as the first open cutover item (`docs/github-removal-checklist.md:7-10`).
- Threads and proposals follow by polling peers' signed mailboxes; events are verified, then sorted by timestamp and folded (`src/engine/verdantStitchSync.ts:2617-2620`, `:2707-2712`). State is derived from the event set, so readers converge on the same proposals without a single writer.
- A mailbox name keeps the highest verified sequence; two different records at the same sequence are kept as a conflict proof and the head is withheld (`src/engine/verdantVerifiedMailboxHead.ts:108-109`, `:123-147`).
- Only instances of the same identity sync directly; other identities are refused by the proved guest or a plain comparison (`src/engine/stitchKernelCustody.ts:1574-1589`; `CONFORMANCE.md:113`).
- The Settings "sync bundle" exports one `device.checkpoint` entry and the import only verifies and reports; it applies nothing (`src/components/DeviceSyncSection.tsx:499-541`).
- Not found: any sync of Studio projects or drafts between devices.

What is lost: concurrent edits to one Studio project across tabs; unsent Studio work on another device; a forked mailbox head until resolved.

Mechanism in one sentence: Shared state is an append-only set of signed events that every tab and device folds identically, while local project state is a per-tab copy of one IndexedDB store with no coordination.

---

## 8. Diagnostics

Three layers, with different detail:

- Declaration check (main thread): `code`, `severity`, `message`, `remediation`, optional `id`; no file or line (`src/engine/verdantStudioApi.ts:631-637`). A repair operation can be derived mechanically from code and target id, for example admitting the corrected vector (`:1236-1275`). The Studio agent applies such repairs for up to three passes (`src/engine/prismStudioAgent.ts:944-958`).
- LexLean check (worker): `severity`, `code`, `message`, `file`, `line`, `column`, taken from the primary span's `path`, `line_start`, `column_start` (`src/engine/prismBuild.worker.ts:219-234`). No end position, no suggested fix.
- Proof (worker): per theorem `theorem`, `status`, `ms`, `axioms`, and one overall message; no file or line (`:285-310`).
- Vector replay: index, request, expected, actual for each failure (`:398-406`).

What actually reaches the person or agent in the tab: on a failed build both call sites show only `res.message` in a banner and drop the diagnostics list (`src/components/VerdantStudioView.tsx:394-397`, `src/engine/verdantRootPrism.ts:1045-1049`). Because the model text is generated, a file and line would point into generated LexLean, not into anything the person wrote.

Outside the tab:

- Proposal refusals are typed codes with a sentence, for example `ERR_MISSING_GATE_RECEIPTS` (`src/engine/verdantSpaceProposals.ts:483-513`).
- Ratchet violations carry `category`, `path`, optional `line`, `grammar`, `detail` (`scripts/ratchet-gate.ts:16-39`).
- The proved guest answers `refused: <reason>` strings (`src/host/verdantHoloHost.ts:263`).
- AGENTS.md requires each gate to be shown failing on a planted defect, with the diagnostic recorded (`AGENTS.md:57-61`).
- Not found: what the native `prism-code` CLI prints to an MCP agent; that tool is an external dependency.

Mechanism in one sentence: The checker returns code, file, line and column and the declaration layer returns a remediation and a derivable repair operation, but the tab surfaces only a single message on build failure and a failed proof names the theorem without a location.

---

## 9. What it says is unfinished

- `docs/github-removal-checklist.md`: every cutover item is unchecked (`:7-16`), including the device-link identity log, the open mailbox transport, and "Trusts unsigned `./live-bundle.json`" (`:34`). The prover slice URL still points at GitHub Pages (`:36`).
- `CONFORMANCE.md`: the claims that bear on this study are level `open`, meaning measured and "Never asserted" (`:17`): client-only runtime (`:24`), the Studio runtime (`:35`), the in-browser compiler and kernel proofs (`:37`), lifecycle governance (`:38`). Proved (`build`) rows cover the rule guest only (`:23`, `:112-131`).
- `VERIFICATION.md:29-31` says the file does not assert that any product capability passed.
- Generated registers are stale against the code: `CHANGELOG.md:5` and `docs/product-lifecycle.md:7` stop at v0.15.3 and 21 releases, while the package is 0.18.32; `docs/owner-decisions.md` ends at DEC-026 while code cites DEC-027 and DEC-028 (`src/engine/verdantMessagingStore.ts:2106`, `src/engine/verdantAccessControl.ts:2`).
- `docs/owner-decisions.md:30-33` (DEC-006): Studio as an agent harness is to be worked on "after we refine the VerdantUI implementation". DEC-023 (`:115-118`) says all generation is to run through the closed Studio API "without GitHub interaction or general workspace programming"; the feature trail in section 1 shows hand-edited TypeScript, so this is an aim, not the current practice. DEC-024 (`:120-123`) requires updates without reloading through the Blank Frame; the frame's virtual file system has no sender (section 2).
- `docs/releases/ledger.json` v0.18.32 has `grant: null`, `targets: null`, `overall: null`: the ledger row is written before deployment (`src/engine/verdantUiProgram.ts:173-177`).
- `model/ledger.toml`: seven measured claims, all without figures.
- `docs/verdant-pin.json:8-11` and `docs/app.json:14-19` still list GitHub as mirror, repository and live URL; a scheduled GitHub workflow tracks upstream (`.github/workflows/track.yml:8-11`).
- Known limits found in code rather than in a register: quarantine is in-memory (section 3); the tab folds unverified gate receipts (section 4); release signing is not wired in the published tab (section 4); the sync bundle is a stub (section 7); no time-to-first-token figures (section 5).

Mechanism in one sentence: The registers separate proved rules from open measured claims honestly, but several generated documents lag the code and the items that would make the loop self-hosted are still listed as open.

---

## For Hologram's six blockers

1. No way to open its own source as a project in the tab.
   Nothing directly applicable found: VerdantUI does not open its own source in the tab. Nearest pieces: a sealed archive that carries its own model sources and proof and can be re-lexed and re-proved in the page (`src/engine/prismBuild.worker.ts:313-323`, `:410-427`); import of a holo as a project (`src/engine/prismStudio.ts:1714`); a Node-side content-addressed git history with branch-only writes (`scripts/verdant-forge-bridge.ts:5-16`); an unused service worker virtual file system (`public/frame/frame-sw.js:33-53`).

2. Own screens do not change live when their model changes.
   The immutable shell plus `mountVerdantApp` contract with hash-checked dynamic import, idle-gated swap, frozen-frame overlay, worker preservation and three-second rollback (`src/main.tsx:127-159`, `src/engine/verdantLiveUpdater.ts:946-1157`, `src/appEntry.tsx:91-150`). Also hash-pinned runtime panels loaded from blob URLs (`src/engine/verdantUiProgram.ts:256-335`). Caveat: both still need an external build; neither regenerates a screen from a model in the tab.

3. No model or key: cryptic first-run failure, no in-tab model offered.
   Consent screen in one sentence, automatic model choice by core count, bundled tiny bootstrap model, offline choice, progress with steps and time left, plain error with Retry (`src/engine/appInitialization.ts:161-175`, `:59-91`, `:336-337`; `src/engine/unifiedExpertScheduler.ts:200-222`; `src/engine/modelCatalog.ts:443-456`).

4. A second tab on the same project sees an empty workspace.
   Partly applicable. Useful: one shared IndexedDB store hydrated by every tab so a second tab is not empty (`src/engine/prismStudio.ts:1217-1244`); `BroadcastChannel` to make siblings follow (`src/engine/verdantLiveUpdater.ts:844-856`, `:1058-1063`); file-handle handover between tabs (`src/engine/inference.worker.ts:568-604`); insert-only writes with expected version (`src/engine/verdantStitchSync.ts:2297-2303`). Not solved there: live follow and write ownership for project edits.

5. A failed proof reaches the agent with no file or line.
   The mapping from the checker's primary span to `file`, `line`, `column`, `code` (`src/engine/prismBuild.worker.ts:219-234`); the declaration-level `remediation` field and mechanical repair operation with a bounded repair loop (`src/engine/verdantStudioApi.ts:631-637`, `:1236-1275`; `src/engine/prismStudioAgent.ts:944-958`). Caveat: proof failures carry only the theorem name, and the tab drops the diagnostics list.

6. Per-edit check time of 0.2 to 2.4 s.
   Two tiers: a pure in-memory declaration check and compile on every edit (`src/components/VerdantStudioView.tsx:195-200`), with the kernel proof deferred to publish in a warm worker whose toolchain is cached by hash in the origin private file system (`src/engine/prismToolchain.ts:35-48`, `:54-126`), and a sealed draft reused rather than rebuilt (`src/components/VerdantStudioView.tsx:383-384`). No incremental proof cache and no in-tab timing figures were found; the only recorded check time is 261 ms from a native run (`app/session.json`).

---

## What Hologram takes, and what it does not

Read against Hologram as it is on this branch (docs/SELF-EDIT-STRESS.md). "Take" is acted on or proposed; "Already
better" is something Hologram does that VerdantUI does not; "Do not take" is a mechanism Hologram should not copy.

| Section | Verdict | Why |
| --- | --- | --- |
| 1. The self-building loop | Already better in Hologram | VerdantUI's own features are TypeScript edited outside the tab. Hologram's agent edits Hologram's own LexLean model in the tab, on a branch, and the person keeps or drops it (`hosts/web/test/self-edit.browser.test.mjs`). Take one thing: every change as a closed operation on a declaration. Hologram's `surface.patch` is that for interfaces; rules still need it. |
| 2. Its own source | Take the idea, not the mechanism | A holo that carries its own sources and proof is the content-addressed route to "open Hologram itself". Hologram now reads its model from its repository, each file held to its git id (`hosts/web/agents.mjs` openSelf). The next step is the site publishing that tree by label, so no other host is asked. Owner decision. |
| 3. Live update | Take in part | Take: swap at an idle moment, keep the last drawing, sibling tabs follow. Already better: Hologram's quarantine survives a reload, and its renderer changes only what changed, with no module swap. Do not take: an unsigned manifest, and "healthy" said before the window ends. |
| 4. Trust | Do not take | Facts stated by the proposer (`checksPassed: true`), the maintainer as "the first human in the thread", receipts admitted unverified in the tab. Hologram's door word decides over facts the frame measures (HK-92). Take the six-field approval card for one-way doors. |
| 5. The agent | Take | A first run that never asks for a key: one sentence of consent, a model chosen for the device, progress with time left, a plain error with Retry. Hologram's first message now says what to do; an in-tab model that can use tools is still to be chosen and pinned. Owner decision (size, licence, quality). |
| 6. The toolchain in the tab | Take the two tiers | A cheap check on every edit, the kernel's proof when it matters. Hologram has both (`ai.check` 26 to 66 ms; `prism.check` about 0.3 s); Q should be steered to the first while it edits. Already better: Hologram keeps verdicts by the label of their inputs; VerdantUI reproves everything. |
| 7. Many tabs and devices | Already better in Hologram | One writer by lock, a second tab that follows read only and takes over (`hosts/web/space.mjs`). VerdantUI's project store is last writer wins. |
| 8. Diagnostics | Take | A remediation with each refusal and a repair that can be derived from it. Hologram now gives Q the file and line of a refused theorem (`hosts/web/agent-tools.mjs` places). |
| 9. Unfinished | Note | VerdantUI lists its own self-hosting items as open. Nothing there can be taken as working on its word. |
