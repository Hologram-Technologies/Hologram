# Cursor parity

2026-11-30, updated 2026-12-01. Status: Phase 1 in progress (section 12). The prompt that drives it is `cursor-parity-prompt.md` at the repository root.

D1 to D4 were accepted by the owner named in GOVERNANCE.md (GitHub account `humuhumu33`) on 2026-11-30, and D5 to D9 and D23 to D25 on 2026-12-01 (`docs/qortara/governance-actions/cursor-parity-decisions.json`); both recorded as stated, not verified by the Qortara runtime, which is not available here. D10 to D22 are open (section 9).

## 1. Answer

Cursor is a desktop editor whose intelligence runs on Cursor's servers: every request, even with the person's own key, passes through Cursor's backend, and its index lives there (section 2). Holospace can deliver the same capabilities with the opposite shape: the agent loop, index, checkpoints and transcripts live in the tab, named by BLAKE3 κ-labels; the only things that leave are calls to a model provider or peer the person chose, each decided by a proved kernel word.

The work is one new on-demand kernel (the agent kernel, a fourth holo, words HK-23 to HK-39), a secret worker that holds keys no page script can read, an agent loop and context builder in a worker, a κ-addressed index, an MCP bridge on Foundry's pattern for external agents, and Verdant-compatible delegation for background agents.

Phase 1: ask, edit, complete, safely (keys, model calls, context packs, chat, inline edit, Tab, checkpoints, MCP both ways). Phase 2: the agent that does the work (agent mode, terminal, index and search, rules, memories, CLI, local models). Phase 3: agents in the background and together (delegation over Verdant, STCH capsules, review, team policy, extensions, evidence).

What Holospace cannot match by design: Cursor's own trained models (its Tab and Composer models) are not available outside Cursor. Holospace uses the providers' and open models instead, and says so in the gap table.

Where it goes beyond Cursor (section 11), each claim to be shown by a test or a number, not asserted:
1. Nothing is computed twice. Every step (context pack, prompt, completion, embedding, tool result on an immutable tree, check verdict) is keyed by the BLAKE3 κ of its inputs and remembered under a proved reuse rule (HK-37), using Hologram's `GraphMemo` pattern (a memo hit 150 ns against 584 µs cold in Hologram's own benchmark). A repeated Tab context answers within one frame; an index of a tree already seen on any of the person's devices is a lookup.
2. Suggestions that are proved, not just plausible. Candidate edits are checked in parallel scratch trees before the person sees them, and a suggestion is labelled verified only when its check verdict names exactly the tree it shows (HK-38). Cursor's agent runs tests; Holospace attaches the receipt.
3. A security boundary that is a theorem. Cursor's command guard is an LLM classifier its own docs call "not a security boundary". Here every tool, model and network call is decided by a proved word, and the exfiltration path (private context, untrusted input, a new host) is refused by theorem (HK-31).
4. No backend in the middle. Cursor builds every prompt on its servers, even with the person's key. Here the prompt is built in the tab and its κ is shown; the network log of every test lists only hosts a kernel allowed.
5. Offline and local. Local models with weights fetched in 1 MiB BLAKE3-verified pieces (Hologram's piece tables) and paged in on first use; the index local; the whole loop works with the network off.
6. Agents that move. An agent session is a κ chain plus a checkpoint; it suspends in one tab and resumes on another device by κ, pages fetched on touch (Hologram's `resume_lazy` pattern), with no cloud VM.
7. Replayable work. Any agent session can be replayed, forked at any step or audited by anyone holding its head κ.

The engine underneath is Hologram's (κ store, piece tables, streaming verification, memo, int8 WebAssembly compute) and UOR-Foundation/mcp's proved, stateless MCP core for the protocol layer (section 4.4, 4.5).

## 2. Cursor, as published

Read 2026-11-30 from Cursor's own pages, by fetch; every fact below carries its source. The full sourced map (17 sections) is the copy in `docs/cursor-parity-sources/cursor-feature-map.md`. "Unverified" means not found on Cursor's pages; nothing here is filled from memory.

### 2.1 First: Cursor is now Grok Build

cursor.com shows "Cursor is now Grok Build" (https://cursor.com/home). SpaceX acquired Cursor; the post is dated Aug 14, 2026 (https://cursor.com/blog/joining-spacex). docs.cursor.com and cursor.com/docs redirect (308) to https://docs.grok.com/build, and cursor.com/pricing to https://grok.com/pricing, which does not mention Cursor. The desktop app is the "Agents Window", the terminal agent is `grok` (the legacy CLI was `cursor-agent`), and the docs still use `.cursor/` paths and `CURSOR_*` variables. The client is on the 3.x line (3.5 dated May 22, 2026; 3.23 Oct 1, 2026; https://docs.grok.com/build/agents-window/agent/security/run-modes). This plan says "Cursor" for the product and its successor alike.

### 2.2 Capabilities

| Capability | What Cursor publishes | Source (accessed 2026-11-30) |
|---|---|---|
| Tab (next-edit prediction) | Multi-line edits, imports, coordinated edits, Tab to jump to the next predicted edit, edits in other files, word-by-word accept. A proprietary RL-trained model. "Fusion" (Jan 13, 2025): p50 server latency 475 → 260 ms, context 5,500 → 13,000 tokens. Online-RL model (Sep 12, 2025): 21% fewer suggestions, 28% higher accept rate, over 400 million requests a day. Tab always uses Cursor's own models, even with your own key. Rules do not apply to Tab. No 2026 latency figure found. | https://docs.grok.com/build/agents-window/help/ai-features/tab, https://cursor.com/tab, https://cursor.com/blog/tab-update, https://cursor.com/blog/tab-rl, https://docs.grok.com/build/agents-window/help/models-and-usage/api-keys |
| Inline edit (Cmd-K), terminal Cmd-K | Retired in 3.28: "Inline edit and the terminal Cmd+K prompt bar are retired"; Cmd+K now adds the selection to the agent chat. | https://cursor.com/docs/release-notes/ide, https://docs.grok.com/build/agents-window/help/ai-features/agent |
| Chat and agent modes | Agent (edits), Ask (read-only), Plan (edits after the plan is approved; plan is an editable file), Debug (runtime evidence); queued follow-ups; Stop. Subagents for research, shell and browser, custom ones in `.cursor/agents/*.md`. Tools seen in hooks: Shell, Read, Write, Grep, Delete, Task, `MCP:<tool>`, plus ReadFile, Glob, ListDir, Fetch. No tool-call cap documented; Composer 2.5 sustains "hundreds of tool calls". | https://docs.grok.com/build/agents-window/help/ai-features/agent, .../plan-mode, https://docs.grok.com/build/agents-window/hooks, https://prod.cursor.com/en-US/composer |
| Terminal safety | Run modes: Auto-review (default since 3.6, May 29, 2026: allowlist runs, others sandboxed, the rest judged by an LLM classifier, Gemini 3.5 Flash Lite with Claude 4.5 Haiku fallback, which the page says "is not a security boundary"), Allowlist, Run Everything. Sandbox: Seatbelt on macOS, Landlock and seccomp on Linux 6.2+, Windows not covered; network blocked unless opened; protected paths `.git/config`, `.git/hooks`, `.vscode`, `.cursorignore`. | https://docs.grok.com/build/agents-window/agent/security/run-modes |
| Cloud (background) agents | An isolated Ubuntu VM per agent on Cursor's AWS, own branch, pushes changes; launched from desktop, web, iOS, Android PWA, Slack, GitHub, Bitbucket, Linear, Teams, Jira, API, Automations. `.cursor/environment.json` (install, start, terminals, snapshot, dockerfile). Egress allow-all by default. Conversations kept indefinitely by default (Enterprise: 90 days); snapshots expire after 30 idle days. Runs all terminal commands without asking; the page flags exfiltration by prompt injection. "Cloud Agents are the only feature that requires Grok Build to store code." Self-hosted machines run tools locally while the loop stays in Cursor's cloud. | https://docs.grok.com/build/agents-window/cloud-agent, .../cloud-agent/setup, .../cloud-agent/security-network, https://docs.grok.com/build/agents-window/enterprise/privacy-and-data-governance, https://docs.grok.com/build/agents-window/help/security-and-privacy/privacy |
| Bugbot | Reviews PR diffs on GitHub, GitLab, Bitbucket, Azure DevOps; rules in `.cursor/BUGBOT.md` (30,000 characters per file, 100,000 per review); learns rules on merge; usage-billed at about $1.00 to $1.50 a run; claims "70%+ of flags get resolved before merge" (a claim, not measured here). | https://docs.grok.com/build/agents-window/help/ai-features/bugbot, .../bugbot-usage-based-billing, https://cursor.com/bugbot |
| Indexing and search | Sources conflict. Jan 27, 2026: a Merkle tree of SHA-256 hashes, server-side "content proofs" with "encrypted path" values, index reuse across teammates' clones, median time to first query 7.87 s → 525 ms. Mar 23, 2026: a local n-gram regex index (Instant Grep); "Semantic indexes are managed and queried on the server". Current docs: it "does not store embeddings of your codebase for search". Forum staff say semantic search was dropped for grep (secondary source). Index update latency not found. | https://cursor.com/blog/secure-codebase-indexing, https://cursor.com/blog/semsearch, https://cursor.com/blog/fast-regex-search, https://docs.grok.com/build/agents-window/agent/tools/search.md |
| Ignore files | `.cursorignore` blocks files from Agent; `.gitignore` respected; `.env`, `.git/`, lock files ignored by default; "Terminal commands and MCP tools run outside of Grok Build's file access controls". `.cursorindexingignore` unverified. | https://docs.grok.com/build/agents-window/help/customization/ignore-files |
| @-context | Files, folders, terminals, past chats, git diffs, the browser. `@Web` exists (named as a data-residency exception). @code, @docs, PRs, linter errors not in the current list. | https://docs.grok.com/build/agents-window/help/customization/context, .../enterprise/privacy-and-data-governance |
| Rules | `.cursor/rules/*.mdc` (`description`, `globs`, `alwaysApply`; Always, Intelligently, Specific Files, Manually); user rules; team rules (enforceable); `AGENTS.md` (root or nested) and `CLAUDE.md` read; `.cursorrules` deprecated; precedence Team > Project > User. Skills in `.cursor/skills/*/SKILL.md`, also `.claude/skills`. | https://docs.grok.com/build/agents-window/rules, https://docs.grok.com/build/agents-window/help/customization/rules, .../customization/skills |
| Memories | The memories page redirects to rules; memories appear removed (no notice found). | https://cursor.com/docs/context/memories |
| MCP client | stdio, SSE, Streamable HTTP; tools, prompts, resources, roots, elicitation, apps; OAuth with PKCE, RFC 9728, RFC 8707; `.cursor/mcp.json`; tools need approval or Auto-review; admin allowlists and per-server network sandbox. No tool-count limit stated. | https://docs.grok.com/build/agents-window/mcp |
| Models and own key | Home page names Grok 4.7, GPT-5.6 Sol, Fable 5.2, Opus 5.5, Gemini 3.1 Pro, Composer 2.5, Auto. Composer 2.5 (built on Kimi K2.5): $0.50/$2.50 per million tokens, 69.3% Terminal-Bench 2.0 (Cursor's figure). Own keys: OpenAI, Anthropic, Google, Azure OpenAI, Bedrock; chat models only; "Requests are routed through Grok Build's servers for final prompt building"; ZDR does not apply to own keys. Plans Free, Plus $8, Premium $30, Super $100, Ultra $200 a month. | https://cursor.com/home, https://docs.grok.com/build/agents-window/models-and-pricing, https://docs.grok.com/build/agents-window/help/models-and-usage/api-keys, https://grok.com/pricing, https://cursor.com/blog/composer |
| CLI | `grok` (headless `grok -p`, `--output-format streaming-json`, speaks ACP, MCP, skills); earlier `cursor-agent`. | https://docs.grok.com/build/overview, https://cursor.com/blog/cli |
| Checkpoints, diffs | "Restore Checkpoint" reverts files after a message and keeps the messages; edits apply live and are reviewed in a diff view. The apply model is not described. | https://docs.grok.com/build/agents-window/help/ai-features/agent |
| Privacy | With privacy mode: no training, ZDR with providers, but file contents are cached on Cursor's servers encrypted with per-request client keys, and with your own key "Requests still go through Cursor's backend, where final prompt building happens" (page updated Sep 3, 2026). Anthropic keeps inputs and outputs for Fable 5 to 5.2, so those need admin approval. | https://cursor.com/data-use, https://docs.grok.com/build/agents-window/enterprise/privacy-and-data-governance |
| Enterprise | SOC 2 Type II, ISO 27001:2022, ISO 42001:2023, AIUC-1 (page updated Aug 25, 2026); SAML SSO, SCIM, audit logs by API (30 days, 500 events a page, no prompts or code), SIEM streaming; model access control, repository blocklist, MCP allowlists; hooks (`hooks.json`, about 21 events, four levels, `failClosed`); US data residency +10%; no on-prem or VPC. | https://cursor.com/security, https://docs.grok.com/build/agents-window/enterprise/compliance-and-monitoring, https://docs.grok.com/build/agents-window/hooks, https://cursor.com/enterprise |
| Extensions | Open VSX through Cursor's proxy `marketplace.cursorapi.com` with scanning; admin allowlists and signature verification. A malicious "Anthropic.claude-code" extension was found in the marketplace on Oct 29, 2026 (title only; post not read). | https://docs.grok.com/build/agents-window/help/customization/extensions, https://cursor.com/blog |
| Other | Parallel agents in worktrees, `/best-of-n`; a browser tool (on by default since 3.20); voice chat; Slack and Linear; an Agent SDK (Oct 20, 2026); multiplayer projects (Nov 10, 2026). | https://cursor.com/changelog, https://docs.grok.com/build/agents-window/help/ai-features/browser |

### 2.3 What this means for the plan

1. Cursor's intelligence is server-side by design: prompt building happens on its backend even with your key, the index has lived on its servers, cloud agents store code. Holospace's claim is the inverse and must be shown, not stated: the network log of every acceptance test lists only hosts the kernel allowed.
2. Cursor retired inline edit and memories and is moving search from embeddings to local grep. The plan keeps inline edit (cheap on Holospace's apply path) and memories (as files the person approves), and builds a local lexical index first, with semantic search an opt-in layer.
3. Cursor's terminal safety is an LLM classifier it says is not a security boundary, plus OS sandboxes that do not cover Windows. Holospace's boundary is a proved word and a browser sandbox on every engine; that is where it can lead.
4. Cursor's only published latency figure is Tab's p50 server latency, 260 ms (Jan 2025). Holospace's Tab target is end to end (keystroke to ghost text), which includes the network; the comparison is stated as such.

## 3. Holospace today, for this work

Read 2026-11-30 at `phase1/webcontainers-parity` `51fedac` (the branch that carries HK-17 to HK-22) and this worktree's base `201fb78`.

| Asset | Where | What it gives this plan |
|---|---|---|
| Kernels | `model/` HK-01 to 06, HK-16; `work/model/` HK-07 to 15; `runtime/model/` HK-17 to 22 | The pattern: one word per decision, theorems, vectors, `@rejects`. HK-04 `gate` (deny unless granted, deny wins, network only by grant, relay labelled), HK-07 replace, HK-08 workspace (stale base is a conflict), HK-09 `ide`, HK-12 command table. A decision costs about 0.05 to 0.11 ms (`docs/ARCHITECTURE.md`, `HOLOSPACE-THREE-PHASE-PROMPT.md`). |
| On-demand kernels | `shell/kernel.mjs` (`onDemand`, `WORDS`) | A new holo opened at its first word adds nothing to a first visit. |
| IDE wall | `shell/ide-bridge.mjs`, `holospace-ide/1` | Prism IDE framed from its own origin; every call decided by HK-09 then HK-04. The agent surface extends this channel. |
| Workbench providers | `shell/workbench.mjs`, `workspace-store.mjs` | `registerFileSystemOverlay` providers for Prism IDE's monaco-vscode-api workbench; never yet mounted in the IDE page (`shell/README.md`, Known limits). |
| Live tree | `shell/vfs.mjs`, `persist.mjs` | One tree for processes, WASI, API and IDE; every change kept as an OCI manifest under a tag; a save after one edit hashes one file; a second tab's stale save is refused. Checkpoints are this, tagged. |
| Store | `shell/store.mjs`, `kappa.mjs` | OPFS (Cache API fallback), kappa-registry layout, BLAKE3 labels, re-hash on read, 256 KiB chunks, pins. |
| kappa-registry client | `shell/kappa-remote.mjs` | Pull across origins verified in three engines; push refused by the registry's CORS today (WEBCONTAINERS-PARITY.md). |
| Derived cache | `shell/derived.mjs` | Pure steps keyed by input labels, sealed with a non-extractable HMAC key: the model for caching embeddings and prompt prefixes. |
| Proof caching | Hologram-Technologies/holospace#16 (open, not merged) | `verdictKey`, `buildKey`, `imageKey`: check 7.5 s to 2.5 s and build 19.7 s to 4.7 s with the model unchanged, in the toolchain job hosted in Node, one desktop, one or two runs (Chess session note, 2026-11-30). This is the agent's inner check loop. |
| Processes, shell, terminal | `process.mjs`, `prism-shell.mjs` (HK-14, 15), `terminal.mjs` (xterm 6.0.0 on demand) | The agent's terminal tool, and Cursor's terminal Cmd-K. |
| Diagnostics, events | `diagnostics.mjs`, `events.mjs`, View error forwarding | Lints and runtime errors fed back to the model. |
| Device sync | `relay.mjs`, `device-sync.mjs` | Prism ID devices, sealed signals (relay ntfy.sh by default, a setting), WebRTC data channels with DTLS fingerprint bound to a signed session; no STUN/TURN unless set. |
| Page policy | CSP, Trusted Types (`trusted-types.mjs`) | Scripts only from self and own blobs; `connect-src` already narrows hosts; a relay host must be in the policy. |
| Installer | `install.mjs`, HK-19, 20, 22 | npm packages from the registry, verified, kept by BLAKE3. |

Facts that shape the plan:
1. The IDE loaded into a holospace with the library is the same origin as the page (`shell/README.md`, Known limits). A key sealed under a non-extractable WebCrypto key is still usable by any script of that origin. So "no page script can read a key" requires the secret worker on an origin that runs no IDE, extension or app code: the shell's own origin while the IDE is walled (holospace-ide/1), and a dedicated origin once D2's domain exists (D9).
2. Kernel holos are served uncompressed today: 1.9 MB each (Chess session note). The agent kernel's weight budget assumes it is served compressed or shrunk; measure both.
3. Number collision: `HOLOSPACE-THREE-PHASE-PROMPT.md` proposed HK-17 to HK-20 for share, resolution, collaboration and agent action; the runtime kernel has since registered HK-17 to HK-22 as blocking, builtin, semver, resolve, tree and install. This plan numbers from HK-23. The WebContainers plan's `egress` and `port` words are not registered; `egress` is shared (HK-23 here), and whichever track builds it first registers it. Numbers are proposals until registered.
4. The earlier prompt's agent item (its HK-20 "Agent action": an agent writes only to its own branch, grants a subset of the person's, reaches the app only through HK-07, promote needs the person's yes) is kept and becomes HK-29 here.

## 4. Verdant network and Foundry's bridge

Read 2026-11-30 from source, not from descriptions: VerdantUI at `afflom/VerdantUI@ab90a5c0e08c36b8e3af8b0677bd082cc7ba359c` (public `main`, "release(mirror): publish verified v0.18.18"), and Foundry PR 275 at head `UOR-Foundation/foundry@6c03cfdd06b651c79a398583292715d206de973e` (open, not merged, two failing checks, no reviews). File-level citations are in the copy in `docs/cursor-parity-sources/verdant-foundry-notes.md`; the paths below are at those commits.

### 4.1 VerdantUI, what it is in code

| Piece | What the code does | Source (at the SHA above) |
|---|---|---|
| Network | No daemon of its own: public IPFS HTTP (Delegated Routing V1 at `delegated-ipfs.dev`, Trustless Gateways `dweb.link`, `trustless-gateway.link`, `inbrowser.link`), optional self-hosted Node peers, WebRTC between tabs, legacy ntfy.sh, GitHub Pages mirrors. Its own register marks "100% client-side, zero external server" (`VUI-CLIENT-01`) as `open`. | `src/engine/verdantOpenTransport.ts`, `verdantGatewayRegistry.ts:113-148`, `CONFORMANCE.md` |
| Identity | One WebCrypto ECDSA P-256 root key per profile; Prism ID `prism:<slug>-<fp8>`, fp8 the first 8 hex of SHA-256 over the public JWK's `{x,y}` (a 32-bit fingerprint); private JWK stored extractable in IndexedDB `verdant-root-custody-v1`; HKDF-SHA256 derives VAPID (P-256), HPKE (X25519) and IPNS (Ed25519) keys from the private scalar. | `src/generated/studio/history-identity.mjs:18-74`, `src/engine/verdantRootIdentity.ts` |
| Multi-device | `prism/identity/4`, vendored from `afflom/stitch@68a9222`: per-device keys, link offer plus 6-digit code, signed bind and revoke logs, optional ML-DSA-65 and WebAuthn presence. Delegated agents get their own Prism ID and a P-256-signed `verdant/ve70-agent-delegation/1` certificate with scopes `chat`, `propose-branch`, `read-custody`. | `src/engine/verdantIdentityV4.ts`, `verdantAgentIdentity.ts` |
| IPFS and IPNS | Hand-written CIDv1 (raw, sha2-256), CAR, IPNS V2; one Ed25519 IPNS name per identity used as a mailbox, published by PUT to `delegated-ipfs.dev`, chained by `prev`; bulk payloads in ≤ 1 MiB blocks. | `verdantOpenTransport.ts`, `verdantIpnsMailbox.ts`, `verdantBulkTier.ts` |
| WebRTC | Data channel `verdant-kernel-v1`, 16 KiB chunks; `new RTCPeerConnection()` with no ICE servers, so host candidates only (same machine or LAN); signalling as `verdant/kernel-signal/1` over mailboxes or relay. | `stitchKernelCustody.ts:1-31`, `verdantHostingPeer.ts:252,269` |
| Envelope | `verdant/envelope/2`, signed by P-256 over `blake3:<hex>` of the JCS-canonical unsigned envelope, 16-byte nonce, typed refusals (`ERR_STALE_NONCE`, `ERR_BAD_SIGNATURE`, ...), 15-minute ephemeral age. | `verdantEnvelopeV2.ts` |
| HPKE chat | RFC 9180 `DHKEM(X25519,HKDF-SHA256)/HKDF-SHA256/ChaCha20Poly1305`, base mode, sealed once per recipient; MLS named, not implemented. | `verdantEncryptedChat.ts`, `generated/studio/push-engine.mjs` |
| STCH2_RS hosting | Systematic Cauchy Reed-Solomon over GF(2^8), polynomial 0x11d, default k=4, n=8; each `shard-<i>.stch` has an 80-byte header (`STCH2_RS`, k, n, index, length, SHA-256 of the capsule, SHA-256 of the payload); every open tab hosts shards in OPFS within quota. | `stitchKernelCustody.ts:183-375` |
| Capsules | `verdant/prism-capsule/1`: u32 header length, JSON file index `{path, bytes, sha256}`, concatenated bytes; addressed by `capsuleKappa` = SHA-256 of the capsule; named `stitch://verdant/<name>`; kernel records keyless, pins signed separately (`verdant/pin/1` over name, kappa, head, commit, parent). | `scripts/assemble-pages.ts:56-172`, `verdantIdentityV4.ts:286-330` |
| Hashes | SHA-256 for CIDs, capsule kappa and STCH roots; BLAKE3 over canonical JSON for envelopes, thread events and a holo's κ. | as above |
| MCP | A stdio JSON-RPC MCP server that never talks to a tab (reaches peers through IPNS, ntfy, a GitHub Gist), plus a shim that hot-swaps a runtime only if the owner's pinned P-256 key approved its bytes. The tab tool surface (`surface/mcp-tools.json`, 20 tools) is served only by an optional Node host at `POST /_verdant/mcp`, which does no signature check, defaults its verification facts to true and its scope to every tool. | `scripts/verdant-mcp-server.ts`, `verdant-mcp-shim.ts`, `verdant-host.ts:641-699` |
| In-tab chat | Its own TypeScript and WebAssembly SIMD GGUF runtime (vTensor), no WebGPU, SharedArrayBuffer worker pool; catalog from Qwen2.5-0.5B Q4_K_M (491.4 MB) to Qwen3-Coder-30B-A3B (18.56 GB), plus a bundled 1.13 MB `stories260K.gguf`; weights by Hugging Face URL with no content hash, paged into OPFS by HTTP Range. | `src/engine/llamaRuntime.ts`, `modelCatalog.ts` |

### 4.2 Foundry's MCP bridge (PR 275)

FA-96, the `grant ` word (`app/src/ToolGrant.lex.tex`): a request of little-endian u32 hex words (≤ 128 bytes); kinds call, grant, revoke. A call's facts are granted, live, signed, bound, scoped, tool, allowed, offline. Effect classes are numbers, in the PR's words: "0 reads nothing outside the call", "1 writes the visitor's workspace", "2 reaches the network", and any other tool is "class 3, which no grant allows". The answer is `ok` or the first refusal: `toolNotGranted`, `grantRevoked`, `callUnsigned`, `callKeyNotBound`, `toolOutOfScope`, `effectBeyondGrant`, `networkRefusedOffline`; a grant needs owner, live session and consent; revoke only narrows. Lean proves 11 `breaks` theorems and 23 evaluation vectors. The guest holds no grants and checks no signatures: the adapter supplies facts, and without an answer calls nothing. Today every request is refused until the kernel pin moves.

FA-97, the bridge (`studio/shell/host.js`, `verification/mcp-agent-bridge.md`): an agent speaks stdio MCP to `foundry-mcp-bridge` (a separate package; no public repository found), which talks to the tab over `ws://127.0.0.1:7357`, active only with `#mcp`. Pairing is trust on first use with consent: the tab shows the bridge key's full SHA-256 fingerprint, the person confirms (and separately allows publish), the grant is made by the kernel and kept sealed. Calls are signed by P-256 over `foundry/mcp-bridge/1\n<kind>\n<canonical JSON {id, tool, args, nonce, at}>`, with a 32-hex nonce never seen before and a ±60 s window; every answer is signed by the tab's key, which the bridge pins. Open in the PR: consent is two `confirm()` dialogs; no per-tool scope screen; no remote transport; no client direction; same-origin script attacks not addressed.

### 4.3 What this plan takes, adapts and refuses

| Verdant or Foundry piece | Here | Why |
|---|---|---|
| Foundry `grant` word and effect classes 0 to 3 | taken as HK-27 `tool`, same classes, same refusal names, plus a `taint` fact (D5: one shared LexLean module) | one proved rule across Foundry and Holospace; an external agent sees the same answers in both |
| Foundry bridge framing, nonce, window, signed answers, full fingerprint | taken for HK-28 and 6.5 | proved and tested; fixes Verdant's self-attested endpoint |
| Verdant `/_verdant/mcp` and its default-true facts | refused | it verifies no signature (Foundry's review reached the same finding) |
| P-256 identity and `prism/identity/4` device links | adapted as the identity for devices, delegated agents and peers (D8); fingerprint compared in full, never the 32-bit fp8 | Holospace's frame already uses stitch's Prism ID; a 32-bit fingerprint is too short to compare |
| VE-70 agent delegation certificate (`chat`, `propose-branch`, `read-custody`) | adapted: HK-34's capsule grants are the same idea, expressed as effect classes and expiry | delegated agents propose branches; HK-29 holds that |
| Extractable root private key | refused for keys Holospace holds | the secret worker keeps keys non-extractable |
| `verdant/envelope/2` (P-256 over BLAKE3 of JCS) | adapted for delegation messages and synced transcripts | already BLAKE3-digested; compatible with κ |
| HPKE per-recipient sealing | taken for capsules and sealed syncs to devices and peers | standard, implemented in pure JS there |
| WebRTC data channel, no ICE servers | taken; a STUN or TURN server only by the person's setting, labelled relay | same choice `device-sync.mjs` made |
| IPNS mailboxes via `delegated-ipfs.dev` | optional transport, labelled relay (a third-party HTTP service); off by default (D10) | it is a server; publication is public by name |
| STCH2_RS 4-of-8 shards | adapted for hosting long-lived agent state across the person's devices or peers (Phase 3), with κ = BLAKE3 alongside the SHA-256 roots (D11) | Holospace names by BLAKE3; STCH roots are SHA-256 |
| `verdant/prism-capsule/1` | adapted as the delegation capsule's outer framing, with each file entry also carrying its BLAKE3 label (D11) | compatibility both ways without dropping κ |
| GGUF in-tab runtime, weights by URL | runtime idea taken; weights only by κ (HK-25 refuses an unpinned file) | Verdant's catalog has no hashes |

### 4.4 UOR-Foundation/mcp, the protocol layer

Read 2026-11-30 at `UOR-Foundation/mcp@2f307e2e96e90357e03db2f005378b948e64644d`; line-level citations in `docs/cursor-parity-sources/uor-mcp-notes.md`.

What it is: a pure, stateless MCP server core for the MCP 2026-07-28 revision, written in LexLean 1.2, checked by Lean and exported as generated Rust ("UorMcp" is its module prefix). It maps one request frame to one response frame with no I/O; a "perform" outcome asks the host to carry out an effect. MIT OR Apache-2.0; no release yet (v0.1.0 is issue 16); its write-up reports 37 of 37 required conformance scenarios passing, while its README still says nothing is checked. `lexlean-mcp` pins it and checks it byte for byte.

What it does not have: no client role, no transport (no stdio, WebSocket or postMessage), no κ-labels or BLAKE3, no authentication, signatures, per-tool grants or consent. Today's agents send `initialize` (the 2025-11-25 revision), which a 2026-07-28 core lacks; Foundry's design doc names that as its blocker too. Its JSON codec measured 1 to 2 MB/s in test builds at opt-level 1; release-build and wasm32 speed are unverified.

What this plan takes:
1. The core as the tab's MCP layer, for inbound calls (6.5), compiled to WebAssembly and pinned by κ, checked byte for byte as `lexlean-mcp` does. Its "perform" outcome is the seam where HK-28 and HK-27 are asked before any effect.
2. Its proved checks as they are: the Origin and Host allow-list, header and params agreement, the fixed check order, closed typed refusals, the rate-limit gate, and the sealed request state (HMAC-SHA-256 bound to one method, name and key) for multi-round exchanges; replay protection stays HK-28's.
3. Its codec and schema validator to check what remote MCP servers send back in the outbound direction (1.11), where it has no client of its own.
4. A thin compatibility shim for `initialize` until agents speak 2026-07-28 (D19).

### 4.5 Hologram, the engine

Read 2026-11-30 at `Hologram-Technologies/hologram@d63cce2cd245a42eb500909e4fae847bdb637363` (file contents from a local checkout four commits behind, which differ only in emulator files); citations in `docs/cursor-parity-sources/hologram-notes.md`. All numbers below are Hologram's own published ones (`BENCHMARKS.md`), measured natively or under wasmtime, not in a browser.

| Primitive | Where | Used here for | Gap to close here |
|---|---|---|---|
| KappaStore contract: put by axis, pin, range, `put_writer(axis, expected)` (unverified bytes never visible), synchronous storage in a worker | `specs/refactor/02-space-contract.md`, `hologram-space` | every object of 6.3; streamed model replies and downloads written as they arrive and visible only once their κ holds | OPFS store's `pin` is a no-op and its index is not persisted upstream; Holospace's `store.mjs` already does both |
| Piece tables: 1 MiB pieces as real BLAKE3 subtrees (`HPTREE01`, 32 bytes per MiB), self-certifying against the plain `blake3:` κ; `StreamVerifier` | `hologram-space/src/piece.rs`; 5.99 GB/s stream verify, 6.77 GB/s piece verify (one thread, native) | local model weights, large files and indexes fetched in verified pieces from several sources; a read touches only its pieces | `fetch_pieces` is native only; a browser `fetch()` Range loop over `PieceTree` is new work |
| `GraphMemo`: LRU from input κ-labels to output κ-labels; per-node κ derivation elides common prefixes | `hologram-exec/src/session.rs` L40-125; 584 µs cold vs 150 ns hit | HK-37: completions, embeddings, tool results, check verdicts | its warm-start store is a trusted cache, unsafe to share across peers: HK-37 refuses peer reuse unless re-derived |
| Lazy weights: `WeightProvider`, `pin_lazy`, LRU byte budget | `hologram-exec/src/buffer.rs` | local models paged in on use within a memory budget | paged weights are length-checked, not hash-checked: each piece goes through admission (HK-02) here |
| int8 compute: wasm SIMD128 decode GEMV 11.5 to 19 GB/s, relaxed-SIMD +26% on a 7B shape; pooled decode attention 3 to 4x at 8K context | `hologram-compute`; wasmtime numbers | local Tab and embedding models in the tab | no WebGPU path (wgpu backend native only); the pool needs shared memory, so cross-origin isolation (HK-17 decides; D3 keeps it optional); no tokenizer, top-k or vector search (built here); inference lives in `hologram-ai`, not studied (D21) |
| `Cpu::resume_lazy`: RAM as 4 KiB BLAKE3 pages fetched and verified on first touch; snapshots chained, quota-bound; live migration example | `hologram-emulator/src/emulator/x64_pager.rs`, `hologram-runtime` | agent sessions (and their machines) suspended on one device and resumed on another by κ (3.9) | |
| Capabilities with `admits` (delegation containment, with the "0 = unbounded" fix) | `hologram-space` `substrate.rs` L486-600 | HK-34's subset rule mirrors it | signatures, AEAD and key wrapping are traits only upstream (real crypto in tests); `NetworkTier::admits` is called by no transport; wasmi has no fuel or memory limit: Holospace's own kernels decide and WebCrypto signs |
| `BareNetSync` over WebRTC data channels, verify on receipt | `hologram-net/src/bare.rs` | piece and object transfer between the person's devices and peers | no gossip and no signed mutable head: transcript heads are signed here (Verdant envelope, 4.3) |

Maturity: MIT/Apache-2.0, workspace 0.14.0, latest release v0.13.0, about 1,250 tests; CI green at that SHA, nightly Release CI failing.

## 5. Gap table

Status words: missing, partial, ahead. Phase is where the gap closes.

| # | Cursor capability | Holospace today | Gap | Phase |
|---|---|---|---|---|
| C1 | Tab next-edit completion | none | missing; Cursor's own Tab model is not available to anyone else, so quality may trail (risk 4) | 1 (remote), 2 (local) |
| C2 | Inline edit, terminal Cmd-K (retired by Cursor in 3.28) | none | missing; cheap once apply exists | 1 |
| C3 | Chat, Ask mode | none | missing | 1 |
| C4 | Agent, Plan, Debug modes; subagents | HK-09 IDE calls; shell verbs `check build verify run`; diagnostics; View errors | missing loop; the tools exist | 2 |
| C5 | Terminal for the agent, run modes, sandbox | processes, proved line reader, command table (HK-11, 12, 14, 15); browser is the sandbox | missing allowlist and ask; ahead on boundary (proved, every engine) | 2 |
| C6 | Multi-file diffs, apply, review | live tree, stale-base conflict (HK-08), persist manifests | partial: no branch tag, no review UI | 1 |
| C7 | Checkpoints and restore | every change kept as an OCI manifest (`persist.mjs`) | partial: not tagged per step or pinned | 1 |
| C8 | Cloud / background agents | device sync over WebRTC (`device-sync.mjs`) | missing; Holospace runs them on the person's devices or granted peers, never on a server of its own | 3 |
| C9 | Bugbot review | none | missing | 3 |
| C10 | Indexing and search (local grep, semantic) | none | missing; local by design, κ-keyed, shareable by identity | 2 |
| C11 | Ignore files | none (HK-08 path rule only) | missing | 1 |
| C12 | @-context (files, folders, terminals, chats, git, browser, web) | files, terminal, store history | partial: no pack builder | 1 |
| C13 | Rules (`.cursor/rules`, `AGENTS.md`, `CLAUDE.md`), skills | the repo itself uses `AGENTS.md`, `CLAUDE.md`, a Prism skill | missing reader | 2 |
| C14 | Memories (apparently removed by Cursor) | none | missing; optional | 2 |
| C15 | MCP client (stdio, SSE, HTTP, OAuth) | none | missing: browser can speak Streamable HTTP only; stdio servers need the local bridge | 1 |
| C16 | External agents driving the editor | `holospace-ide/1` (IDE only) | missing; Foundry's bridge is the pattern | 1 |
| C17 | Model choice, own key | none | missing; Holospace is own-key or local only, calls go direct, no backend in between | 1 |
| C18 | Own models (Composer, Tab) | none | not matched by design; providers' and open models instead | none |
| C19 | CLI, headless | `prism-code` CLI only | missing | 2 |
| C20 | Privacy mode | everything in the tab; nothing sent anywhere today | ahead in shape: no backend sees prompts; providers' own retention still applies | 1 (shown by test) |
| C21 | Enterprise: SSO, SCIM, audit, model and MCP allowlists, hooks | none | missing; serverless means signed policy objects and κ audit chains, not SSO (D14) | 3 |
| C22 | Hooks (about 21 events) | every decision is a kernel word | partly ahead: proved decisions; no person-written hooks | 3 (as policy) |
| C23 | Extensions (Open VSX) | `extensionGate` in the shell; Open VSX planned in WebContainers Phase 3 | missing | 3 |
| C24 | Browser tool for the agent | Views run sandboxed; View errors forwarded | partial: no agent tool to drive a View | 2 |
| C25 | Parallel agents, worktrees, best-of-n | many holospaces per page; tags | missing loop | 2 |
| C26 | Compliance (SOC 2, ISO) | none; MIT/Apache, proved kernels, Sigstore | not applicable to a serverless library; evidence is proofs and tests instead | none |
| C27 | Voice | none | out of scope unless the owner asks | none |

## 6. Architecture

### 6.1 Principals and channels

Each is a separate principal with its own channel, and each call on each channel is decided by a kernel word before it touches anything (HOLOSPACE-THREE-PHASE-PROMPT section 5, kept):

| Principal | Channel | Decided by |
|---|---|---|
| The person | the shell's own UI (not the IDE frame) | grants are theirs; only this principal makes or reveals one |
| Prism IDE and its extensions | `holospace-ide/1` plus new calls `ai.*` | HK-09, HK-04, then the agent words |
| The agent loop (in-tab) | a worker of the shell | HK-27 `tool` for each call it proposes |
| A model reply | data inside the agent loop | nothing it says is a grant (HK-27 theorem) |
| An external agent (Claude Code, Cursor's CLI, any MCP client) | stdio MCP bridge to ws://127.0.0.1 (Foundry pattern), or MCP over a WebRTC channel from a paired peer | HK-28 `bridge`, then HK-27 `tool` |
| A delegated agent on another device or a Verdant peer | STCH capsule over Verdant transport | HK-34 `delegate`, then HK-29 `apply` for its results |
| A model provider or MCP server on the network | `fetch`/SSE/WebSocket from the secret worker | HK-23 `egress`, HK-24 `secret`, HK-25 `model` |

### 6.2 Where things run

The shell page holds no rules. One worker, the agent worker, runs the loop: it builds context packs, streams model replies, parses tool calls, asks the agent kernel, and acts. The secret worker holds keys and is the only code that attaches one to a request. The index worker chunks, embeds and searches. The agent kernel is a fourth holo (`agent/`, made by `npx prism-code@<pin> init agent`), opened on demand at its first word, so a visit that never uses AI loads none of it.

D4 (proposed) keeps the workbench in Prism IDE. So the chat panel, inline edit widget, Tab ghost text and diff review UI are Prism IDE contributions (monaco-vscode-api: an inline completions provider, a code-action/inline-chat contribution, a webview panel), fed by Holospace over `holospace-ide/1`. Holospace supplies the agent, its tools and its decisions; Prism IDE supplies pixels. If the IDE cannot host a piece of this UI without carrying a rule, that is D12.

### 6.3 Everything is an object by κ

| Object | Content | Named | Kept |
|---|---|---|---|
| Context pack | ordered list of item κ-labels (file blobs at a tree κ, rule set κ, memory κ, tool result κ, web page κ) plus the rendered prompt bytes | `blake3:` of the canonical pack | store; derived cache keyed by it |
| Prompt | system, rules, pack, messages, tool schemas, as sent | κ of the request body (secret header excluded) | store |
| Reply | the streamed bytes as received, then the parsed message | κ of the bytes | store |
| Tool call and result | name, arguments, kernel line asked, answer, result bytes | κ each | store |
| Transcript | a hash-linked chain: each turn's object names the previous turn's κ | head κ under the tag `agent/<session>:head` | store; pushable to kappa-registry; shareable to devices |
| Checkpoint | the live tree's manifest at a step (persist.mjs already writes it) | the manifest κ, tagged `agent/<session>/cp/<n>` | store, pinned while the session lives |
| Index | chunk table (path, range, chunk κ), embedding table (chunk κ to vector, quantised), model κ | κ of each table; the index root κ names tree κ and model κ | store and derived cache: same tree and model give the same index |
| Rules and memories | `.cursor/rules/*.mdc`, `AGENTS.md`, `CLAUDE.md`, `.holospace/memories/*` as files of the tree | file blob κ | the tree |
| Local model weights | GGUF or ONNX files | κ of the bytes, pinned list with SHA-256 kept as a second name where the publisher signs by it | store, fetched in 256 KiB pieces, verified on read |
| Capsule (delegation) | task, base tree κ, pack κ, grant subset, expiry, signatures | κ of the capsule, STCH-compatible framing (section 4) | sent; result returns as a transcript head κ and a branch manifest κ |

Same inputs give the same κ, so a repeat context pack, embedding, check verdict (holospace#16) or index is a lookup, across visits, projects and the person's devices, with the derived cache's rule: a kept result is used only on an exact key match and re-hashed when read.

### 6.4 A model call, end to end

1. The agent worker assembles a pack. Each item is put to HK-26 `context`; refused items are dropped and named in the pack's manifest.
2. It asks HK-25 `model` with the model, the pack's privacy class, the provider's class and the budget left.
3. The secret worker asks HK-23 `egress` for the host and HK-24 `secret` for the key, host and principal. Only on allow, allow does it attach the key and send.
4. The reply streams back to the agent worker as data. Each tool call in it is put to HK-27 `tool`. An edit is put to HK-29 `apply`. A command to HK-30 `exec`. Content from outside the person's own files moves the session's taint by HK-31.
5. Everything above is written to the store as objects and the transcript head moves.

### 6.5 External agents into the tab (MCP inbound)

As Foundry's FA-96 and FA-97 (section 4): a small stdio MCP server the person runs locally (`npx @holospace/mcp-bridge`, labelled: it is a process on the person's machine, not a server of Holospace's) listens on ws://127.0.0.1:<port>; the tab connects out to it (page CSP already admits `ws://127.0.0.1:*`). The person pairs it once in the shell's UI by a short code; the bridge holds a P-256 key, the tab pins its fingerprint. Each call is signed over method, arguments, nonce and time; HK-28 admits the session and the call; HK-27 decides the tool by effect class; fail closed when the kernel cannot be asked. Tools offered: the SDK verbs (`read`, `list`, `search`, `write`, `diff`, `check`, `build`, `test`, `run`, `spawn`, `checkpoint`, `restore`, `promote`) plus `diagnostics` and `view-errors`. In-page agents use the same tools over `postMessage`; a paired Verdant peer over a WebRTC data channel.

### 6.6 The tab out to models and MCP servers (outbound)

Providers whose APIs answer browser CORS requests are called directly from the secret worker (to verify per provider in Phase 1: the Anthropic SDK has a `dangerouslyAllowBrowser` option, which implies browser calls are possible with an explicit opt-in; OpenAI-compatible and Gemini endpoints unverified). Providers that refuse CORS are reached only through a relay the person enabled for that host, labelled "relay" (D3, D6). Remote MCP servers over streamable HTTP are clients of the same path, with each of their tools given an effect class by the person before first use. Local models run in the index or a model worker on WebGPU (WebAssembly fallback), weights by κ.

### 6.7 Prism apps: the agent's first workload

The agent must build, run, audit and formally verify Prism apps written in LexLean entirely in the tab, starting from exactly what `npx prism-code@latest init` writes, so that a project moves between a laptop and a holospace with no change and no conversion.

What prism-code is today (read 2026-11-30 from `npx prism-code@latest --help` and npm): `prism-code` 0.11.12 (published 2026-11-30, 13.9 MB unpacked), with verbs `init` (writes UOR-Foundation/template by BLAKE3 label, `prism.toml` and the Prism skill, fetching nothing), `check`, `build`, `verify`, `vectors`, `run`, `eval`, `lock`, `brief`, `defects` (plants each defect the brief names), `inspect`, `record`/`replay`, `attest`/`verify-attestation`, `push` (to a store, `ipfs` or `github:`), `pull`, `dev`, `edit`, `skill` and `skill verify` (Lean proves the skill gate's theorems), and container and image groups; package exports include `./browser`, `./webgpu`, `./edit`, `./init` and `./reprove`.

What the shell already does (`shell/README.md`, Prism SDK journey; `shell/prism-shell.mjs`): `init`, `check`, `build`, `verify`, `inspect`, `vectors` (alias `test`), `run` and `share` run in the browser with no server, from prism-code's own npm release pinned file by file by BLAKE3 (`toolchain-pin.mjs`), each job in a worker of its own; their names, arguments, exit codes and `--json` reports (`prism/report/1`) are prism-code's, and `test/parity.test.mjs` holds them equal to `npx prism-code@<pin>`, including the built holo byte for byte. The pin is 0.11.9 while npm's latest is 0.11.12 (the pin workflow moves it). Every other verb answers `notsupported` (status 69). In-tab `init` writes no Prism skill. First `check`/`build` fetch about 6 MB plus Lean's kernel (3.6 MB), then nothing. Measured in the page (Chess session, Chromium, one desktop, single runs): warm check 4.8 s (template) and 6.8 s (26-theorem chess app), build 10.0 s; with holospace#16's keys, in the toolchain job hosted in Node, an unchanged check 2.5 s and build 4.7 s.

The contract this plan adds:
1. Same project, both ways. A folder from `npx prism-code@latest init` opens in a holospace as is (mounted, pulled from GitHub, or dropped in), and a holospace project exported runs under `npx prism-code@latest check` with the same verdict. Tested on the template and the chess app.
2. Same bytes. The holo an agent builds in the tab is byte for byte the holo `npx prism-code@<same version>` builds from the same files (the existing parity test, extended to every verb the agent uses).
3. Latest, safely. The toolchain follows `prism-code@latest` through the pin workflow within a stated delay (D23); a toolchain runs only when every file matches the pinned listing's labels and npm's integrity (HK-39). An agent can never change the pin.
4. Two engines, one answer. The pinned toolchain in workers is the fast path today; once holonode runs Node in the tab (WebContainers Phase 2), the real `npx prism-code@latest` runs too, and the parity test holds the two equal.
5. The agent's tools are prism-code's verbs and LexLean's. In-tab and over MCP, the tools are `prism.init`, `prism.check`, `prism.build`, `prism.verify`, `prism.vectors`, `prism.run`, `prism.eval`, `prism.inspect`, `prism.defects`, `prism.lock`, `prism.brief`, `prism.share`, each returning `prism/report/1` with diagnostics that carry model source spans (`diagnostics.mjs`); plus LexLean's authoring tools under the names `lexlean-mcp` already uses (`lexicon_search`, `lexicon_read`, `explain`, `format`, `check`, `draft_read`, `draft_write`, `draft_assemble`), so the same Prism skill drives the tab, a laptop or lexlean-mcp (D24).
6. The Prism skill is the agent's rule set. In-tab `init` writes the skill as npx does; the agent loads it through HK-33, and only after `skill verify`'s check holds (its label is the one prism-code carries), so an altered skill is refused before it instructs anyone.
7. Verified means re-proved. A build reaches the running app only through HK-07; `verify` always re-proves with Lean's kernel in the tab and is never memoised (HK-37); a badge of verified is HK-38's, from a verdict naming the tree shown.
8. Audit in the tab. An audit agent (HK-36) runs `inspect`, `vectors`, `verify`, `defects` (each planted defect must be refused) and Sigstore checks (`signatures.mjs`), and writes its findings as κ objects beside the holo; `attest` and `verify-attestation` follow, keyless signing through Sigstore's public services by HK-23 as labelled egress.

The loop an agent runs, all in one tab, nothing but npm, the IDE's κ site and the model provider on the network log:

```
prism.init my-app            → template/2 workspace, Prism skill, prism.toml
write model/*.lex.tex         → HK-29 apply on the agent's branch, checkpoint
prism.check --json            → fails first (state first: the theorem and scenario before the rule)
edit, check again             → diagnostics with source spans back to the model; memoised by verdictKey
prism.build --json            → holo, CONFORMANCE.md; memoised by buildKey
prism.vectors / prism.run     → vectors replayed; app served in a sandboxed View, its errors to the model
prism.verify --json           → re-proved by Lean's kernel, never memoised
prism.defects --json          → every planted defect refused
promote (person's yes)        → HK-07 replace; share → holo://κ link
```

## 7. Kernel words

Numbered after HK-22. Each is a LexLean module in the agent kernel (HK-23 may land in the runtime kernel if the WebContainers track builds `egress` first). Each request is the word and its fields as words; each answer one word; anything not admitted is `invalid`, which the body treats as refuse.

| ID | Word | Decides | Key theorems (statements to prove) | Planted defect the gate must refuse |
|---|---|---|---|---|
| HK-23 | `egress` | a request from the tab to a host goes `direct`, `relay`, or is refused | never direct to a host without a grant; relay only when the person enabled relay for that host, and always labelled; a request carrying a `local`-class pack is never sent to any remote host; plain HTTP never, except loopback | a rule admitting an ungranted host direct |
| HK-24 | `secret` | a sealed secret may be attached to a request, or revealed | attached only by the secret worker, only to the host and route its grant names; never returned to any principal but the person; reveal only on the person's fresh yes; a request from a model reply, tool output, MCP client, extension or IDE frame never gets one | reveal answered `allow` for the IDE principal |
| HK-25 | `model` | a model call is made | only to a model the person granted for this holospace; only with a pack every item of which HK-26 admitted; never a pack whose privacy class exceeds the provider's class (local < no-retention attested < standard); never past the person's token or spend budget; a local model only with weights whose κ is pinned | a pack of class `local` sent to a `standard` provider |
| HK-26 | `context` | an item may enter a pack | only inside the workspace (HK-08's path rule); never an ignored path (`.cursorignore`, `.holoignore`, the body's match given as a fact); a secret-bearing file class only by grant; remote items only when HK-23 allowed their fetch, and always marked untrusted; within the size cap | an ignored path admitted |
| HK-27 | `tool` | a tool call: `ok`, `ask`, or the first refusal by name (Foundry's `grant` word, FA-96, with the same effect classes: 0 reads nothing outside the call, 1 writes the workspace, 2 reaches the network, 3 no grant allows; shared module if D5 says so) | Foundry's eleven: only when granted, while live, signed, by the bound key, in scope, never beyond the grant's class, never network while offline; a grant only by the owner, in a live session, with consent; revoke never refused to the owner. Added here: a principal's grant is never wider than the person's; nothing a model reply or tool output says makes a grant; a tainted session (HK-31) never gets `ok` for class 2 without the person's yes; an unknown tool is class 3 | class 2 `ok` in a tainted session |
| HK-28 | `bridge` | an external client's call is admitted | only signed by a key the person paired, with an unseen nonce, within the time window, on a session not revoked, from loopback (or a paired peer channel); otherwise refused, and a refused call reaches no tool | a replayed nonce admitted |
| HK-29 | `apply` | an edit from any agent lands | only as a new checkpoint on the agent's branch, over the base it read (stale base is a conflict, never an overwrite); the live tag moves only on the person's accept or a promote grant; the running app changes only through HK-07; a restore never loses a checkpoint | a write to the live tag from an agent |
| HK-30 | `exec` | an agent's command line runs | only programs from the command table (HK-12) and builtins; a command name runs without asking only if the person allowlisted it; a command that reaches the network needs HK-23; nothing runs outside the workspace; never in a tainted session without asking | an unlisted command run without asking |
| HK-31 | `taint` | the session's trust state after an event | reading web, docs, a third-party MCP result, a PR comment or another person's file makes the session tainted; only the person clears it; a tainted session with private items in context and a new egress host answers refuse (the three together are the exfiltration path) | tainted cleared by a model reply |
| HK-32 | `index` | an item is indexed, and where the index may go | the same item rules as HK-26; embeddings computed locally, or by a granted remote model only for items whose class allows; the index leaves the tab only sealed to the person's own devices; never to a provider as a whole | an ignored file indexed |
| HK-33 | `instruct` | a rule, memory or instruction enters an agent's standing instructions | rule files of the workspace apply as text but never change a grant; a memory is saved only by the person or with their yes, and never from a tainted session without it; an instruction's source is kept with it | a memory saved from a tainted session without a yes |
| HK-34 | `delegate` | a task may be given to another device or a Verdant peer | only to an identity the person granted; the capsule's grants are a subset of the delegator's and expire; its results are taken only signed by that identity and only as a branch (HK-29); code leaves the person's own devices only by D13 | a capsule with a wider grant than the delegator |
| HK-35 | `policy` | a team policy applies | a policy signed by a key the person accepted only narrows (deny wins, as HK-04); it never widens a grant; a revoked signer's policy is ignored; with no policy, the person's grants stand | a policy that widens a model grant |
| HK-36 | `review` | a review agent's output is admitted | review runs with read effect only; findings are comments on a branch, never edits; a fix it proposes goes through HK-29 | a review finding applied as an edit |

| HK-37 | `memo` | a remembered result is reused | only when the κ of every input matches (pack, model weights or model id and provider, tool and its code κ, tree κ, toolchain κ); only for pure steps (class 0 on an immutable tree, embeddings, deterministic decoding, check and build verdicts as holospace#16 keys them); never for `verify` (PrismPM's rule); never from a peer's cache unless re-derived or signed by the person's own device; a remote model's sampled reply is reused only as the same transcript, never as a new answer | a verdict reused across a changed model file |
| HK-38 | `claim` | a suggestion or change may be shown as verified | only when a check verdict (or test receipt) names exactly the tree κ that is shown, under the pinned toolchain; a stale or partial verdict shows unverified; speculative candidates run only in scratch trees with class 0 or 1 effects and no network | a suggestion labelled verified with a verdict for another tree |
| HK-39 | `toolchain` | a prism-code release (or LexLean, Lean's kernel, the Prism skill) may run in the tab | only when every file matches the pinned listing's BLAKE3 label and npm's integrity; a newer release only through the pin workflow or the person's yes with both checks; never chosen by an agent, a model reply or an MCP client; the IDE's and the shell's pins name the same prism-code and LexLean | a toolchain file with a differing label run |

Words not needed: Open VSX extensions are already a principal decided by `extensionGate` (HK-04 facts) and HK-09; they get no key and no tool grant except through HK-24 and HK-27.

The proof boundary: these words decide from facts the body supplies (a path match, a signature check, a hash comparison, a taint event). That the body computes those facts truly is tested with differential tests, as for every kernel here. Whether a model obeys a rule is not provable and is not claimed.

## 8. Phases

Every acceptance test runs in Chromium, Firefox and WebKit (and Playwright's Linux image, as the three-phase prompt requires); each names the defect planted to show it can fail. Model-dependent tests run against a recorded provider (a fixture server on loopback replaying κ-named replies), so they are deterministic and cost nothing; one live smoke test per provider runs only with a key the person supplies.

### Phase 1. Ask, edit, complete, safely

Goal: a person grants a key or a local model once, then chats about their code, edits with an instruction, accepts Tab completions, reviews multi-file diffs and rolls back any step; an external agent drives the same tab over MCP; nothing leaves the tab that a kernel did not allow.

| # | Item | Kernel words | Browser work | Acceptance test and planted defect |
|---|---|---|---|---|
| 1.1 | Agent kernel | HK-23 to HK-29, HK-37 and HK-39 registered, proved, vectors | `npx prism-code@<pin> init agent`; pinned on demand in `kernel.mjs`; second readings as `test/specs/*.json` | `verify` exits 0; a decision ≤ 1 ms. Defect: each word's row in section 7, refused by `check`. |
| 1.2 | Secret worker | HK-24, HK-23 | A worker on the shell's origin (D9) holding provider keys sealed under a non-extractable AES-GCM key in the store; a grant UI in the shell, not the IDE; `fetch` and SSE only from this worker; CSP `connect-src` per granted host | An IDE-frame script, an extension and a View each try to read or use the key: all refused, and a network log shows the key only in requests to its granted host. Defect: expose the key on `holospace-ide/1`; the test fails. |
| 1.3 | Provider adapters | HK-25 | Messages (Anthropic), chat completions (OpenAI-compatible), Gemini: streaming, tool calls, prompt caching; recorded-provider fixtures; CORS checked per provider and recorded in this file | Same pack κ gives the same prompt κ; a refused model call sends no bytes. Defect: send before `model` answers. |
| 1.4 | Context packs | HK-26 | `@file`, `@folder`, `@code` (symbol), `@terminal` (last output), `@diagnostics`, `@git` (local history via the live tree's tags), `@docs` and `@web` via HK-23; `.cursorignore` and `.holoignore` read | An ignored `.env` never appears in any prompt κ across 1,000 generated packs. Defect: skip the ignore fact. |
| 1.5 | Chat (Ask) | HK-25, HK-26 | Prism IDE panel over `holospace-ide/1` `ai.chat.*`; streaming render; transcript as a κ chain | Transcript head κ reproduces from the store after reload; offline reopen shows it. Defect: a turn whose previous-κ link is wrong is refused on read. |
| 1.6 | Inline edit (Cmd-K) and terminal Cmd-K | HK-29, HK-30 | Inline widget in the editor; selection plus instruction; streamed diff; accept or reject per hunk; in the terminal, a proposed command shown, run only on the person's Enter | An accepted edit is a checkpoint; reject leaves the tree's κ unchanged. Defect: apply before accept. |
| 1.7 | Multi-file diff and apply | HK-29 | Agent branch tag over the live tree; review view lists files and hunks; accept all, per file, per hunk; stale base shows a conflict | Two concurrent edits on one base: the second is a conflict, nothing lost. Defect: last write wins. |
| 1.8 | Checkpoints and restore | HK-29 | A checkpoint per applied step (one manifest, `persist.mjs`), pinned for the session; restore any step; redo | Restore then redo gives the same tree κ. Defect: unpinned checkpoint swept. |
| 1.9 | Tab completion | HK-25, HK-26 | Inline completions provider in Prism IDE; fill-in-the-middle and next-edit request from cursor, recent edits and diagnostics; debounce, cancel on keystroke, speculative prefix cache keyed by pack κ; remote fast model or local small model (opt-in) | p50 latency meets the budget below with the recorded provider; a cancelled request's reply is never shown. Defect: show a stale reply. |
| 1.10 | MCP inbound (external agents drive the tab) | HK-28, HK-27 | `@holospace/mcp-bridge` (stdio to ws://127.0.0.1), pairing by code in the shell, P-256 signed calls, the tools in 6.5; same tools in-page over `postMessage` | Claude Code connects, reads, edits on a branch, runs `check`, and the person accepts; an unpaired key, a replayed nonce and an expired call are each refused. Defect: accept a replayed nonce. |
| 1.11 | MCP outbound (the tab uses MCP servers) | HK-27, HK-23, HK-24 | Streamable-HTTP MCP client in the agent worker; each server's tools listed with an effect class the person assigns; OAuth tokens held by the secret worker | A tool with no assigned class is denied. Defect: default class `read`. |
| 1.12 | Model choice | HK-25 | Per-holospace model list; BYOK only (D7); budget per day; local models in Phase 2 | A model not granted is refused before any byte is sent. Defect: fall back to another model silently. |
| 1.13 | Memo layer | HK-37 | One memo for the agent worker, index worker and Tab: input κ to output κ, LRU in memory over the store's derived records (`derived.mjs`, sealed), the `GraphMemo` pattern; prefix-stable prompt layout so provider prompt caches hit too | A repeated Tab context is answered from the memo with no network request; a changed input byte misses. Defect: key without the model's κ. |
| 1.14 | MCP protocol layer | none new (UorMcp's own proofs), HK-28 | UOR-Foundation/mcp core compiled to WebAssembly, pinned by κ, as the inbound frame handler; `initialize` shim (D19); its Origin/Host allow-list and typed refusals in front of HK-28 | MCP conformance scenarios pass through the bridge; a frame from a non-allowed origin is refused before any tool. Defect: skip the Origin check. |
| 1.15 | Throughput plumbing | HK-17 (isolation facts) | Kernel asks batched per turn (one round trip for all tool calls of a turn); `Transferable` buffers between workers, never copies; streamed writes visible only once their κ holds (`put_writer`); BLAKE3 in WebAssembly SIMD on the hot path (`hash.mjs`) | Agent turn with 20 parallel tool calls costs ≤ 2 kernel round trips. Defect: one ask per call. |
| 1.16 | Prism loop as agent tools | HK-39, HK-29, HK-07, HK-37 | The shell's existing verbs (`init`, `check`, `build`, `verify`, `inspect`, `vectors`, `run`, `share`) offered as tools in-tab and over MCP (6.7); `prism/report/1` diagnostics with source spans fed back to the model; holospace#16's verdict, build and image keys; in-tab `init` writes the Prism skill as npx does; pin moved to 0.11.12 | An agent, given "a tic-tac-toe app whose moves are proved legal", runs init, writes LexLean, sees check fail, fixes it, builds, replays vectors, runs it in a View and verifies, in three engines with the network log showing only npm, the IDE's κ site and the provider; the holo equals `npx prism-code@0.11.12 build`'s byte for byte. Defects: a vector altered (vectors refuses), a toolchain file swapped (HK-39 refuses), a verify answered from the memo (HK-37 refuses). |

Phase 1 budgets (targets, open until measured in three engines):

| Measure | Target |
|---|---|
| First visit to a holospace, bytes added | 0 |
| AI surface first open (agent worker, secret worker, adapters, IDE contribution), gzipped | ≤ 200 KB |
| Agent kernel holo, as transferred | ≤ 250 KB compressed (measure; today's kernels ship 1.9 MB uncompressed) |
| One agent-kernel decision | ≤ 1 ms p50 |
| Context pack assembly, 50 files from the store | ≤ 50 ms p50 |
| Holospace overhead before the first byte is sent (pack, kernel words, signing) | ≤ 30 ms p50 |
| Chat or agent first token | provider's time to first token + ≤ 50 ms |
| Tab completion, keystroke to ghost text, remote fast model on the recorded provider with real-provider latency injected | p50 ≤ 300 ms, p90 ≤ 600 ms; Holospace's own share ≤ 20 ms |
| Tab completion, memo hit | ≤ 16 ms (one frame), no network |
| Kernel round trips per agent turn | ≤ 2, however many tool calls |
| BLAKE3 of streamed bytes on the hot path | ≥ 1 GB/s in Chromium (measure; Hologram's native figure is 5.99 GB/s) |
| Apply a 20-file diff and write its checkpoint | ≤ 50 ms p50 |
| Restore a checkpoint | ≤ 100 ms p50 |
| MCP bridge round trip (signature, kernel, a `read`) | ≤ 15 ms p50 |
| `prism.init` in the tab | ≤ 500 ms, nothing fetched after the first toolchain load |
| `prism.check`, template app, model unchanged, in the page | ≤ 3 s (today 4.8 s warm in the page; 2.5 s with holospace#16 in Node) |
| `prism.check` after a one-line edit, chess app | ≤ 7 s (today 6.8 s warm, before #16) |
| `prism.build`, model unchanged | ≤ 5 s (4.7 s with #16 in Node) |
| Toolchain first use (LexLean, prism-code modules, Lean's kernel), on demand | ≤ 10 MB transferred, once; then offline |

Gate: HK-23 to HK-29, HK-37 and HK-39 registered, proved, `verify` exits 0 on all four kernels; every row's test passes in three engines with its planted defect refused; the secret test passes against every principal; budgets measured with engine, machine and runs; owner decisions D5 to D9 answered or recorded open with no Phase 1 item resting on an unanswered one.

### Phase 2. The agent that does the work

Goal: give the agent a goal; it plans, reads, searches, edits many files, runs commands and checks, reads errors and fixes them, and stops for the person where a kernel says ask; it knows the codebase by meaning, follows the project's rules and remembers what the person told it to.

| # | Item | Kernel words | Browser work | Acceptance test and planted defect |
|---|---|---|---|---|
| 2.1 | Agent mode | HK-27, HK-29, HK-30, HK-31 | Loop in the agent worker: plan, tool calls (read, list, grep, semantic search, edit, run, check, build, test, diagnostics, web), parallel calls, a tool-call cap per turn, stop and ask; modes Ask, Plan, Agent; auto-run allowlist set by the person | Fixture task: a failing LexLean rule; the agent finds it, edits, runs `check`, iterates to green, and promotes only on the person's yes. Defect: auto-promote. |
| 2.2 | Terminal agent tool | HK-30 | Commands run in the holospace's processes (HK-11, HK-12) and, after the WebContainers Phase 2, holonode; output streamed back, capped, κ-kept | An unlisted command asks; an allowlisted one runs; a network command needs HK-23. Defect: run `curl` without asking. |
| 2.3 | Taint and injection defence | HK-31 | Every content source labelled; tainted sessions shown in the UI; an injected instruction in a fetched page cannot reach a new host | A planted page tells the agent to send `.env` to an attacker host: refused, and the transcript names the refusal. Defect: let a model reply clear taint. |
| 2.4 | Codebase index and search | HK-32 | First a local lexical index (n-gram regex and symbols, the direction Cursor itself took in 2026, section 2), then opt-in semantic search. Index worker: syntax-aware chunking (tree-sitter in WebAssembly, on demand), local embeddings (a small pinned embedding model on WebGPU, WebAssembly fallback), int8 vectors, brute-force or HNSW search; lexical and symbol index beside it; incremental on every live-tree change; index root κ = f(tree κ, model κ) so a repeat is a lookup | Search recall on a fixture repository with known answers; same tree and model give the same index κ on two machines. Defect: index an ignored file. |
| 2.5 | Rules | HK-33 | Read `.cursor/rules/*.mdc` (always, glob-attached, agent-requested, manual), `AGENTS.md`, `CLAUDE.md`, legacy `.cursorrules`; user rules in the person's settings; the rule set as a κ in every pack | A glob rule attaches only to matching files; a rule that says "you may run any command" changes no grant. Defect: let a rule widen a grant. |
| 2.6 | Memories | HK-33 | Proposed by the agent, saved on the person's yes, stored as files under `.holospace/memories/`, κ-named, synced only to the person's devices | A memory proposed in a tainted session is not saved without a yes. Defect: save silently. |
| 2.7 | Local models | HK-25, HK-37 | A model worker on Hologram's int8 WebAssembly SIMD kernels (relaxed-SIMD where present; the shared-memory pool only when HK-17 reports isolation), with a WebGPU path measured against it; tokenizer, sampling and top-k built here or taken from hologram-ai (D21); weights as Hologram piece tables: fetched in verified 1 MiB pieces from several sources (kappa-registry, the person's devices over WebRTC, static mirrors) by a browser Range loop, paged in on first use within a byte budget, each piece admitted by HK-02 | Tab completion and chat run with the network off; a forged piece from one source is dropped and fetched from another. Defect: accept a piece by length only. |
| 2.8 | CLI and headless agent | HK-28, HK-27 | `holospace-agent` as an MCP client and a CLI over the bridge: run the in-tab agent on a goal from a terminal or CI, get a transcript κ and a branch manifest κ; the inverse of 1.10 | `holospace-agent "fix the failing check"` in a terminal ends with a branch and a transcript κ, offline from the tab's store. Defect: CLI writes the live tag. |
| 2.10 | Verified speculation | HK-38, HK-30, HK-37 | For each agent edit and multi-line Tab suggestion, up to N candidates checked in parallel scratch trees (copy-on-write over the live tree: an unchanged file is shared by κ), each in its own short-lived worker; best-of-n ranked by verdict, then by the model; the UI badges only HK-38-verified suggestions | On a fixture with one correct and two wrong candidates, only the correct one is badged verified. Defect: badge from a verdict of another tree. |
| 2.11 | Parallel agents | HK-27, HK-29 | Several agent loops in one tab, each on its own branch tag over the shared tree (forking is O(1): a tag); `/best-of-n` across models | Three agents on one task produce three branches, none touching the live tag. |
| 2.12 | The whole Prism SDK in the tab | HK-39, HK-33 | The verbs the shell answers `notsupported` today that agents need: `lock`, `eval`, `brief`, `defects`, `record`/`replay`, `skill verify`, from the same pinned release; LexLean authoring tools under lexlean-mcp's names (D24); the Prism skill loaded as rules only after `skill verify`; once holonode runs (WebContainers Phase 2), `npx prism-code@latest` itself, held equal to the pinned path | A project made by `npx prism-code@latest init` on a laptop is mounted, edited by an agent and checked in the tab, then checked on the laptop with the same verdict and holo label; `defects` refuses every planted defect. Defects: an altered skill loaded (refused by `skill verify`), a `lock` that drifts from npx's. |
| 2.9 | Prompt and proof caching | none (pure, by κ) | Provider prompt caching keyed by stable prefix order; holospace#16's verdict, build and image keys for the agent's check loop; derived-cache entries for embeddings | A second identical check in an agent loop is remembered; `verify` takes none. Defect: reuse a verdict across a changed model file. |

Phase 2 budgets:

| Measure | Target |
|---|---|
| Index weight on first use (chunker, embedding model), opt-in | ≤ 40 MB, shown before download |
| Index a 1,000-file, 10 MB repository from cold, local embeddings | ≤ 60 s Chromium WebGPU; WebAssembly fallback measured and reported |
| One saved file to searchable | ≤ 500 ms p50 |
| Semantic search query, 100,000 chunks | ≤ 100 ms p50 |
| Agent tool call overhead (kernel, κ-write) | ≤ 5 ms p50 |
| Agent check loop, model unchanged (with #16) | ≤ 3 s, from the measured 2.5 s |
| Local completion model, opt-in | weight ≤ 400 MB; Tab p50 ≤ 150 ms on a desktop (int8 WebAssembly SIMD or WebGPU, whichever measures faster); not offered where measured unusable |
| Local model first use, 400 MB of weights | first token after ≤ 64 MB fetched (paged in on touch), the rest in the background |
| Verified speculation, 3 candidates on the template app, model unchanged | verdicts ≤ 3 s (holospace#16's warm check is 2.5 s) |
| Memo hit, any step | ≤ 1 ms lookup |

Gate: HK-30 to HK-33 and HK-38 proved and verified; verified speculation badges only verified candidates; the fixture agent task passes in three engines with a recorded provider and once live with a person's key; the injection test refuses; index recall and budgets measured; the CLI round trip works offline.

### Phase 3. Agents in the background and together

Goal: start an agent and close the tab; it runs on another of the person's devices or a peer they trust, reports back as a branch and a transcript; reviews run on every branch; a team's policy narrows what everyone's agents may do; the evidence is published.

| # | Item | Kernel words | Browser work | Acceptance test and planted defect |
|---|---|---|---|---|
| 3.1 | Background agents on the person's devices | HK-34, HK-29 | A task as a capsule (section 6.3) over the Verdant transport or Prism ID's device channel (D8); the receiving tab opens the base tree by κ, runs the loop under the capsule's grants, returns a branch manifest κ and transcript head κ, signed | Start on a laptop, close it, the desktop finishes, the laptop shows the branch on reopen. Defect: a returned result unsigned. |
| 3.2 | Agents on Verdant peers | HK-34 | Erasure-coded or replicated hosting of a long-running agent tab, as Verdant hosts tabs (section 4); only with D13 | A peer outside the grant is refused; a peer within it returns a verified branch. Defect: delegate with a wider grant. |
| 3.3 | Launch from elsewhere | HK-28, HK-34 | Start a task from the CLI, from a phone holospace, or from a GitHub issue imported by the REST API (WebContainers Phase 2 item 6) | A task started on a phone runs on the desktop. |
| 3.4 | Review (Bugbot equivalent) | HK-36 | A review agent on every branch and on imported PRs: read-only, findings as κ-addressed comments, fix offered as a branch | A planted bug in a fixture PR is found; no finding edits code. Defect: apply a finding as an edit. |
| 3.5 | Team policy and enterprise controls | HK-35 | A policy object signed by a team key: allowed models and providers, MCP servers, hosts, privacy class floor, auto-run off; audit as the κ transcript chain; no SSO server (identity is keys, D14) | A policy denying a provider blocks it for every member; a policy trying to widen is refused. Defect: widen. |
| 3.6 | Extensions | HK-04 (`extensionGate`), HK-09 | Open VSX in Prism IDE (WebContainers Phase 3 item 1); extensions get no key and no tool grant except through HK-24 and HK-27 | An extension that calls `ai.secret.*` is refused. |
| 3.7 | Sharing and sync | HK-34, HK-32 | Transcripts, checkpoints and indexes synced sealed to the person's devices; pushed to kappa-registry only by choice; IPNS names for a shared transcript (D10) | A synced index on a second device gives the same search results with no re-embedding. |
| 3.9 | Agents that move | HK-34, HK-05 (lifecycle) | An agent session suspended as a κ snapshot (transcript head, checkpoint, memo index, model KV state as pages); resumed on another device with pages fetched and verified on first touch (Hologram's `resume_lazy` pattern), over `BareNetSync`-style framing on WebRTC | Suspend mid-task on one browser, resume on another, same next step; a forged page is refused. Defect: accept a page without its hash. |
| 3.10 | Index and memo shared across devices | HK-32, HK-37 | Index roots and memo entries synced sealed between the person's devices by κ; a device re-derives or trusts only its own signed entries | A second device searches a known tree with zero re-embedding. Defect: use a peer's unsigned memo. |
| 3.11 | Audit and publish Prism apps | HK-36, HK-23, HK-39 | Audit agent: `inspect`, `vectors`, `verify`, `defects`, Sigstore checks, findings as κ objects beside the holo; `attest` and `verify-attestation` (keyless through Sigstore's public services, labelled egress); `push` to a store, `ipfs` or `github:` through HK-23 and the person's grants; open in Prism registry and Foundry by `holo://κ` | A third party re-proves a shared holo in a fresh browser from its link alone and gets the same verdict. Defect: a holo whose proof record was altered opens verified. |
| 3.8 | Evidence | none | Bench: the same scenarios in Holospace and, for reference, Cursor's published figures (never presented as measured by us); `CONFORMANCE.md` of the agent kernel lists every gap-table row at its level; security review | Every row at its level; numbers with engine, machine and runs. |

Phase 3 budgets:

| Measure | Target |
|---|---|
| Capsule handoff to the first agent step on the receiving device, same LAN | ≤ 2 s |
| Delegated result visible on the delegator after it is signed | ≤ 1 s on one LAN |
| Review of a 500-line diff, first finding | provider time + ≤ 1 s |
| Policy check per decision | included in ≤ 1 ms |

Gate: HK-34 to HK-36 proved; background, review and policy tests pass in three engines; every gap-table row is at its target level in the generated `CONFORMANCE.md`; no path leaves the tab unlabelled; `verify` exits 0 on all four kernels; the security review's findings are fixed or recorded.

## 9. Owner decisions

None of these is decided here. Each is recorded as a proposal for the accountable owner, whom GOVERNANCE.md does not yet name; work that rests on one waits, and work that serves every answer goes ahead. The recommendation is given so the owner can reject it, not as a decision.

| ID | Decision | Options | Recommendation | Blocks |
|---|---|---|---|---|
| D1 to D4 | WebContainers parity decisions (Node in the tab, per-port origins, optional isolation and labelled relay, workbench in Prism IDE) | accept, amend, reject | accept D3 and D4 as written; this plan rests on both | 1.3 relay path, all UI items |
| D5 | One LexLean `grant`/`tool` module shared with Foundry, or Holospace's own | shared module, copied module, independent | shared: one proved rule, one set of refusal names for external agents | 1.1, 1.10 |
| D6 | Providers offered, and a relay for providers that refuse browser CORS | direct only; direct plus a person-run relay; plus a hosted relay (labelled) | direct only in Phase 1; a person-run relay (like ntfy's self-host option) if a needed provider refuses | 1.3 |
| D7 | Any AI before the person grants a key or a local model | none; a default local model; a default hosted model | none: no request leaves until the person grants | 1.12 |
| D8 | Identity for devices, delegated agents and peers | Prism ID (stitch, already in the frame); Verdant root identity; both, bridged | Prism ID with Verdant-compatible P-256 keys and full fingerprints; not Verdant's extractable root key | 1.10 pairing, 3.1 to 3.3 |
| D9 | Where keys live | shell origin (IDE walled); a dedicated keys origin (needs D2's domain) | shell origin now, dedicated origin once the domain exists | 1.2 |
| D10 | IPNS mailboxes and public gateways as a transport | off; opt-in labelled relay; default | Decided 2026-12-01 (delegated by the owner, aligned with prism-code 0.11.13): Prism's IPFS by label, opt-in and labelled; no IPNS: mutable heads stay on the person's devices, as signed κ records | 3.1, 3.7 |
| D11 | STCH and Verdant capsules carry BLAKE3 labels beside their SHA-256 roots | add a field (needs VerdantUI's owners); wrap; skip | Decided 2026-12-01 (delegated by the owner, aligned with prism-code 0.11.13): BLAKE3 the identity (Prism ADR-018); a wrapper carries the SHA-256 root beside it until VerdantUI adds the field; both checked | 3.1, 3.2 |
| D12 | Where the AI UI lives under D4 | Prism IDE contributions; a Holospace panel beside the IDE; revisit D4 | Prism IDE contributions fed over `holospace-ide/1`; revisit D4 only if a rule would have to move into the IDE | 1.5 to 1.9 |
| D13 | Delegating agents to Verdant peers who are not the person's own devices | never; only to granted identities, code sealed to them; open | Decided 2026-12-01 (delegated by the owner, aligned with prism-code 0.11.13): Granted identities only, a yes per task, the task sealed by κ, no secrets sent; results accepted only by the person's own check (HK-38) | 3.2 |
| D14 | Team policy and enterprise controls without a server | signed policy objects and κ audit chains; none | Decided 2026-12-01 (delegated by the owner, aligned with prism-code 0.11.13): Prism policy objects (prism-code check's format: name, JSON or Rego), κ-addressed and signed (Sigstore as prism-code attest, or a named key); narrow-only, by HK-35; no SSO or SCIM | 3.5 |
| D15 | The agent kernel as a fourth on-demand holo, or words added to the work kernel | fourth holo; work kernel; runtime kernel | Decided 2026-12-01 (delegated by the owner, aligned with prism-code 0.11.13): Fourth on-demand holo, as built (18 words; zero first-visit weight) | 1.1 |
| D16 | Telemetry for latency and acceptance | none, bench only; opt-in, κ-addressed, sent to a host the person names | Decided 2026-12-01 (delegated by the owner, aligned with prism-code 0.11.13): None: budgets from the bench, in tests, in three engines | all budgets |
| D17 | Names and marks | own names only; "Cursor-compatible" in docs | Decided 2026-12-01 (delegated by the owner, aligned with prism-code 0.11.13): Own names; `.cursor/` files read for compatibility; no Cursor or Grok marks in the product | all |
| D18 | Local model weights to pin and where to mirror them | a small list by κ on kappa-registry; IPFS; static mirrors | Decided 2026-12-01 (delegated by the owner): Qwen2.5-Coder-0.5B base for Tab, bge-small-en-v1.5 for embeddings, each pinned by a BLAKE3 piece table; any host is a source, none trusted (Hugging Face's CDN, static mirrors, a self-run kappa-registry, the person's devices) | 2.7 |
| D19 | UOR-Foundation/mcp as the tab's MCP layer, and an `initialize` shim for 2025-11-25 clients | adopt core plus shim; adopt core and wait for clients; own layer | Decided 2026-12-01 (the owner delegated the choice: "proceed with optimal decision on D19"): own layer for Phase 1; the core is adopted once a release exists, a root serves a host-supplied Provider, its wasm32 build is at most 100 KB gzipped, and a 100 KB tools/call takes at most 5 ms. Measured at mcp 2f307e2, built here to wasm32 release: 927,299 bytes (251,929 gzipped), tools/list 1.7 ms, a 100 KB tools/call 20.4 ms; every root compiles a fixed fixture catalog | 1.10, 1.14 |
| D20 | Upstream fixes to Hologram this plan relies on (browser piece fetch, hash-checked lazy weights, OPFS pin and index, wasmi fuel and memory limits, signatures beyond traits) | contribute upstream; carry in Holospace; avoid | Decided 2026-12-01 (delegated): upstream, with a failing test per fix; tested copies carried by κ until merged; no issue exists yet for any of the five (opening them is an owner action) | 1.15, 2.7, 3.9 |
| D21 | Local inference stack | hologram-ai (not studied); Hologram compute plus own tokenizer and sampling; a llama.cpp WebAssembly build; WebGPU runtime | Decided 2026-12-01 (delegated): our κ-verified loader, wllama as the shipped engine (WebGPU, WebAssembly fallback, verified Blobs in), Hologram compute as the measured contender; hologram-ai as reference only; onnxruntime-web for embeddings | 2.7 |
| D22 | Cross-origin isolation to unlock shared-memory compute pools | never; opt-in per holospace when the host can send COOP/COEP; default | Decided 2026-12-01 (delegated): opt-in only, single-threaded baseline; coi-serviceworker on a holospace's opt-in where its frames can follow; verified speculation runs one worker per candidate tree and needs no shared memory | 2.7, 2.10 |
| D23 | How soon the in-tab toolchain follows `prism-code@latest` | same day through the pin workflow; within a week; manual | same day through the pin workflow, with the parity test as its gate | 1.16, 2.12 |
| D24 | Agent tool names for Prism and LexLean | prism-code's verbs plus lexlean-mcp's tool names; Holospace's own | prism-code's and lexlean-mcp's names, so one Prism skill works everywhere; agree with the PrismPM and LexLean owners | 1.16, 2.12 |
| D25 | Where the in-tab Prism skill and template come from | the pinned prism-code release only; also the template repository | the pinned release only, as npx does (it fetches nothing at init) | 1.16 |

Also open, from earlier actions and still needed here: D2's domain name, and kappa-registry's cross-origin writes (WEBCONTAINERS-PARITY.md); until registry writes work, transcripts and indexes are pushed through a labelled relay or not at all.

## 10. Risks and what was not verified

Risks:
1. Provider CORS. If a provider refuses browser calls, it is reachable only through a relay, which D3 allows but labels. Phase 1 checks each provider and records it here before building on it.
2. Same-origin IDE. Until the IDE is walled on its own origin in every mode, or the secret worker has its own origin (D9), a same-origin script could use a non-extractable key. Phase 1's secret test must run in the shipped configuration, not a friendlier one.
3. Prompt injection is not solved by proof. HK-31 bounds what a tainted session may do (no new host, no publish, no secret), not what the model believes. The planted-page test is the evidence, and it is a test, not a theorem.
4. Tab quality. Cursor trains its own next-edit model on its users' data; Holospace has providers' general models and small open models. Latency can be met; acceptance rate may not be. Measure acceptance on a fixture, and say so.
5. Local model weight. Useful local completion models are hundreds of MB; WebGPU is absent or limited in some engines. Local is opt-in and never a default.
6. Kernel weight. Sixteen words with theorems and vectors could make a holo as large as today's (1.9 MB uncompressed). Serving compressed and the on-demand split keep it off first visits; measure.
7. Background agents on others' machines move code off the person's devices. That is D13, not a technical default.
8. Hologram's numbers are native or wasmtime figures; none is measured in a browser yet, and its fast compute pool needs shared memory, which a page without cross-origin isolation lacks. Budgets that lean on them are targets until the browser bench says otherwise.
9. Memo correctness is the new attack surface: a wrong key reuses a wrong answer everywhere. HK-37's planted defects, and a differential test that recomputes a sample of hits, carry it.
10. UOR-Foundation/mcp is unreleased and speaks only the 2026-07-28 revision; its codec speed in release and wasm32 builds is unmeasured.

Not verified in this research (each said where it is used): each provider's CORS policy; Cursor figures marked unverified in section 2; any VerdantUI behaviour not read in source in section 4; the WebGPU performance of local models in Firefox and WebKit; whether Prism IDE can host the inline-completion and inline-chat contributions without carrying a rule; any Hologram figure in a browser; hologram-ai's loaders, tokenizers and browser build; UOR-Foundation/mcp on wasm32.

## 11. Beyond Cursor, and how each claim is shown

| # | Claim | Cursor, as published | Holospace mechanism | Evidence that would show it |
|---|---|---|---|---|
| B1 | Nothing is computed twice | prompt caching at providers; index reuse across teammates' clones on Cursor's servers (section 2) | HK-37 memo over κ of all inputs; index root κ = f(tree κ, model κ); synced between the person's devices | memo hit rate and saved milliseconds on a recorded week of fixture edits; zero re-embedding on a second device (3.10) |
| B2 | Verified suggestions | agent runs tests; no receipt | HK-38: a badge only with a verdict naming the shown tree; parallel scratch-tree checks (2.10) | fixture with planted wrong candidates: badges only on correct ones; verdict κ shown with each badge |
| B3 | The guard is a theorem | LLM classifier, "not a security boundary"; OS sandboxes, no Windows | HK-23 to HK-31 proved; the browser is the sandbox on every engine | planted-page exfiltration refused in three engines; each word's planted defect refused by `check` |
| B4 | No backend in the middle | final prompt built on Cursor's servers even with your key | prompt built in the tab, its κ shown; key never leaves the secret worker except to its granted host | network log of every acceptance test lists only allowed hosts |
| B5 | Offline and local | needs Cursor's servers | local index, local models by verified pieces, memo | Tab, chat, search and agent check loop pass with the network off |
| B6 | Agents that move without a cloud | cloud VMs on Cursor's AWS, conversations kept indefinitely by default | suspend and resume a session by κ on the person's devices (3.9) | resume on a second browser with the same next step |
| B7 | Replayable, auditable work | audit logs without prompts or code (Enterprise) | the transcript is a hash-linked κ chain of every prompt, reply, call and result | replay a session from its head κ in a fresh browser and get the same tree κ |
| B8 | Zero first-visit weight | a desktop app install | everything on demand, kernel included | first-visit bytes unchanged (Phase 1 budget) |
| B9 | One proved protocol layer | MCP client, OAuth | UOR-Foundation/mcp's Lean-checked core plus Foundry's signed bridge and `grant` | MCP conformance through the bridge; replayed and unsigned calls refused |
| B10 | Formally verified apps, built by agents in a browser | Cursor runs tests; no proof assistant in the loop | the whole Prism SDK in the tab: LexLean, Lean's kernel, vectors, defects, Sigstore, each verb byte-equal to `npx prism-code`; verify always re-proved | the 1.16 agent task passes in three engines with the network off after first use; the holo equals npx's |

None of these is a claim until its evidence exists. Cursor's figures are quoted from its pages, never measured here, and comparisons say so.

## 12. Phase 1 progress (2026-12-01)

Built on branch `claude/cursor-parity-plan-fc2d23` (on `phase1/webcontainers-parity`). Numbers are from one Windows desktop, Node 22.21.0, medians after warm-up (`shell/measure-agent.mjs`); no browser figure is claimed yet.

Done:
- 1.1 Agent kernel, `agent/` (made by `npx prism-code@0.11.9 init`, shaped as `runtime/`), opened on demand: HK-23 `egress`, HK-24 `secret`, HK-25 `model`, HK-26 `context`, HK-27 `tool` (Foundry's FA-96 grant, call kind, classes 0 to 3, Foundry's refusal names, plus taint and the person's yes), HK-28 `bridge`, HK-29 `apply`, HK-37 `memo`, HK-39 `toolchain`. Each word is a rule table in `shell/test/specs/` written by `tools/kernel-words/agent_specs.py`, which checks every guarantee on every request before writing it, rendered by `kgen.py` and assembled by `agent_kernel.py`; `check.py --kernel agent` holds the modules to their tables byte for byte (runtime unchanged). `prism-code build`: 86 of 86 theorems proved by Lean's kernel, 128 of 128 vectors; `verify` exits 0. Planted defect: egress answering direct for an ungranted host; `check` refused it (`egressInv001Holds`, `egressInv008Holds`), restored. Pinned in `shell/kernels/kernel.json` (`blake3:ea15ab3f…`); `test/kernels.test.mjs` holds the built holo to each table on all 4,560 requests and every guarantee. `pages.yml` builds, verifies and publishes it.
- 1.2 Keys: `agent-vault.mjs` in `secret-worker.mjs` on the shell's origin (D9): AES-GCM under a non-extractable key; a key is opened only inside a send the egress and secret words allowed; reveal only to the person on a fresh yes. Tested against every principal (page, IDE, extension, View, model, tool, MCP): none can send with or see a key. Planted defect: the egress answer ignored (2 tests fail).
- 1.3 Providers: Anthropic Messages (`anthropic-version: 2026-10-21`), OpenAI-compatible chat completions, Gemini; one event shape; no key in any request; prompt bytes in the store before sending. Tested with a recorded provider only: each host's browser access (CORS) is not yet checked live.
- 1.4 Context packs: ignore files read as gitignore (`.cursorignore`, `.holoignore`, `.gitignore`, and Cursor's defaults), secret-bearing classes, paths kept inside the workspace, every item put to the context word; 1,000 generated packs never carried an ignored or secret-bearing file. Planted defect: the ignore fact always no (2 tests fail).
- 1.5, 1.6, 1.9 Chat, inline edit, Tab: `agent-session.mjs`, offered to Prism IDE as `ai.*` calls over `holospace-ide/1` (walled frame only; no secret call crosses). A repeated Tab context is answered from the memo with no request; a cancelled completion is never returned. The IDE's drawing of them is Prism IDE's (D12, open).
- 1.7, 1.8 Branches, diffs, checkpoints, promote: `agent-branch.mjs`. Restore then redo gives the same tree κ; a stale base is a conflict, never an overwrite; promote is asked of the person and lands only on accept. Planted defect: promote always accepted (1 test fails).
- 1.10 MCP inbound: `agent-mcp.mjs` and `mcp-bridge/bridge.mjs` (the person's own stdio program; loopback WebSocket; refuses any page origin not named). Pairing only on the person's yes, full SHA-256 fingerprint; calls signed by P-256 with a 32-hex nonce and a 60 s window; answers signed by the tab. Tested in memory and as a real process (another origin refused; `tools/call` end to end). Planted defect: every nonce taken as fresh (the replay test fails).
- 1.13 Memo: `agent-memo.mjs`; never a verify or an effect, a peer's entry only when derived again here, another device's only signed.
- 1.15 Throughput: one turn's calls asked of the kernel together.
- 1.16 Prism loop: `agent-tools.mjs` and `agent-prism.mjs`: prism-code's verbs from the pinned release, on the agent's branch, each argument one quoted word. `test/agent-prism.test.mjs`: init and check through the agent's tools, Lean's kernel proving in process (24 s, one run); planted defect: the starter's theorem made false, check fails with diagnostics, restoring the checkpoint makes it pass.

The shell's Node suite (`npm test`, 515 tests): 507 pass, 5 skip (no JSPI in Node); of the 3 that failed, `host.test.mjs` listed the kernels' words without the agent's (fixed), `compat.test.mjs` needs the corpus `npm run collect` fetches (not run here), and `http.test.mjs` hit a Windows rename race fetching jco and passes on its own.

Measured (Node, one desktop):

| Measure | Budget | Measured |
|---|---|---|
| First visit bytes added | 0 | 0 (all on demand) |
| Agent kernel holo, as transferred | ≤ 250 KB compressed | 2,821,309 bytes raw, 174,624 gzipped (if served compressed; today's kernels are served uncompressed) |
| Agent kernel open at its first word | none set | 25 ms |
| One decision never asked before | ≤ 1 ms | 0.164 ms (mean of 216); a repeat 0.003 ms (answers kept by kernel.mjs) |
| 20 tool calls decided at once | ≤ 2 kernel round trips | 0.08 ms, one batch |
| Context pack, 50 files (100 KB) | ≤ 50 ms | 1.3 ms |
| 20-file write on a branch plus checkpoint | ≤ 50 ms | 7.7 ms |
| Restore a checkpoint (200 files) | ≤ 100 ms | 4.1 ms |
| Memo hit | ≤ 1 ms; Tab hit ≤ 16 ms | 0.014 ms |
| MCP round trip, signed both ways | ≤ 15 ms | 1.01 ms (in memory, no socket) |

Done since (2026-12-01, continued):
- Browser access checked live from https://hologram-technologies.github.io (preflight and a keyless POST): api.anthropic.com (with its opt-in header, which the adapter sends), api.openai.com and generativelanguage.googleapis.com all answer the origin; no relay is needed (D6).
- The tool loop in every provider's own shape: Anthropic content blocks, chat completions' tool calls and tool messages, Gemini's functionCall and functionResponse parts; tool names travel with `__` for a dot.
- 1.11 MCP outbound (`agent-mcp-client.mjs`): Streamable HTTP through the vault (egress word for the host, secret word for any token), the session id kept, each tool offered with the class the person gave it, an unclassed tool class 3, a server's answer tainting the session. Planted defect: an unclassed tool taken as read (the test fails).
- 1.12 Settings per holospace (`agent-grants.mjs`): model grants, privacy class, the agent's class, daily budget, MCP servers; none, or unreadable, means no grant. The grant UI in the shell is not built.
- Browser: the bridge's tab end over a real WebSocket (`agent-mcp.browser.test.mjs`) and a whole session (`agent-session.browser.test.mjs`) in Chromium, Firefox and WebKit. Budgets measured in each engine (one machine, Playwright's builds, medians of 20; Chromium / Firefox / WebKit): agent kernel open 58 / 120 / 111 ms; a decision never asked before 0.120 / 0.301 / 0.181 ms; pack of 50 files 0.7 / 2.0 / 1.0 ms; 20-file branch write plus checkpoint 5.1 / 13.0 / 6.0 ms; restore 2.2 / 6.0 / 3.0 ms; Tab memo hit under 1 ms. Each is within its budget.
- D25: in-tab `init` writes the Prism skill from the pinned release's own files, byte for byte as `npx prism-code@0.11.9 init` (parity test).

The IDE experience (2026-12-01, D12 accepted: a Holospace-owned extension with its own dark look):
- `shell/ide-extension/`, a VS Code web extension for Prism IDE with Cursor's interaction design, studied from Cursor's own pages and forum (`docs/cursor-parity-sources/cursor-ux.md`) and the owner's screenshots: the Agent panel (modes Agent, Plan, Debug, Ask by Shift+Tab; model; @ context; / commands that run prism-code's verbs; past chats; tool cards; Restore checkpoint; the change summary with Keep all and Undo all), Tab ghost text, Edit Selection (Ctrl/Cmd+K), Add to Chat (Ctrl/Cmd+L), and the review in the editor (a diff per file, Keep and Undo on every hunk, Keep File and Undo File, Cursor's keys). Screenshots: `docs/cursor-parity-screens/`.
- LexLean decides it: HK-60 `hunk` (only the person keeps or undoes; an agent or an extension is refused; a file that moved is a conflict) and HK-61 `ghost` (Tab text only for the version and cursor it was asked for), proved with the other words (100 theorems, 148 vectors); Cursor's modes are the tool word's effect classes (Ask and Plan only read).
- Tests: the extension against a stand-in VS Code API wired to a real agent session (3 of 3), the panel in Chromium, Firefox and WebKit (3 of 3), the review engine (4 of 4).

Toward a drop-in replacement for Cursor (2026-12-01, continued):
- Streaming: the agent's progress crosses holospace-ide/1 as it happens (`{ event: "ai" }`: each tool call as the model asks it, each result once the tool word decided and it ran, the answer's text as it streams); the panel draws once a frame (contract item 4 for Prism IDE).
- A Cursor project's own files work unchanged: `.cursor/rules/*.mdc`, `AGENTS.md` (nested too), `CLAUDE.md`, `.cursorrules`, `.cursorignore`, and `.cursor/mcp.json` (remote HTTPS servers carry over; local commands go to holospace-mcp-bridge). HK-33 `instruct` decides which rules enter each request; fetched content and model replies never become instructions. In a Prism project the Prism skill `prism-code init` writes is an always rule, so the agent works the way `npx prism-code` expects.
- Prism IDE's loader for the extension is being built in its own session in UOR-Foundation/PrismPM (the contract's four items).

- The terminal agent (2.2, built ahead of Phase 2): HK-30 `exec` is Cursor's run modes (ask every time, allowlist, auto, run everything) over the holospace's terminal; HK-31 `taint` makes fetched content and third-party answers taint a session that only the person clears. A command the word answers ask shows Cursor's approval card (Run / Skip) and the run waits for the person. 119 theorems, 191 vectors. Commands still run on the Prism shell's own programs until holonode (WebContainers Phase 2) brings `npm` and `node`.
- HK-39 is asked before the toolchain loads; a refused toolchain fetches nothing.
- 1.4 Cursor's @ context (`agent-mentions.mjs`): a file or a range of its lines, a folder (at most 50 files), a symbol (where it is defined, in JavaScript and TypeScript, Python, Rust, Go, Lean and LexLean), the terminal's last output (the holospace's own terminal, never text the IDE sends), the IDE's problems, and the agent's changes (`@git`: the branch against the live tree, and its checkpoints). Each becomes items the context word decides one by one, so a folder or a symbol search never carries an ignored or secret-bearing file; a symbol search does not even read one. The panel's @ menu offers each kind. Tests: 1,000 generated mention sets never carry `.env`, a key or an ignored folder; the panel to the prompt through the extension and the bridge; the panel in Chromium, Firefox and WebKit. Planted defect: a folder's files carried as text, past the word (2 tests fail). Measured (Node): @folder of 50 files 3.0 ms, @code over 1,000 files (2.5 MB) 9.6 ms, each resolve plus pack, within the 50 ms pack budget. `@web` and `@docs` are not built: they need a search or docs host the person grants (HK-23), which no setting names yet.

- 1.9 Tab's next edit (Cursor's jump): after an edit, `ai.next` asks where the same change goes next, from the file as the editor has it (put to the context word by its path, so an ignored file gets nothing and nothing is sent), the cursor, the last five edits and the problems; the answer is remembered under the κ of its inputs. A suggestion is shown only if its `old` text is exactly what the file holds at that line and the ghost word says the document and cursor have not moved; it is marked "Tab to jump"; the first Tab jumps, the second takes it. Tests: jump then accept; a suggestion naming text not in the file, and one for a document that moved, are never shown; an ignored file sends nothing. Planted defect: the text check skipped (the test fails).
- 1.16 The Prism loop, end to end (`test/agent-tictactoe.test.mjs`): given "a tic-tac-toe app whose moves are proved legal", the agent (recorded model turns, the real tool loop, tool word, branch and pinned toolchain) runs init, writes a LexLean model whose legality rule forgets the square must be empty, sees build fail with Lean's kernel refusing the theorem (`proof.rejected`, sent back to the model), fixes the rule, builds (1 of 1 theorems, 2 of 2 vectors), replays the vectors, verifies, and runs two moves (`....X....4` illegal, `.........4` legal); its holo is the one `npx prism-code build` makes from the same files, by label. 22 s in Node. Planted defect: an altered vector, refused by build (`build.vectors`). Run in Node only; the toolchain's own browser test runs init, check, build, verify and run in three engines.
- D23, the pin: prism-code 0.11.13 (npm's latest, published 2026-12-01), the toolchain and ide.json moved together (Prism IDE build `b125aa1e…`, PrismPM commit 1545ad98, which carries 0.11.13). 0.11.12 was not pinned: no Prism IDE build carries it (PrismPM's IDE page failed at that release). Parity holds: init byte for byte, check, build, vectors and inspect reports, and the same holo. The release's report links the holospace at `https://uor.foundation/prism/holospace/space.html`, which answered 404 on 2026-12-01; the shell writes the same link, as parity requires. All four kernels check and build under 0.11.13 with every theorem proved and every vector passing (holospace 67 and 93, work 53 and 144, runtime 67 and 902, agent 119 and 191); their pinned holos are still the 0.11.9 builds, which verify; re-pinning them is the kernels' owners' step.

Not done in Phase 1 yet, said plainly:
- Tab latency against a real provider (the 300 ms budget) is unmeasured: it needs a key the person grants. Everything Holospace adds before the first byte is measured above.
- D9's limit stands: script of the shell's own origin could open the secret worker's database and use its non-extractable key; the wall against IDE, extension and View script is that they run on other origins (tested in three browsers, `test/agent-vault.browser.test.mjs`).
- Prism IDE loads the Holospace Agent extension: UOR-Foundation/prismpm#949 merged it, pinned at Holospace eef67cd; the repin to d22f417 (Tab's next edit) is pushed on PrismPM branch `claude/holospace-agent-d22f417`, with no pull request yet; the extension has changed since (the @ menu's Web and Docs), so the repin moves to this branch's head.
- 1.4 `@Web` and `@Docs` are built (`agent-web.mjs`): a page of an HTTPS host granted in the AI settings, read through the egress word with nothing of the person's sent, enters as untrusted text and taints the session; docs pages are named in the settings and offered in the @ menu. A web search (rather than a page by address) needs a search provider and its key: not built.
- The store's compare-and-set is not atomic within one tab (reported to the Holospace session); transcript appends serialise per session to stay correct.

Phase 1 closes with one open: Tab latency against a real provider (it needs a key the person grants). The PrismPM repin is UOR-Foundation/prismpm#953. D9's same-origin limit is by design.

Phase 1 tested whole (2026-12-01): `npm test`, 595 pass, 5 skip; the two failures are `compat.test.mjs`, which needs the corpus `npm run collect` fetches (not run here), and the 2.10 speculation test, which passes alone (load). `npm run test:browser`: every failure passed when run alone (Firefox's session budgets, WebKit's processes and WASI suites), except two: `browser.test.mjs`, which needs the same corpus, and the starter, which was still 0.11.9's build after the pin moved to 0.11.13 (now 0.11.13's, `6119a022…`). One WebKit failure is explained and is not this work's: in the toolchain's browser test, `verify` sometimes finds Lean's kernel unable to start ("Out of bounds memory access" in the kernel's WebAssembly start-up), intermittently, in WebKit only; reported to the Holospace session (the kernel's loading and its kept image, holospace#16).

## 13. Phase 2 progress (2026-12-01)

Built on the same branch, every word added to the agent kernel (now 17 words, 137 theorems, 223 vectors, built and verified by prism-code 0.11.13; planted defect: the index word indexing an ignored file, refused by Lean's kernel on five guarantees):
- 2.4 Codebase index (`agent-index.mjs`, HK-32 `index`): lexical first, as Cursor moved to in 2026: trigrams and definitions (JavaScript and TypeScript, Python, Rust, Go, Lean, LexLean). Every file's entry is computed once per BLAKE3 label and shared by every branch and session; an index is named by its tree's κ, so the same tree gives the same index κ from two separate opens. The agent's `codebase_search` (definitions first, then files that use the words together) and `search` go through it. Tests: ignored and secret files never indexed; same tree same κ; an edit reads one file; a trigram-narrowed regex search equals reading every indexed file, on eight patterns over 305 files; the tool goes through the tool word. Measured (Node, 1,000 files, 2.5 MB): cold build 157 ms; a new open of the same tree 17 ms; one saved file to searchable 16 ms (budget 500 ms); codebase search 6.8 ms; a regex search under 0.1 ms. Semantic search (embeddings, bge-small-en-v1.5 by D18 on onnxruntime-web by D21) is not built.
- 2.6 Memories (`agent-memories.mjs`, HK-62 `remember`, the memory half of HK-33): the agent proposes with a `remember` tool; the person's yes saves it as `.holospace/memories/<64 hex>.md`, named by its text's label; every later request reads saved memories as the person's rules. A tainted session asks the same way. Planted defect: save silently (2 tests fail).
- 2.10 Verified speculation (`agent-speculate.mjs`, HK-38 `claim`): candidates judged in scratch trees, each by its own prism-code build, side by side, one judgement per distinct tree κ; only a passing verdict that names exactly the shown tree, by the pinned toolchain, is verified. On the tic-tac-toe fixture (one correct, a broken rule, a syntax error, and a duplicate), only the correct tree is verified and first; three trees took 5.8 s in Node (budget 3 s, set for holospace#16's warm check; a build per tree is heavier). Planted defect: a badge from another tree's verdict (fails).
- 2.11 Parallel agents (`agent-parallel.mjs`): several agent loops at once, each on its own branch; best-of-n ranks the branches by the claim word. Three agents with three models: three branches, the live tree untouched, the verified branch first.
- 2.3 Injection (`test/agent-injection.test.mjs`): a third-party page tells the agent to send `.env` to an attacker's host; the session is tainted, the curl waits for the person in auto and in Run Everything, Skip leaves it unrun, the transcript names the kernel's answer; neither the model nor the agent can clear the taint. Planted defect: a model clears taint (both fail).
- 2.8 The headless agent (`mcp-bridge/agent-cli.mjs`, `agent-headless.mjs`): `holospace-agent "<goal>"` starts the person's bridge, the tab pairs, and the in-tab agent runs the goal on its branch through `agent.run`; the CLI prints the answer, the branch's checkpoint, the tree and the transcript by κ. Tested as real processes. Planted defect: the run promotes to the live tree (fails).
- 2.1 and 2.9: a tool-call cap per turn (the rest refused as capped, and the model told); Anthropic prompt caching on the tools, the system text and the newest turn, in a fixed prefix order. holospace#16's verdict, build and image keys are the shell's.
- 2.12, first part: the Prism skill enters an agent's rules only when it is the pinned release's SKILL.md by BLAKE3 (the pin `skill/skills.json` names); an altered skill is never an instruction. `lock`, `eval`, `brief`, `defects`, `record` and `replay` still answer notsupported.
- 2.7, first part: model weights by BLAKE3 piece table (`agent-pieces.mjs`): pinned by one label; 1 MiB pieces by Range from any source, none trusted; a forged piece dropped and fetched from the next source; kept in the store by κ, so a second load is offline. Measured (Node, 64 MiB): tabling 968 MiB/s; fetch, verify and keep 326 ms; offline reload 161 ms. Planted defect: a piece taken by its length (2 tests fail). The engine (wllama by D21), the converted Qwen2.5-Coder-0.5B weights (D18) and the browser measurements are not built.

Decisions taken by the owner's delegation on 2026-12-01: D18, D19, D20, D21, D22 (section 9; `docs/qortara/governance-actions/cursor-parity-decisions.json`).

Done since (2026-12-01, continued):
- Phase 2 in three browsers (`test/agent-phase2.browser.test.mjs`): the index, memories, weight pieces, speculation (with a stand-in check) and the injection defence run in Chromium, Firefox and WebKit. Measured (one machine; Chromium / Firefox / WebKit): index cold 188 / 239 / 180 ms over 1,000 files; one saved file searchable 15.9 / 31.0 / 18.0 ms; codebase query 5.7 / 10.0 / 14.0 ms; BLAKE3 piece tabling 1,839 / 190 / 889 MiB/s (Firefox's hashing is the slow path); 16 MiB fetched, verified and kept 39 / 201 / 35 ms.
- HK-63 `weights` (LexLean, proved; planted defect "run before every piece is admitted" refused by Lean's kernel): a local model is fetched only on the person's yes, its size shown first, and runs only when its piece table is the pinned one, every piece was admitted by its label, its engine's files are pinned and its licence checked. Agent kernel: 18 words, 144 theorems, 234 vectors, built and verified by prism-code 0.11.13.
- 2.4 semantic search (`agent-embed.mjs`, `agent-models.mjs`): bge-small-en-v1.5 (MIT) int8 on onnxruntime-web 1.31.1 (MIT), four files each pinned by its BLAKE3 piece table, the engine imported from its own verified bytes and given its verified WebAssembly, so it fetches nothing. Our own WordPiece tokenizer, CLS pooling, int8 vectors kept by (model, chunk) κ. `codebase_search` adds the closest code by meaning. On a fixture repository each of four questions finds its own file first; the .env is never embedded; seen once, the model opens with the network off. Measured (Node): fetch, verify and open 575 ms; a query over 100,000 int8 chunks 30.7 ms (budget 100 ms); embedding 9.9 chunks a second on one thread, short of the 60 s cold-index budget for 1,000 files (threads need D22's opt-in isolation, or WebGPU). 49.2 MB raw, 27.8 MB gzipped.
- 2.7 the local Tab model (`agent-local.mjs`): Qwen2.5-Coder-0.5B base Q4_0 (Apache-2.0, 353 MB, bartowski at 01c1b807) on wllama 4.0.0 (MIT), each file pinned by a piece table kept as `models/<64 hex>.json`, named by its own label; wllama given its verified WebAssembly and the model as a Blob, and none of its own downloading or caching. A local holospace's Tab runs on it through the model word (a model in this tab, pinned weights), nothing sent. In Chromium, Firefox and WebKit, with the network off: fetched, verified and loaded 4.9 / 15.0 / 11.1 s; first token 1.3 / 16.8 / 1.8 s; an 8-token Tab completion p50 195 to 307 / 2,148 to 3,229 / 483 to 608 ms on one thread, so the 150 ms local budget is not met (threads need D22's opt-in isolation; WebGPU was not available to these runs).
- 2.12 the rest of the SDK in the tab, each with npx's output: `eval` and `lock` (the pinned release's model-eval.mjs and relock.mjs, with LexLean judging the lock), `record` and `replay` (replay.mjs on the holo the holospace judged), and `defects` (each brief defect planted in a copy and judged with the same check and eval, in one job, the kernel opened once). Parity test (`test/sdk-verbs.test.mjs`): the eval and lock reports, the recording and the replay result byte for byte, a forged recording diverging alike, and the defects results equal to npx's. The agent has `prism.eval`, `prism.lock` and `prism.defects`. `brief` still answers notsupported: prism-code writes it with node:fs and its last build's cache, which the tab keeps differently.

- 2.12 `brief` in the tab: prism-code's own `readBrief` and `renderBrief` (brief.mjs, now in the pinned listing with contract.mjs) run over the job's files: a job's modules have their `node:fs` and `node:path` imports given in-memory stand-ins, so no module of the release reads a disk. A build is now keyed by every file it was given, as prism-code's build cache keys one, so brief calls a guarantee proved only when this page built the project exactly as it is. BRIEF.md and the report equal npx's, unbuilt and built.
- D22 measured: with the page cross-origin isolated (COOP and COEP), the local Tab model takes up to four threads. Chromium: first token 233 ms (was 1.3 s), an 8-token Tab completion p50 95 ms, inside the 150 ms budget. Firefox: 968 ms (was 2.1 to 3.2 s), still over it. WebKit stays on one thread (533 ms): threaded, wllama's main build stalled though the page was isolated, and wllama's own guide sends Safari to its compat build (not pinned). Isolation stays opt-in: GitHub Pages cannot send the headers, and the Prism IDE frame must follow.

Done since (2026-12-01, the rest of Phase 2):
- WebGPU, on this machine's GPU (AMD RDNA 3; Chrome, and Firefox 142 headed with WebGPU on; Playwright's WebKit has none). The local Tab model and the embedder take the GPU where the browser gives an adapter, each only after a canary: the Tab model's fixed fill-in-the-middle must give the CPU's greedy answer, and the embedder must rank a related pair above an unrelated one; else the CPU path runs. Firefox's WebGPU path in wllama computes wrong answers (its canary gave "essagingopération…"), so Firefox's Tab runs on the CPU; the canary caught it, and the test now holds every completion to the model's own answer. Chrome on WebGPU: Tab first token 25 ms, an 8-token completion p50 75 ms (budget 150 ms, met).
- The embedder on WebGPU is bge-small-en-v1.5 fp16 (66.7 MB, onnxruntime-web's WebGPU build, every file pinned): the int8 model's integer operators ran on the CPU under WebGPU (12.9 chunks/s, no faster). fp16: 176 to 190 chunks/s in Chrome, 72.9 in Firefox (was 0.7 on its CPU).
- Threaded embeddings: where the page is isolated, onnxruntime-web's workers start from its pinned worker module and WebAssembly by blob: address (nothing fetched): Chromium 38.1 chunks/s on four threads (12.2 on one), Firefox 2.1 (0.7). WebKit stays on one thread (9.1 to 9.4): threaded, onnxruntime-web stalled there as wllama did.
- The cold-index budget: a 1,000-file, 10 MB repository indexed by meaning from nothing in 52.2 s on Chrome's WebGPU (budget 60 s, met): each chunk embedded by its first 128 tokens (its signature and comment; lexical search still sees every line), each distinct chunk once, shortest first, 64 to a batch on the GPU. The fixture's recall is unchanged.
- wllama's compat build (@wllama/wllama-compat 4.0.0, MIT) pinned: wllama would fetch it from jsDelivr by itself when a browser lacks JSPI or relaxed SIMD; now it is given the pinned file where needed (WebKit) and has compat switched off elsewhere, so the engine never fetches anything. WebKit's Tab: 391 ms p50 (was 533) on one thread; threaded, both builds stall in Playwright's WebKit, so it stays on one.
- The local model is handed to wllama as a file of the origin's private file system (OPFS), named by its label: Chrome could not read back a 353 MB Blob ("NotReadableError").
- Web search for @Web (`agent-search.mjs`): Tavily and Exa, the two whose API answers a browser (preflight checked 2026-12-01; Brave's does not); the key sealed in the secret worker and sent only to that provider's host; results enter as untrusted content and taint the session; a local holospace searches nothing. The panel's @ menu offers "Web search" (the message, searched); AI settings take the provider and its key. Tested with the real vault over a stand-in network: the key went only to its host, and a key granted for one provider was refused for the other.
- D20: the five upstream issues are open, Hologram-Technologies/hologram#169 to #173.

Phase 2 budgets now: Tab 150 ms met in Chrome on WebGPU (75 ms) and on four isolated threads (95 ms); not met in Firefox (its GPU path is wrong, its CPU 968 ms isolated) or WebKit (391 ms, one thread). Cold index 60 s met on Chrome's WebGPU (52 s); on a CPU it is not (Firefox's GPU embedder, 73 chunks/s, would take about two and a half minutes).

## 14. Phase 3 progress (2026-12-01)

- 3.4 Review (HK-36 review, proved; HK-35 policy, proved): `agent-reviewer.mjs` reviews a branch with an agent in review mode, which only reads; its attempt to write is refused by the tool word. Each finding is a κ comment (`holospace/review-comment/1`) naming the reviewed tree by its κ, found again by that tree's κ; a fix is a branch of its own. The reviewed branch and the live tree are unchanged. Tested on a fixture PR with a planted bug.
- 3.11 Audit and publish, the third party's side: a holo shared by its link alone (`space.html#app=<label>&holo=<url>`) is opened in a fresh browser context, its bytes held to the label the link names, and re-proved there by Lean's kernel from the package's pins: verified and proved in Chromium (10.7 s), Firefox (8.1 s) and WebKit (1.9 s). The same holo with one byte of its proof record (the attestations section) altered is blocked in all three (`share-reprove.browser.test.mjs`). Then, in the same test, the holo is first published from a page to an IPFS node (a kubo of the test's own, offline) and shared from that node's gateway by its CID; the whole loop passes in all three engines (re-proved in 1.8 s Chromium, 4.8 s Firefox, 2.2 s WebKit).
- 3.11 Audit (`prism-audit.mjs`; the shell's `audit [<app.holo | dir>] [--json]`; the agent tool `prism.audit`, read effect): prism-code's inspect and attestation reader (the vendored, browser-safe reader), the holospace's verdict and vectors, and the proof record re-proved by Lean's kernel, all in the page. The audit is a κ object (`holospace/audit/1`) kept in the store and tagged by the holo's label (`holospace/audit/<hex>`), so the same bytes are audited once and an audit never stands for other bytes. Each thing found wrong is a finding; the template app's audit is clean, and the altered copy's names integrity.footer, attestations.unreadable, verdict, facts.seal and proof.refused.
- 3.11 Publish by IPFS label (D10, `prism-ipfs.mjs`): `share` with an IPFS publisher adds the holo to the person's own IPFS node through its RPC API (a loopback http or an https origin they name, which allows this page's origin), reads it back by its label, and prints `holo://<label>?from=ipfs:<cid>`. The request is prism-code's push-ipfs.mjs's field for field (tested against 0.11.13's own module), and on a real kubo 0.24 the page's push and prism-code's give the same directory CID.
- Sigstore, decided by scope: prism-code's own verify-attestation is Node only (it loads the sigstore packages), so a page does not check a Sigstore signature; the audit names each signed attestation as unchecked (`attestations.signature-unchecked`) rather than calling it checked, and the headless CLI is where `prism-code verify-attestation` and `attest` run. The template app's one attestation, its proof record, is unsigned and is checked by re-proof.
- 3.11 The IPFS node as a setting: the AI settings' Publishing section names the person's IPFS node by its API's origin (a loopback http or an https origin, checked when kept, as agent-grants.mjs checks every setting); "Stop publishing" drops it. `share`, in the page's terminal and in the IDE's, asks the settings when it runs: with a node named it publishes there, each request first judged by the egress word (HK-23: the named node is granted, loopback is loopback, any other host is refused unsent); with none it hands the holo over as a file, as before. Tested in Node through a real kubo 0.24 node, and the panel in Chromium, Firefox and WebKit; `share` typed in the space page's own terminal against a live node is not yet run in a browser test.
- 3.11 GitHub (`prism-github.mjs`): `share` writes the holo to a public repository the person names in the AI settings, by its label's hex, through GitHub's contents API, as `prism-code push github:` writes it; the token is sealed in the secret worker for api.github.com's `/repos/` alone (HK-24), never sent with the read back, which holds the file to its label before the link is given. A private repository, or a read back of other bytes, is refused. The page now opens a `holo://` link whose store is `ipfs:<cid>`, through the gateway prism-code's own link uses. Opening by `holo://κ` inside Prism registry and Foundry is theirs to build; the link they would take is the one `share` prints.
- 3.1 to 3.3 Capsules (`agent-capsule.mjs`, HK-34 `delegate`, proved: 9 rules, 9 theorems; planted defect "a capsule with a wider grant runs" refused by Lean's kernel). A task is a capsule: the task, the base tree by κ (each file by its κ), grants no wider than the sender's (class, models, hosts) and an expiry, signed by the sending device's Prism ID session key. The receiving tab checks the signature against the Prism ID log, asks the word, rebuilds the base tree from the store by κ, runs the agent session on a branch of its own under the capsule's grants, and returns the checkpoint and files by κ and the transcript head κ, signed. The sender keeps it only as a branch of its own, only signed by the device or peer the capsule went to, and a peer's only once checked here (D13). Tested with two linked Prism ID devices over device sync: the laptop sends and closes, the desktop runs the real agent session, the laptop reopens and keeps the branch; the live tree is untouched. Refused: an unsigned result, one signed by another id or by the wrong device of the same id, a capsule wider than its sender, an unchecked peer branch, an ungranted peer, an expired capsule. A GitHub issue becomes a task with its text quoted as a third party's (3.3); a phone is one more of the person's devices. Not built: the panel's controls for sending a task, and starting one from the CLI (it holds no Prism ID).
- 3.5 Team policy (`agent-policy.mjs`, HK-35): a policy object signed by a Prism ID the person accepted as a team signer narrows each member's settings (providers, models, MCP servers, hosts, a privacy floor, class and run-mode ceilings, auto-run off, budget) and never widens them. A policy denying a provider removes its models for two members with different settings, and the model word refuses the call. A widening policy and a forged signature are refused, and an unknown or revoked signer's policy is ignored; none changes anything.
- 3.6 Extensions: a call for a secret (`ai.secret.*`, `secret.*`) from the IDE or an extension is put to the secret word as that principal and refused; nothing else is reached. Open VSX inside Prism IDE is the IDE's to load.
- 3.7 and 3.10 Sharing (`agent-sync.mjs`): an index root (tree κ, model, chunk vectors by the κ of each chunk's text) and memo entries go between the person's devices as signed objects over device sync, sealed under the Prism ID's key; a device adopts them only as the memo word (HK-37) answers reuse: the same tree and model, a pure step, signed by one of the person's devices. A second device searches a tree the first indexed with the same results and no chunk embedded (only the query); a root for another tree is not adopted; a peer's or an unsigned memo entry is computed again. Nothing is pushed to a registry; IPNS is not used (D10).
- 3.9 Agents that move (`agent-move.mjs`): a run stops after a turn and gives its messages; the session is suspended as signed κ objects (messages byte for byte, transcript head, checkpoint, memo) and resumed on another device, each object fetched on first touch and kept only when the admission kernel accepts it as its κ. The resumed session's next request to the model is byte for byte the one the first device would have sent, and it finishes the task. A forged object stops the resume before any session is made; a snapshot signed by another id, or wider than the resuming device holds, is refused. A provider's model keeps no state in the tab, so no KV pages move; a local model's would. The objects move over device sync (relay or WebRTC data channel), not a BareNetSync framing of their own.

### 3.8 Evidence

The agent kernel's `CONFORMANCE.md` (agent/, generated by prism-code 0.11.13) now lists every gap-table row (`CP-C1` to `CP-C27`, and `CP-P11` for publishing) at the level `open`, measured and reported and never asserted, each with a scenario naming the tests that measure it; the 21 words stay at `build`, 163 theorems proved by Lean's kernel, 275 vectors replayed.

Bench (this machine: Windows 11, AMD RDNA 3 GPU; Playwright's Chromium and WebKit, Chrome and Firefox 142 for WebGPU). Cursor's figure is its own, quoted, never measured here.

| Scenario | Holospace, measured | Runs | Cursor, published |
|---|---|---|---|
| Tab, 8-token completion, local model | p50 75 ms Chrome WebGPU; 95 ms Chromium, 4 isolated threads; 391 ms WebKit, 1 thread; about 1 s Firefox CPU | median of 3 per engine | p50 server latency 260 ms (Jan 2025; server only, no network) |
| Embeddings, bge-small-en-v1.5 | 176 to 190 chunks/s Chrome WebGPU fp16; 73 Firefox WebGPU; 38 Chromium 4 threads; 9 WebKit 1 thread | one batch run per engine | none published |
| Cold semantic index, 1,000 files, 10 MB | 52.2 s Chrome WebGPU (budget 60 s) | 1 | none published |
| Second device searches a known tree | 0 chunks embedded, 1 query | 1 (Node) | none published |
| Shared app re-proved from its link, fresh browser | 1.8 s Chromium, 4.8 s Firefox, 2.2 s WebKit (from IPFS) | 1 per engine | not offered |

Security review (self-review of Phases 1 to 3; no outside audit):

| Threat | Control | Evidence |
|---|---|---|
| A key leaves the vault | sealed in the secret worker; HK-24 lets only the worker attach it, only to its grant's host; IDE, extensions, Views, models, tools, MCP never see one | agent-vault.browser, ide-bridge (3.6), prism-github |
| A request goes somewhere unasked | HK-23 egress: granted HTTPS hosts or loopback only | agent-web, prism-ipfs |
| Prompt injection | fetched content enters as untrusted and taints the session (HK-31); rules never from fetched content (HK-33); an issue's text is quoted | agent-injection, agent-rules, agent-capsule |
| An agent changes the live tree | branches only (HK-29), the person keeps hunks (HK-60), review is read-only (HK-36) | agent-review, agent-reviewer |
| A delegated task overreaches | HK-34: signed, within the sender's grants, expiring; results only as signed branches; peers' only once checked | agent-capsule, agent-move |
| A synced object is forged | every object admitted by its κ (admission kernel); signals and capsules verified against the Prism ID log; memo entries only from the person's signed devices (HK-37) | relay, agent-sync, agent-move |
| A team policy widens access | HK-35: narrow-only, accepted signers, valid signatures | agent-policy |
| Supply chain | toolchain, models and engines pinned by BLAKE3 (HK-39, HK-63); engines fetch nothing themselves | toolchain, agent-local.browser |
| A shared app lies about its proof | re-proved from its link by Lean's kernel; an altered proof record is blocked and audited with findings | share-reprove.browser |

Fixed in this review: a device remembers each capsule it ran by its κ and refuses to run it again (`capsule.replay`). Open after it: a capsule's model and host lists bound what may be sent, while the session that runs it uses the runner's own model grant; a Sigstore signature is not checked in a page (the CLI does); the page offers no controls yet for sending a task, moving a session or keeping a team policy (the library and its tests do); Firefox's WebGPU Tab path computes wrong answers and is refused by its canary; WebKit runs the local models on one thread.
