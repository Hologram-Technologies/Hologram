# holospace-agent-kernel: its brief

Written by `prism-code brief` from the registers in `model/`. Edit those, not this file.

**Thesis.** Every decision the agent surface of a holospace makes, what may be read, sent, kept, shown or changed, is a word whose guarantees Lean's kernel proves.

**For.** The person who owns a holospace, and anyone who audits what its agent and its knowledge base may do.

## Guarantees

| ID | Status | Statement | Theorems |
|---|---|---|---|
| HK-23 | proved | A request from the tab's agent surface goes directly only to a host the person granted, over HTTPS, that answers browsers, or to loopback; through a relay only when the person enabled one for that host; never to an ungranted host, never without HTTPS to a remote host, and never carrying local-only content off this machine | HolospaceEgressProofs.egressInv001Holds, HolospaceEgressProofs.egressInv002Holds, HolospaceEgressProofs.egressInv003Holds, HolospaceEgressProofs.egressInv004Holds, HolospaceEgressProofs.egressInv005Holds, HolospaceEgressProofs.egressInv006Holds, HolospaceEgressProofs.egressInv007Holds, HolospaceEgressProofs.egressInv008Holds, HolospaceEgressProofs.egressInv009Holds |
| HK-24 | proved | A sealed secret is attached to a request only by the secret worker and only to the host its grant names, and revealed only to the person on a fresh yes; the page, the IDE, an extension, a View, a model reply, a tool's output and an MCP client never attach or see one | HolospaceSecretProofs.secretInv001Holds, HolospaceSecretProofs.secretInv002Holds, HolospaceSecretProofs.secretInv003Holds, HolospaceSecretProofs.secretInv004Holds, HolospaceSecretProofs.secretInv005Holds, HolospaceSecretProofs.secretInv006Holds, HolospaceSecretProofs.secretInv007Holds, HolospaceSecretProofs.secretInv008Holds, HolospaceSecretProofs.secretInv009Holds, HolospaceSecretProofs.secretInv010Holds, HolospaceSecretProofs.secretInv011Holds |
| HK-25 | proved | A model is called only when the person granted it for this holospace, every item of the pack was admitted, the call is within budget, the pack's class is within the provider's (local content only in the tab, private content only where nothing is kept), and a model in the tab runs only pinned weights | HolospaceModelProofs.modelInv001Holds, HolospaceModelProofs.modelInv002Holds, HolospaceModelProofs.modelInv003Holds, HolospaceModelProofs.modelInv004Holds, HolospaceModelProofs.modelInv005Holds, HolospaceModelProofs.modelInv006Holds, HolospaceModelProofs.modelInv007Holds, HolospaceModelProofs.modelInv008Holds, HolospaceModelProofs.modelInv009Holds |
| HK-26 | proved | An item enters a context pack only from inside the workspace, never when an ignore file names it, never over the cap, a secret-bearing item only by the person's grant, and remote content only after its fetch was allowed and always marked untrusted | HolospaceContextProofs.contextInv001Holds, HolospaceContextProofs.contextInv002Holds, HolospaceContextProofs.contextInv003Holds, HolospaceContextProofs.contextInv004Holds, HolospaceContextProofs.contextInv005Holds, HolospaceContextProofs.contextInv006Holds, HolospaceContextProofs.contextInv007Holds, HolospaceContextProofs.contextInv008Holds, HolospaceContextProofs.contextInv009Holds |
| HK-27 | proved | A tool call runs only when granted, while the grant is live, signed, by the bound key and in scope, never beyond its grant's effect class (0 read, 1 workspace write, 2 network; class 3 never), never on the network while offline, and a tainted session reaches the network only with the person's yes | HolospaceToolProofs.toolInv001Holds, HolospaceToolProofs.toolInv002Holds, HolospaceToolProofs.toolInv003Holds, HolospaceToolProofs.toolInv004Holds, HolospaceToolProofs.toolInv005Holds, HolospaceToolProofs.toolInv006Holds, HolospaceToolProofs.toolInv007Holds, HolospaceToolProofs.toolInv008Holds, HolospaceToolProofs.toolInv009Holds, HolospaceToolProofs.toolInv010Holds, HolospaceToolProofs.toolInv011Holds, HolospaceToolProofs.toolInv012Holds, HolospaceToolProofs.toolInv013Holds |
| HK-28 | proved | A call from an external agent is admitted only when signed by a key the person paired, with a nonce never seen, within the time window, on a live pairing, from the loopback bridge or a paired peer's channel, in a frame the MCP core admitted; anything else is refused before any tool | HolospaceBridgeProofs.bridgeInv001Holds, HolospaceBridgeProofs.bridgeInv002Holds, HolospaceBridgeProofs.bridgeInv003Holds, HolospaceBridgeProofs.bridgeInv004Holds, HolospaceBridgeProofs.bridgeInv005Holds, HolospaceBridgeProofs.bridgeInv006Holds, HolospaceBridgeProofs.bridgeInv007Holds, HolospaceBridgeProofs.bridgeInv008Holds |
| HK-29 | proved | An agent writes and restores only its own branch; a change over a stale base is a conflict, never an overwrite; an agent's branch reaches the live tree only on the person's accept or promote grant, and otherwise the person is asked | HolospaceApplyProofs.applyInv001Holds, HolospaceApplyProofs.applyInv002Holds, HolospaceApplyProofs.applyInv003Holds, HolospaceApplyProofs.applyInv004Holds, HolospaceApplyProofs.applyInv005Holds, HolospaceApplyProofs.applyInv006Holds, HolospaceApplyProofs.applyInv007Holds |
| HK-37 | proved | A kept result is reused only when the κ of every input matches, never for a verify (Lean's kernel proves again) or a step with effects, a model's suggestion only where it was made, and another device's or a peer's entry only when signed by the person's device or derived again here | HolospaceMemoProofs.memoInv001Holds, HolospaceMemoProofs.memoInv002Holds, HolospaceMemoProofs.memoInv003Holds, HolospaceMemoProofs.memoInv004Holds, HolospaceMemoProofs.memoInv005Holds, HolospaceMemoProofs.memoInv006Holds, HolospaceMemoProofs.memoInv007Holds |
| HK-39 | proved | A toolchain runs in the tab only when every file is its pinned BLAKE3 label and the tarball is npm's integrity, with the IDE and the shell on one prism-code and LexLean; a newer release only through the pin workflow or the person's yes, another only on the person's yes, and never one an agent, a model or an MCP client chose | HolospaceToolchainProofs.toolchainInv001Holds, HolospaceToolchainProofs.toolchainInv002Holds, HolospaceToolchainProofs.toolchainInv003Holds, HolospaceToolchainProofs.toolchainInv004Holds, HolospaceToolchainProofs.toolchainInv005Holds, HolospaceToolchainProofs.toolchainInv006Holds, HolospaceToolchainProofs.toolchainInv007Holds, HolospaceToolchainProofs.toolchainInv008Holds, HolospaceToolchainProofs.toolchainInv009Holds, HolospaceToolchainProofs.toolchainInv010Holds, HolospaceToolchainProofs.toolchainInv011Holds, HolospaceToolchainProofs.toolchainInv012Holds, HolospaceToolchainProofs.toolchainInv013Holds |
| HK-60 | proved | An agent's change is kept or dropped only by the person, hunk by hunk or file by file: an agent or an extension never accepts or rejects it, a hunk over a file that moved is a conflict and never kept, and an undo makes a decided hunk pending again | HolospaceHunkProofs.hunkInv001Holds, HolospaceHunkProofs.hunkInv002Holds, HolospaceHunkProofs.hunkInv003Holds, HolospaceHunkProofs.hunkInv004Holds, HolospaceHunkProofs.hunkInv005Holds, HolospaceHunkProofs.hunkInv006Holds, HolospaceHunkProofs.hunkInv007Holds, HolospaceHunkProofs.hunkInv008Holds |
| HK-61 | proved | A Tab suggestion is shown only for the document version and cursor it was asked for, never once cancelled, and only when its context was admitted and its model call allowed | HolospaceGhostProofs.ghostInv001Holds, HolospaceGhostProofs.ghostInv002Holds, HolospaceGhostProofs.ghostInv003Holds, HolospaceGhostProofs.ghostInv004Holds, HolospaceGhostProofs.ghostInv005Holds, HolospaceGhostProofs.ghostInv006Holds |
| HK-33 | proved | A rule enters an agent's instructions only from the person or the workspace, never from fetched content or a model's reply: always rules in every request, a glob rule when a file it names is in context, a requested rule when the model or the person asks for it, a manual rule only when the person names it | HolospaceInstructProofs.instructInv001Holds, HolospaceInstructProofs.instructInv002Holds, HolospaceInstructProofs.instructInv003Holds, HolospaceInstructProofs.instructInv004Holds, HolospaceInstructProofs.instructInv005Holds, HolospaceInstructProofs.instructInv006Holds, HolospaceInstructProofs.instructInv007Holds |
| HK-30 | proved | An agent's command runs only inside the workspace: at once when the person said Run, when its name is allowlisted, when the person runs everything, or in auto mode when it stays off the network; never on the network after untrusted content without the person's yes; otherwise it waits for the person | HolospaceExecProofs.execInv001Holds, HolospaceExecProofs.execInv002Holds, HolospaceExecProofs.execInv003Holds, HolospaceExecProofs.execInv004Holds, HolospaceExecProofs.execInv005Holds, HolospaceExecProofs.execInv006Holds, HolospaceExecProofs.execInv007Holds |
| HK-31 | proved | A session becomes tainted when it reads fetched content or a third-party tool's answer and stays tainted until the person, and only the person, clears it | HolospaceTaintProofs.taintInv001Holds, HolospaceTaintProofs.taintInv002Holds, HolospaceTaintProofs.taintInv003Holds, HolospaceTaintProofs.taintInv004Holds, HolospaceTaintProofs.taintInv005Holds |
| HK-32 | proved | A file is indexed only when it is inside the workspace, not ignored, and not secret-bearing unless the person granted it; the index is kept in this tab or sealed to the person's own devices, never handed whole to a provider, and embedded by a remote model only for plain files of an open holospace | HolospaceIndexProofs.indexInv001Holds, HolospaceIndexProofs.indexInv002Holds, HolospaceIndexProofs.indexInv003Holds, HolospaceIndexProofs.indexInv004Holds, HolospaceIndexProofs.indexInv005Holds, HolospaceIndexProofs.indexInv006Holds, HolospaceIndexProofs.indexInv007Holds, HolospaceIndexProofs.indexInv008Holds |
| HK-38 | proved | A suggestion or change is shown as verified only when a passing check verdict of the pinned toolchain names exactly the whole tree that is shown; a failed verdict on that tree shows it failed; anything else shows it unverified | HolospaceClaimProofs.claimInv001Holds, HolospaceClaimProofs.claimInv002Holds, HolospaceClaimProofs.claimInv003Holds, HolospaceClaimProofs.claimInv004Holds, HolospaceClaimProofs.claimInv005Holds, HolospaceClaimProofs.claimInv006Holds |
| HK-62 | proved | A memory is saved only when the person writes it or says yes to it; an agent's or a model's proposal, from a clean or a tainted session, waits for the person | HolospaceRememberProofs.rememberInv001Holds, HolospaceRememberProofs.rememberInv002Holds, HolospaceRememberProofs.rememberInv003Holds, HolospaceRememberProofs.rememberInv004Holds |
| HK-63 | proved | A local model runs only when its piece table is the pinned one, every piece was admitted by its own BLAKE3 label, its engine's files are the pinned ones and its licence was checked; missing pieces are fetched only on the person's yes | HolospaceWeightsProofs.weightsInv001Holds, HolospaceWeightsProofs.weightsInv002Holds, HolospaceWeightsProofs.weightsInv003Holds, HolospaceWeightsProofs.weightsInv004Holds, HolospaceWeightsProofs.weightsInv005Holds, HolospaceWeightsProofs.weightsInv006Holds, HolospaceWeightsProofs.weightsInv007Holds |
| HK-36 | proved | A review agent's finding is admitted only as a comment from a read-only review, and a fix only as a branch of its own; a review never edits the code it reviews and never reaches the live tree | HolospaceReviewProofs.reviewInv001Holds, HolospaceReviewProofs.reviewInv002Holds, HolospaceReviewProofs.reviewInv003Holds, HolospaceReviewProofs.reviewInv004Holds, HolospaceReviewProofs.reviewInv005Holds |
| HK-35 | proved | A team policy applies only when its signature verifies and its signer is accepted, and only to narrow the person's grants, never to widen them; an unknown or revoked signer's policy is ignored | HolospacePolicyProofs.policyInv001Holds, HolospacePolicyProofs.policyInv002Holds, HolospacePolicyProofs.policyInv003Holds, HolospacePolicyProofs.policyInv004Holds, HolospacePolicyProofs.policyInv005Holds |
| HK-34 | proved | A task is delegated only to the person's devices or a peer they granted, with grants no wider than the delegator's and an expiry, every capsule and result signed; a result is kept only as a branch, and a peer's only once checked here | HolospaceDelegateProofs.delegateInv001Holds, HolospaceDelegateProofs.delegateInv002Holds, HolospaceDelegateProofs.delegateInv003Holds, HolospaceDelegateProofs.delegateInv004Holds, HolospaceDelegateProofs.delegateInv005Holds, HolospaceDelegateProofs.delegateInv006Holds, HolospaceDelegateProofs.delegateInv007Holds, HolospaceDelegateProofs.delegateInv008Holds, HolospaceDelegateProofs.delegateInv009Holds |
| HK-64 | proved | A document enters the knowledge base only when it is not ignored, not secret-bearing, of a known format, within the cap, and read by the pinned parser | HolospaceIngestProofs.ingestInv001Holds, HolospaceIngestProofs.ingestInv002Holds, HolospaceIngestProofs.ingestInv003Holds, HolospaceIngestProofs.ingestInv004Holds, HolospaceIngestProofs.ingestInv005Holds |
| HK-65 | proved | A chunk is given to a model to extract from only on the person's yes, and to a remote model only for an open holospace within budget; the lexical extractor, which sends nothing, always runs | HolospaceExtractProofs.extractInv001Holds, HolospaceExtractProofs.extractInv002Holds, HolospaceExtractProofs.extractInv003Holds, HolospaceExtractProofs.extractInv004Holds, HolospaceExtractProofs.extractInv005Holds, HolospaceExtractProofs.extractInv006Holds |
| HK-66 | proved | An entity, relation or figure description enters the graph only with the held chunk it came from, and only when its names occur in that chunk's text; a model's figure description and anything from outside are kept marked, never as the person's own | HolospaceGroundProofs.groundInv001Holds, HolospaceGroundProofs.groundInv002Holds, HolospaceGroundProofs.groundInv003Holds, HolospaceGroundProofs.groundInv004Holds, HolospaceGroundProofs.groundInv005Holds, HolospaceGroundProofs.groundInv006Holds, HolospaceGroundProofs.groundInv007Holds, HolospaceGroundProofs.groundInv008Holds |
| HK-67 | proved | An answer is shown as grounded only when every sentence cites a chunk the model was given, every quote is verbatim, and every source is current; a citation to a chunk not given, or a misquote, shows it ungrounded | HolospaceCiteProofs.citeInv001Holds, HolospaceCiteProofs.citeInv002Holds, HolospaceCiteProofs.citeInv003Holds, HolospaceCiteProofs.citeInv004Holds, HolospaceCiteProofs.citeInv005Holds, HolospaceCiteProofs.citeInv006Holds, HolospaceCiteProofs.citeInv007Holds |
| HK-68 | proved | A knowledge object goes to a kappa-registry only on the person's yes, only to a registry they granted, never from a local holospace, and from a private one only sealed to the person's own devices | HolospacePublishProofs.publishInv001Holds, HolospacePublishProofs.publishInv002Holds, HolospacePublishProofs.publishInv003Holds, HolospacePublishProofs.publishInv004Holds, HolospacePublishProofs.publishInv005Holds |
| HK-69 | proved | A correction of the knowledge graph (a merge, a hidden name, a restored one) applies when the person makes it or says yes to it; an agent's or a model's waits for that yes, and another party's never applies | HolospaceCurateProofs.curateInv001Holds, HolospaceCurateProofs.curateInv002Holds, HolospaceCurateProofs.curateInv003Holds, HolospaceCurateProofs.curateInv004Holds, HolospaceCurateProofs.curateInv005Holds |
| CP-C1 | open | Tab next-edit completion: through a granted provider, and in the tab on a pinned local model (Qwen2.5-Coder-0.5B Q4_0, wllama 4.0.0) after a GPU canary; an 8-token completion measured at p50 75 ms on Chrome WebGPU, 95 ms on Chromium with four isolated threads, 391 ms on WebKit, about 1 s on Firefox CPU, against a 150 ms budget; AMD RDNA 3, Windows 11 |  |
| CP-C2 | open | Inline edit: lines replaced on the agent's branch, shown as hunks the person keeps or drops |  |
| CP-C3 | open | Chat and Ask mode over a context pack the context word admitted |  |
| CP-C4 | open | Agent, Plan, Debug and Review modes and parallel subagents, each on a branch of its own |  |
| CP-C5 | open | The agent's terminal: run modes ask, allowlist, auto and everything, inside the workspace only |  |
| CP-C6 | open | Multi-file changes on a branch with a stale-base conflict, reviewed hunk by hunk, promoted only on the person's yes |  |
| CP-C7 | open | Checkpoints tagged per step and restored by their label |  |
| CP-C8 | open | Background agents on the person's devices and granted peers: a signed capsule run elsewhere, its result kept only as a signed branch; a session suspended on one device and resumed on another with the same next request |  |
| CP-C9 | open | Review: a read-only agent finds a planted bug, keeps it as a comment named by its label and offers the fix as a branch of its own |  |
| CP-C10 | open | Indexing and search: lexical and semantic in the tab; a 1,000-file, 10 MB repository indexed by meaning in 52.2 s on Chrome WebGPU against a 60 s budget; a second device searches a known tree with no chunk embedded |  |
| CP-C11 | open | Ignore files: an ignored file never enters a pack or the index |  |
| CP-C12 | open | At-mentions: files with lines, folders, code symbols, terminal, problems, git, web pages, docs and web search |  |
| CP-C13 | open | Rules and skills: .cursor/rules, AGENTS.md, CLAUDE.md and the Prism skill, never from fetched content |  |
| CP-C14 | open | Memories saved only on the person's word |  |
| CP-C15 | open | MCP client over Streamable HTTP, with stdio servers through the local bridge |  |
| CP-C16 | open | External agents drive the holospace over a signed MCP bridge, and a headless CLI |  |
| CP-C17 | open | Model choice with the person's own key, sealed in a worker and attached only to its provider's host |  |
| CP-C18 | open | Own models: not matched by design; providers' models and pinned open models instead |  |
| CP-C19 | open | CLI and headless runs |  |
| CP-C20 | open | Privacy: no backend between the tab and the provider; a local-only pack never leaves the tab |  |
| CP-C21 | open | Team policy: signed by an accepted team id, only narrowing each member's settings; no SSO or SCIM by design |  |
| CP-C22 | open | Hooks: every agent decision is a word of this kernel; person-written hooks are team policy |  |
| CP-C23 | open | Extensions: an extension or the IDE asking for a secret is refused; Open VSX itself is Prism IDE's to load |  |
| CP-C24 | open | A browser tool for the agent: View errors forwarded; no tool drives a View yet |  |
| CP-C25 | open | Parallel agents and best-of-n on branches, judged by the pinned toolchain |  |
| CP-C26 | open | Compliance certificates: not applicable to a serverless library; the evidence is proofs and tests |  |
| CP-C27 | open | Voice: out of scope |  |
| CP-P11 | open | A Prism app shared by its link alone is re-proved in a fresh browser and audited clean; one with its proof record altered is blocked; Chromium, Firefox, WebKit; published from the page to IPFS and GitHub |  |
| RA-1 | open | Documents of every kind parsed in the tab: text, Markdown, code, CSV, HTML, EPUB, DOCX, PPTX, XLSX, OpenDocument, subtitles and PDF (pdf.js pinned, its figures kept as PNG named by label); a failed parse named, never decoded as text |  |
| RA-2 | open | A ready content list in RAG-Anything's own format (insert_content_list) taken as a document |  |
| RA-3 | open | Multimodal items: tables as schema, statistics and rows; equations; figures as chunks named by their image's BLAKE3 label, linked by caption and context |  |
| RA-4 | open | A knowledge graph of entities and relations, built without a model, every node and edge in the chunk it came from; a change costs the change |  |
| RA-5 | open | Model extraction on the person's yes, row by row grounded in its chunk, behind a fence the document cannot close |  |
| RA-6 | open | Figure descriptions by a granted vision model on a yes, kept marked as the model's words |  |
| RA-7 | open | LightRAG's query modes local, global, hybrid, naive, mix and bypass |  |
| RA-8 | open | A question with an image, table or equation (aquery_with_multimodal) |  |
| RA-9 | open | The cited figures handed to a vision model as image parts, in Anthropic's, OpenAI-compatible and Gemini's own form (aquery_vlm_enhanced) |  |
| RA-10 | open | Vectors in the tab: bge-small on WebGPU where it holds, else WebAssembly, in the background; int8 search by Hologram's kernel, 100,000 rows in 2 to 17 ms |  |
| RA-11 | open | Answers grounded: every citation and quote checked against the chunks the model was given |  |
| RA-12 | open | Incremental insert and delete, nothing parsed or embedded twice, by attribute address |  |
| RA-13 | open | Entity merge, hide and restore (amerge_entities, adelete_by_entity) on the person's word |  |
| RA-14 | open | A pack budget (max_total_tokens) for what a search hands the model |  |
| RA-15 | open | Storage and sharing: the base as one OCI object of BLAKE3 labels, pushed to and pulled from a kappa-registry, re-derived on pull |  |
| RA-16 | open | Reranking by a granted provider (Cohere, Jina or Voyage) through the vault, only on the extract word's yes, never from a private holospace |  |
| RA-17 | open | Audio and video: their subtitles and transcripts (SRT, WebVTT) as time-coded chunks; speech to text is open |  |
| RA-19 | open | A reload reopens the base from its snapshot with no parse and no embedding; shared to the person's other devices signed and sealed by device sync, its vectors adopted only as the memo word allows |  |
| RA-18 | open | OCR of figures and scanned pages in the tab: tesseract.js and its English data pinned by piece table, run only on the weights word (D27); Chromium, Firefox and WebKit |  |

## Defects the model must catch

| Guarantee | Defect | Last run |
|---|---|---|
| HK-64 | A document read by a parser that is not the pinned one is ingested | caught by contract.theorem-unproved HK-64, proof.rejected, 2 acceptance vectors |
| HK-65 | A private holospace's chunk is given to a remote model to extract from | caught by contract.theorem-unproved HK-65, proof.rejected, 2 acceptance vectors |
| HK-66 | A name its chunk does not hold is refused no longer: a model's invented entity enters the graph | caught by contract.theorem-unproved HK-66, proof.rejected, 2 acceptance vectors |
| HK-67 | An answer citing a chunk the model was never given is shown as grounded | caught by contract.theorem-unproved HK-67, proof.rejected, 1 acceptance vector |
| HK-68 | A private holospace's knowledge is pushed to a registry unsealed | caught by contract.theorem-unproved HK-68, proof.rejected, 2 acceptance vectors |
| HK-69 | A pulled base's edits are applied to this holospace's graph | caught by contract.theorem-unproved HK-69, proof.rejected, 2 acceptance vectors |

## Open: measured or assumed, never proved

- CP-C1: Tab next-edit completion: through a granted provider, and in the tab on a pinned local model (Qwen2.5-Coder-0.5B Q4_0, wllama 4.0.0) after a GPU canary; an 8-token completion measured at p50 75 ms on Chrome WebGPU, 95 ms on Chromium with four isolated threads, 391 ms on WebKit, about 1 s on Firefox CPU, against a 150 ms budget; AMD RDNA 3, Windows 11
- CP-C2: Inline edit: lines replaced on the agent's branch, shown as hunks the person keeps or drops
- CP-C3: Chat and Ask mode over a context pack the context word admitted
- CP-C4: Agent, Plan, Debug and Review modes and parallel subagents, each on a branch of its own
- CP-C5: The agent's terminal: run modes ask, allowlist, auto and everything, inside the workspace only
- CP-C6: Multi-file changes on a branch with a stale-base conflict, reviewed hunk by hunk, promoted only on the person's yes
- CP-C7: Checkpoints tagged per step and restored by their label
- CP-C8: Background agents on the person's devices and granted peers: a signed capsule run elsewhere, its result kept only as a signed branch; a session suspended on one device and resumed on another with the same next request
- CP-C9: Review: a read-only agent finds a planted bug, keeps it as a comment named by its label and offers the fix as a branch of its own
- CP-C10: Indexing and search: lexical and semantic in the tab; a 1,000-file, 10 MB repository indexed by meaning in 52.2 s on Chrome WebGPU against a 60 s budget; a second device searches a known tree with no chunk embedded
- CP-C11: Ignore files: an ignored file never enters a pack or the index
- CP-C12: At-mentions: files with lines, folders, code symbols, terminal, problems, git, web pages, docs and web search
- CP-C13: Rules and skills: .cursor/rules, AGENTS.md, CLAUDE.md and the Prism skill, never from fetched content
- CP-C14: Memories saved only on the person's word
- CP-C15: MCP client over Streamable HTTP, with stdio servers through the local bridge
- CP-C16: External agents drive the holospace over a signed MCP bridge, and a headless CLI
- CP-C17: Model choice with the person's own key, sealed in a worker and attached only to its provider's host
- CP-C18: Own models: not matched by design; providers' models and pinned open models instead
- CP-C19: CLI and headless runs
- CP-C20: Privacy: no backend between the tab and the provider; a local-only pack never leaves the tab
- CP-C21: Team policy: signed by an accepted team id, only narrowing each member's settings; no SSO or SCIM by design
- CP-C22: Hooks: every agent decision is a word of this kernel; person-written hooks are team policy
- CP-C23: Extensions: an extension or the IDE asking for a secret is refused; Open VSX itself is Prism IDE's to load
- CP-C24: A browser tool for the agent: View errors forwarded; no tool drives a View yet
- CP-C25: Parallel agents and best-of-n on branches, judged by the pinned toolchain
- CP-C26: Compliance certificates: not applicable to a serverless library; the evidence is proofs and tests
- CP-C27: Voice: out of scope
- CP-P11: A Prism app shared by its link alone is re-proved in a fresh browser and audited clean; one with its proof record altered is blocked; Chromium, Firefox, WebKit; published from the page to IPFS and GitHub
- RA-1: Documents of every kind parsed in the tab: text, Markdown, code, CSV, HTML, EPUB, DOCX, PPTX, XLSX, OpenDocument, subtitles and PDF (pdf.js pinned, its figures kept as PNG named by label); a failed parse named, never decoded as text
- RA-2: A ready content list in RAG-Anything's own format (insert_content_list) taken as a document
- RA-3: Multimodal items: tables as schema, statistics and rows; equations; figures as chunks named by their image's BLAKE3 label, linked by caption and context
- RA-4: A knowledge graph of entities and relations, built without a model, every node and edge in the chunk it came from; a change costs the change
- RA-5: Model extraction on the person's yes, row by row grounded in its chunk, behind a fence the document cannot close
- RA-6: Figure descriptions by a granted vision model on a yes, kept marked as the model's words
- RA-7: LightRAG's query modes local, global, hybrid, naive, mix and bypass
- RA-8: A question with an image, table or equation (aquery_with_multimodal)
- RA-9: The cited figures handed to a vision model as image parts, in Anthropic's, OpenAI-compatible and Gemini's own form (aquery_vlm_enhanced)
- RA-10: Vectors in the tab: bge-small on WebGPU where it holds, else WebAssembly, in the background; int8 search by Hologram's kernel, 100,000 rows in 2 to 17 ms
- RA-11: Answers grounded: every citation and quote checked against the chunks the model was given
- RA-12: Incremental insert and delete, nothing parsed or embedded twice, by attribute address
- RA-13: Entity merge, hide and restore (amerge_entities, adelete_by_entity) on the person's word
- RA-14: A pack budget (max_total_tokens) for what a search hands the model
- RA-15: Storage and sharing: the base as one OCI object of BLAKE3 labels, pushed to and pulled from a kappa-registry, re-derived on pull
- RA-16: Reranking by a granted provider (Cohere, Jina or Voyage) through the vault, only on the extract word's yes, never from a private holospace
- RA-17: Audio and video: their subtitles and transcripts (SRT, WebVTT) as time-coded chunks; speech to text is open
- RA-19: A reload reopens the base from its snapshot with no parse and no embedding; shared to the person's other devices signed and sealed by device sync, its vectors adopted only as the memo word allows
- RA-18: OCR of figures and scanned pages in the tab: tesseract.js and its English data pinned by piece table, run only on the weights word (D27); Chromium, Firefox and WebKit
