# UOR-Foundation/mcp: research notes

Read 2026-11-30. Repo is public. HEAD of `main` = `2f307e2e96e90357e03db2f005378b948e64644d` (2026-11-24, "security: update url to 2.5.9 for RUSTSEC-2026-0592 (#57)").
Base for every path below: https://github.com/UOR-Foundation/mcp/blob/2f307e2e96e90357e03db2f005378b948e64644d/<path> (written `@2f307e2`).
Repo metadata (gh api): created 2026-10-21, language Rust, 1 star, no description, GitHub licence detection NOASSERTION.

## What it is

A pure, stateless MCP **server protocol core**, written as LexLean 1.2 models (`src/*.lex.tex`), kernel-checked by Lean 4.32.1, and exported to generated Rust. Not a client, not a framework, not an SDK. (README.md@2f307e2, lexlean.toml@2f307e2: project `mcp-core`, `module_prefix = "UorMcp"`, toolchain `leanprover/lean4:v4.32.1`.)
"UorMcp" is simply this repo's LexLean module prefix (lexlean.toml@2f307e2). `gh search code UorMcp --owner UOR-Foundation` finds only this repo and `lexlean-mcp/gateway/mcp-identities.sh`.
The core is a function from an encoded request frame to an encoded response frame; it performs no I/O and keeps no state; the host holds the task table, the key, the clock and the sockets (README.md "What is not modeled"; LIFECYCLE.md "The boundary encoding"; TRANSPORT.md "What the core decides and what the host does").
Host side is a PrismPM-generated adapter ("PrismPM issue 216") that "moves bytes and nothing else" (TRANSPORT.md, TOOLS.md@2f307e2). In the conformance build that host is `mcp-conformance-host serve`, listening on 127.0.0.1 (CONFORMANCE-RUN.md@2f307e2).

## Spec version and transports

MCP revision `2026-07-28` (README.md). Stateless: `server/discover`, no `initialize` (Methods list in README.md; also stated in Foundry's design doc, below).
Transport: Streamable HTTP only, POST per exchange, answer is one JSON object or an SSE stream; stream only when Accept allows it, status is 200 and there is at least one notification; no `Last-Event-ID` resumption, no keep-alives (TRANSPORT.md@2f307e2 "The response stream").
Not supported: stdio, MCP Apps, resource-server authorization (README.md "v0.1 is scoped to Streamable HTTP"; issue #15 OPEN). `subscriptions/listen` not dispatched (README.md). No WebSocket, no postMessage anywhere in the docs (grep of all *.md at @2f307e2).
Runtime: the exported packages are generated Rust with profile `rust-std` and declared effects `["allocation","overflow"]` (crates/lifecycle-oracle/generated/mcp_step/provenance.json@2f307e2; conformance/core-identity.json target id `rust-std`). Runs in Node only as a test harness (conformance/oracle/*.mjs). No browser, Worker or WASM build exists in the repo. Not verified: whether the generated `src/lib.rs` compiles to wasm32 (pure, no I/O, so plausible, but unproven).

## Exposed surface

Server methods modeled: `server/discover`, `tools/list`, `tools/call`, `resources/list`, `resources/read`, `resources/templates/list`, `prompts/list`, `prompts/get`, `completion/complete`, `tasks/get`, `tasks/update`, `tasks/cancel` (README.md module table, row `Methods`).
Tools are supplied by a `Provider` record (src/Extension.lex.tex@2f307e2, README.md row `Extension`). The repo's only catalogs are test ones: the conformance fixture tools (src/Fixture.lex.tex, src/InputFixture.lex.tex, src/TaskFixture.lex.tex) and 60 generated stress tools (src/Crowd.lex.tex; TOOLS.md).
It exposes **no UOR-domain tools**: no κ-labels, no BLAKE3, no UOR addresses, no LexLean/Prism verification tools. grep for blake3/kappa/κ over docs: no hits; `gh search code blake3 --repo UOR-Foundation/mcp`: no hits. The LexLean tools (`lexlean_check`, `lexlean_verify`, `lexlean_draft_*`, `lexlean_export`) live in UOR-Foundation/lexlean-mcp, which builds on these sources (below).
Also modeled: JSON Schema 2020-12 validator as a non-recursive stack machine (src/Schema.lex.tex), output sanitization (src/Sanitize.lex.tex), multi-round-trip input (elicitation, sampling, roots as `InputRequiredResult`, SEP-2322) (src/Input*.lex.tex, INPUT-REQUIRED.md), tasks extension `io.modelcontextprotocol/tasks` (TASKS.md), provider host-effect requests `CallOutcome.perform` etc. (src/HostEffect.lex.tex, src/StepServe.lex.tex, PROVIDER-EFFECTS.md).

## Security model

No authentication, no signatures, no capability grants, no per-tool scoping; authentication and TLS are the host's job (TRANSPORT.md table: host "terminates TLS and authenticates").
DNS-rebinding defence: Origin then Host checked against a host-supplied allow-list, refused 403 (src/Transport.lex.tex, TRANSPORT.md, CONFORMANCE.md rows SH-05).
Header/body agreement: `Mcp-Method`, `Mcp-Name`, `Mcp-Param` headers must match params, else -32020/400; fixed check order `_meta` → headers → version → route/capability → params (CONFORMANCE.md HH-04, LC-10).
Tamper-evident `requestState`: `tag = HMAC-SHA-256(key, len(method)||method||len(name)||name||payload)`, bound to one method, one tool/uri, one key; keys under 32 bytes refused; strict lower-case hex; any failure → -32602 (INPUT-REQUIRED.md lines ~60-115; src/RequestState.lex.tex, src/Hmac.lex.tex, src/Sha256.lex.tex). SHA-256 and HMAC are modeled in LexLean with FIPS 180-4 and RFC 4231 vectors as kernel theorems (CONFORMANCE.md IR-15). Replay within a key's life is explicitly the host's problem (INPUT-REQUIRED.md line ~93).
Rate limit: host passes a tools/call count; at or over limit → 429 (TOOLS.md "The rate limit"; off-by-one planted defect caught by kernel, TOOLS.md line ~238).
Fail-closed / proved: every refusal is typed and closed (src/Refusal.lex.tex); a provider effect requested through the byte serve is refused -32603 rather than performed (CONFORMANCE.md PE-06); all pre-provider checks run before any effect (PE-04). Kernel theorems exist for status mapping, header laws, tool laws (76 in ToolLaws), transport laws, task lifecycle, JSON codec round-trip (README.md, TOOLS.md line ~224, JSON-CODEC.md). Proof scope is protocol behaviour, not host behaviour.

## Content addressing

Objects and tool results are **not** content-addressed. No CIDs, no BLAKE3, no result cache keyed by hash.
Caching is only MCP's own hint: `ttlMs` and `cacheScope` (public/private) on list and read results (CONFORMANCE.md RP-15; RESOURCES.md).
Hashing appears in two places only: SHA-256 inside HMAC for `requestState` (above), and SHA-256 digests pinning the build artefact: `conformance/core-identity.json@2f307e2` records `program_sha256 e95e5363…`, per-file sha256, `source_id`, `semantic_id`, lock sha256, compiler semantics. lexlean-mcp checks those modules byte-for-byte (below). That is supply-chain identity, not runtime addressing.

## Performance

Only numbers present: JSON codec read times in dev profile opt-level 1, e.g. 1 MiB string 730 ms, tools/call 1 MiB string argument 449 ms, validator alone 1 MiB 36 ms; bound `0.5 s + 5 µs/byte` (JSON-CODEC.md lines ~86-100). That is roughly 1-2 MB/s for full parse, slow for a hot path.
Stress tests: 400 000-member argument objects, multi-MiB text and Base64 headers (crates/lifecycle-oracle/tests/stress.rs@2f307e2).
Boundary encoding is a binary length-prefixed frame (u32 BE lengths, u64 now_ms), but the MCP body inside is JSON text (LIFECYCLE.md "The boundary encoding"). No batching (JSON-RPC batches refused -32600, LIFECYCLE.md table line ~173). Streaming only as SSE of progress + final result.
No throughput or latency numbers for an end-to-end server. Not measured here.

## Server dependency

None. The core depends on no hosted service. `mcp.uor.foundation` does not appear in this repo's docs (grep). Per Foundry's design doc it is named only in Foundry's `v2/hosted-check/UPSTREAM.md`; I did not open that file.

## Licence and maturity

MIT OR Apache-2.0 (LICENSE@2f307e2, Cargo.toml@2f307e2).
Version 0.1.0 in Cargo.toml workspace; no GitHub releases or tags (gh api releases/tags: empty); v0.1.0 tracked by issue #16, OPEN.
No published packages: oracle crates are `publish = false` (crates/lifecycle-oracle/Cargo.toml@2f307e2); generated packages (`mcp_lifecycle`, `mcp_step`, `mcp_conformance_core` 1.0.0) are vendored in-repo, not on crates.io or npm. Not checked: crates.io search.
Tests: Rust oracle tests per area (crates/lifecycle-oracle/tests/*.rs, crates/json-oracle/tests/*.rs), BDD features (features/suites/*.feature), planted-defect tables in each doc.
CI: workflows bootstrap.yml, lexlean.yml, prismpm.yml, template-update.yml; latest runs `bootstrap` and `lexlean` success at f8b1868 (2026-11-25), a branch not main.
Conformance: against `modelcontextprotocol/conformance@cf022cb`, 37 of 37 required scenarios pass, 12 of 13 non-scored pass, 1 skipped; 434 messages all schema-valid (CONFORMANCE-RUN.md "What passes today").
Inconsistency: README.md@2f307e2 still says "Nothing in it is yet checked against MCP's own oracles" and "prismpm.lock and template.lock are absent", while CONFORMANCE-RUN.md reports passing runs and both lock files exist in the tree. README is stale; trust CONFORMANCE-RUN.md plus CI.

## Related repos

UOR-Foundation/lexlean-mcp (HEAD `bea7b6dc4cac540b653e13e995b0ddcc320e0b55`): Streamable HTTP MCP gateway on 127.0.0.1 exposing LexLean tools, built over this repo's `src/` and `language/mcp.core` pinned at mcp `5b34b2633e2707993221019b81fae2bf9c4103d6` (.github/mcp.rev@bea7b6d), checked byte-for-byte by gateway/mcp-identities.sh@bea7b6d. Releases v0.1.0 and v0.1.0-rc.1. No authorization; loopback only (README.md lines ~85, DEPLOYMENT.md DP-02 @bea7b6d).
UOR-Foundation/foundry PR #275 (OPEN, head `6c03cfdd06b651c79a398583292715d206de973e`, "MCP agents act on Foundry through the Prism grant kernel (FA-96, FA-97)"): **not built on this repo**. It is a separate stdio bridge `foundry-mcp-bridge` talking to the tab over `ws://127.0.0.1:7357` with P-256-signed messages, nonce and timestamp checks, and a LexLean `ToolGrant` kernel deciding each call (PR body).
Foundry's design doc verification/verdant-interop-design.md@6c03cfd (section "UOR MCP repositories", read mcp at `2f307e2`) plans to vendor `UorMcp` as the in-tab MCP frame layer later (step 3), with FA-96 `grant` as the gate on its `Provider`. Blocker it states: agents' Node SDK speaks up to 2025-11-25 and sends `initialize`, while this core is 2026-07-28 only. Client direction (tab calling MCP servers) is "new work; neither repository has a client role" (same doc, "Resulting plan" step 4). Transport for that is planned as Streamable HTTP because a tab cannot spawn stdio (same doc line ~86).
Other org repos that do content addressing (not inspected): prism-registry ("addressed by BLAKE3, mirrored to kappa"), uor-addr, uor-jcs-nfc, nest-uor, kappa-registry (gh repo list).

## Not verified

Whether the generated Rust builds for wasm32 or runs in a Worker. Whether a stdio or client mode exists on any unmerged branch. Contents of Foundry `v2/hosted-check/UPSTREAM.md` and what `mcp.uor.foundation` serves. crates.io/npm presence under other names.
