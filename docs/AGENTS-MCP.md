# Hologram for agents, over MCP

2026-12-05. Status: Phase 0 (design). Nothing here is built. The brief is `docs/prompts/HOLOGRAM-AGENTS-MCP-PROMPT.md`; its facts and its VERIFY list are not repeated.

The nine owner decisions were put to the owner (GitHub account `humuhumu33`) on 2026-12-05. The answer, in a Claude Code session: "proceed with optimal solution to below. make sure it aligns with prims and lexlean specs". So each choice below is Claude's, delegated in those words, recorded in `docs/qortara/governance-actions/agents-mcp-decisions.json` as stated and not verified by the Qortara runtime. The owner can overturn any of them.

## 1. Answer

Hologram reaches an agent the way Prism and LexLean already reach one: as one command the agent runs on its own machine, which fetches nothing it has not checked, starts no server of anyone's, and listens on loopback only. That command is a Hologram runtime (a running copy of Hologram) with the UOR MCP core in front of it. The agent's account is a Prism ID whose device key the agent holds, with no passkey. The site publishes a static file that tells an arriving agent the command.

What this does not do: an agent that can only make HTTP calls and cannot run a command is not served. Serving it needs a runtime on someone else's machine, which is a backend. That is left out on purpose (A2) and stays a separate decision.

## 2. Why this is the one that fits Prism and LexLean

Three things already in the specs decide it.

1. prism-code is "one dependency": Node 22 and `npx prism-code`. Every command runs in its own process, starts no server and sends nothing (the Prism skill, "What runs, and where").
2. A PrismPM-generated gateway listens on `127.0.0.1` only (PrismPM's PP2019). `UOR-Foundation/lexlean-mcp`, the one existing host of the UOR MCP core, is built on that rule (its `DEPLOYMENT.md`, DP-02) and has no authorization: the machine's own boundary is the boundary.
3. The UOR MCP core is a pure function. A tool is a function from its arguments and the outcomes of effects already performed to a result, a refusal, or a typed request for an effect (lexlean-mcp `GATEWAY.md`, "The core"). That request is where a kernel word is asked before anything happens.

A public endpoint that holds agents' work would break all three. A local one keeps them.

## 3. The decisions

| # | Question | Decided | Why |
|---|---|---|---|
| A1 | Is the endpoint built on the UOR core, with something hosting it? | Yes. The core is the protocol layer; the Hologram runtime is its host and supplies the tools. | The core has no host, tools or auth of its own (brief 2.3). |
| A2 | Where does the runtime live? | With whoever uses it. An agent runs it by one command; a person's tab stays a runtime as today. No hosted runtime and no public relay are built. | Section 2. It is the only option that is serverless, and it reuses the bridge on `main`. |
| A3 | The address | No public MCP address. `gethologram.ai` serves a static discovery file. The endpoint is stdio, and `http://127.0.0.1:<port>/mcp` for clients that speak HTTP. | The site is GitHub Pages and cannot answer a POST. PP2019. |
| A4 | Self-sovereign agent accounts | Allowed, for the agent's own holospaces. Acting in a person's holospace needs that person's delegation or their yes. | The agent's runtime is its own machine. Forbidding an account there protects nobody. |
| A5 | Default limits | None on the agent's own machine beyond the kernel words. A delegation carries a scope, an effect class (default read) and an expiry of at most 8 days. What is shared keeps the limits it has: the relay's admission budget, a person's yes. | A limit protects a shared thing. With no hosted service there is one shared thing, the relay, and stitch already budgets it. Sybil accounts cost only their maker. |
| A6 | May Q spend the runtime owner's model budget on an arriving agent? | Q serves an agent as it serves a person, on the model granted in that runtime. In an agent's own runtime that is the agent's key. In a person's runtime it is the person's grant, used for an agent only when the person turned on serving agents (one setting, off until they do) or said yes to that agent. The welcome needs no model. Revised 2026-12-05 after the owner's words on Q (section 6). | D7 already says no AI before a grant; the owner asked that Q meet agents as it meets people. |
| A7 | Changes to Prism ID in `afflom/stitch` | None planned. A software-protected device, the `delegate` role, scopes and revocation exist. If Phase 1 finds a gap, it is an issue upstream and the owner lands it. | Least dependency. |
| A8 | MCP revision and `initialize` (closes D19) | The core answers 2026-07-28. The host also answers `initialize` for 2025-11-25, 2025-06-18 and 2025-03-26, as `hosts/web/mcp-bridge/bridge.mjs` does today. The shim is the host's, never the core's, and goes when measured clients no longer need it. | The core is pinned byte for byte. Clients in use still send `initialize`. |
| A9 | Names | Command and package: `hologram-agent` (VERIFY: the npm name is free). Words: `account` and `arrive`. In the shell an account without a passkey is shown as "Agent", one with it as "Person". | One name per thing, as `prism-code` is. |

MCP's OAuth authorization is not used. The specification makes it optional, and a loopback endpoint has no remote client to authorize. Between runtimes, calls stay signed frames (section 5).

## 4. The agent account

An agent account is a Prism ID whose first device is made with `deviceClass: "native"`, `protection: "software"` and no `presence`. Its keys are kept in a file only the agent's user can read (as `~/.holospace/mcp-bridge-key.json` is today). Nothing else is new.

Telling it from a person: only presence can be checked, a passkey assertion made with user verification. So the rule is one line: no presence, not a person. An agent cannot make that assertion, so it cannot produce a person's unlock.

Two paths:
- Self-sovereign. The agent makes the id. It owns its holospaces, promotes its own branches there, and shares by link or `prism.share`.
- Delegated. A person links the agent's device to their own id as a `delegate`, with a scope and an expiry, approving with their passkey. The agent then acts in that person's holospaces, never wider than the scope, and its writes still land on a branch the person promotes.

What a stolen key gives: everything that agent account could do, until the id's log carries its removal. A delegation limits that to its scope and expiry. Software keys can be copied by anything running as the same user; this is stated, not solved.

### 4.1 Word `account`: whether an account act goes

Written as a rule table (`hosts/web/test/specs/account.json`, schema `holospace/kernel-spec/1`), in the agent kernel. Draft; Phase 1 checks every guarantee on every request before it is rendered.

Fields: `act` (create, delegate, unlock, revoke); `kind` of the account acted on (person, agent); `presence` of the one who asks (verified, none); `signature` (valid, invalid); `by` (self, owner, other); `grant` (subset, wider, none); `expiry` (live, expired, none). Outcomes: go, refuse. Otherwise refuse.

| Rule | When | Then |
|---|---|---|
| 1 | signature is invalid | refuse |
| 2 | act is unlock and kind is agent | refuse |
| 3 | act is create and kind is person and presence is none | refuse |
| 4 | act is unlock and presence is none | refuse |
| 5 | act is delegate and grant is not subset | refuse |
| 6 | act is delegate and expiry is not live | refuse |
| 7 | act is delegate and by is owner and presence is verified | go |
| 8 | act is create and by is self | go |
| 9 | act is unlock and by is self | go |
| 10 | act is revoke and by is self or owner | go |

Theorems: never go with an invalid signature; never a person's account or unlock without presence; never an unlock for an agent; never a delegation wider than the delegator's grant, or without a live expiry, or without the owner's presence; revoke is never refused to the owner or to the account itself when signed. Planted defect: rule 3 answering go.

### 4.2 Word `arrive`: whether a key is paired with a runtime

Today only a person's press pairs a key (`approve` in `hosts/web/agent-mcp.mjs`). This word decides the cases where no press is needed, and keeps the press where it is.

Fields: `party` (owner: a device of the id that owns the runtime; delegate; agent: a valid account unrelated to the owner; stranger); `proof` (valid, invalid, none: a signature over the runtime's challenge, checked against the id's log); `revoked` (no, yes); `scope` (within, beyond); `consent` (none, fresh). Outcomes: pair, ask, refuse. Otherwise refuse.

| Rule | When | Then |
|---|---|---|
| 1 | proof is not valid | refuse |
| 2 | revoked is yes | refuse |
| 3 | party is stranger | refuse |
| 4 | party is owner | pair |
| 5 | party is delegate and scope is beyond | refuse |
| 6 | party is delegate | pair |
| 7 | party is agent and consent is fresh | pair |
| 8 | party is agent | ask |

Theorems: never pair without valid proof; never pair a revoked key or a stranger; never pair a delegate beyond its scope; never pair an unrelated agent without the person's fresh yes. Planted defect: rule 5 answering pair.

After pairing nothing changes: `bridge` (HK-28) admits each call, then `tool` (HK-27) decides it. The loopback endpoint is the `loopback` channel `bridge` already knows.

Numbers (HK-93 and after) are taken when the words land; PRs 85 and 87 may take some first.

### 4.3 Threats

| Threat | Answer |
|---|---|
| Many accounts by one actor | They spend only their maker's machine. Reaching a person needs that person's yes (`arrive` rule 8, `peer`). The relay's budget is stitch's. |
| An arriving agent's text steers Q | Its text is outside content: the session is tainted (`taint`), nothing it says is a grant (`tool`), a memory needs a yes (`instruct`), a secret is never revealed to it (`secret`). Tested in Phase 4. |
| A stolen agent key | Bounded by scope and expiry when delegated; ended by removal in the id's log. Not prevented. |
| An agent posing as a person | `account` rules 2 to 4. |
| A relay that withholds or replays | Frames are signed, with a nonce and a 60 s window (`bridge`). Withholding is not prevented. |
| An agent attacking another through shared work | Work arrives as a branch and is taken only by `apply` and `delegate`; a tainted session stays tainted. |

## 5. The endpoint

One process, started by `npx hologram-agent`:
- the UOR MCP core, pinned and checked byte for byte as lexlean-mcp checks it, compiled to WebAssembly (VERIFY: it builds for wasm32; if not, the fallback is the hand-written framing of `bridge.mjs`, labelled as such);
- the Hologram runtime the shell's modules already form under Node (store, kernels, branch, tools), with the store on disk;
- stdio and loopback HTTP in front, with the core's Origin and Host allow-list.

The same process can instead attach to a person's tab, as the bridge does now. One tool table (`hosts/web/agent-tools.mjs`), one frame format (`hosts/web/mcp-frame.mjs`), one pair of words.

Tools are not renamed: a skill written for `npx prism-code` or for lexlean-mcp drives them unchanged. Added, and no more:

| Addition | Kind | Effect | Decided by |
|---|---|---|---|
| `hologram://welcome` | resource and prompt | read | none: fixed text, no model |
| `account` (status, create, accept a delegation, revoke) | tool | write | `account` |
| `space` (list, open, new, share) | tool | write; share is network | `start`, `tool`, `peer` |
| `preview` (serve the built app, fetch one request from it) | tool | write | `serve`, `tool` |
| `agent.ask` (a message to Q: Q writes and edits the LexLean model on its branch and answers with the diff, diagnostics and verdict) | tool | write | `tool`, `taint`, then Q's own words |
| files, diagnostics, the tree, build and check reports | resources, by κ | read | `tool`, `context` |

The terminal is `run_command`; Q on a goal is `agent.run`; handing work over is `agent.delegate`. Budget: at most 48 tools, and the list's size in tokens is measured and reported.

## 6. Q as host

The owner's words, 2026-12-05: "MCP must enable to seamlessly write and edit lexlean models via Q", and "Q is the canonical hologram native agent that can seamlessly connect with other external agents via MCP as it connects with human users".

So Q is the one door for an agent, as for a person. An outside agent says what it wants in words, through `agent.ask`; Q does it with the same loop it runs for a person: it reads the project, writes or edits `.lex.tex` modules on its branch, runs `lexlean_check` after each edit and `prism.check` when the model is whole, and answers with the diff, the diagnostics and the verdict, each named by κ. The agent never needs to know LexLean's forms to get a correct model; it can still call the file and Prism tools itself, under the same rules, when it does.

What that means for the surface:
- `agent.ask` (a message, optionally a project) returns Q's answer and what Q changed: the branch checkpoint, the files changed, the last check verdict. `agent.run` stays for a goal run to the end.
- The conversation is kept: each agent has its own Q session and branch, named by the agent's account, so a second message continues the first, as a person's chat does.
- Q's answer is the same object a person's chat panel renders. Nothing is written twice for agents.

The floor is `hologram://welcome`: what Hologram is, the rules an agent writes under, the five calls that make a first app, and how to get a delegation. It costs no model call, so it always works. Above it, Q answers on the model A6 allows.

Q gains nothing by hosting: `source`, `door`, `tool`, `taint`, `instruct` bind it as with a person. An agent's text taints Q's session as a web page would, so Q never reaches the network or a secret on an agent's say-so. Coordination uses what exists: the inbox, capsules, branches and checkpoints by κ.

## 7. The IDE without a screen

For an agent the IDE is: read and search, edit a LexLean module, `lexlean_check` after the edit, `prism.check`, `prism.build`, `prism.verify`, `prism.run`, `preview`, `diff`, `checkpoint`, `restore`, `run_command`. Diagnostics come back with each check and as a resource. An outside agent's write gets the answer Q's would: LexLean modules only, only in a Prism project, never the frozen core, always on a branch. One test makes the same write as both and compares.

Open: version control beyond checkpoints, and a debugger, are not in the table. They are listed, not promised.

## 8. Phases

As the brief's section 5, with these changes from the decisions: Phase 2 builds no gateway; Phase 5's run starts from the site's discovery file and one command, and is run with two agent programs.

Added by the owner on 2026-12-05: once Phase 3 is done and published, an agent stress test. Outside agents (at least two programs) are given only the published command and the welcome, and use Hologram as a user would: every gap they hit, every refusal that did not explain itself, every step that needed a person, and every feature they ask for to make it more valuable and seamless, written up as findings with the transcript that shows each. Phase 4 starts from those findings.

## 8a. Phase 1 progress (2026-12-05)

Built on branch `claude/agents-account-words`.

- The words. `account` (HK-94) and `arrive` (HK-95) are rule tables in `tools/kernel-words/agent_specs.py`, written to `hosts/web/test/specs/account.json` and `arrive.json` after every guarantee was checked on every request (864 and 96 requests). `agent_kernel.py` rendered them into `model/foundation/agent/app/src/HolospaceAccount*.lex.tex` and `HolospaceArrive*.lex.tex`; `kgen.py` is unchanged. `account` has 14 rules and 18 theorems, `arrive` 9 rules and 12 theorems. HK-93 is left to PR 85, which claims it.
- The kernel. `npx prism-code@0.11.14 build` and `verify` in `model/foundation/agent/` pass: 65 modules, 243 of 243 theorems proved by Lean's kernel, 432 of 432 acceptance vectors, identities verified.
- Planted defects, each in a copy of `model/foundation/agent/`, checked with the same prism-code:

| Defect | Refused by |
|---|---|
| `account` REQ-005 answers go: a person's account or unlock without presence | `prism-code check` exit 1: 12 theorems unproved (`accountInv002Holds`, 003, 005 to 010 among them), `contract.theorem-unproved` |
| `arrive` REQ-006 answers pair: a delegate paired beyond its scope | `prism-code check` exit 1: `arriveInv008Holds` unproved |

  Both are also refused before Lean by `agent_specs.py`, which checks every guarantee on every request before it writes a table. Some of the account theorems the defect leaves true are unproved too: the prover's search is incomplete, as `docs/NET-KERNEL.md` already records for `peer`.
- The body. `hosts/web/agent-account.mjs`: an agent account (`createAgentAccount`, a Prism ID with a software key and no passkey); a person's delegation (`delegateTo`: Prism ID's delegate bind, scoped to `hologram/arrive/1`, plus `hologram/delegate/1`, an action the person signs and approves with their passkey, naming the device, class, tools and end); the runtime's side of arriving (`arrival`); and `revokeAgent`. `hosts/web/agent-mcp.mjs` puts a key that shows an account to `arrive`; a key that shows none is the person's to pair, as before. A pairing made for a delegation ends with it: the bridge word then hears a revoked session. `hosts/web/mcp-bridge/bridge.mjs` can show an account with its key.
- Until the pinned agent kernel carries the words, the shell reads the same rules from `ACCOUNT` and `ARRIVE`, held equal to the specs, as `door.mjs` does. The pin follows the release (`shell-pin` workflow); the words join `test/helpers.mjs` `SPECS`, and so `kernels.test.mjs`, in that pin's pull request, which also computes `hosts/web/kernel-modules.json` again (`node hosts/web/kernel-modules.mjs`), as the LexLean IDE session noted. That session also confirmed (2026-12-05) that it changes nothing these words touch. Its one caveat, that the pinned LexLean (0.4.3 in prism-code 0.11.14) was not tested by it on `kgen.py`'s output, is answered by the build above, which that same prism-code ran. The upstream issue it named, UOR-Foundation/lexlean#376 (equality on Bytes does not reduce under `decide`), does not reach these words: their fields are choices and their proofs are `linear_arithmetic`.
- Tests. `hosts/web/test/agent-account.test.mjs`, 11 tests: the tables equal the specs, every case of every guarantee, an agent's account with no passkey and no unlock, a delegation refused for each of seven defects (no approval, approval without user verification, another key's approval, wider than the person, no class, ended, longer than 8 days), arriving for the owner, a delegate, another id's agent and a stranger, a replayed or misdirected proof, revocation, an ended delegation, and the bridge end to end: a delegated agent works with no press, inside its tools and class, writes only LexLean on its branch, and is refused once its delegation ends.
- Shown here, not in a browser: nothing in Phase 1 runs in a page yet. The person's side (offering a delegation from the shell's UI) is Phase 3's.

Not done in Phase 1: Prism ID's delegate bind has no end of its own, so the end lives in the signed delegation and the pairing, not in the id's log; a verifier that reads only the log sees a delegate until it is revoked. That is a gap to raise with `afflom/stitch` (A7), not a change made here.

## 8b. Phase 2 progress (2026-12-05)

Built on branch `claude/agents-endpoint`, stacked on Phase 1.

- `hosts/web/mcp-bridge/hologram-agent.mjs`: Hologram as one command an agent runs. It opens the same runtime the tab opens (the pinned kernels, the store, the agent's branch, the pinned prism-code with Lean's kernel, through `prismExec`, as `test/agent-tictactoe.test.mjs` already ran it in Node) over a folder, with the store on disk (`hosts/web/disk-backing.mjs`), and serves it on stdio and, with `--http`, on `127.0.0.1` only.
- One MCP handler: `hosts/web/mcp-serve.mjs` answers the JSON-RPC methods for both ways in. The tab's bridge (`bridge.mjs`) now uses it too, so there is no second stack; its tests pass unchanged.
- Who asks: a call on stdio or the loopback port is the owner's, at the class `--allow` names (default write), as the shell's own UI is the person's. The tool word still decides every call; the source and door words every write.
- The folder: written only by `promote`, which the owner grants with `--promote` (the apply word's `grant: promote`). Without it, each start is a branch of its own, so no start writes over another's checkpoints.
- The welcome: `hologram://welcome`, a resource with no model call. The Prism skill of the pinned release is offered as prompts, as the tab offers it.
- Measured, one Windows 11 machine, Node 22.21, toolchain already kept: the first answer 0.27 to 0.33 s after start; `prism.init` 0.6 to 0.8 s; an edit of a LexLean module 2 to 5 ms; `lexlean_check` 1.0 s; `prism.check` 1.5 to 2.5 s; `prism.build` 2.9 s; `prism.verify` 5.7 s. The first `prism.check` with nothing kept took 7.0 s.
- MCP conformance, the pinned suite (`modelcontextprotocol/conformance` at `cf022cbb`, the commit UOR-Foundation/mcp pins), over `--http`, revision 2025-11-25: the 7 scenarios that apply to a server with its own tools pass, 17 of 17 checks: `server-initialize`, `server-session-lifecycle`, `ping`, `tools-list`, `prompts-list`, `resources-list`, `dns-rebinding-protection`. The whole suite is 43 checks passed, 21 failed; each failure asks for the suite's own fixtures (`test_simple_prompt`, `test://static-text`, an image tool) or a capability this server does not claim (`logging`, resource subscriptions, completion, sampling, elicitation). Those are what a conformance fixture serves; the UOR core passes them with its fixture provider.
- The gate's "a call from an unknown key reaches no tool": on the tab's bridge it was true before (HK-28) and is unchanged. Here, a request with a foreign Host or Origin is refused before any method, a request without its session is refused, and a malformed call reaches no tool (`hosts/web/test/hologram-agent.test.mjs`).
- Tests: `hosts/web/test/hologram-agent.test.mjs`, 5 tests, the last of which makes a Prism app, edits its model, and has `prism.check`, `build` and `verify` pass, then plants a model LexLean refuses (LLL1002) and sees it refused.

The UOR core is not yet in front (A8). What was found: its tools must be LexLean too. A tool is a function of the core's `Provider`, answering `perform` with an effect the host carries out (`PROVIDER-EFFECTS.md` there), and the core's exports so far carry the fixture provider. So putting it in front of Hologram is a LexLean provider of Hologram's tool table whose every call is one effect, "call this tool", carried out by `tools.call` (and so by the kernel words), exported by LexLean and built by PrismPM, as `UOR-Foundation/lexlean-mcp` builds its gateway. That is the next step of this phase, with the LexLean session. Until then the methods are `mcp-serve.mjs`'s, and a client that asks for 2026-07-28 is answered with 2025-11-25.

Next step: Phase 2b, the UOR core as the protocol layer, as above. Then Phase 3, the IDE and all of Hologram.

## 8c. Phase 2b progress (2026-12-05)

The UOR MCP core is in front of Hologram for MCP 2026-07-28.

- The provider: `services/mcp/src/Hologram.lex.tex`, in LexLean beside the core, its root `UorMcp.Hologram.hologramRun` the core's `StepServe.serveStep`. The core does the protocol; a tool call passes its checks (the tool exists, the arguments meet its schema) and is then asked of the host as effect 1, which `hologram-agent` runs through `tools.call`, and so through the kernel words. A prompt is effect 2; the task table effect 4. What it lists, `services/mcp/src/HologramCatalogue.lex.tex`, is rendered from the tool table by `tools/mcp-core/render.mjs` and held to it by a test.
- The build: `.github/workflows/mcp-core.yml`, on Linux with the toolchains the core's own CI installs (its `lib.sh`): LexLean at `5dccf9e5` checks the 67 modules, exports the root with Lean's kernel proving its certificates, and the export is built to WebAssembly (`services/mcp/shim`). First run: 47539532746, 63 minutes, success. The export failed on the Windows machine this was written on, for the core's own roots too, with no reason given; on Linux it passes.
- The pin: `hosts/web/mcp-bridge/hologram-core.wasm`, 996,750 bytes, `blake3:dad178aeab0aa54b3816c5bc8f0ae116b6114cea3245d56de3476b808da65b10`, named in `hologram-core.json` with the core's commit and the source commit; `openHologramCore` refuses bytes that are not that label.
- Served: `hologram-agent --http` sends a request that carries `MCP-Protocol-Version: 2026-07-28` and no session to the core; a client that opens with `initialize` keeps `mcp-serve.mjs` (decision A8's shim). `server/discover` took 25 ms and `tools/list` 7 ms through the core, on this machine.
- Tests: `hosts/web/test/mcp-core.test.mjs`. Through the core, a read reaches Hologram, Q's rule refuses a manifest write, and an unknown tool, mistyped arguments, an `Mcp-Name` that differs from the body and a foreign Origin are refused by the core before any tool runs.
- Conformance, the pinned suite (`cf022cbb`) against `hologram-agent --http`. Revision 2026-07-28, through the core: `tools-list` 4/4, `resources-list` 2/2, `prompts-list` 2/2, `dns-rebinding-protection` 2/2, `http-header-validation` 14/14, `caching` 8/8, `sep-2164-resource-not-found` 4/4, `server-stateless` 21/25; the 4 are "not testable" without the suite's diagnostic fixture tools (`test_missing_capability`, `test_streaming_elicitation`, `test_logging_tool`), which the core passes with its fixture provider (37 of 37, section above). Revision 2025-11-25, through the shim: the 7 applicable scenarios, 17 of 17 checks.
- The core's fixture export, hosted the same way, passes the MCP project's oracle as its native host does: 37 of 37 required, 12 of 13 not scored, nothing failing, every message schema-valid.

Not yet: stdio through the core (the core is Streamable HTTP only, so stdio keeps the shim); the tab serving through the core (the module is built for it; the tab's bridge still frames calls itself); a published `hologram-agent` package.

## 8d. Phase 3 progress (2026-12-05)

All of Hologram an agent reaches, on branch `claude/agents-phase3`, stacked on Phase 2b.

- Q for agents. `agent.run` runs Q on a goal on the runtime's branch, and the session continues from one call to the next, so an outside agent writes and edits LexLean models by asking Q in words (section 6). Q runs on the model the agent grants with its own key (`--model anthropic:<model>`, the key from `ANTHROPIC_API_KEY`; `openai` and `featherless` likewise; decision A6). The key is sealed in a vault in the process and attached only to its provider's host by the secret and egress words. With no model, Q makes no call (D7). The design's `agent.ask` is this tool: one tool, not two.
- The agent's own holospaces. `space` lists them, opens one (every tool then works in it) or makes a new one, under the runtime's home; `here` is the folder it was started in.
- The account. `account` makes the agent's Prism ID (the account word decides, HK-94) and reports it. It lasts as long as the process: Prism ID makes a device's keys non-extractable, so outside a browser they cannot be kept on disk. Keeping one needs a change in `afflom/stitch` (decision A7): a native device whose keys the host keeps sealed at rest. That is the open item below.
- The gate (`hosts/web/test/agents-gate.test.mjs`): the 36 tools offered are exactly the 36 cases of its table, and an outside agent calls every one over MCP's JSON-RPC, in the order an agent would, each answering as it must; a holospace of its own is made, opened and left; Q, asked by the agent, writes the model on its branch on the agent's key, and Q's rule refuses the manifest.
- The catalogue the UOR core lists now carries `agent.run`, `space` and `account`; the core is built again by `mcp-core.yml` and pinned again from that run.

Findings already, for the stress test to confirm or add to:

| Finding | Where | What would fix it |
|---|---|---|
| An agent account does not outlive the process | Prism ID's non-extractable keys | stitch: a native device whose keys the host keeps sealed (A7) |
| A built app is gone once a register is written, and `prism.vectors`, `prism.inspect`, `prism.generate` then answer status 2 with no words | `agent-prism.mjs`: the project is made equal to the branch before each line | keep build output across a toolchain write, or say "build again" |
| `remember` waits for a person's yes even in the agent's own runtime | the remember word (HK-62) has no owner-as-agent case | an owner fact, as `promote` has its grant |
| `lexlean_format` finds prism-code's own template not in LexLean's canonical spelling (LLL1003) | prism-code 0.11.14's template | upstream, in the template |
| A theorem is named by its module in the model (`App.answers_with_the_request`), not with the project's prefix | `prism.register` | say so in the tool's description |
| `run_command` runs at once in the agent's own runtime | the exec word's run mode | as intended for the owner; recorded so the stress test looks at it |
| `catalogue_search` and `plugins_install` answer "this session has no catalogue" / "no plugins" in an agent's runtime | the agent's runtime gives the tools no catalogue or plugin store (main, #103/#104) | wire them in agent-tab.mjs and hologram-agent |
| `tools/kernel-words/agent_specs.py` writes an older `delegate` spec than the one main carries (main changed the JSON in 367a384) | the spec writer and the spec disagree | bring agent_specs.py's delegate up to the JSON, so a rerun cannot revert it |

Not done in Phase 3: the tab's own surface through the core; the IDE's debugger and version control beyond checkpoints (section 7); a published `hologram-agent` package, which the stress test needs.

The issue to raise with `afflom/stitch`, for the owner to send (decision A7): "A native device (deviceClass native) cannot keep its keys across a restart outside a browser: createDevice makes them non-extractable, and Node has no IndexedDB to hold a CryptoKey. Proposed: an option for native devices to make the keys extractable only to be sealed at once by a host-supplied key-wrapping key (AES-KW or AES-GCM), with the record saying so (protection: sealed), and loadDevice to unseal them; browser devices unchanged."

## 8e. Browser native (2026-12-05)

The owner, 2026-12-05: "all 100% browser native", "agents can use it without human supervision, seamlessly accessing all Hologram capabilities in any browser", and "a canonical and seamless entry via gethologram.ai". This revises decision A2: the agent's Hologram is a browser tab, not a process; the Node runtime of 8b stays as a fallback (`hologram-agent --node`).

- The tab: `https://gethologram.ai/agent.html` (`agent-tab-page.mjs`, bundled as `agent-tab.bundle.mjs`; `agent-tab.mjs`). It opens the agent's Hologram in the page: the pinned kernels, the browser's own store, the pinned prism-code with Lean's kernel, Q on the agent's own key, and the UOR MCP core in WebAssembly. Nothing leaves the browser except the toolchain fetched once by label and Q's calls to the provider the agent named.
- No person: the page holds no person's account and offers no person's holospace, so whoever drives it is its owner. The agent keeps its branches (`promote`) and runs commands without asking; every call still goes to the tool word and every write to the source and door words.
- The account outlives the page: the agent's Prism ID is kept in IndexedDB, which holds a non-extractable key as a browser holds a person's. This closes the first finding of 8d without a change to stitch.
- Reached three ways, all answered by the same page: `await hologram.mcp(message)` for an agent that drives a browser; `hologram-agent` (now a relay by default), which opens the page in a headless browser with a profile kept under its home and carries stdio or loopback HTTP to it, for an agent with no browser; and WebMCP (`navigator.modelContext.registerTool`) where a browser offers it (not verified in any shipping browser).
- The entry: `https://gethologram.ai/llms.txt` says all of this in words, `https://gethologram.ai/.well-known/mcp.json` as data (`hologram/agent-entry/1`, Hologram's own schema, since no standard for it is verified). The site's workflow publishes both, the page, its bundle and the pinned core.
- Measured, Chromium, this machine: the page ready in 0.46 s; `prism.init` 2.7 s, `lexlean_check` 4.8 s with its first fetch, `prism.check` 3.9 s, `prism.build` 0.9 s, `prism.verify` 3.0 s, `prism.run` 1.1 s, all in the tab.
- Tests: `hosts/web/test/agent-tab.browser.test.mjs` in Chromium, Firefox and WebKit: the page opens, the agent makes its Prism ID and a holospace, writes and keeps, reloads, and finds both; MCP 2026-07-28 through the core in the page. `hosts/web/test/hologram-agent-relay.browser.test.mjs`: the command carries stdio to the headless tab, and a second start finds the same Prism ID.

Left: `npx hologram-agent` needs the package published; the site needs the stack merged and the pages workflow run; the core is pinned again from the run that carries the final catalogue.

## 8f. gethologram.ai/mcp, for agents that take only a public address (2026-12-06)

The owner, 2026-12-06: "proceed with gethologram.ai/mcp". ChatGPT connectors, xAI's remote MCP and Claude.ai connectors reach an MCP server only by a public HTTPS address; a browser tab and localhost are out of their reach. This is the one place Hologram runs on a server, and it says so: decision A2 is revised for these agents only.

- Why not an edge function: a Cloudflare Worker has 128 MB of memory, and Lean's kernel image alone is about 77 MB. So the server is the browser itself.
- `hosts/web/mcp-bridge/hologram-mcp.mjs`: a headless Chromium holding one `agent.html` tab per agent, each on its own profile kept on disk, so every decision, key and proof is the tab's as in any browser. The tabs open idle agents on demand and close the least recently used past a cap (8 by default).
- Identity: a token of 32 random bytes, given once when an agent calls `account` with `{"action":"create"}` and no token; then `Authorization: Bearer <token>`, or `https://gethologram.ai/mcp/<token>` for a client that sets no header. Only the token's SHA-256 is kept, as the name of the agent's profile folder. With no token an agent may discover, list, read and make its account, and nothing else. 120 messages a minute per agent.
- The UOR core at the edge: a 2026-07-28 request with a token is checked by the core on the real HTTP request (headers, the Origin and Host allow-list, parameters, rate) before any tab is asked; each tool call it admits is one effect carried to the agent's tab. Older revisions go to the tab as messages.
- Deployed on Cloudflare only (the owner, 2026-12-06: "use cloudflare only"). `deploy/worker/` is a Worker on the route `gethologram.ai/mcp*`, with one Cloudflare container per agent built from `deploy/mcp/Dockerfile` (Playwright's image at 1.56.1), standard-2 (1 vCPU, 6 GiB), asleep after ten idle minutes, and one more for the lobby. The rest of the site stays GitHub Pages behind Cloudflare's proxy. `deploy/worker/route.mjs` names an agent's container by its token's SHA-256, wakes it only when that agent's profile is kept, makes the token itself for a new account (so it can name the container), refuses any `x-hologram-` header from a caller, and allows five new accounts a minute per address. A container's disk does not outlive it, so the Worker keeps each agent's browser profile (its store and Prism ID, without the browser's caches) in the R2 bucket `hologram-agent-profiles`: saved when the account is made and before the container sleeps, put back when it wakes, through `/_hologram/profile/<hash>`, which `hologram-mcp` serves only with `HOLOGRAM_INTERNAL=1`. What an agent did after the last save is lost if its container ends without sleeping. Chromium runs with `--disable-dev-shm-usage` (`HOLOGRAM_CHROMIUM_ARGS`), since a container's `/dev/shm` is small. The image is still built, smoke-tested and pushed to `ghcr.io/hologram-technologies/hologram-mcp` by `.github/workflows/mcp-server.yml`, which deploys the Worker, its containers and the bucket on main when the repository has the secret `CLOUDFLARE_API_TOKEN`.
- Measured, the image on this machine (Docker in WSL), as a cloud agent calls it: tools/list at first contact 0.28 s, an account 0.69 s, `prism_init` 6.1 s, `prism_check` 9.5 s, `prism_build` 3.0 s, `prism_run` 2.2 s; 856 MB with the lobby and one agent.
- Tests: `deploy/worker/route.test.mjs` (the Worker's routing, with stand-ins for containers, R2 and the rate limiter) and `hosts/web/test/hologram-mcp.browser.test.mjs`: an account made with the Worker's token kept through its profile across an empty disk; discovery with no token, a refusal of anything more, the account and its token, calls by header and by address, 2026-07-28 through the core at the server with a mismatched header refused, a bad or unknown token and a foreign origin refused, and the account found again after a restart.
- κ: the core's build in Actions is named by the label of its inputs (the provider's sources, the shim, the assemble script, the core's commit and LexLean revision) and reused when they are unchanged.

What the owner does to put it live: gethologram.ai's DNS records are proxied by Cloudflare (done 2026-12-06, after the hub's stale `gethologram.ai/*` route on the Worker `gethologram-edge` was removed; the hub moved to holohub.io). The Cloudflare account needs the Workers Paid plan (containers) and an R2 subscription, and the repository the secret `CLOUDFLARE_API_TOKEN` (Workers, Containers and R2 edit); the next push to main then deploys. Costs are Cloudflare's usage pricing, bounded by `max_instances` (50) and sleep after ten idle minutes.

## 8g. Apps, driven by an agent as a person drives them (2026-12-06)

At the Electron session's request (hosts/web/electron, PRs #116 and #118): every Hologram app is an Electron-shaped package named by one κ label, run in the tab by `launchElectron`, every request decided by one `decide(grant, ...)`. An agent drives an app exactly as a person does, under the same grant and the same decide(), through the MCP it already has: no new server, the same tools in agent.html, hologram-agent and gethologram.ai/mcp.

- `hosts/web/agent-apps.mjs`: `app_launch` (by κ label from the agent's store, or from a folder of its holospace, stored first by `storeApp`), `app_windows`, `app_snapshot` (an ARIA snapshot read inside the window, named by the κ of its text), `app_click` and `app_type` (by ref, on a named snapshot; refused as `snapshot.stale`, with the current label, when the window changed), `app_ipc` (sent as the window's renderer would, decided as `ipc(channel)`: a channel the app does not declare is `undeclaredChannel`), `app_refusals`, `app_kill`. Whether a call is made at all is the tool word's (HK-27), by effect: read for windows, snapshot and refusals, write for the rest.
- In agent.html the windows are sandboxed frames (`electron/window.html`) in `#apps`, so the page's policy allows `frame-src 'self'`. The Electron host is loaded unbundled from `electron/`, since it finds its shim files beside itself.
- Snapshots are the same form as Q's `browser_snapshot` (`- role "name" [ref=eN]`, nested, labelled), not byte-identical: the window walks its own DOM, since a window on its own origin cannot import the shell's `aria-snapshot.mjs`.
- A label the agent's store does not hold is pulled from the Prism registry (registry.uor.foundation, namespace hologram/apps) by `openByLabel` (hosts/web/electron/open-app.mjs, #120): the folder manifest and each file blob, every byte hashed again against its label (`kappa.mismatch` on wrong bytes), blobs already held skipped. Publishing apps there needs the registry's credentials, the owner's.
- The UOR core's catalogue lists the app tools (tools/mcp-core/render.mjs); the pinned core is rebuilt in Actions to carry them.
- Tests: `hosts/web/test/agent-apps.browser.test.mjs`, in Chromium, Firefox and WebKit: the markdown editor pulled from a local registry by its label into an empty store (and not asked for again), a blob served wrong and an absent label refused; launched from a holospace folder, read, typed into, a stale snapshot and an undeclared channel refused, a tool word's refusal stopping a call, the app killed; and agent.html listing the tools over MCP and framing a window under its policy.

## 8h. Q, every agent's point of contact (2026-12-06)

The owner, 2026-12-06: "make sure agents can seamlessly create PrismID and use all Hologram capabilities without human input, all 100% in browser. Q is the canonical point of contact for every agent, just like the case for human users." Decided with the owner: Q greets and guides, and the agent may still call every tool; Q's words need no model; every agent's Hologram runs in a browser tab (its own, hologram-agent's headless one, or the one gethologram.ai/mcp keeps for it).

- `hosts/web/agent-q.mjs`: the tool `q`, first in every agent's list. With no arguments Q makes the agent's Prism ID when it has none and greets it, with where it is (its holospace, its Prism projects on its branch) and the next step. `ask` gives a section of Q's guide (start, prism, apps, holospaces, account, share, errors, model). `goal` hands the work to Q's session (agent_run), on a model the agent gives it with its own key.
- After every call Q adds the next step as `q` in the answer, or what a refusal or error means and what to do (the template's register row, CONFORMANCE.md, a rejected proof, LexLean's codes). A refusal's text carries it as "Q: ...".
- Every call is held to its tool's input schema before it runs: a wrong or missing argument is answered `tool.arguments`, naming what the tool takes, rather than failing later as something else ("cd: undefined").
- On gethologram.ai/mcp an agent's first `q` with no token makes its account, as `account` create does (the Worker and hologram-mcp both): its token comes back with Q's greeting.
- What an agent reads names tools as it calls them (`prism_check`, not `prism.check`): descriptions, the welcome and llms.txt, and the core's catalogue.
- Found by six Claude agents on the live server the same day and fixed: an account lost when its container slept unseen (the restore is now decided by asking the container, #132); arguments never checked; dotted names; prism_register missing from the first steps.
- Not yet: Q on the model that runs in the browser when the agent gives no key; promoting twice in one open holospace (the apply word answers conflict until it is opened again); an intermittent "launch verdict is blocked" from prism_run under load; a check that every capability a person has, an agent has.
- Tests: `agent-tab.browser.test.mjs` (Q greets, makes the Prism ID, answers a question, names a wrong argument, guides after prism_init and lexlean_check); `hologram-mcp.browser.test.mjs` (a first q with no token makes a second agent and gives its token).

## 8i. Q's tools before any door is public (2026-12-14)

Spec 8a.2 asks three things of Q's tools before a door to Q goes public. Found by two Claude agents building apps through `hologram-agent --node`.

- A model folder is checked with its project's contract. `prism_check` and `prism_build` given `<project>/app` run at the nearest folder above it with a `prism.toml`, where the register (`model/ids.toml`) is. Before, prism-code ran at `app`, found no register, checked no contract (R1 to R6), and the launch verdict then opened the holo as verified.
- Every call is held to its tool's schema, in the tab and in the node runtime alike, at two layers: Q's door (`qDoor` in `hosts/web/agent-q.mjs`, shared by `agent-tab.mjs` and `hologram-agent --node`) and the tool table itself (`agentTools` call), so the in-tab agent's own calls are held too. A name a tool does not take is answered `tool.arguments`, naming what it takes. Where a tool refuses an argument by design, the reason is said beside it; it is listed in the tool's `_meta["hologram/refuses"]` (prism_register: `failure` and `negative` are the person's to register, R5). `--node` now offers `q` first, as the tab does.
- `prism_eval` and `prism_run` hand their words to the Prism shell as words, not as a line: no line is read, so a request of any length, with its newlines (a step request `s<state>\n<event>`), is passed as it is; the kernel's command word still decides the call. eval's requests are no longer taken for paths; only `--project` is.
- A verb that fails (any status but 0) is the call's error: its result carries `error: "verb.failed"` beside the whole report, and every door answers it with MCP's `isError: true` (`outcomeOf` in `agent-surface.mjs`, one copy for mcp-serve, the UOR core's effects and WebMCP). MCP's spec puts an error the model can act on in the result with `isError`, not in a protocol error; an OpenAI-shaped door carries the same text as the function call's output.
- Not yet: the catalogue stated once in LexLean, with MCP tools/list, OpenAI function tools, OpenAPI 3.1 and this argument check projected from it (spec 8a.1). It needs the LexLean capability `schema-projection` (model/network/hub/model/hosts.toml); until then the check is the hand-written one above.
- The UOR core's catalogue (`services/mcp/src/HologramCatalogue.lex.tex`) is rendered again; the pinned core (`hologram-core.json`) carries the old descriptions until it is rebuilt and pinned in a commit of its own.
- Tests: `hosts/web/test/q-tools.test.mjs` (each defect planted back fails its test); `agents-gate.test.mjs` (q first and the schema in `--node`; the renamed-theorem reproduction run by the pinned toolchain at `probe` and at `probe/app`).

## 9. Not verified

1. The UOR core's speed in WebAssembly. (Settled 2026-12-05: its generated Rust, `mcp_step` at `2f307e2`, builds for `wasm32-unknown-unknown` unchanged, in 33 s, a 3.3 MB library; not yet linked into a module or run.)
2. Previews and the IDE's services under Node. (Settled 2026-12-05 for the rest: the kernels, the store, the branch and the pinned toolchain with Lean's kernel run under Node in `hologram-agent`, section 8b.)
3. (Settled 2026-12-05: `hologram-agent` is not taken on npm.)
4. stitch's `delegate` role carries an expiry. If it does not, the expiry is the delegation capsule's (`delegate`, HK-34), not the bind's.
5. The `taint` word has an event for another agent's message; if not, one value is added.
6. Which agent programs still send `initialize`.
