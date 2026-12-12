# Q on holohub.io

Q is one "Ask Q" panel on every holohub.io page. It knows what is on the page and what belongs to the person on this device, and it acts on what they ask at the level they signed. It runs entirely in the tab: no server, and no AI model.

Written 2026-12-12. Built in this branch; not on holohub.io.

## 1. What the two reference assistants do (public docs, read 2026-12-12)

| | Cloudflare dashboard "Ask AI" (Agent Lee, beta) | Claude in Chrome |
| --- | --- | --- |
| Page context | The account's APIs (zones, DNS, Workers, R2), dashboard and docs search. Whether it sees the open page is not documented. | Screenshots of the tab. The tools also read the accessibility tree and page text. |
| Acting | Writes TypeScript against Cloudflare's API through its MCP server, run in a sandbox behind a proxy that holds the credentials. | Navigates, clicks, types. |
| Confirmation | Reads go through; every write waits for approval in the panel, and the post says it cannot skip this. An undo is a new write. | Three modes: approve each action, automatic with a safety check, or skip approvals. Always asks before downloads, sensitive data, deletion and permission changes; purchases and account creation are refused. |
| Limits | One account per session; the access template caps it (read-only template still answers); no billing, tokens or raw logs. | Per-site permission; admin allow/block lists; blocked categories; a prompt-injection classifier plus a check on every action. Reported attack success under 1.5%, not zero. |
| What leaves the device | Everything: inference on Cloudflare's servers; conversations kept a year. | Screenshots and conversation go to Anthropic's servers. |

Sources: developers.cloudflare.com/agent-lee (2026-11-18), blog.cloudflare.com/introducing-agent-lee (2026-04-15), support.claude.com articles 12902428 and 12902446, claude.com/blog/claude-for-chrome (2025-08-25), anthropic.com/research/prompt-injection-defenses (2025-11-24).

What to take: Cloudflare's split (reads free, every write a proposal the person approves, undo is a new change) and its grounding in real account state. Claude's levels of autonomy. What to avoid: both send the page to a model server, and Claude's defence against injected instructions is a classifier with a non-zero miss rate.

## 2. Q in Hologram today (read from this repository)

- A rule is a kernel word: a LexLean decision table over a few small facts (`agent/app/src/HolospaceTool.lex.tex`), built to WebAssembly and asked by the shell with one line (`shell/agent-kernel.mjs`). The shell only puts facts in order and reads the one-word answer.
- Read, write and own are enforced today by the `tool` word: `effect` (read, write, network, control) against `allowed` (the class the person granted), plus `consent` (none, fresh, own). The person's grant is `holospace/agent-settings/1` (`shell/agent-grants.mjs`); a signed team policy can only narrow it (`shell/agent-policy.mjs`).
- A skill (`hologram.skill/1`, `shell/q-skills.mjs`, on main since PR 314) is a record of words with holes and tool calls, written as one canonical LexLean module and named by the BLAKE3 of its text. It is chosen when the person's words fit its words position by position; it runs with no model call.
- A skill improves by being learned: two runs of one shape that differ in one word become one skill with a hole (`QSkill.lex.tex`, SKILL-03, proved). A changed skill is kept only if it does better on held-out tasks (`improve` word).
- Admission is still decided by a hand-written JavaScript mirror of the proved `QSkill` checker; the shell does not yet ask the skill kernel (SKILL-06/07 are open).

## 3. The design

**One kernel, one shell.** `qhub/` is a Prism project. Its LexLean model decides everything Q does; `shell/q-hub/` is the thin panel around it.

1. The person types words. The shell sends the kernel one line of numbers (page kind, signed level, whether the Prism ID signed it, person or agent, the person's yes, price, limit left, untrusted words) and the words.
2. The kernel reads what they asked from the words (no AI model; a table of phrases in the model), judges it, and answers with a verdict and the exact sentence Q says. Page values (the model's name, licence, downloads) fill `{n}` slots as plain text.
3. When the verdict is "done", the kernel also writes the change record (`hologram.q-change/1`), the shell names it by the BLAKE3 of its bytes, signs it with the person's Prism ID and lists it under "Your changes". Undo is a new signed record naming the old one; nothing is erased.

**Three levels**, held by a grant the person signs with their Prism ID. An unsigned or altered grant counts as Off; nothing on the page can raise it.

| Level | Q may | Proved |
| --- | --- | --- |
| Read | answer and explain from the page and the person's own records | a question never changes anything |
| Write | draft a change; it happens only on the person's own yes | nothing acts below write; a draft or a deletion waits for the person |
| Own | act at once within the limit the person set; deleting still asks | nothing spends past the limit without a yes; deleting needs own |

Also proved: nothing acts without a signed Prism ID; words from untrusted text never act unasked; an agent acts alone only to spend within its limit at the own level.

**Agents.** `window.q.ask(words, { untrusted })` in the tab, under a separate grant the person signs for agents. An agent's own "yes" is not the person's: the kernel ignores it.

**Omnipresent, omniscient, omnipotent, as in Hologram.** Present: the same panel on every holohub page, the same kernel for people and agents. Knowing: the page's own data object (not the screen) and the person's own records on the device. Able: every action Q can take is a row in the kernel's table, so adding an action is a model change, not new host code. All three stop at the level the person signed. Today the table holds three actions (new vault, run a model, delete a vault); the rest of holohub's actions are not in it yet.

**Privacy.** The words, the page data and the records never leave the tab: the kernel is local WebAssembly and the panel makes no network request. The AI-model switch exists in settings as "Off" and does nothing yet; turning one on is to show exactly what would be sent first (the on-device engine or the Inference router).

## 4. What is LexLean and what is not

LexLean (`qhub/app/src/`): what was asked, every decision, every sentence Q says and its formatting, money, the conversation's title, the steps shown under each answer, the change record that is signed, request parsing and refusal, and the panel's own words through the view word (`3 page level signed left started` gives the placeholder, level and what is left today, the suggestions, the empty state, the level descriptions and every voice label).

Q's answers are written in a small markup the panel draws and nothing else: a blank line between paragraphs, `- ` list lines, `**bold**`. The page's facts fill `{n}` slots after the markup is read, as text nodes, so page data can never add formatting.

Outside LexLean, and why (each is an effect a pure function cannot have):
- `shell/q-hub/q.mjs`: drawing the panel, reading the page's data object, IndexedDB, calling WebCrypto to sign, one ask at a time across tabs (a Web Lock), and reuse: an answer is kept under the BLAKE3 of its request and given again without running the kernel (hologram-compute's KV-dispatch idea; the kernel is a pure function, so this is exact).
- `shell/q-hub/q-voice.mjs`: microphone, the browser's speech recognition and speech voices, the orb's level.
- Prism ID (`shell/frame/source/identity/prism-id.mjs`, reused as is): key creation, signing, verification.
- BLAKE3 and the holo reader (`shell/vendor/prism-code`, reused as is).
- `qhub/tools/gen_qhub.py`: writes the three modules, because LexLean takes text only as hex. The modules are the model; the script never decides, and its predicted vector answers are checked by the build.
- `qhub/tools/serve.mjs`: a development mirror of holohub.io with Q added.

## 5. Measured (2026-12-12, this machine, built-in browser)

- `prism-code build` and `verify`: 8 of 8 theorems proved, 20 of 20 acceptance vectors. Holo 604,222 bytes, `blake3:e95d6b5c0d0a8d6a138e19720162f5614477115a8b1a002080610d89dfafaca2`.
- One ask, kernel only, 50 runs on a vault page: median 3.0 ms, 95th percentile 4.2 ms, worst 17.1 ms. First ask after load: 22 ms.
- A kept change: record, BLAKE3 name recomputed equal, Prism ID signature verifies, an altered copy is refused, key not extractable.

Later on 2026-12-12, after stress tests: 1,000 asks in a row, median 1.9 ms, 99th percentile 3.0 ms. Thirty parallel spends against a $0.42 limit: exactly 15 approved, $0.42 spent. A forged grant (limit edited in storage) reads as Off. Script and "ignore previous instructions" in page data are shown as text and never act. Build: 8 of 8 proved, 29 of 29 vectors.

## 5a. The panel and voice

Like Claude's browser extension: a full-height panel that slides in from the right while the page narrows beside it. While it is open the page's own width rules (`@media` in holohub's CSS) and fixed bars are judged against the width left beside the panel, so the page lays out exactly as it would in a narrower window, nothing scaled. Esc or Ctrl+I closes it; its left edge resizes it; on a phone it is a sheet.

Voice is in the same panel (the microphone in the message box). Q's answer takes milliseconds, so the waits are only hearing the end of a turn (650 ms of quiet in the live transcript) and the first sound (the first sentence is spoken alone). The person can talk over Q and Q stops at once; Q's own words heard back are ignored.
- Hearing: the browser's speech recognition in its on-device mode only (`processLocally`, Chrome and Edge 139 and later after the browser's own one-time speech pack, which the person approves). The default mode sends audio to a web service, so it is never used: where on-device hearing is missing (Safari, Firefox today, this app's built-in browser), Q says so and does not listen.
- Speaking: only voices installed on the device (`localService`).
- Not done: Hologram's own in-tab engines (Silero voice detection, Smart Turn, Moonshine, Kokoro; about 140 MB once, checked by BLAKE3) would make voice work in every browser and sound better; they are not lifted into holohub yet. Voice was not tried end to end here: the built-in browser has neither on-device hearing nor local voices.

## 6. What the hub needs to take it

Four files (`q.mjs`, `q-voice.mjs`, `q.css`, the holo), the two shared modules it imports, and one line in `web/hub.mjs` after a model page is drawn:

```js
document.dispatchEvent(new CustomEvent("hub:page", { detail: { kind: "model", model: m } }));
```

Other pages are read from the path until they send the same event.

## 7. Stubbed or not done

- Running a model records a signed approval at a fixed test price of $0.02; no inference request is made, and Q says so. The Inference router and Payments wire the real run and price.
- A new vault is a signed record on the device; it is not published through `publishVault` to any storage provider.
- Raising a level is a click in Q's settings, signed. Requiring the passkey prompt for raising (as Payments does) is not enforced: no passkey is bound in the test identity.
- Two liveness facts (a question on any page is answered; a deletion at the write level is refused as above it) are tested by vectors, not proved: the prover's search did not find them.
- The phrase table is small: it understands questions, new vault, run, delete, and "my vaults". Q learning new phrasings as skills (Hologram's `hologram.skill/1`) is not connected.
- On a phone, holohub's own page is wider than the screen (476 px in 375); the sheet is sized to the visible screen to work around it.
