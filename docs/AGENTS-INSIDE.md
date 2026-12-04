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
   (`shell/mcp-bridge`), so its edits obey the same rule on the same branch and are promoted only on the person's yes.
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

Why this one: it adds no exception and no new trust path. The kernel words that already guard a person's apps guard
Hologram itself. "Build Hologram from inside Hologram" stops being a special case, because Hologram is just the
largest Prism app the person has open.

## 2. What already exists (read)

| Piece | Where | State |
| --- | --- | --- |
| One request shape for every provider | `shell/agent-providers.mjs` | Anthropic, OpenAI-compatible, Gemini; Featherless added here |
| Keys sealed and attached off the page | `shell/secret-worker.mjs`, `agent-vault.mjs`, `agent-secrets.mjs` | egress word and secret word decide each send |
| The person's grants | `shell/agent-grants.mjs`, `agent-panel.mjs` | first granted model is Q's model |
| Q's tool loop on a branch | `shell/agent-session.mjs`, `agent-tools.mjs`, `agent-branch.mjs` | promote only on accept |
| LexLean check in the tab | toolchain worker, wasm | tier 1 about 110 ms warm (Chromium) |
| Kernel decisions in LexLean | `agent/app/src/*.lex.tex` (egress, secret, model, source...) | proved by Lean's kernel |
| Outside agents into the tab | `shell/mcp-bridge/bridge.mjs`, `agent-cli.mjs` | signed calls, pairing, branch only |
| Voice in and out | `shell/ide-voice.mjs`, `voice*.mjs`, `voice/` kernel | local engines, mic only on a press |
| Push and PR from the tab | `shell/github-push.mjs` (#82) | Git Data API, token in the vault |
| In-tab models | `shell/agent-local.mjs`, `agent-models.mjs` | Tab completion only (Qwen2.5-Coder-0.5B) |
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
- **Claude Agent SDK in the tab's Node** (`shell/node`): rejected.
  - It is Claude Code packaged as a library and starts the Claude Code program as a separate process. The tab's
    `child_process` runs only `node` workers and the holospace's own commands, so it cannot run that program.
  - It reads the key from an environment variable, which would put the key in the page.
  - It brings its own file tools, which would bypass the agent kernel and the source rule.
  - Its value, a coding harness, is what Q already is here.

## 5. Building Hologram with Hologram

A person wants to change how Hologram looks or works, by speaking. Here is what each step needs, and its state.

1. **Hear:** voice exists (`ide-voice.mjs`), and a request marked voice is spoken back. Ready.
2. **Reason:** Q on Claude or Featherless. Ready, as of this PR.
3. **Edit:** Q writes `.lex.tex` on its branch. Ready for the kernel models in `agent/`, `voice/`, `net/`, `work/`
   and `runtime/`. Not possible yet for the shell's interface, because the shell has no model. This is the gap.
4. **Check:** LexLean's check-only wasm runs check, fmt, build, lexicon and production project in the tab. Ready.
   Lean certificates do not run in the tab; they run in Actions.
5. **Project:** `ts-std` exists but is not merged.
   - It is on LexLean branch `claude/core-phase1`, owned by the lexlean-typescript session.
   - It matches rust-std on 1,894 seeded cases in Node and Chromium, and its output is not yet certified.
   - No released wasm carries it yet. It lands after LexLean PRs #685, CL-39 and CL-40.
6. **Render:** the projected logic is loaded by the frame and the View re-renders from the branch. Waits on step 5,
   then needs hot reload of projected modules into the frame.
7. **Test:** the shell's tests in the tab's own Node. *Unverified*: `npm test` has not been run in `shell/node`.
8. **Ship:** `github-push.mjs` pushes and opens a PR, Actions certifies it, and it merges only when green. Ready.

The order of work this implies:
- **(a)** Merge #38, so the rule is strict.
- **(b)** Start a `shell/app/src` model with the pure parts that are easy to move:
  - the provider table and request shaping (`agent-providers.mjs`);
  - the AI settings' validation (`checkSettings`);
  - the panel's state;
  - then layout and routing.
- **(c)** Adopt `ts-std` when it is released in the pinned wasm, and generate the TypeScript under `.prism/` that the
  frame imports.
- **(d)** Shrink each hand-written module to frame code as its logic moves into the model.
- **(e)** Hot reload of the projection into the frame, for render as you speak: VerdantUI's mount-and-unmount swap,
  with a live path for look-and-feel (section 7).

The kernel words already modelled in `agent/app/src` show this works for decisions. The shell is the same move,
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
- **Tests:** `shell/test/agents-inside.test.mjs`, with recorded providers, no network and no key:
  - a Featherless grant gives Q the Featherless adapter;
  - Q runs a tool loop on Featherless and edits a `.lex.tex` on its branch, not the live tree, with the key attached
    by the vault alone and absent from every stored prompt;
  - a Featherless key goes to no other host, and only for the worker;
  - Q on Claude sends the browser header and the current version, and nothing Opus 5.5 refuses;
  - a live test runs only when `FEATHERLESS_API_KEY` is set in the person's own terminal.
  - Planted defect: granting Featherless through the plain OpenAI adapter fails two of these tests.
- **Browser test:** `agent-panel.browser.test.mjs` adds the Featherless flow in Chromium, Firefox and WebKit.

This slice is hand-written JavaScript, made by an outside agent, because no shell model or `ts-std` exists yet. It is
frame-side plumbing plus a table. The provider table and request shaping are the first logic listed in step (b) to
move into the model.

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

## 8. Open decisions for the owner

1. **The shell as a projection:** is the boundary right? Logic goes in LexLean and is projected; effects stay in a
   hand-written frame that agents never edit. Recommended: yes. And who may change the frame? Recommended: people
   only, through ordinary PRs.
2. **Until `ts-std` lands, Q cannot change the shell's interface.** Either wait and start modelling now, or allow a
   scoped interim exception for `shell/`. Recommended: wait. Q can write the shell's model today, and the projection
   will consume it. An exception would weaken the rule exactly where it matters most.
3. **Q's default model:** Claude Opus 5.5 is recommended for quality. Featherless suits open weights and flat-rate
   cost, at 32K context on the personal plans.
4. **Hardening the worker's `send`** with a port only the agent host holds (section 3).
5. **The Featherless key that was pasted into a chat:** rotate it. Then enter the new key yourself in Hologram's AI
   settings, where it is sealed in the secret worker. No key belongs in a file, a test, a commit or a log.
