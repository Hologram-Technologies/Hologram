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
- Admission, a skill's class (reads only, needs the person), whether each of its calls asks, and the least of two callers are decided by the skill kernel (`skill/`, `QSkill`, SKILL-01 and SKILL-04), pinned by its κ in `shell/kernels/kernel.json` as an on-demand kernel with the word `skill`. `shell/q-skills.mjs` holds a record to its bounds, writes it as numbers and reads the answer. Before the hand-written mirror it replaced was deleted, `shell/test/q-skill-kernel.test.mjs` held the two against each other on 3,000 records from a fixed seed, with no disagreement; the mirror is kept in that test only, as its oracle. Building a record from two runs (`skillFromRuns`) and expanding words into calls (`expand`) are still host code: what they build is admitted by the kernel before it is kept. SKILL-06/07 stay open.

## 3. The design

**One kernel, one shell.** Q's LexLean model is part of Hologram's agent kernel (`agent/`, modules `HolospaceQ`, `HolospaceQProofs` and `HolospaceQText`), the same Q the Hologram app asks; `shell/q-hub/` is the thin panel around it, and opens the kernel by its κ from `shell/kernels/kernel.json`. See docs/ONE-Q.md.

1. The person types words. The shell sends the kernel one line of numbers (page kind, signed level, whether the Prism ID signed it, person or agent, the person's yes, price, limit left, untrusted words) and the words.
2. The kernel reads what they asked from the words (no AI model; a table of phrases in the model, in every language the site is shown in that has its own words: 37 of its 39 (the fourteen first written, in `q_texts.py`, and 23 more, one file each in `agent/tools/q/langs/`); it also recognises Klingon and Hawaiian, which it answers in English because none of its texts can be written from those languages' published words; the panel lowercases the words in every script first; the kernel also reads which language they are in, by script and then by common words, and answers in it: every answer, title and step line exists in all 37, written by agents and not yet read by native speakers, and every answer in them is marked so. The panel's own labels and suggested questions are in the site's language too (`agent/tools/q/ui_texts.py`), redrawn in place on the site's `words:lang` event; when a question's words show no language, Q answers in the site's. Voice works in every language it can: the voice kernel's `tongue` word (HK-101) picks the engine that hears a language (Moonshine for English, Parakeet for the European languages it was made for, Whisper once one is pinned, which it is not), and its `utter` word (HK-102) the voice that speaks one (Kokoro for English, the device's own voice where one runs on the device, else the answer is shown). A language no engine here hears is typed, and its answers still spoken), judges it, and answers with a verdict and the exact sentence Q says. Page values (the model's name, licence, downloads) fill `{n}` slots as plain text.
3. When the verdict is "done", the kernel also writes the change record (`hologram.q-change/1`), the shell names it by the BLAKE3 of its bytes, signs it with the person's Prism ID and lists it under "Your changes". Undo is a new signed record naming the old one; nothing is erased.

**Three levels**, held by a grant the person signs with their Prism ID. An unsigned or altered grant counts as Off; nothing on the page can raise it.

| Level | Q may | Proved |
| --- | --- | --- |
| Read | answer and explain from the page and the person's own records | a question never changes anything |
| Write | draft a change; it happens only on the person's own yes | nothing acts below write; a draft or a deletion waits for the person |
| Own | act at once within the limit the person set; deleting still asks | nothing spends past the limit without a yes; deleting needs own |

Also proved: nothing acts without a signed Prism ID; words from untrusted text never act unasked; an agent acts alone only to spend within its limit at the own level.

**Agents.** `window.q.ask(words, { untrusted })` in the tab, under the same signed setting as the person: one level (Read, Write or Own) and one daily budget, which every spend counts against, whoever asked. An agent's own "yes" is not the person's: the kernel ignores it.

**Omnipresent, omniscient, omnipotent, as in Hologram.** Present: the same panel on every holohub page, the same kernel for people and agents. Knowing: the page's own data object (not the screen) and the person's own records on the device. Able: every action Q can take is a row in the kernel's table, so adding an action is a model change, not new host code. All three stop at the level the person signed. Today the table holds three actions (new vault, run a model, delete a vault); the rest of holohub's actions are not in it yet.

**Privacy.** The words, the page data and the records never leave the tab: the kernel is local WebAssembly and the panel makes no network request. The AI-model switch exists in settings as "Off" and does nothing yet; turning one on is to show exactly what would be sent first (the on-device engine or the Inference router).

## 4. What is LexLean and what is not

LexLean (`agent/app/src/HolospaceQ*.lex.tex`): what was asked, every decision, every sentence Q says and its formatting, money, the conversation's title, the steps shown under each answer, the change record that is signed, request parsing and refusal, and the panel's own words through the view word (`3 page level signed left started` gives the placeholder, level and what is left today, the suggestions, the empty state, the level descriptions and every voice label).

Q's answers are written in a small markup the panel draws and nothing else: a blank line between paragraphs, `- ` list lines, `**bold**`. The page's facts fill `{n}` slots after the markup is read, as text nodes, so page data can never add formatting.

Outside LexLean, and why (each is an effect a pure function cannot have):
- `shell/q-hub/q.mjs`: drawing the panel, reading the page's data object, IndexedDB, calling WebCrypto to sign, one ask at a time across tabs (a Web Lock), and reuse: an answer is kept under the BLAKE3 of its request and given again without running the kernel (hologram-compute's KV-dispatch idea; the kernel is a pure function, so this is exact).
- `shell/q-hub/q-voice.mjs`: microphone, the browser's speech recognition and speech voices, the orb's level.
- Prism ID (`shell/frame/source/identity/prism-id.mjs`, reused as is): key creation, signing, verification.
- BLAKE3 and the holo reader (`shell/vendor/prism-code`, reused as is).
- `agent/tools/q/gen_q.py`: writes the three modules, because LexLean takes text only as hex. The modules are the model; the script never decides, and its predicted vector answers are checked by the build.
- `agent/tools/q/serve-holohub.mjs`: a development mirror of holohub.io with Q added.

## 5. Measured (2026-12-12, this machine, built-in browser)

- `prism-code build` and `verify`: 8 of 8 theorems proved, 20 of 20 acceptance vectors. Holo 604,222 bytes, `blake3:e95d6b5c0d0a8d6a138e19720162f5614477115a8b1a002080610d89dfafaca2`.
- One ask, kernel only, 50 runs on a vault page: median 3.0 ms, 95th percentile 4.2 ms, worst 17.1 ms. First ask after load: 22 ms.
- A kept change: record, BLAKE3 name recomputed equal, Prism ID signature verifies, an altered copy is refused, key not extractable.

Later on 2026-12-12, after stress tests: 1,000 asks in a row, median 1.9 ms, 99th percentile 3.0 ms. Thirty parallel spends against a $0.42 limit: exactly 15 approved, $0.42 spent. A forged grant (limit edited in storage) reads as Off. Script and "ignore previous instructions" in page data are shown as text and never act. Build: 8 of 8 proved, 29 of 29 vectors.

## 5a. The panel and voice

Like Claude's browser extension: a full-height panel that slides in from the right while the page narrows beside it. While it is open the page's own width rules (`@media` in holohub's CSS) and fixed bars are judged against the width left beside the panel, so the page lays out exactly as it would in a narrower window, nothing scaled. Esc or Ctrl+I closes it; its left edge resizes it; on a phone it is a sheet.

Voice is in the same panel (the microphone in the message box), and it is Hologram's own voice, used whole: `shell/ide-voice.mjs` and the modules it opens. Silero hears that someone speaks, Smart Turn hears that they finished, Moonshine or Parakeet writes it down, Kokoro or Pocket TTS speaks, on onnxruntime-web, each on the best hardware the device has, every step decided by Hologram's voice kernel. Its files are pinned by the BLAKE3 label of their piece tables (`shell/models/`), fetched once on the person's yes (the size is shown first), every 1 MiB piece checked, and kept on the device, so voice opens again offline. Nothing is rebuilt: `shell/q-hub/q-voice.mjs` only opens Hologram's kernels and store, starts and stops the voice, gives each thing heard to Q's kernel and Q's answer back to be spoken. Audio and words never leave the device; the only network use is the one-time download of the voice's own files from their pinned sources.

What it feels like, after ElevenLabs' agent widget (studied in the built-in browser, 2026-12-12, no call started): the conversation moves up and fades, and Hologram's orb (`shell/q/orb.mjs`, WebGPU on a worker, WebGL2, then its still image) takes the middle of the panel, listening, thinking or speaking, swelling with the real voice level. Under it: the state in small capitals, what you say as you say it, then Q's reply in the reading serif while it is spoken. A round End button and "Type instead" at the bottom. You can talk over Q; it stops at once and ignores its own voice heard back. Every turn stays in the conversation as text.

Speed: Q's answer takes milliseconds, so the waits are the voice's own: Hologram measured 50 to 100 ms from the end of speech to the words, and 2.0 to 2.2 s to first sound in Chrome on a GPU (5.6 s or more in WebKit, 7 s or more in Firefox); ElevenLabs aims for under 0.7 s. holohub's pages are not cross-origin isolated, so the voice runs on one thread there, slower than in Hologram; isolating holohub (COOP and COEP) would give it threads.

Measured here (2026-12-12, built-in browser, a machine with a GPU, one thread): the one-time download took about two minutes with the pane hidden; after it, the voice opens from the device in 6 to 7 s. Kokoro runs on the GPU in a worker and Moonshine Base on the CPU, with Smart Turn judging the end of a turn. The first spoken piece ("Qwen3-0.6B is a model", 3.1 s of sound) is ready in 0.9 s and the next (2.2 s of sound) in 0.7 s, so after the first piece the voice is made faster than it is spoken; a piece said before comes back at once. Moonshine wrote down 10.9 s of Q's own voice in 1.2 s, all words right but "Qwen" (heard as "when"). Not tried: a spoken turn from a microphone, which the built-in browser refuses (the panel then says the voice did not open and offers typing).

## 5b. The look: one canonical style, written in LexLean

Q's look is model data (`agent/tools/q/style_q.py`) rendered into the agent kernel: its tokens (`q 4 <mode>`, dark 0 and light 1) and its whole stylesheet (`q 5 <part>`). `agent/tools/q/project_style.mjs` asks the pinned kernel and writes `shell/q-hub/q.css`; `shell/test/q-style.test.mjs` fails when they differ. The generator checks WCAG contrast for every text colour in both modes (a check, not a theorem). The feel follows the familiar desktop assistant: one sans for answers, steps as one quiet line that opens into a ticked list, a single-row raised composer, cards with round marks and blue for what is chosen. Hologram's own: no other product's marks, names or colours. The rest of Hologram's surfaces are not yet on it (the plan is in the coordinator's notes, `canonical-style.md`).

## 5c. Facts from a file carry their source

A fact Q would keep from a person's file is judged by the kernel (request `6 begin stop length quote-bytes`, then the recorded κ, the source's current κ, the quote and the range's text): kept only if it names its source, the source is unchanged, the range lies inside it and the quote is that range's text exactly; otherwise held with one reason: `no_source`, `range_outside_source`, `quote_not_found`, or `source_changed` (the fact names a κ, but the file is no longer that one). Four theorems are proved over the judge (`nothing_is_kept_without_a_source`, `a_kept_fact_quotes_its_source_exactly`, `a_held_fact_always_has_a_reason`, `a_changed_source_unbinds_its_facts`); the byte comparisons that feed it are the request word's, covered by ten vectors (exact, off by one, empty, past the end, changed κ, no source, misquoted, case). `shell/q-source.mjs` asks it and words the answer "found in source", never "verified". A quote and its range fit one 1,024-byte request; a longer one is refused, not cut. Kept and held facts live in one κ-addressed fact book in the person's store (`factBook`, hologram/q-factbook/1), moved only by compare-and-set; reading a file again (`q.fileRead`) holds the facts it no longer bears out. Asking "why do you think X?" (request 7 reads the question as one, by each language's own phrases) shows the quote, the file, the characters and "found in source"; held facts are listed with their reason in plain words (request 8, in all 37 languages) to keep or discard. A fact the person keeps is theirs, never labelled found in source. Which kept fact a question is about is a word-overlap search in the host, not a decision.

## 6. What the hub needs to take it

Four files (`q.mjs`, `q-voice.mjs`, `q.css`, the holo), Hologram's voice and orb modules, kernels and piece tables (`shell/` as it is, or loaded from gethologram.ai), the two shared modules it imports, and one line in `web/hub.mjs` after a model page is drawn:

```js
document.dispatchEvent(new CustomEvent("hub:page", { detail: { kind: "model", model: m } }));
```

Other pages are read from the path until they send the same event.

## 7. Stubbed or not done

- Running a model is paid through the one wallet (Payments, PR 324), in `shell/q-hub/q-wallet.mjs`.
  - Q's kernel first judges the run under the person's level and daily budget, at the seller's own price in cents rounded up.
  - The wallet frame on the accounts origin then pays under its own limits and terms, and asks the person itself above their "pay without asking" limit. Its question appears above Q's message box.
  - Only a paid run is kept as a change, with the wallet's receipt. It cannot be undone, because the money has moved; a refused one says why and that nothing was paid.
  - Every run goes to the test seller's small model until the Inference router lists a seller for each model.
  - Outside localhost, Q pays nothing until the page names the accounts and providers origins in `<meta name="hologram-accounts">` and `<meta name="hologram-providers">`.
- A new vault is a signed record on the device; it is not published through `publishVault` to any storage provider.
- Raising a level is a click in Q's settings, signed. Requiring the passkey prompt for raising (as Payments does) is not enforced: no passkey is bound in the test identity.
- Two liveness facts (a question on any page is answered; a deletion at the write level is refused as above it) are tested by vectors, not proved: the prover's search did not find them.
- The phrase table is small: it understands questions, new vault, run, delete, and "my vaults". Q learning new phrasings as skills (Hologram's `hologram.skill/1`) is not connected.
- On a phone, holohub's own page is wider than the screen (476 px in 375); the sheet is sized to the visible screen to work around it.
