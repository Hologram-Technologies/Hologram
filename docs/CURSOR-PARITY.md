# Cursor parity

2026-11-30. Status: proposed, research and planning only; nothing here is built. The prompt that drives it is `cursor-parity-prompt.md` at the repository root.

It rests on decisions D1 to D4, which are proposals awaiting the accountable owner (`docs/qortara/governance-actions/webcontainers-parity-decisions.json`; GOVERNANCE.md names no owner). Everything that rests on them is conditional, and section 9 names the further decisions, D5 to D18, that belong to the owner.

## 1. Answer

Cursor is a desktop editor whose intelligence runs on Cursor's servers: every request, even with the person's own key, passes through Cursor's backend, and its index lives there (section 2). Holospace can deliver the same capabilities with the opposite shape: the agent loop, index, checkpoints and transcripts live in the tab, named by BLAKE3 κ-labels; the only things that leave are calls to a model provider or peer the person chose, each decided by a proved kernel word.

The work is one new on-demand kernel (the agent kernel, a fourth holo, words HK-23 to HK-36), a secret worker that holds keys no page script can read, an agent loop and context builder in a worker, a κ-addressed index, an MCP bridge on Foundry's pattern for external agents, and Verdant-compatible delegation for background agents.

Phase 1: ask, edit, complete, safely (keys, model calls, context packs, chat, inline edit, Tab, checkpoints, MCP both ways). Phase 2: the agent that does the work (agent mode, terminal, index and search, rules, memories, CLI, local models). Phase 3: agents in the background and together (delegation over Verdant, STCH capsules, review, team policy, extensions, evidence).

What Holospace cannot match by design: Cursor's own trained models (its Tab and Composer models) are not available outside Cursor. Holospace uses the providers' and open models instead, and says so in the gap table.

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

Words not needed: Open VSX extensions are already a principal decided by `extensionGate` (HK-04 facts) and HK-09; they get no key and no tool grant except through HK-24 and HK-27.

The proof boundary: these words decide from facts the body supplies (a path match, a signature check, a hash comparison, a taint event). That the body computes those facts truly is tested with differential tests, as for every kernel here. Whether a model obeys a rule is not provable and is not claimed.

## 8. Phases

Every acceptance test runs in Chromium, Firefox and WebKit (and Playwright's Linux image, as the three-phase prompt requires); each names the defect planted to show it can fail. Model-dependent tests run against a recorded provider (a fixture server on loopback replaying κ-named replies), so they are deterministic and cost nothing; one live smoke test per provider runs only with a key the person supplies.

### Phase 1. Ask, edit, complete, safely

Goal: a person grants a key or a local model once, then chats about their code, edits with an instruction, accepts Tab completions, reviews multi-file diffs and rolls back any step; an external agent drives the same tab over MCP; nothing leaves the tab that a kernel did not allow.

| # | Item | Kernel words | Browser work | Acceptance test and planted defect |
|---|---|---|---|---|
| 1.1 | Agent kernel | HK-23 to HK-29 registered, proved, vectors | `npx prism-code@<pin> init agent`; pinned on demand in `kernel.mjs`; second readings as `test/specs/*.json` | `verify` exits 0; a decision ≤ 1 ms. Defect: each word's row in section 7, refused by `check`. |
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
| Apply a 20-file diff and write its checkpoint | ≤ 50 ms p50 |
| Restore a checkpoint | ≤ 100 ms p50 |
| MCP bridge round trip (signature, kernel, a `read`) | ≤ 15 ms p50 |

Gate: HK-23 to HK-29 registered, proved, `verify` exits 0 on all four kernels; every row's test passes in three engines with its planted defect refused; the secret test passes against every principal; budgets measured with engine, machine and runs; owner decisions D5 to D9 answered or recorded open with no Phase 1 item resting on an unanswered one.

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
| 2.7 | Local models | HK-25 | A model worker: GGUF through a pinned llama.cpp WebAssembly build (wllama or as Verdant's in-tab chat does, section 4) or ONNX through WebGPU; weights fetched in pieces by κ from kappa-registry, IPFS or static mirrors, verified on read; opt-in download with its size shown | Tab completion and chat run with the network off. Defect: load weights whose κ differs. |
| 2.8 | CLI and headless agent | HK-28, HK-27 | `holospace-agent` as an MCP client and a CLI over the bridge: run the in-tab agent on a goal from a terminal or CI, get a transcript κ and a branch manifest κ; the inverse of 1.10 | `holospace-agent "fix the failing check"` in a terminal ends with a branch and a transcript κ, offline from the tab's store. Defect: CLI writes the live tag. |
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
| Local completion model, opt-in | weight ≤ 400 MB; p50 ≤ 250 ms on a WebGPU desktop; not offered where WebGPU is absent unless measured usable |

Gate: HK-30 to HK-33 proved and verified; the fixture agent task passes in three engines with a recorded provider and once live with a person's key; the injection test refuses; index recall and budgets measured; the CLI round trip works offline.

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
| D10 | IPNS mailboxes and public gateways as a transport | off; opt-in labelled relay; default | off by default, opt-in and labelled: it publishes by name to third-party services | 3.1, 3.7 |
| D11 | STCH and Verdant capsules carry BLAKE3 labels beside their SHA-256 roots | add a field (needs VerdantUI's owners); wrap; skip | add the field upstream; wrap until then | 3.1, 3.2 |
| D12 | Where the AI UI lives under D4 | Prism IDE contributions; a Holospace panel beside the IDE; revisit D4 | Prism IDE contributions fed over `holospace-ide/1`; revisit D4 only if a rule would have to move into the IDE | 1.5 to 1.9 |
| D13 | Delegating agents to Verdant peers who are not the person's own devices | never; only to granted identities, code sealed to them; open | only to granted identities, with the person's yes per task | 3.2 |
| D14 | Team policy and enterprise controls without a server | signed policy objects and κ audit chains; none | signed policy objects; name who may sign (no SSO, no SCIM) | 3.5 |
| D15 | The agent kernel as a fourth on-demand holo, or words added to the work kernel | fourth holo; work kernel; runtime kernel | fourth holo: zero first-visit weight, and HK-23 `egress` shared with the runtime kernel | 1.1 |
| D16 | Telemetry for latency and acceptance | none, bench only; opt-in, κ-addressed, sent to a host the person names | none; budgets come from the bench | all budgets |
| D17 | Names and marks | own names only; "Cursor-compatible" in docs | own names; read `.cursor/` files for compatibility, no Cursor or Grok marks in the product | all |
| D18 | Local model weights to pin and where to mirror them | a small list by κ on kappa-registry; IPFS; static mirrors | a short list by κ with licences checked, mirrored on kappa-registry | 2.7 |

Also open, from earlier actions and still needed here: D2's domain name, and kappa-registry's cross-origin writes (WEBCONTAINERS-PARITY.md); until registry writes work, transcripts and indexes are pushed through a labelled relay or not at all.

## 10. Risks and what was not verified

Risks:
1. Provider CORS. If a provider refuses browser calls, it is reachable only through a relay, which D3 allows but labels. Phase 1 checks each provider and records it here before building on it.
2. Same-origin IDE. Until the IDE is walled on its own origin in every mode, or the secret worker has its own origin (D9), a same-origin script could use a non-extractable key. Phase 1's secret test must run in the shipped configuration, not a friendlier one.
3. Prompt injection is not solved by proof. HK-31 bounds what a tainted session may do (no new host, no publish, no secret), not what the model believes. The planted-page test is the evidence, and it is a test, not a theorem.
4. Tab quality. Cursor trains its own next-edit model on its users' data; Holospace has providers' general models and small open models. Latency can be met; acceptance rate may not be. Measure acceptance on a fixture, and say so.
5. Local model weight. Useful local completion models are hundreds of MB; WebGPU is absent or limited in some engines. Local is opt-in and never a default.
6. Kernel weight. Fourteen words with theorems and vectors could make a holo as large as today's (1.9 MB uncompressed). Serving compressed and the on-demand split keep it off first visits; measure.
7. Background agents on others' machines move code off the person's devices. That is D13, not a technical default.

Not verified in this research (each said where it is used): each provider's CORS policy; Cursor figures marked unverified in section 2; any VerdantUI behaviour not read in source in section 4; the WebGPU performance of local models in Firefox and WebKit; whether Prism IDE can host the inline-completion and inline-chat contributions without carrying a rule.
