# Agents inside Hologram

How Hologram builds Hologram from inside itself, in a browser tab, by voice, with Claude and open models. Written
2026-12-04. Facts marked *measured* were checked against the live service that day; *read* means taken from docs or
code; *unverified* means not checked.

## 1. Recommendation

Use one loop and one rule, with no new mechanism. Hologram is a Prism app, so it is built the way any Prism app is
built in it. Creating a new app by voice and changing Hologram's own interface by voice are then the same act.

1. **Q is the only agent that writes, and it writes only LexLean.** Q is the tab's own agent (`agent-host.mjs`,
   `agent-session.mjs`). The source rule (HK-71, made strict in #38) lets an agent write only `.lex.tex` in a Prism
   project. Every write lands on Q's branch, never on the live tree, and every model call and tool call is decided by
   the agent kernel.
2. **Q's model reaches the provider straight from the tab, with the key held by the secret worker.** Claude
   (`claude-opus-5-5` by default) and Featherless's open models both answer the browser directly, so no relay or
   server is needed (section 3). The key is sealed in the secret worker and attached there, only for the host it was
   granted for.
3. **Claude Code joins as a driver of Q's tools, not as a second writer.** It connects over the existing MCP bridge
   (`hosts/web/mcp-bridge`), so its edits obey the same rule on the same branch and are promoted only on the person's yes.
   The Claude Agent SDK cannot run in the tab (section 4).
4. **Hologram's own shell becomes a projection.** The shell's logic is modelled in LexLean: state, reducers, routing,
   layout decisions, the provider table and request shaping. That model is projected to TypeScript by LexLean's
   `ts-std` target. A thin hand-written host frame does what a pure model cannot: the DOM, events, fetch, workers,
   storage and the microphone. The frame swaps the projected UI in place, as VerdantUI's fixed shell does (section 7).
   Agents edit the model and never touch the frame.
5. **Voice drives the loop, and the change renders while you speak.** In order:
   - press to talk (`ide-voice.mjs`, local engines), and the words heard become Q's request;
   - Q writes `.lex.tex` on its branch;
   - the tier-1 check runs in wasm (about 110 ms warm in Chromium, CURSOR-PARITY 15.1);
   - the model is projected, and the View re-renders from the branch;
   - Q speaks a one-line summary;
   - "keep it" promotes the branch;
   - `github-push.mjs` opens a PR, certification runs in GitHub Actions, and the PR merges only on a fully green run.

6. **Interfaces are LexLean data, drawn live by one renderer** (section 8, from Playground 2.0 and VerdantUI).
   - **The shape:** each app's interface, Hologram's included, is a surface tree in LexLean, and one fixed renderer
     draws it.
   - **The edits:** Q, a drag, or the person's voice change it through structured patches, which a deterministic
     writer turns into LexLean.
   - **The speed:** look-and-feel changes show within a frame, and structural ones after the check.
   - **No new code:** creating or changing any interface needs none, and this part does not wait on `ts-std`.

Why this one: it adds no exception and no new trust path. The kernel words that already guard a person's apps guard
Hologram itself. "Build Hologram from inside Hologram" stops being a special case, because Hologram is just the
largest Prism app the person has open.

## 2. What already exists (read)

| Piece | Where | State |
| --- | --- | --- |
| One request shape for every provider | `hosts/web/agent-providers.mjs` | Anthropic, OpenAI-compatible, Gemini; Featherless added here |
| Keys sealed and attached off the page | `hosts/web/secret-worker.mjs`, `agent-vault.mjs`, `agent-secrets.mjs` | egress word and secret word decide each send |
| The person's grants | `hosts/web/agent-grants.mjs`, `agent-panel.mjs` | first granted model is Q's model |
| Q's tool loop on a branch | `hosts/web/agent-session.mjs`, `agent-tools.mjs`, `agent-branch.mjs` | promote only on accept |
| LexLean check in the tab | toolchain worker, wasm | tier 1 about 110 ms warm (Chromium) |
| Kernel decisions in LexLean | `model/foundation/agent/app/src/*.lex.tex` (egress, secret, model, source...) | proved by Lean's kernel |
| Outside agents into the tab | `hosts/web/mcp-bridge/bridge.mjs`, `agent-cli.mjs` | signed calls, pairing, branch only |
| Voice in and out | `hosts/web/ide-voice.mjs`, `voice*.mjs`, `model/foundation/voice/` kernel | local engines, mic only on a press |
| Push and PR from the tab | `hosts/web/github-push.mjs` (#82) | Git Data API, token in the vault |
| In-tab models | `hosts/web/agent-local.mjs`, `agent-models.mjs` | Tab completion only (Qwen2.5-Coder-0.5B) |
| Strict source rule | #38 | open |

Missing pieces: no LexLean model of the shell exists, and the `ts-std` projection is not merged (section 5).

## 3. Providers, measured

**Featherless** (measured 2026-12-04, plus its docs):
- **API:** OpenAI-compatible at `https://api.featherless.ai/v1/chat/completions`, with `Authorization: Bearer <key>`.
- **Browser access:**
  - A preflight from `https://gethologram.ai` and from `https://hologram-technologies.github.io` got 204, with that
    origin allowed and `authorization,content-type` allowed.
  - A keyless POST got 401 carrying `Access-Control-Allow-Origin`.
  - So the secret worker reaches it directly, with no relay.
- **Streaming:** `stream: true` returns server-sent events ending in `[DONE]`. The existing OpenAI adapter reads it
  unchanged.
- **Output limit:** `max_completion_tokens` is accepted, and a value above the model's limit is lowered rather than
  refused. `max_tokens` cannot exceed 32,768 on any plan.
- **Tool calling:** OpenAI-style. Its docs say tool calling is native on the Kimi K2 and Qwen 3 families, and
  `/v1/models` marks `tool_use` per model.
- **Models for coding and LexLean** (tool use, 32K or more context, from `/v1/models`):
  - `zai-org/GLM-5.3`: 262K, $1.40/$4.40 per M tokens;
  - `moonshotai/Kimi-K3`: 262K, $3/$15;
  - `MiniMaxAI/MiniMax-M3.1-Flash`: 1M, $0.15/$0.60;
  - `zai-org/GLM-5.3-Flash`: 262K, $0.15/$0.50;
  - `Qwen/Qwen3-Coder-Next`: 32K, $0.16/$1.15.
  - How well any of them writes LexLean is *unverified*.
- **Plans** (read):
  - Basic is $10 a month: models up to 32B, 2 concurrent units, 32K context.
  - Premium is $25: DeepSeek, Kimi and GLM, 4 units, 32K context.
  - Scale is $75 and up. Token-billed business plans allow up to 256K context.
  - Large models cost 4 units per request, so Premium runs one at a time.
  - The 32K cap is the real limit for an agent loop: Q's pack must stay small, or the person needs a business plan.
- **Privacy** (read): the API does not log prompts or completions.

**Claude** (measured 2026-12-04, plus the current API reference):
- **Browser access:** `api.anthropic.com` allows any origin on the preflight, and answers a POST with
  `Access-Control-Allow-Origin: *` when the request carries `anthropic-dangerous-direct-browser-access: true`. The
  adapter already sends that header with `anthropic-version: 2026-10-21`, the current version.
- **Models:** `claude-opus-5-5` (default, $4/$20, 1M context), `claude-sonnet-5-5` ($2/$10) and `claude-haiku-5-5`
  ($0.10/$0.50).
- **Opus 5.5 constraints:** it refuses `temperature`, `top_p` and `top_k`, refuses disabled or budgeted thinking, and
  refuses forced `tool_choice`. The adapter sends none of these, and a test holds that.
- **Risk of direct browser access:** the header exists because a key in a page can be read by any script on that
  page. Here the key never enters the page. It is sealed in the secret worker on the shell's origin, where no IDE,
  extension, View or app code runs.
  - **Remaining risk:** a script that gains execution on the shell's origin could ask the worker to send under the
    `worker` principal, because the principal is declared in the message.
  - **Current mitigation:** the shell origin's CSP and required Trusted Types.
  - **Possible hardening:** bind `send` to a MessagePort handed only to the agent host.

## 4. Which Claude path

- **Messages API from the tab** (recommended for Q): this is already built, tested here, needs no server, and the key
  stays in the worker.
- **Claude Code through the MCP bridge** (recommended for a developer at a terminal): already built. Every call is
  signed, the tab's kernel decides it, and its writes go to Q's branch under the same source rule.
- **Claude Agent SDK in the tab's Node** (`hosts/web/node`): rejected.
  - It is Claude Code packaged as a library and starts the Claude Code program as a separate process. The tab's
    `child_process` runs only `node` workers and the holospace's own commands, so it cannot run that program.
  - It reads the key from an environment variable, which would put the key in the page.
  - It brings its own file tools, which would bypass the agent kernel and the source rule.
  - Its value, a coding harness, is what Q already is here.

## 5. Building Hologram with Hologram

A person wants to change how Hologram looks or works, by speaking. Here is what each step needs, and its state.

1. **Hear:** voice exists (`ide-voice.mjs`), and a request marked voice is spoken back. Ready.
2. **Reason:** Q on Claude or Featherless. Ready, as of this PR.
3. **Edit:** Q writes `.lex.tex` on its branch. Ready for the kernel models in `model/foundation/agent/`, `model/foundation/voice/`, `model/network/networking/`, `model/compute/workspace/`
   and `model/compute/runtime/`. Not possible yet for the shell's interface, because the shell has no model. This is the gap.
4. **Check:** LexLean's check-only wasm runs check, fmt, build, lexicon and production project in the tab. Ready.
   Lean certificates do not run in the tab; they run in Actions.
5. **Project:** `ts-std` exists but is not merged. It is LexLean CL-41, after #685 (CL-38), CL-39 and CL-40, and it
   is pinned only from afflom's v0.5.0 cut. There is no date. An unreleased check-only wasm can be built from the
   branch for in-tab testing on request.
   - **Speed:** the real-time design (every stage keyed by the κ of its input, only the delta computed) targets
     under 50 ms from save to new TypeScript. Today a one-function edit takes 0.7 to 1 s on MNIST, or 140 to 313 ms
     for the check alone with CL-40.
   - **Other languages,** on the same path: Python (CL-42) and C (CL-43). Rust exists and is certified.
   - Tracking issue: UOR-Foundation/lexlean#682.
   - It is on LexLean branch `claude/core-phase1`, owned by the lexlean-typescript session.
   - It matches rust-std on 1,894 seeded cases in Node and Chromium, and its output is not yet certified.
6. **Render:** the View re-renders from the branch. For interfaces this is the surface renderer of section 8, which
   does not wait on step 5. For logic, the projected modules are hot-reloaded into the frame after step 5.
7. **Test:** the shell's tests in the tab's own Node. *Unverified*: `npm test` has not been run in `hosts/web/node`.
8. **Ship:** `github-push.mjs` pushes and opens a PR, Actions certifies it, and it merges only when green. Ready.

The order of work this implies:
- **(a)** Merge #38, so the rule is strict.
- **(b)** Start a `hosts/web/app/src` model with the pure parts that are easy to move:
  - the provider table and request shaping (`agent-providers.mjs`);
  - the AI settings' validation (`checkSettings`);
  - the panel's state;
  - then layout and routing.
- **(c)** Adopt `ts-std` when it is released in the pinned wasm, and generate the TypeScript under `.prism/` that the
  frame imports.
- **(d)** Shrink each hand-written module to frame code as its logic moves into the model.
- **(e)** Hot reload of the projection into the frame, for render as you speak: VerdantUI's mount-and-unmount swap,
  with a live path for look-and-feel (section 7).

The kernel words already modelled in `model/foundation/agent/app/src` show this works for decisions. The shell is the same move,
applied to logic.

## 6. The slice in this PR

- **Provider:** `featherless` in `agent-providers.mjs`, the OpenAI-compatible adapter pointed at
  `api.featherless.ai`, granted by name in `agent-grants.mjs`.
- **AI settings, Cursor-like:**
  - Featherless is listed as a provider.
  - Keying a provider turns the model form to it, offers its models (a datalist) and picks its key, so granting a
    model is one choice and a click.
  - Claude's three current models are offered the same way.
  - The key is sealed for `api.featherless.ai` only.
- **Tests:** `hosts/web/test/agents-inside.test.mjs`, with recorded providers, no network and no key:
  - a Featherless grant gives Q the Featherless adapter;
  - Q runs a tool loop on Featherless and edits a `.lex.tex` on its branch, not the live tree, with the key attached
    by the vault alone and absent from every stored prompt;
  - a Featherless key goes to no other host, and only for the worker;
  - Q on Claude sends the browser header and the current version, and nothing Opus 5.5 refuses;
  - a live test runs only when `FEATHERLESS_API_KEY` is set in the person's own terminal.
  - Planted defect: granting Featherless through the plain OpenAI adapter fails two of these tests.
- **Browser test:** `agent-panel.browser.test.mjs` adds the Featherless flow in Chromium, Firefox and WebKit.
- **Surfaces** (section 8): `surface.mjs`, `surface-render.mjs`, Q's `surface.read` and `surface.patch`, the IDE's
  live surface preview, and their tests.

This slice is hand-written JavaScript, made by an outside agent, because no shell model or `ts-std` exists yet. It is
frame-side plumbing plus a table. The provider table and request shaping are the first logic listed in step (b) to
move into the model.

## 6a. The LLM in the IDE, as Cursor's model picker

This is the IDE side of the slice, done after the surfaces.
- **Before:** Q's panel in Prism IDE drew a model menu, but nothing filled it, and the session always called the
  first granted model.
- **What the menu offers now:** Auto, then every model granted in the AI settings (Claude, Featherless's open
  models, any other) through `ai.models` (session, bridge and extension). It is asked again each time the panel
  shows, so a model granted a moment ago is there. A secret's name is never offered.
- **Ctrl/Cmd+/** cycles the menu as in Cursor.
- **The one picked is the one called,** in Ask and in Agent mode, with its own provider and key from the secret
  worker. Auto is the session's own model. A name with no grant is refused before anything is sent.
- **Test** (`agents-inside.test.mjs`, through the IDE's channel): a Featherless model granted after the session
  started is offered and called at `api.featherless.ai` with its key, Auto calls Claude at `api.anthropic.com`,
  agent mode follows the pick, and an ungranted name sends nothing. Planted defect: a picker that always calls the
  default fails it.
- **What this gives:** Q in the IDE runs on Claude or Featherless, chosen per request, which is the loop for
  developing Hologram from inside Hologram (sections 1 and 5).
- **Not tried yet:** a real key against a live provider; that needs your key in the AI settings.

## 6b. Live in the built-in browser, with a real key (2026-12-04)

Hologram's home page (`agents.html`) was served locally from this branch, and the person entered a Featherless key in
the AI settings. Everything else was driven in the browser.

- **The flow.**
  - Keying Featherless turned the model form to it with its key selected; granting a model was one choice and a
    click.
  - Q's model menu then listed it, and a model granted later appeared in an open project's menu too.
  - The first message created a new Prism app in the tab with `init`, and Q answered.
- **Speed, in Ask mode** (from send to first text, then to the end):

  | Model | First text | End | Note |
  | --- | --- | --- | --- |
  | `zai-org/GLM-5.3-Flash` | 2.1 s | 3.5 s | the default suggestion now |
  | `Qwen/Qwen3-Coder-Next` | 2.8 s | 3.1 s | |
  | `zai-org/GLM-5.3` | 21 s | 21 s | silent reasoning first; too slow for a Cursor feel |

  Claude (`claude-opus-5-5`) was not measured: no Anthropic key was entered.
- **Agent mode, GLM-5.3-Flash:**
  - Explaining the project's source rule took 12 tool calls (rules, searches, reads) and gave an answer grounded in
    them.
  - "Create a home screen surface with `surface.patch`" put a canonical LexLean `HomeSurface` on Q's branch: page,
    heading, list, three items, and a brand button with action `habit add`. Q read it back.
  - It took six patches: the first ones were refused (one root had no component) and Q corrected itself from the
    refusals. The tool's description now carries a worked example.
- **Three defects found and fixed:**
  1. The home page dropped the model picked: requests went to the session's default. Now the pick goes with each
     request.
  2. A project kept a copy of the person's grants from when it began, so models granted later were neither offered
     nor callable there. Now a project has the person's grants plus its own, and the menu asks the project's own
     session what it can call. Before that, the menu also showed only Auto, because the store was read with a bare id.
  3. A race in `library()`: two callers at once opened the store twice, and the second was left read only ("the store
     is open for writing in another tab"). Now there is one opening.
- **Not yet:**
  - Claude live.
  - Q editing Hologram's own `model/foundation/interface/` from the tab, which needs this repository opened as the project.
  - Q coordinating several agents with roles (section 9).

## 7. What VerdantUI teaches (read: afflom/VerdantUI at 0ba406c, v0.18.31)

VerdantUI models only its rules in LexLean: 16 modules compiled into one proved Wasm guest with no capabilities. Its
interface is hand-written React. So it is a step toward a projected shell, not the whole of one. There is no
`<prism-frame>` in its sources. Five patterns are worth taking.

1. **One narrow seam between model and frame.**
   - **What it is:** the guest is a single function, `dispatch : Bytes -> Bytes`, with 61 request-to-response test
     pairs inside the model.
   - **The host refuses to dispatch until every pair replays** (`app/src/App.lex.tex`,
     `src/host/verdantHoloHost.ts`).
   - **For Hologram:** the projected shell logic carries its own tests, and the frame will not mount a projection
     that fails them.
2. **A fixed frame with a mount and unmount contract, and hot swap.**
   - **What it is:** `src/main.tsx` is a vanilla-DOM shell that never changes.
     `src/engine/verdantLiveUpdater.ts` verifies each new bundle's hash and waits until the user and inference are
     idle. It then unmounts the old UI, mounts the new one (`src/appEntry.tsx`), and rolls back if the new one fails
     within 3 seconds.
   - **For Hologram:** this is the real-time render path for step 6. Use a BLAKE3 label instead of SHA-256.
3. **Speech produces structured edits, never code.**
   - **What it is:** VerdantUI's on-device agent outputs only structured JSON, refines by patching it, and produces
     code deterministically (`src/engine/prismStudioAgent.ts`, decision DEC-009).
   - **For Hologram:** this already holds, because Q's edit is a LexLean model. Speech becomes a model change, and
     the projection makes the code.
4. **Two speeds of change.**
   - **What it is:** look-and-feel changes (design tokens, titles, regions) are pushed live and applied to the DOM in
     place (`src/engine/verdantLiveChannel.ts`), gated by a model (`StudioApi.lex.tex`). Logic changes take a
     rebuild and a swap.
   - **For Hologram:** "make the header darker" should render within one frame. "Add a pane that lists my apps"
     renders after check and projection. Its budgets are 16.7 ms per frame and 1 s per check
     (`model/performance-budgets.json`).
5. **The agent sees the same interface the person sees.**
   - **What it is:** `Gui.lex.tex` proves `an_agent_gets_the_tree_a_person_gets`, and the tree is exposed as MCP
     resources.
   - **For Hologram:** Q, and Claude Code over the bridge, should read Hologram's own interface tree from the shell
     model, which is what lets "move that button" resolve to a model element.

VerdantUI's voice capture and Whisper engine exist but are not wired to anything. Hologram's voice loop
(`ide-voice.mjs`) is already further along.

## 8. Live interfaces from the model: what Playground 2.0 teaches (read: PlaygroundNow/Playground-2.0, main, 2026-12-04)

**What Playground is.**
- Every UI piece is a "block": one HTML root, one `<script type="module">` and one `<style>`, kept as text in an
  Automerge document. Automerge is a CRDT, a document that many people can edit at once.
- The document syncs to every peer over a WebSocket (`public/assets/scripts/playground.js`).
- Saving a block's text replaces its template, and every instance reloads in place, on every peer
  (`blocks/block-editor-block.html`, `reloadFromTemplate` in `public/assets/scripts/alpine-block.js`).
- The canvas ("world") is itself data: a list of `{ id, tagName, parentId, props }`. Dragging a block writes the
  document, and a change to the document moves the DOM (`needsSync` and `syncToDoc` in `alpine-block.js`,
  `blocks/world-sync-mixin.html`).
- Mixins compose behaviour. A CodeMirror binding keeps the editor and the document in step (`automerge-sync-plugin.js`).

**Why it feels magical, and what it costs.**
- The document is the source, and there is no build: an edit is on screen on every peer at once.
- The price is that every block is arbitrary JavaScript, imported from a `blob:` URL with no check and no gate.
- The repository carries no licence, so Hologram takes ideas, not code.

**The integration I recommend: interface as data in LexLean, drawn by one fixed renderer.**

1. **A surface module per app, Hologram included.**
   - **What it is:** a LexLean definition of the interface as a tree. Each element has a kind (from a small fixed
     set: stack, text, button, field, list, pane, image, chart...), props, design tokens, and bindings.
   - **Bindings:** they name model functions (`on press -> Moves.play`), never code.
   - **Proved:** the theorems are the ones a UI needs. Every binding names a function that exists. Every element is
     reachable by keyboard and has a label. The agent's tree is the person's tree (VerdantUI's
     `an_agent_gets_the_tree_a_person_gets`).
2. **One renderer, written once, in the frame.**
   - **What it does:** it turns the surface tree into DOM with `createElement` and `textContent`, as `agent-panel.mjs`
     already does, so Trusted Types have nothing to check. It is the only interface code anyone hand-writes, and it
     replaces the per-app `app/view/app.js` that each Prism app writes today.
   - **What is gone:** Playground's "every block is code". A new interface, or a change to Hologram's own, is a model
     change, never new code.
3. **The edit is a structured patch, and the patch becomes LexLean.**
   - **For Q:** Q gets two tools. `surface.read` returns the tree the person sees, with stable element ids.
     `surface.patch` takes edits like `{ set: [id, "tone", "dark"] }`, `{ move: [id, parent, index] }` or
     `{ add: [parent, element] }`.
   - **The deterministic writer:** a patch is turned into canonical LexLean text (`lexlean fmt`) by a fixed writer.
     So what lands on the branch is `.lex.tex`, as the rule requires.
   - **Why this is the key:** the model chooses what to change, and nothing has to write LexLean syntax for UI by
     hand. That makes it fast, nearly free of syntax errors, and within reach of small open models on Featherless.
   - **For the person:** dragging, resizing or retyping a label on the rendered surface emits the same patch.
     Direct manipulation and voice are one path.
4. **Two speeds, both instant to the eye** (VerdantUI's lesson).
   - **Look-and-feel patches** (tokens, text, order, visibility): the frame applies them to the DOM at once,
     optimistically, while the check runs. If the check refuses, the frame rolls back, and the diagnostic is drawn
     on the element.
   - **Structural or logic patches:** they render after the tier-1 check (about 110 ms warm in Chromium today) and
     the tree's re-evaluation.
   - **Under the hood:** the renderer diffs the tree by element id and patches the DOM in place, like Playground's
     `reloadFromTemplate` but per element, so state, focus and scroll survive.
5. **Voice end to end.**
   - **The words:** the person says "make the header darker and put my apps in a grid".
   - **The steps:**
     - `ide-voice.mjs` hears it, and Q reads the surface;
     - Q sends two patches: a token change, and a `move` plus `set kind grid`;
     - the darker header appears within a frame, and the grid appears after the check;
     - Q says "Done. Keep it?", and "keep it" promotes the branch.
   - **The same loop does new apps:** "make me a habit tracker" adds a surface module and a logic module to a new
     Prism project.
6. **Many editors, later.**
   - **What Playground shows:** the CRDT document gives live co-editing and peers' cursors (`code-peers-mixin.html`).
   - **For Hologram:** the equivalent is the branch's draft model as an Automerge document (MIT, wasm, runs in the
     browser). Several people and Q edit one surface at once. Promotion still snapshots it by κ and goes through the
     kernel.
   - **When:** after the single-person loop works.

**Built (the first slice, in this PR).**

- **`hosts/web/surface.mjs`: the vocabulary, writer, reader and patches.**
  - A surface is one LexLean module. Its `surface : List SurfaceElement` holds a flat list of
    `{ id, parent, slot, text, variant, action }`, each element naming its parent, as Playground's world does.
  - `slot` is a component of Prism's own design catalogue, so a surface is styled by `prism.css` exactly as a
    hand-written Prism page is, and keeps the catalogue's rules by construction. The catalogue comes from
    `prism-code design` 0.11.14; this first set has 20 components, from page, card, list, button and badge to stat
    and alert, plus heading and text.
  - The writer writes LexLean's one canonical spelling: the pinned LexLean's `fmt --check` accepts it unchanged. The
    reader reads only that form and refuses anything else, so the module text stays the single source.
- **`hosts/web/surface-render.mjs`: the one renderer.**
  - It uses `createElement` and `textContent` only, so it writes no markup, runs no script, and passes Trusted Types.
  - It redraws by element id. An element that stayed keeps its node, and with it focus, caret and scroll. A text or
    variant change is made in place, and a move moves one node.
  - An action is a request line handed to the model, as `prism.invoke` takes it.
- **Q's tools: `surface.read` and `surface.patch`** in `agent-tools.mjs`. They are offered in every session, Hologram's
  own included.
  - `surface.read` returns the tree the person sees, plus the components and their variants.
  - `surface.patch` applies patches and writes the module back as canonical LexLean on Q's branch, through
    `branch.write`, so the source rule still decides the write. A patch that would break the surface is refused and
    writes nothing.
- **Measured** on this machine, 2026-12-04:
  - A patch, written and checked by the pinned LexLean (warm, kept instance): **30 to 33 ms**.
  - One change redrawn in a 300-element surface: **under one 16.7 ms frame** in Chromium, Firefox and WebKit, where
    the test asserts it.
  - So a spoken interface change can be on screen and checked in well under 100 ms after the model's answer.
- **Stress-tested** in the built-in browser (Chromium 156), with the shell's own modules under Trusted Types:
  - **Scale:** at 5,000 elements, the first draw takes 10 to 15 ms and a one-change redraw has a p50 of about 2 ms.
    Writing the module (700 KiB) takes 8 to 10 ms, and reading it back 14 to 23 ms.
  - **Storm:** 3,000 random patches on a 1,000-element surface. 2,676 applied and 324 refused; no refusal changed
    the surface, no write-then-read round trip differed, and the drawn DOM matched the model at every check. Focus
    was kept through all 2,676 changes. Per patch, p95 timings were: patch 0.4 to 0.7 ms, write 3 to 4 ms, read 5 to
    7 ms, draw 1.6 to 1.9 ms.
  - **One patch a frame:** 120 patches, with the full patch, write, read and draw under one 16.7 ms frame every
    time.
  - **Two defects found and fixed:**
    - Placing an element walked the list once for each element, which grows with the square of its size: up to
      25 ms per patch at 1,000 elements. Now it is 1 ms.
    - A focused element that moved lost focus. Now the renderer gives it back, and the browser test holds it.
  - **Next speed-up:** the cost per patch is now writing and re-reading the whole module. The live loop needs only
    patch, write and draw, about 5 ms at 1,000 elements, and an incremental writer would make the write constant.
- **Tests:** `test/surface.test.mjs` covers:
  - round trip and the refusals;
  - the catalogue's rules and every patch;
  - the pinned LexLean accepting and canonicalising what the writer writes, plus a planted defect it refuses;
  - Q on a recorded Featherless model starting a surface and changing it only by patches, where a breaking patch
    writes nothing and the live tree waits.

  `test/surface.browser.test.mjs` covers the renderer in three browsers under the shell's Trusted Types policy.
  Planted defect: a renderer that remakes every node fails it, because focus is lost.

**Not yet wired, in order:**
- **(a) Done in this PR: the surface preview in the IDE**, as Markdown's preview works in VS Code and Cursor.
  - **Opening it:** Open Preview to the Side (Ctrl/Cmd+K V, or the editor title's preview button) draws a surface
    module beside the editor.
  - **Redraw:** again at every keystroke, saved or not. Half-typed text keeps the last good drawing and says so in
    plain words.
  - **Following Q:** when Q changes a surface, the preview opens beside, without taking focus, and follows Q's branch
    as each patch lands, marked "Q's branch, not yet kept". You keep it through the existing review, with Keep and
    Undo.
  - **Pointing at an element:** a click selects that element's record in the module, so Ctrl/Cmd+L adds it to a
    chat with Q, as Cursor's browser lets you point the agent at a piece of the page.
  - **Look:** it is drawn by the shell's own renderer (the `media/` copies are held byte-equal by a test) in the
    IDE's theme.
  - **Shipping:** the extension's files reach Prism IDE through PrismPM's pins, so the new `media/` files need the
    next pin (a known limit in the extension's README).
  - **Walk-through:** in the built-in browser, typing redrew in under a millisecond, both of Q's patches drew live, a
    click selected the record, and a stray quote kept the last drawing until it was deleted.
- **(b)** An app's own page drawing its surface at run time, so a published Prism app needs no hand-written
  `app/view/app.js`. This needs the build to hand the surface to the page, which is a prism-code change.
- **(c)** Voice on top: `ide-voice.mjs` already sends the heard words to Q, so this is a prompt and a demo, not new
  plumbing.
- **(d) Started in this PR: Hologram's own screens as surfaces, with the AI settings screen first.**
  - **The model:** `model/foundation/interface/` is a new Prism project made by `npx prism-code init`, beside `model/foundation/agent/` and `model/foundation/voice/`.
    `model/foundation/interface/app/src/AiSettingsSurface.lex.tex` holds the screen: its words, its sections in Cursor's order, and a
    `region` for each live control. It builds and verifies with the pinned prism-code, and CI now builds and verifies
    it and checks its CONFORMANCE.md like the other projects.
  - **The projection:** `hosts/web/ui-sync.mjs` projects every surface of `model/foundation/interface/app/src` into `hosts/web/ui-surfaces.mjs`.
    That file is derived and never edited by hand; `test/ui-surfaces.test.mjs` fails if it is not exactly the
    projection of the model as it is.
  - **Drawing:** `agent-panel.mjs` draws the screen from the projection with the one renderer, and mounts its live
    controls into the model's regions. It owns only those controls now (forms, the lists of keys and models). The
    screen around them is the model's.
  - **Live change:** a change to the model redraws the screen in place, around the controls. In Chromium, Firefox and
    WebKit the panel's test changes the words and moves Customize above Models: nothing is made again, the page
    follows the model's order, and a half-typed field keeps its text and focus.
  - **Q edits it:** the module sits in a Prism project's model, so the source rule lets Q change it through
    `surface.patch`, and the IDE's preview shows the change live.
  - **Walk-through in the built-in browser:** the real home page's settings screen drew from the model and looked as
    it did before. After a change to the model, `ui-sync`, and a rebuild of the bundles (about 4 s), the page showed
    the model's new words and order, element for element.
  - **Two new kinds in the catalogue:** `group`, a plain container for a screen inside a page that already has its
    `<main>`, and `subheading`.
  - **The forms are model too** (done next, in this PR):
    - Every form, label, field, choice and button of the screen is in `AiSettingsSurface.lex.tex`: 101 elements.
    - The catalogue gained Prism's `form`, `label`, `input` (its type is its variant, its text the placeholder),
      `select` and `option` (whose value is its action).
    - A control's element id is its DOM id. A button with no action inside a form submits it.
    - The panel now only answers: each form's submit, each choice's change and the one request line ("publishing
      stop") by id, delegated from the root, so a redraw never loses an answer. It draws only the live lists, the
      status line, the model-name suggestions and the bridge's pairing, into the model's regions.
    - A test holds the providers the model offers to the panel's own table.
    - The panel's test passes in three browsers. So do the home page's flow and the security-policy pages under a
      full CI build; one Firefox offline test failed once, then passed twice on its own.
  - **Next:**
    - The panel's rules (what a submit saves, the settings checks) in LexLean, projected through `ts-std` when it is
      pinned.
    - Then the other screens: the agent panel's chrome, the home page, the IDE's own views.
    - The projection on save rather than by a command.
- **(e)** Evaluating `surface` in the tab from the model itself, rather than by reading the writer's form.
  - **The supported route** (LexLean session, 2026-12-04) is CL-39, LexLean's next PR. `serve` answers any media type
    through a production root `facet : Bytes -> Bytes -> Bytes`, run by the reference interpreter in the check-only
    wasm.
  - **For surfaces:** a router whose `application/vnd.hologram.surface+json` case serializes `surface` to JSON. The
    tab then reads the model's own evaluation, labelled by κ (spec `lexlean/generated/1`).
  - **Constraint:** the router and its callees must be production-eligible.
  - **Status, 2026-12-04, LexLean session:**
    - An unreleased check-only wasm is being built from LexLean `5c290083b5`, for trying in the tab, not pinning. It
      carries the kept check, generated facets (CL-39), prefix reuse (CL-40) and the per-module identity cache.
      Measured there: an edit to MNIST's Model went from 114 ms to 55 ms.
    - The router takes and returns Bytes, so `surface` needs a UTF-8 conversion from String to Bytes inside the
      production subset.
    - Whether `List SurfaceElement` with String fields is eligible is unverified: run `lexlean check` on the router
      marked production in that wasm, and send any refusal to the LexLean session.
    - Serialize with a fold or by halving: that interpreter has no explicit stack yet, so recursing once per element
      tops out near a few hundred levels.
  - **Tried, 2026-12-05, on that wasm (SHA-256 9098e252…, BLAKE3 e0adb22f…): it works.**
    - A scratch project held a copy of `ui`'s AiSettingsSurface, marked production, and a router `SurfaceFacet`.
      The router serializes with `prim list_fold` and turns each String into Bytes with `prim utf8_encode`.
    - String fields are production-eligible: `check` passed with no diagnostics, and nothing was refused.
    - `serve` answered `application/vnd.hologram.surface+json` with 101 elements, labelled by κ (spec
      `lexlean/generated/1`). They are equal, element for element, to `SURFACES.AiSettingsSurface` in
      `hosts/web/ui-surfaces.mjs`.
    - Timings on one kept instance (Node 22, WSL): wasm load 216 ms, once; first request 107 ms, once; kept check
      1.8 ms; surface facet 4.1 ms median over 20 runs (3.4 to 16.7 ms), without escaping.
    - That first router quoted each String without JSON escaping. The routers tried, timed the same way:

      | Router | Facet, median | Escapes |
      | --- | --- | --- |
      | No escaping (the first router) | 4.1 ms | no |
      | Standard library: a `Json` value written by `LexLeanStd.Json::writeJson` | 97 ms | yes |
      | Fixed key order, each String through `LexLeanStd.Json::escapeString` | 36 ms | yes |
      | The same, with a per-byte scan that skips Strings needing nothing | 25 ms | yes |
      | Each field escaped on its own with native `split_exact` and `join` | 28 ms | yes |
      | The whole document at once with native `split_exact` and `join`, U+FFFF as the quote | 7.2 ms | yes, but not a text holding U+FFFF |
      | **The same, counting the quotes, and per field when a text holds U+FFFF** | **7.0 to 9.5 ms** | **yes, always** |

    - **Why the standard library is slow here:** its escaping visits every byte in the interpreter, and `writeJson`
      also sorts each object's keys. A surface's escaping is not per byte at all: it is 34 replacements (`\`, `"`
      and the 32 controls), each one native `split_exact` and `join` over the whole document.
    - **The kept router** has two paths and is exact on every input:
      - **Fast (7.0 to 9.5 ms):** it builds the surface as one String, with U+FFFF, a Unicode noncharacter, as its
        structural quote. It escapes the whole document with those 34 native replacements, then splits at U+FFFF.
        A surface of n elements holds exactly 24n of them (4 for each of 6 members). When the split finds exactly
        that many, no text held U+FFFF, and joining with `"` is the answer.
      - **Exact (about 23 ms, only when a text holds U+FFFF):** each field is escaped on its own by `jsonText`.
      - The count costs nothing extra: it is the same split that turns the marker into quotes.
    - **Canonical JSON:** members are written in sorted key order (action, id, parent, slot, text, variant), so
      equal surfaces get equal κ, with no sort at run time.
    - **One `Json` module** holds `escapeText : String → String` and `jsonText`, the names LexLean will propose for
      `LexLeanStd.Json`, so the move upstream is an import swap.
    - **How it is proved:** Lean's `decide` cannot reduce a String through `split_exact` or `join` (LexLean #376,
      LLV7002), so the laws are not stated over `escapeText` itself.
      - **A reference spec**, `escapeCodes` and `jsonCodes`, works on UTF-8 byte values (`List Nat`) with no
        split, join or utf8 primitive. Every escaped character is ASCII, and no ASCII byte occurs inside a longer
        UTF-8 sequence, so escaping bytes is escaping characters.
      - **Eight laws, decided by Lean,** cover the spec: plain text unchanged, quote, backslash, backslash before
        quote, the named controls, the other controls, non-ASCII kept, and `jsonCodes` quoting. `lexlean verify`
        passed on the whole module (attestation `blake3:fc67126956ec952d920a17e07b8380141e090de6b1014328e6bfb8665b1c13ca`,
        6 min natively).
      - **The fast escape is tied to the spec by regression vectors.** A second facet,
        `application/vnd.hologram.escape-check`, takes a vector as its seed and says whether `escapeText` and
        `jsonText` give the spec's bytes. It also returns the fast output, which the harness parses back to the
        vector.
      - **Vectors:** 14 planted (quotes, backslashes, every control class, U+FFFF, non-ASCII, emoji, a literal
        `\u0000`) and 300 random over an alphabet of those characters. 314 of 314 pass.
      - **The vectors bite:** a planted defect (U+001F escaped as `\u001e`) fails 113 of them.
      - When #376 is fixed, the vectors become one theorem: `escapeText s` equals the spec on every `s`.
    - It is equal to the projection, element for element.
    - **Planted texts parse back exactly:**
      - a quote, a backslash, a newline and a tab in one text;
      - the controls U+0001, U+001F, U+000C and U+0000 in another;
      - U+FFFF with quotes in a third, which takes the exact path.
    - **Workspace:** a project that imports `LexLeanStd` must sit in a workspace. In the wasm host the workspace
      is "/", the project its own member (for example "surface"), and the request names it in `params.project`.
      The kept router imports nothing, so it needs none.
    - **Upstream:** the native escape belongs in LexLean's standard library, as a String escape beside
      `escapeString`. It is proposed to the LexLean session, so it stays in one place.
    - **Host notes:** on Windows, `node:wasi` cannot list a directory (os error 52). On Linux, Node 22 needs
      `--no-turbo-fast-api-calls` or it crashes. The tab's own in-memory WASI host (prism-code's `wasi-memory.mjs`)
      has neither limit, but it gives `serve` no standard input yet.
  - **Theorems over surfaces** (for example, every action names a known request) work today in LexLean 1.2:
    - write each as a Bool function proved with `decide{}`, as Verdant's laws are;
    - compare by index or tag, not by string, because Lean's kernel cannot decide ByteArray equality.
- **(f)** Theorems over surfaces, for example that every action names a request the model answers.

All of it is independent of `ts-std`, because a surface is data the model holds, not projected code.

## 8a. Safe self-editing: two-way doors (VerdantUI's lessons, and Bezos's rule)

The aim: Hologram can be developed, improved and edited from inside Hologram, fast, through Q and a Cursor-like
panel, without breaking its core or doing anything that cannot be undone.

**What VerdantUI does** (read: afflom/VerdantUI at `0ba406c`, v0.18.31):
- **The loop.** An agent proposes through a closed Studio API (`scripts/verdant-host.ts`; DEC-023). The on-device
  model emits weights JSON, never code (DEC-009). Proved rules decide (`app/src/VerdantUI/StudioApi.lex.tex`, such as
  `proposal_promotion_requires_maintainer_grant`), and only the maintainer promotes.
- **Branches only.** Agents write only `refs/heads/<agent>/...`, and main needs a steward grant
  (`scripts/verdant-forge-bridge.ts`).
- **Rollback.** After a live swap there is a 3-second health window. One previous good version is kept, and a
  failing one is quarantined (`src/engine/verdantLiveUpdater.ts`).
- **Staged rollout.** Canary, then staged, then general, advancing only on "healthy" receipts that carry increasing
  numbers (`verdantReleaseDeployer.ts`).
- **One-way ratchets.** A frozen core (`src/main.tsx`), parts whose ceilings only tighten (`verdantStewardship.ts`),
  locked IDs, and gates that must first reject a planted defect (`scripts/ratchet-gate.ts`).
- **Weak spots, to fix rather than copy:**
  - proposals record their own `checksPassed: true`;
  - the approver's identity is an unchecked string;
  - the facts the rules decide on default to true;
  - quarantine lives in memory only;
  - "reversible" is free text shown to the approver, never gated;
  - the proposer writes its own probes.

**Bezos's rule.** Most decisions are two-way doors (reversible): make them fast, close to the work. A few are one-way
doors (irreversible): make them slowly, deliberately, at the top.

**The design for Hologram:**
1. **Reversibility is a typed fact, and the frame measures it, never Q.**
   - **Two-way doors:**
     - every write and checkpoint on Q's branch;
     - restoring a checkpoint;
     - promoting to the live tree, now that each promote keeps the live tree's κ snapshot just before it, so Undo
       Promote restores it exactly;
     - a surface or UI change, which the live updater can roll back.
   - **One-way doors:**
     - anything that leaves the device: share, publish to IPFS, a push to GitHub's main, a merge;
     - deleting the person's data with no snapshot;
     - changing or revealing a key;
     - changing the frozen core: the kernel words (`model/foundation/agent/`, `model/foundation/voice/`, `model/network/networking/`), the renderer and `ui-sync.mjs`,
       `template.lock`, the toolchain pins.
2. **A `door` kernel word in LexLean decides each action** from facts the frame measured: the action's class, whether
   check and build passed (run by the host, never stated by Q), the person's fresh consent, and the principal.
   - **Two-way doors** run at once within the person's grants: fast, as Cursor's Agent mode.
   - **One-way doors** need the person's fresh yes on a screen that says what cannot be undone, all gates passed as
     measured, and a two-way alternative offered first (a branch, a draft, a revocable grant).
   - **Proof:** the word comes with theorems ("no one-way door without fresh consent", "the agent never crosses a
     one-way door alone") and a planted defect it refuses.
3. **The frozen core is a ratchet.** The source rule gains a rule that Q may propose changes to the kernel words and
   the frame only as a separate, one-way-door pull request a person reviews, never as a promote. Gates only tighten:
   a change that loosens one is refused.
4. **A health window for live changes.** When a promoted surface or projection reaches the screen, the shell watches
   it for 3 seconds (render errors, a failed check, the panel's own probe). If it fails, it rolls back to the
   last-known-good κ. The quarantine is kept in the store by κ, so it survives a reload.
5. **Held-out checks Q cannot author.** Probes and acceptance vectors for Hologram's own screens live in `model/foundation/interface/` under
   ids Q's source rule marks read only, so Q's self-improvement is graded by tests it did not write.
6. **The six-field approval card, typed.** Every one-way door shows what changes, why, what it touches, what is
   measured, whether it can be undone (from the fact, not free text), and what the two-way alternative is. This is
   Cursor's Keep or Undo, extended to irreversible steps.

**What exists already:**
- the branch, checkpoints and restore (`agent-branch.mjs`);
- the apply word (write, restore and promote; conflict on a moved base);
- the source rule (agents write only models);
- forward-only GitHub pushes (`github-push.mjs`, never forced);
- every blob kept by κ.

**Built in this PR:**
- **The `door` word (HK-92).**
  - **Model:** it is written once as a rule table (`hosts/web/test/specs/door.json`) and rendered into
    `model/foundation/agent/app/src/HolospaceDoor.lex.tex` and its proofs by the repository's own generator (`tools/kernel-words`).
    The agent kernel builds (75 s) and verifies (32 s) with the pinned prism-code.
  - **Theorems,** six, all proved by Lean's kernel:
    - a one-way door is never crossed without the person's fresh yes;
    - never with a failed check;
    - never before a way that can be undone was offered;
    - an agent never changes the frozen core;
    - the frozen core never changes without fresh consent;
    - a two-way door is always crossed at once.
  - **Planted defects:**
    - a rule that lets a one-way door go without consent is refused twice: first by the generator, whose examples
      contradict it, then by Lean, which fails three theorems;
    - `test/door.test.mjs` checks all 96 cases of the properties against the shell's table.
  - **In the shell:** until the shell's pinned agent kernel carries the word (a pin follows a release: `pin.mjs`), the
    shell reads the same rules from `door.mjs`. A test holds it equal to the spec, as `github-push.mjs` holds its vcs
    table. The kernel answers first, and the table only where the pinned kernel does not know the word.
- **The frozen core.**
  - **The rule:** an agent's write to a project whose `prism.toml` names one of Hologram's kernels, or to any
    `template.lock` or `template-contract.json`, is refused on its own branch, with the reason "propose it as its
    own pull request".
  - **What stays open:** Hologram's interface model (`model/foundation/interface/`) and the person's own apps stay Q's to change.
  - **Planted defect:** a branch without the check fails the test.
- **Undo after Keep.**
  - **Mechanism:** every promote keeps the live tree's κ snapshot just before it, and the panel shows Undo after Keep
    all, as Cursor does. Undo is the person's act and itself a two-way door, so it goes at once and puts the files
    back exactly, through the workspace's gated calls.
  - **No agent path:** Q has no tool that promotes or undoes.
  - **Planted defect:** a promote that keeps no snapshot fails the test.
- **The health window.**
  - **What happens:** each new version of Hologram's settings screen is probed by the page itself. Every form it
    answers and every region it draws into must be present. If not, the last version that held is drawn again, with
    what the person typed, and the failed version's BLAKE3 label goes into a quarantine that survives a reload.
  - **Tested** in Chromium, Firefox and WebKit. A probe that finds nothing fails the test.

**Still missing:**
- the shell asking the pinned kernel's `door` word, after the next kernel pin;
- one-way doors wired at their call sites (share, publish, push to main, key reveal), each showing the typed
  six-field card;
- read-only held-out checks for `model/foundation/interface/`.

## 8b. Converging to real time, fully automated

**The loop:** intent, then Q, then a LexLean patch, then the check, then the projection, then the screen. Each step's
cost was measured in this work (Chromium, warm unless said):

| Step | Now | How it was measured | Path to real time |
| --- | --- | --- | --- |
| Apply a surface patch | 0.4 to 0.7 ms (p95) | stress test, 1,000 elements | done |
| Write the module | 1.4 to 3.5 ms | stress test | write only the changed record (an incremental writer) |
| LexLean check in the tab | 37 to 41 ms | live, Hologram's settings model | CL-38 to CL-40 delta check: 114 ms to 55 ms on MNIST so far, target under 50 ms |
| Redraw one change | under 2 ms; under one frame at 5,000 elements | three browsers | done |
| Model, first text (Featherless) | GLM-5.3-Flash 2.1 s; Qwen3-Coder-Next 2.8 s | live | κ-cached prompt prefixes (Q's rules and pack rarely change) |
| Model, first token (in the tab) | 59 s cold; 1.25 s held; 1.29 s after a reload, the state restored by κ in 0.09 s | hologram-compute session, Chromium, one thread | keep the held state by κ across sessions; WebGPU and threads |
| A whole edit by Q | 31 to 63 s | live, one read and one patch | most of this is the model's turn, not Hologram |

**What makes it feel immediate:**
1. **Optimistic two-way doors.** A look-and-feel patch is drawn within a frame, before its check, because it is a
   two-way door. If the check refuses it, the health window rolls it back. One-way doors never run ahead.
2. **Everything addressed by κ.** Prompts, prefixes, model states, modules and screens are named by their BLAKE3
   label, so nothing is computed twice: a model state is restored by κ in 0.09 s, and an unchanged module is not
   checked again.
3. **Two models, by role.** A fast model makes the small structured patches (a surface edit is a few hundred tokens),
   and a strong model plans and writes logic. Q picks them, as the helper roles in the Q harness session propose.
4. **Fully automated within two-way doors.** Q writes, checks, projects and draws without asking, because every one of
   those steps can be undone (HK-92). The person is asked only at a one-way door, which keeps the gate load low: the
   lesson of "Software Factory to Solution Factory".
5. **Self-improvement graded by checks Q cannot write.** Q's harness (prompts, skills, roles) is LexLean in `model/foundation/interface/` and
   the agent project. A change to it is kept only when Lean proves the gates and a held-out scoreboard improves (the
   AIDE² lesson), and the editor is measured apart from the target ("Waiting for Gödel").

**VerdantUI, assessed for this goal:**
- **Take:**
  - the shape: propose, a proved rule decides, a grant, then it lands;
  - the live updater's health window;
  - one-way ratchets;
  - the six-field approval card.
- **Already done better here:**
  - the facts are measured by the frame, not stated by the proposer;
  - the quarantine survives a reload;
  - reversibility is a typed fact that a proved word gates on (HK-92).
- **Not to take:** self-attested checks and unchecked approver names.

## 9. Open decisions for the owner

1. **The shell as a projection:** is the boundary right? Logic goes in LexLean and is projected; effects stay in a
   hand-written frame that agents never edit. Recommended: yes. And who may change the frame? Recommended: people
   only, through ordinary PRs.
2. **Until `ts-std` lands, Q cannot change the shell's interface.** Either wait and start modelling now, or allow a
   scoped interim exception for `hosts/web/`. Recommended: wait. Q can write the shell's model today, and the projection
   will consume it. An exception would weaken the rule exactly where it matters most.
3. **Q's default model:** Claude Opus 5.5 is recommended for quality. Featherless suits open weights and flat-rate
   cost, at 32K context on the personal plans.
4. **Hardening the worker's `send`** with a port only the agent host holds (section 3).
5. **Surfaces as data:** do interfaces become LexLean data drawn by one renderer, which retires hand-written
   `app/view/app.js` (section 8)? Who sets the element vocabulary: the owner with the LexLean session? Recommended:
   yes, a small fixed set first.
7. **Q as the one coordinator of other agents** (proposed next, not built). Q's own tool `agents.start` would start a
   helper with a role and a model, for example:
   - an explorer on GLM-5.3-Flash, reading only;
   - a modeller on Claude Opus 5.5 or GLM-5.3, writing only `.lex.tex`;
   - a reviewer that runs `prism.check` and reads diffs.

   Each helper would get:
   - its own branch and transcript;
   - its class, which may only narrow Q's own;
   - the same kernel words over every call.

   Q would merge or discard each helper's branch, and the person still promotes Q's. What exists today:
   `agent-parallel.mjs` (best of N candidates), the delegate word (background runs on another device), and custom
   agents by name (`use`). Decide whether to build this next.
8. **The Featherless key that was pasted into a chat:** rotate it. Then enter the new key yourself in Hologram's AI
   settings, where it is sealed in the secret worker. No key belongs in a file, a test, a commit or a log.
