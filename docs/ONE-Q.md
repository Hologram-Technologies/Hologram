# One Q

The owner, 2026-12-12: "lets unify Q from holohub and hologram into one agent / written 100% in lexlean".

**Where it stands:**
- **One kernel builds today.** Hologram's agent kernel (`agent/`, `holospace-agent-kernel`) now also answers Q's own word, `q`, with everything holohub's Q decided. All 336 theorems are proved by Lean's kernel, and all 661 acceptance vectors pass.
- **Both hosts open it the same way.** holohub.io's panel and the Hologram desktop open it by its BLAKE3 κ, from the shell's one pin file, `shell/kernels/kernel.json`.
- **Not finished.** Most of Q's decisions in the Hologram app are still made in JavaScript beside the kernel. The plan below says which ones, and in what order they move.

## 1. The two Qs, side by side

| | Hologram's Q (`agent/`, `shell/agent-*.mjs`, `shell/q.mjs`) | holohub's Q (was `qhub/`, now in `agent/`; `shell/q-hub/`) |
|---|---|---|
| Kernel | 37 judge words (egress, secret, model, context, tool, bridge, apply, taint, budget, account, roster, improve, repair...), 328 theorems, 605 vectors | 1 conversational word: intent, language, verdict and the answer text; 8 theorems, 45 vectors |
| What Q says | English sentences in JavaScript: the guide and greeting (`agent-q.mjs`), the desktop replies (`q/commands.mjs`), about 40 panel status lines (`agent-panel.mjs`) | Every answer, title, step line and refusal in the kernel, in 12 languages |
| Understanding words | Regular expressions in JavaScript (`agent-q.mjs` topicOf, `q/commands.mjs` understand); a model when one is granted | Word tables in the kernel, 12 languages, one pass |
| What Q may do | Effect classes 0 to 3, run modes (ask, agent, everything), roster grants per agent | One signed setting, Off, Read, Write or Own, plus a daily budget, shared by the person and agents |
| Reasoning | A granted model runs an agent loop with tools, skills, memory, review and delegation | None: Q answers from its own tables |
| Skills | `.holospace/skills/<label>` records; adopt, trial, improve and repair words | None |
| Agents | MCP pairing (bridge, arrive), Q as every agent's point of contact | `window.q` in the tab |
| Money | A budget word on model tokens | Runs paid through the Payments wallet (PR 324) |
| Voice | Hologram's engines and the voice kernel | The same engines, through `q-voice.mjs` |

**Decided twice today, and settled once in the plan:**
- **Permission:** holohub's Off/Read/Write/Own and Hologram's effect classes with run modes. One ladder belongs in the kernel; the mapping is the owner's decision (section 4).
- **Spending:** three budgets. holohub's per-day cents, Hologram's budget word on model tokens, and the wallet's own per-day and ask-above limits.
- **Untrusted input:** holohub's `tainted` flag and Hologram's taint word (HK-31). The taint word should be the one.
- **Understanding words:** three parsers. holohub's kernel tables, `agent-q.mjs` topicOf and `q/commands.mjs` understand.
- **What Q says:** four places. holohub's kernel, `agent-q.mjs`, `q/commands.mjs` and `agent-panel.mjs`.
- **Agent entry:** `window.q.ask` and the MCP `q` tool. Both should ask the one word.
- **Record and undo:** holohub's signed change records and Hologram's branch and hunk accept or undo (HK-29, HK-60).
- **Identity:** on one device there are up to three Prism IDs: holohub's panel, the wallet frame's on the accounts origin, and Hologram's account. This conflicts with the owner's "one Prism ID everywhere".

## 2. One Q

- **One LexLean project:** `agent/` in the Hologram repository. Q's modules are `HolospaceQ` (rules), `HolospaceQProofs` (guarantees) and `HolospaceQText` (words, answers, 12 languages). They sit beside the 37 judge words, and `HolospaceAgent.route` sends the word `q` to them.
- **One κ:** the built holo is pinned in `shell/kernels/kernel.json` as the kernel answering `q` and the judge words. Every host opens it only when its bytes are that κ.
- **Differences are data, not code paths.** A request carries:
  - the page kind: holohub's seven, plus 7 for the Hologram app;
  - the level and budget the person signed;
  - whether the asker is the person or an agent;
  - whether the words are untrusted.

  The kernel has no "holohub" or "app" branch beyond the page kind's own texts.
- **Skills as addressed objects.** A skill would be a LexLean module or holo named by its κ. The kernel admits it by the `extend` word, as Hologram already does for skills, and both hosts load the same κ. holohub's intent word tables would be the first such skill, moved out of `HolospaceQText`. This is not built yet.

## 3. What stays outside the kernel

Only thin hosts stay outside: whatever touches a screen, a network, a key, a microphone or a model's weights, and never chooses.

**Stays, about 2,200 lines of Hologram's 8,941:**
- **I/O hosts:** `agent-kernel` (request lines), `agent-branch`, `agent-providers` (provider HTTP), `agent-local`, `agent-host`, `agent-bridge` (loopback socket), `agent-context` (reads files), `agent-embed`, `agent-hold`, `agent-mcp-client`, `agent-memo`, `agent-memories`, `agent-page`, `agent-parallel`, `agent-pieces`, `agent-prefix`, `agent-rerank`, `agent-review`, `agent-secrets`, `agent-sync`, `agent-vault`.
- **holohub's side:** `shell/q-hub/q.mjs` (panel, signing, storage), `q-voice.mjs` (engines) and `q-wallet.mjs` (the frame).
- **The desktop shell:** `shell/q.mjs`, with its orb and window management.

**Moves into the kernel, about 2,100 lines that mostly decide:**
- `agent-q.mjs`: the guide, greeting, next-step advice and topicOf regular expressions. These become text rows and the `q` word's intents.
- `q/commands.mjs`: the desktop intent parser and its replies. These become intents of the `q` word; the host keeps only the act it performs.
- `agent-session.mjs`: the modes table, compaction at 0.8, turn caps (12 turns, 16 calls), skill fit and order, and the "not done" self-push rule.
- `agent-always.mjs`: the whole "Always allow" rule.
- `agent-compact.mjs` (HK-77), `agent-drive.mjs` (HK-80), `agent-project.mjs` (HK-75) and `agent-steer.mjs` (HK-76). Each is a rule table written in JavaScript with no kernel word yet.
- `agent-policy.mjs`: the narrowing algebra.
- `agent-scoreboard.mjs`: the better, worse or same verdict.
- `agent-register.mjs` and `agent-catalogue.mjs`: their validation and ranking rules.
- `agent-link.mjs`: the link rule table.
- `agent-graph.mjs`: retrieval weights. This is the one exception to weigh: it is an algorithm, not a permission, and moving it is a speed question.

**Mixed files, about 4,650 lines.** The host part stays and the deciding lines move:
- `agent-tools.mjs`: effect classes, repair tries, output caps.
- `agent-panel.mjs`: provider order, status text.
- `agent-machines.mjs`, `agent-tab.mjs`, `agent-index.mjs`, `agent-account.mjs`. The account file holds ACCOUNT and ARRIVE tables duplicated in JavaScript, used when the kernel answers invalid; those should go.
- `agent-local-chat.mjs`, `agent-roster.mjs`, `agent-capsule.mjs`, `agent-plugins.mjs`, `agent-grants.mjs`.
- `agent-apps.mjs`, `agent-extend.mjs`: the server state is decided without asking the kernel.
- `agent-helpers.mjs`: the merge-conflict check.
- `agent-search.mjs`: the refusal for a local holospace.
- `agent-web-tools.mjs`: "navigate needs network".
- `agent-mcp.mjs`, `agent-model.mjs`, `agent-models.mjs`, `agent-move.mjs`, `agent-net.mjs`, `agent-prism.mjs`, `agent-rules.mjs`, `agent-reviewer.mjs`, `agent-speculate.mjs`, `agent-surface.mjs`, `agent-tab-page.mjs`, `agent-web.mjs`, `agent-mentions.mjs`, `agent-library.mjs`, `agent-inbox.mjs`, `agent-headless.mjs`, `agent-lexlean.mjs`.

**Order of moving:**
1. Everything Q says, and the two parsers: `agent-q`, `q/commands`, the panel's status text.
2. The four JavaScript-only rule tables: HK-75, 76, 77 and 80.
3. The decisions that skip the kernel today: extend server state, local-holospace search, merge conflicts, navigate class, unclassed tool effects, and the duplicated account tables.
4. The session loop's own rules.
5. Terms (MyTerms, PR 327) and the wallet's limits as kernel words, once those land. Q's own wallet link is wired already (PR 325).

## 4. The owner's decisions (2026-12-12, "Approve all five", relayed by the master session)

1. **Permission ladder.** Read is class 0. Write is classes 1 and 2, each on the person's yes. Own is classes 0 to 2 within the budget. This is built in `HolospaceQ`: a question or "my vaults" is class 0, a vault made or deleted is class 1, and a paid run is class 2. One choice of mine is stricter than the proposal: at Own, words from untrusted content wait for a yes before *any* change, not only before class 2, so the proved guarantee that untrusted words never act unasked still holds.
2. **One budget: the wallet's limits.** Done, on the owner's own yes in this session. Q's daily budget is the wallet's per-day limit, less what the wallet spent and holds today (`hologram.wallet/1`). Q keeps no cap or spending count of its own; the panel shows the budget and sends the person to the wallet to change it.
3. **One Prism ID per device, the key on the accounts origin.** Done, on the owner's own yes in this session. The panel keeps no key; it reads the Prism ID from the wallet frame (`hologram.id/1` state) and has the frame sign Q's grant (`q.grant.person`), which the frame asks the person about on its own sheet. Q's change records (`q.change`, `q.undo`) are sent to the frame too, but it does not list them yet, so until Payments adds them, Q makes no vault change and says so.
4. **`qhub/` is retired.** Q's generator is `agent/tools/q/gen_q.py`, and it writes into `agent/app/src`. holohub.io serves the agent kernel by κ.
5. **Translations.** English is the only reviewed language (`REVIEWED` in `agent/tools/q/q_texts.py`). The kernel marks every other answer, and both hosts show "Machine translated".

## 5. What still decides outside LexLean (2026-12-12)

Moved into the agent kernel this step: the project (HK-75), steer (HK-76), compact (HK-77) and drive (HK-80) rule tables. Each JavaScript table is now one line that asks the kernel; build 370 theorems, 720 of 720 vectors; pinned blake3:ce5abed1.

| File | Lines | What still decides there |
| --- | --- | --- |
| shell/agent-session.mjs | 589 | session turns, step limits, when to stop |
| shell/agent-graph.mjs | 321 | which tool runs next |
| shell/agent-link.mjs | 157 | linkTable, a rule table not yet moved |
| shell/q/commands.mjs | 142 | the desktop commands Q recognizes |
| shell/agent-q.mjs | 108 | the guide's next-step choice |
| shell/agent-policy.mjs | 82 | allow and deny lists |
| shell/agent-scoreboard.mjs | 80 | how a run is scored |
| shell/agent-always.mjs | 74 | the always-allowed list |

shell/q-hub/q.mjs and q-wallet.mjs draw and carry; they decide nothing Q's kernel does not. Line counts are whole files, not only deciding lines; Payments' ledger format in hub-kernel.md is not there yet, so this table will move to it when it is.

Owner, 2026-12-12: all code is generated from the LexLean model, never hand-written. What is hand-written in Q's hosts is debt, each with the LexLean capability that would let it be generated:

| Hand-written | Lines | LexLean capability it waits for |
| --- | --- | --- |
| shell/q-hub/q.mjs (panel drawing, events, focus) | ~650 | a view projection that writes DOM and its event wiring from a model |
| shell/q-hub/q-wallet.mjs (frame messages) | ~110 | typed host bindings for postMessage contracts (hologram.id/1, hologram.wallet/1) |
| shell/q.mjs (desktop panel) | see file | the same view projection, for the desktop frame |
| the eight agent-*.mjs files above | ~1,500 | rule tables move as the four did; session and graph need recursion over a run's steps |
