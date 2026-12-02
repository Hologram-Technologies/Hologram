Feature: holospace

  The Prism application in app/ of this folder: the Holospace agent kernel, loaded only when a holospace first
  asks one of its words. One request is a kernel word followed by that kernel's fields, and one LexLean module decides
  each word. Each claim is every theorem of one module, named in model/ids.toml. The Holospace kernel, the work
  kernel and the runtime kernel decide the rest; this kernel answers their words invalid.

  @HK-23 @build
  Scenario: A request from the tab's agent surface goes directly only to a host the person granted, over HTTPS, that answers browsers, or to loopback; through a relay only when the person enabled one for that host; never to an ungranted host, never without HTTPS to a remote host, and never carrying local-only content off this machine
    Given the model in app/src/HolospaceEgressProofs.lex.tex
    When prism-code check proves its 9 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with egress are answered by the agent kernel, by HolospaceEgress

  @HK-24 @build
  Scenario: A sealed secret is attached to a request only by the secret worker and only to the host its grant names, and revealed only to the person on a fresh yes; the page, the IDE, an extension, a View, a model reply, a tool's output and an MCP client never attach or see one
    Given the model in app/src/HolospaceSecretProofs.lex.tex
    When prism-code check proves its 11 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with secret are answered by the agent kernel, by HolospaceSecret

  @HK-25 @build
  Scenario: A model is called only when the person granted it for this holospace, every item of the pack was admitted, the call is within budget, the pack's class is within the provider's (local content only in the tab, private content only where nothing is kept), and a model in the tab runs only pinned weights
    Given the model in app/src/HolospaceModelProofs.lex.tex
    When prism-code check proves its 9 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with model are answered by the agent kernel, by HolospaceModel

  @HK-26 @build
  Scenario: An item enters a context pack only from inside the workspace, never when an ignore file names it, never over the cap, a secret-bearing item only by the person's grant, and remote content only after its fetch was allowed and always marked untrusted
    Given the model in app/src/HolospaceContextProofs.lex.tex
    When prism-code check proves its 9 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with context are answered by the agent kernel, by HolospaceContext

  @HK-27 @build
  Scenario: A tool call runs only when granted, while the grant is live, signed, by the bound key and in scope, never beyond its grant's effect class (0 read, 1 workspace write, 2 network; class 3 never), never on the network while offline, and a tainted session reaches the network only with the person's yes
    Given the model in app/src/HolospaceToolProofs.lex.tex
    When prism-code check proves its 13 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with tool are answered by the agent kernel, by HolospaceTool

  @HK-28 @build
  Scenario: A call from an external agent is admitted only when signed by a key the person paired, with a nonce never seen, within the time window, on a live pairing, from the loopback bridge or a paired peer's channel, in a frame the MCP core admitted; anything else is refused before any tool
    Given the model in app/src/HolospaceBridgeProofs.lex.tex
    When prism-code check proves its 8 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with bridge are answered by the agent kernel, by HolospaceBridge

  @HK-29 @build
  Scenario: An agent writes and restores only its own branch; a change over a stale base is a conflict, never an overwrite; an agent's branch reaches the live tree only on the person's accept or promote grant, and otherwise the person is asked
    Given the model in app/src/HolospaceApplyProofs.lex.tex
    When prism-code check proves its 7 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with apply are answered by the agent kernel, by HolospaceApply

  @HK-37 @build
  Scenario: A kept result is reused only when the κ of every input matches, never for a verify (Lean's kernel proves again) or a step with effects, a model's suggestion only where it was made, and another device's or a peer's entry only when signed by the person's device or derived again here
    Given the model in app/src/HolospaceMemoProofs.lex.tex
    When prism-code check proves its 7 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with memo are answered by the agent kernel, by HolospaceMemo

  @HK-39 @build
  Scenario: A toolchain runs in the tab only when every file is its pinned BLAKE3 label and the tarball is npm's integrity, with the IDE and the shell on one prism-code and LexLean; a newer release only through the pin workflow or the person's yes, another only on the person's yes, and never one an agent, a model or an MCP client chose
    Given the model in app/src/HolospaceToolchainProofs.lex.tex
    When prism-code check proves its 13 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with toolchain are answered by the agent kernel, by HolospaceToolchain

  @HK-60 @build
  Scenario: An agent's change is kept or dropped only by the person, hunk by hunk or file by file: an agent or an extension never accepts or rejects it, a hunk over a file that moved is a conflict and never kept, and an undo makes a decided hunk pending again
    Given the model in app/src/HolospaceHunkProofs.lex.tex
    When prism-code check proves its 8 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with hunk are answered by the agent kernel, by HolospaceHunk

  @HK-61 @build
  Scenario: A Tab suggestion is shown only for the document version and cursor it was asked for, never once cancelled, and only when its context was admitted and its model call allowed
    Given the model in app/src/HolospaceGhostProofs.lex.tex
    When prism-code check proves its 6 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with ghost are answered by the agent kernel, by HolospaceGhost

  @HK-33 @build
  Scenario: A rule enters an agent's instructions only from the person or the workspace, never from fetched content or a model's reply: always rules in every request, a glob rule when a file it names is in context, a requested rule when the model or the person asks for it, a manual rule only when the person names it
    Given the model in app/src/HolospaceInstructProofs.lex.tex
    When prism-code check proves its 7 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with instruct are answered by the agent kernel, by HolospaceInstruct

  @HK-30 @build
  Scenario: An agent's command runs only inside the workspace: at once when the person said Run, when its name is allowlisted, when the person runs everything, or in auto mode when it stays off the network; never on the network after untrusted content without the person's yes; otherwise it waits for the person
    Given the model in app/src/HolospaceExecProofs.lex.tex
    When prism-code check proves its 7 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with exec are answered by the agent kernel, by HolospaceExec

  @HK-31 @build
  Scenario: A session becomes tainted when it reads fetched content or a third-party tool's answer and stays tainted until the person, and only the person, clears it
    Given the model in app/src/HolospaceTaintProofs.lex.tex
    When prism-code check proves its 5 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with taint are answered by the agent kernel, by HolospaceTaint

  @HK-32 @build
  Scenario: A file is indexed only when it is inside the workspace, not ignored, and not secret-bearing unless the person granted it; the index is kept in this tab or sealed to the person's own devices, never handed whole to a provider, and embedded by a remote model only for plain files of an open holospace
    Given the model in app/src/HolospaceIndexProofs.lex.tex
    When prism-code check proves its 8 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with index are answered by the agent kernel, by HolospaceIndex

  @HK-38 @build
  Scenario: A suggestion or change is shown as verified only when a passing check verdict of the pinned toolchain names exactly the whole tree that is shown; a failed verdict on that tree shows it failed; anything else shows it unverified
    Given the model in app/src/HolospaceClaimProofs.lex.tex
    When prism-code check proves its 6 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with claim are answered by the agent kernel, by HolospaceClaim

  @HK-62 @build
  Scenario: A memory is saved only when the person writes it or says yes to it; an agent's or a model's proposal, from a clean or a tainted session, waits for the person
    Given the model in app/src/HolospaceRememberProofs.lex.tex
    When prism-code check proves its 4 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with remember are answered by the agent kernel, by HolospaceRemember

  @HK-63 @build
  Scenario: A local model runs only when its piece table is the pinned one, every piece was admitted by its own BLAKE3 label, its engine's files are the pinned ones and its licence was checked; missing pieces are fetched only on the person's yes
    Given the model in app/src/HolospaceWeightsProofs.lex.tex
    When prism-code check proves its 7 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with weights are answered by the agent kernel, by HolospaceWeights

  @HK-36 @build
  Scenario: A review agent's finding is admitted only as a comment from a read-only review, and a fix only as a branch of its own; a review never edits the code it reviews and never reaches the live tree
    Given the model in app/src/HolospaceReviewProofs.lex.tex
    When prism-code check proves its 5 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with review are answered by the agent kernel, by HolospaceReview

  @HK-35 @build
  Scenario: A team policy applies only when its signature verifies and its signer is accepted, and only to narrow the person's grants, never to widen them; an unknown or revoked signer's policy is ignored
    Given the model in app/src/HolospacePolicyProofs.lex.tex
    When prism-code check proves its 5 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with policy are answered by the agent kernel, by HolospacePolicy

  @HK-34 @build
  Scenario: A task is delegated only to the person's devices or a peer they granted, with grants no wider than the delegator's and an expiry, every capsule and result signed; a result is kept only as a branch, and a peer's only once checked here
    Given the model in app/src/HolospaceDelegateProofs.lex.tex
    When prism-code check proves its 9 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with delegate are answered by the agent kernel, by HolospaceDelegate

  @HK-64 @build
  Scenario: A document enters the knowledge base only when it is not ignored, not secret-bearing, of a known format, within the cap, and read by the pinned parser
    Given the model in app/src/HolospaceIngestProofs.lex.tex
    When prism-code check proves its 5 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with ingest are answered by the agent kernel, by HolospaceIngest

  @HK-65 @build
  Scenario: A chunk is given to a model to extract from only on the person's yes, and to a remote model only for an open holospace within budget; the lexical extractor, which sends nothing, always runs
    Given the model in app/src/HolospaceExtractProofs.lex.tex
    When prism-code check proves its 6 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with extract are answered by the agent kernel, by HolospaceExtract

  @HK-66 @build
  Scenario: An entity, relation or figure description enters the graph only with the held chunk it came from, and only when its names occur in that chunk's text; a model's figure description and anything from outside are kept marked, never as the person's own
    Given the model in app/src/HolospaceGroundProofs.lex.tex
    When prism-code check proves its 8 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with ground are answered by the agent kernel, by HolospaceGround

  @HK-67 @build
  Scenario: An answer is shown as grounded only when every sentence cites a chunk the model was given, every quote is verbatim, and every source is current; a citation to a chunk not given, or a misquote, shows it ungrounded
    Given the model in app/src/HolospaceCiteProofs.lex.tex
    When prism-code check proves its 7 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with cite are answered by the agent kernel, by HolospaceCite

  @HK-68 @build
  Scenario: A knowledge object goes to a kappa-registry only on the person's yes, only to a registry they granted, never from a local holospace, and from a private one only sealed to the person's own devices
    Given the model in app/src/HolospacePublishProofs.lex.tex
    When prism-code check proves its 5 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with publish are answered by the agent kernel, by HolospacePublish

  @HK-69 @build
  Scenario: A correction of the knowledge graph (a merge, a hidden name, a restored one) applies when the person makes it or says yes to it; an agent's or a model's waits for that yes, and another party's never applies
    Given the model in app/src/HolospaceCurateProofs.lex.tex
    When prism-code check proves its 5 theorems with Lean's kernel
    Then model/ids.toml names each of them for this claim, and none is unproved
    And requests that begin with curate are answered by the agent kernel, by HolospaceCurate

  @CP-C1 @open
  Scenario: Tab next-edit completion: through a granted provider, and in the tab on a pinned local model (Qwen2.5-Coder-0.5B Q4_0, wllama 4.0.0) after a GPU canary; an 8-token completion measured at p50 75 ms on Chrome WebGPU, 95 ms on Chromium with four isolated threads, 391 ms on WebKit, about 1 s on Firefox CPU, against a 150 ms budget; AMD RDNA 3, Windows 11
    Given the Holospace shell's tests agent-local.browser.test.mjs, agent-phase2.browser.test.mjs, ide-extension.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C2 @open
  Scenario: Inline edit: lines replaced on the agent's branch, shown as hunks the person keeps or drops
    Given the Holospace shell's tests agent-session.test.mjs, agent-review.test.mjs, ide-panel.browser.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C3 @open
  Scenario: Chat and Ask mode over a context pack the context word admitted
    Given the Holospace shell's tests agent-session.test.mjs, agent-session.browser.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C4 @open
  Scenario: Agent, Plan, Debug and Review modes and parallel subagents, each on a branch of its own
    Given the Holospace shell's tests agent-session.test.mjs, agent-parallel.test.mjs, agent-tictactoe.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C5 @open
  Scenario: The agent's terminal: run modes ask, allowlist, auto and everything, inside the workspace only
    Given the Holospace shell's tests agent-exec.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C6 @open
  Scenario: Multi-file changes on a branch with a stale-base conflict, reviewed hunk by hunk, promoted only on the person's yes
    Given the Holospace shell's tests agent-review.test.mjs, agent-session.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C7 @open
  Scenario: Checkpoints tagged per step and restored by their label
    Given the Holospace shell's tests agent-session.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C8 @open
  Scenario: Background agents on the person's devices and granted peers: a signed capsule run elsewhere, its result kept only as a signed branch; a session suspended on one device and resumed on another with the same next request
    Given the Holospace shell's tests agent-capsule.test.mjs, agent-move.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C9 @open
  Scenario: Review: a read-only agent finds a planted bug, keeps it as a comment named by its label and offers the fix as a branch of its own
    Given the Holospace shell's tests agent-reviewer.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C10 @open
  Scenario: Indexing and search: lexical and semantic in the tab; a 1,000-file, 10 MB repository indexed by meaning in 52.2 s on Chrome WebGPU against a 60 s budget; a second device searches a known tree with no chunk embedded
    Given the Holospace shell's tests agent-index.test.mjs, agent-semantic.browser.test.mjs, agent-sync.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C11 @open
  Scenario: Ignore files: an ignored file never enters a pack or the index
    Given the Holospace shell's tests agent-index.test.mjs, agent-session.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C12 @open
  Scenario: At-mentions: files with lines, folders, code symbols, terminal, problems, git, web pages, docs and web search
    Given the Holospace shell's tests agent-mentions.test.mjs, agent-web.test.mjs, agent-search.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C13 @open
  Scenario: Rules and skills: .cursor/rules, AGENTS.md, CLAUDE.md and the Prism skill, never from fetched content
    Given the Holospace shell's tests agent-rules.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C14 @open
  Scenario: Memories saved only on the person's word
    Given the Holospace shell's tests agent-memories.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C15 @open
  Scenario: MCP client over Streamable HTTP, with stdio servers through the local bridge
    Given the Holospace shell's tests agent-mcp-client.test.mjs, agent-mcp-process.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C16 @open
  Scenario: External agents drive the holospace over a signed MCP bridge, and a headless CLI
    Given the Holospace shell's tests agent-mcp.test.mjs, agent-mcp.browser.test.mjs, agent-cli.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C17 @open
  Scenario: Model choice with the person's own key, sealed in a worker and attached only to its provider's host
    Given the Holospace shell's tests agent-vault.browser.test.mjs, agent-grants.test.mjs, agent-model.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C18 @open
  Scenario: Own models: not matched by design; providers' models and pinned open models instead
    Given the Holospace shell's tests agent-local.browser.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C19 @open
  Scenario: CLI and headless runs
    Given the Holospace shell's tests agent-cli.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C20 @open
  Scenario: Privacy: no backend between the tab and the provider; a local-only pack never leaves the tab
    Given the Holospace shell's tests agent-model.test.mjs, agent-web.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C21 @open
  Scenario: Team policy: signed by an accepted team id, only narrowing each member's settings; no SSO or SCIM by design
    Given the Holospace shell's tests agent-policy.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C22 @open
  Scenario: Hooks: every agent decision is a word of this kernel; person-written hooks are team policy
    Given the Holospace shell's tests agent-policy.test.mjs, kernels.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C23 @open
  Scenario: Extensions: an extension or the IDE asking for a secret is refused; Open VSX itself is Prism IDE's to load
    Given the Holospace shell's tests ide-bridge.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C24 @open
  Scenario: A browser tool for the agent: View errors forwarded; no tool drives a View yet
    Given the Holospace shell's tests browser.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C25 @open
  Scenario: Parallel agents and best-of-n on branches, judged by the pinned toolchain
    Given the Holospace shell's tests agent-parallel.test.mjs, agent-speculate.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C26 @open
  Scenario: Compliance certificates: not applicable to a serverless library; the evidence is proofs and tests
    Given the Holospace shell's tests kernels.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-C27 @open
  Scenario: Voice: out of scope
    Given the Holospace shell's tests none
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @CP-P11 @open
  Scenario: A Prism app shared by its link alone is re-proved in a fresh browser and audited clean; one with its proof record altered is blocked; Chromium, Firefox, WebKit; published from the page to IPFS and GitHub
    Given the Holospace shell's tests share-reprove.browser.test.mjs, prism-ipfs.test.mjs, prism-github.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-1 @open
  Scenario: Documents of every kind parsed in the tab: text, Markdown, code, CSV, HTML, EPUB, DOCX, PPTX, XLSX, OpenDocument, subtitles and PDF (pdf.js pinned, its figures kept as PNG named by label); a failed parse named, never decoded as text
    Given the Holospace shell's tests knowledge.test.mjs, knowledge.browser.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-2 @open
  Scenario: A ready content list in RAG-Anything's own format (insert_content_list) taken as a document
    Given the Holospace shell's tests knowledge.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-3 @open
  Scenario: Multimodal items: tables as schema, statistics and rows; equations; figures as chunks named by their image's BLAKE3 label, linked by caption and context
    Given the Holospace shell's tests knowledge.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-4 @open
  Scenario: A knowledge graph of entities and relations, built without a model, every node and edge in the chunk it came from; a change costs the change
    Given the Holospace shell's tests agent-graph.test.mjs, knowledge.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-5 @open
  Scenario: Model extraction on the person's yes, row by row grounded in its chunk, behind a fence the document cannot close
    Given the Holospace shell's tests knowledge.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-6 @open
  Scenario: Figure descriptions by a granted vision model on a yes, kept marked as the model's words
    Given the Holospace shell's tests knowledge.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-7 @open
  Scenario: LightRAG's query modes local, global, hybrid, naive, mix and bypass
    Given the Holospace shell's tests knowledge.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-8 @open
  Scenario: A question with an image, table or equation (aquery_with_multimodal)
    Given the Holospace shell's tests knowledge.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-9 @open
  Scenario: The cited figures handed to a vision model as image parts, in Anthropic's, OpenAI-compatible and Gemini's own form (aquery_vlm_enhanced)
    Given the Holospace shell's tests knowledge.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-10 @open
  Scenario: Vectors in the tab: bge-small on WebGPU where it holds, else WebAssembly, in the background; int8 search by Hologram's kernel, 100,000 rows in 2 to 17 ms
    Given the Holospace shell's tests vectors.test.mjs, knowledge-meaning.browser.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-11 @open
  Scenario: Answers grounded: every citation and quote checked against the chunks the model was given
    Given the Holospace shell's tests knowledge.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-12 @open
  Scenario: Incremental insert and delete, nothing parsed or embedded twice, by attribute address
    Given the Holospace shell's tests knowledge.test.mjs, agent-graph.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-13 @open
  Scenario: Entity merge, hide and restore (amerge_entities, adelete_by_entity) on the person's word
    Given the Holospace shell's tests knowledge.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-14 @open
  Scenario: A pack budget (max_total_tokens) for what a search hands the model
    Given the Holospace shell's tests knowledge.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-15 @open
  Scenario: Storage and sharing: the base as one OCI object of BLAKE3 labels, pushed to and pulled from a kappa-registry, re-derived on pull
    Given the Holospace shell's tests knowledge-kappa.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-16 @open
  Scenario: Reranking by a granted provider (Cohere, Jina or Voyage) through the vault, only on the extract word's yes, never from a private holospace
    Given the Holospace shell's tests knowledge.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-17 @open
  Scenario: Audio and video: their subtitles and transcripts (SRT, WebVTT) as time-coded chunks; speech to text is open
    Given the Holospace shell's tests knowledge.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-19 @open
  Scenario: A reload reopens the base from its snapshot with no parse and no embedding; shared to the person's other devices signed and sealed by device sync, its vectors adopted only as the memo word allows
    Given the Holospace shell's tests knowledge.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted

  @RA-18 @open
  Scenario: OCR of figures and scanned pages in the tab: tesseract.js and its English data pinned by piece table, run only on the weights word (D27); Chromium, Firefox and WebKit
    Given the Holospace shell's tests knowledge-ocr.browser.test.mjs
    When they are run in the engines they name
    Then what they measure is reported in docs/CURSOR-PARITY.md, and nothing more is asserted
