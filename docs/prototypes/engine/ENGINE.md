# One engine: any model, one call

A design, with trials and a proved model of its decisions. 30 December 2026. **The engine itself is not built.** What exists is listed under "What exists"; everything else on this page is intent.

## In one line

One call, `pipeline(task, model)`. Behind it one implementation, generated from one LexLean model, in which a model, its pieces, a conversation and an answer are all objects under their κ (the BLAKE3 name of their own bytes).

## The question, turned round

1. **Not an engine for every model. Every model as an object the one engine reads.** A model is two objects: its weights and its graph, a list of operations from one small set. Running "any model" means reading any graph made of operations we have. One that needs a missing operation is refused, and the operation is named.
2. **Not a faster download. Less that has to arrive.** Pieces come by κ, each checked on arrival.
3. **Not a faster calculation. Less calculated.** An answer is kept under the κ of its exact question. A longer prompt pays only for its end.

## What exists

| Thing | State |
|---|---|
| This design, with 16 steps and a test for each | Written |
| The decisions of the path as LexLean rules ([engine-model/src/Engine.lex.tex](engine-model/src/Engine.lex.tex)) | Lean proved 162 of 162 claims. Read by no engine code |
| Trials with an unchanged transformers.js pointed at holohub.io | Run in one browser, on small models; results below |
| Hologram's earlier engine: one small model answering in a browser tab, whole numbers only | Exists; the starting point for steps 1 to 4 |
| The engine of this design | Not started |

## One implementation, five steps

| Step | What it does |
|---|---|
| Resolve | A model's name becomes κ: weights, graph, words for text |
| Admit | May this caller ask; was it answered already; does it fit in measured free memory |
| Stream | Checked pieces into a fixed ring of slots; a wrong piece is never used and is asked again, from another source if need be |
| Run | The graph's operations, in whole numbers, generated from LexLean |
| Keep | The answer, and a conversation's state, stored as objects and looked up before any work |

Every host (a browser tab, the app, Linux inside Hologram, an agent's call) is a thin carrier of the same generated code.

## A drop-in, in two halves

The whole implementation is meant as a drop-in replacement for the Hugging Face Hub and for transformers.js. Nothing Hologram adds may require a call those two do not have.

- **The hub half.** holohub.io answers the Hugging Face Hub's calls: a tool needs one setting (`HF_ENDPOINT=https://holohub.io`, or `env.remoteHost` in transformers.js) and no other change. Tried, below.
- **The engine half.** A page written for transformers.js changes its import line and nothing else: the same names (`pipeline`, `env`, the tokenizer, model and streamer classes) and options (`device`, `dtype`, `progress_callback`, `revision`). **Not built, so not claimed.** It may be claimed only when the engine passes a test with unchanged transformers.js calls. No engine code is published here on purpose: this repository takes only code printed from the model, and LexLean does not yet print the JavaScript and WebAssembly the engine needs. The code used in the trials below was hand-written measuring code and stays out.

| Level | For whom | What changes for them |
|---|---|---|
| 0. Today's library, our hub | Any page anywhere | One setting |
| 1. Our engine, their page | Any page anywhere | The import line |
| 2. Inside Hologram | People and agents there | Nothing |

Not covered today: the Hub's write side (uploads, accounts), its hosted inference calls, and transformers.js tasks beyond those tried here.

## Decisions taken

1. **Whole numbers are the rule; decimals only as a tested worker.** The processor's decimal unit may do the arithmetic only where a test shows the same bits as the whole-number rule. A model run this way is marked "equal where tested", never "exact". A first test is 1,000 questions with no difference allowed; one difference sends that task back to the whole-number rule.
2. **"Any model" means: it runs, or one sentence says why not.** Never a wrong answer, never silence.
3. **Only eight permissive licences are used**: Apache-2.0, MIT, BSD-2-Clause, BSD-3-Clause, ISC, CC0-1.0, CC-BY-4.0 and Unlicense. A model that states no licence, or any other licence, is refused in one sentence that names the model and the licence. This is the owner's choice of 30 December 2026. It leaves out many well-known models: those under non-commercial or share-alike licences, the OpenRAIL family, and makers' own model licences. In a count of holohub's signed index that day, 366 of 506 models were on the list, 117 under another licence and 23 stated none. A model under CC-BY-4.0 is shown with its maker's name wherever it is shown.
4. **Only the model is edited.** Every line of the engine is to be LexLean or generated from it. This needs LexLean to print JavaScript and vector WebAssembly, which it does not do yet; until then the engine cannot be called 100% LexLean.
5. **Who answers a task, in order:** a skill (no model at all), a kept answer, a model on this device, compute elsewhere, a hosted model. Nothing leaves the device without the person's yes. "Compute elsewhere" means the person's own second device first, then a member of a shared room, a provider last.
6. **Two rights.** May read: a kept answer may be given, and nothing else ever happens. May ask: work may start. With neither, nothing, kept answers included. Stated cost: reading a kept answer can reveal the question behind it.

## The decisions as a LexLean model

[engine-model/src/Engine.lex.tex](engine-model/src/Engine.lex.tex). Lean's kernel proved all 162 claims (prism-code 0.11.15; κ of the checked model `blake3:24c8396f734ea75589b97115a4f725f60cbc1da7c592af886c2299f6792804d3`). Each rule is a small table of yes-or-no facts, so using one is a lookup.

| Rule | Decides | Proved, in words |
|---|---|---|
| `answer` (8 facts, 256 cases) | What happens to one request: refused, kept answer given, not listed, operation missing, waits for room, pieces asked, runs | Nothing without the right; reading alone never starts work; never runs unlisted, with an unknown operation, beyond the room, on a faulty piece or with a piece missing; each reason is given only when it is the reason; with everything in place, it runs |
| `sameQuestion` | When a kept answer may be reused | Another model, graph, input, sampler or device is another question |
| `computes`, `testSuffices` | Whole-number rule or a decimal worker | No worker untested or that differed; a test needs every operation tried, enough questions, on this device |
| `afterArrival` | Use the bytes, ask the next source, or give up | Unequal bytes are never used; a refusal asks the next source; it gives up only with none left |
| `mayBeChosen`, `preferred` | Which listed model may be picked, and which of two | Never without an open licence, for another task, if it cannot run, or beyond the room; a lower measured score is never preferred |
| `usedAfterRead` | Whether bytes read back from the device's own store are used | Never unless they equal their name now; the own store gets no trust |
| `mayBeNamed` | When bytes get their BLAKE3 name | Never before they equal the hub's own SHA-256; a BLAKE3 name handed over must match too |
| `sameScore` | When a kept test score may be reused | Another model or another test is another score |
| `pick` | Which of two models that may both be chosen, and why | Never both; one that meets the need is never passed over for one that does not; among those that meet it, one already here is never beaten by one to fetch; below the need a lower score is never picked; all else equal the lower name wins, so of two different models one is always picked; if the first beats the second and the second the third, the first beats the third, so over a list the order of comparing does not matter; the reason given is the reason |
| `engineIsAsked` | Whether the engine is entered at all | Never when a skill answers, an answer is kept, or no model on the device may be chosen; and it needs no yes, because nothing leaves |
| `recordUsed` | Whether a model's record from the hub's index is used | Never from an index whose signature does not hold; never a record that differs from its name |
| `blockAskedNow`, `givenToAsker`, `askStillOpen` | One fetch for many askers | A block is never asked twice while one ask is open; every waiting asker gets the same checked bytes; a failed ask frees the block for the next source |
| `copyComplete` | When a copy of a model is complete | Never with a block missing, never with a block unchecked |
| `licenceIsOpen` | Which licences are used | Only the eight on the list; none stated and anything else never |
| `graphIsRead`, `namedInTheRefusal`, `weightFormatIsRead` | Whether another model family can be read | Never with an operation the engine does not have; the refusal names the first such operation and no other; a number format off the list is never read |
| `mayApplyBlock` | A step: one named block of layers, on a pass within the times the model states (a looped model applies a block several times; an ordinary model once) | Never before its pieces, never skipped, never twice, never a pass beyond the model's times; an ordinary model has one pass |
| `evaluationStartsNow`, `resultGivenTo` | One evaluation for many askers | Never a second while one is open, never when an answer is kept; no result before it is finished, none to one who did not ask |
| `pieceFetchedForThisAsk`, `pieceReadForThisAsk` | Reading only what a question selects | An unselected piece is never fetched or read; a selected one never read unchecked |
| `conversationResumes` | A conversation after a restart | Never from a state not held, a changed state, or another model's state |
| `stepResultFound` | A kept result of one step, found by block, state and pass | Never one of another block (so never after the weights or operations change), another state or another pass |
| `blockFitsTheRoom` | Room for a block applied several times | Never admitted beyond the room |
| `objectUsed`, `programStarts` | The single rule: an object is used only if it equals its name; the engine program is one | Nothing used that differs from its name; the program never starts unchecked, and no other program starts |
| `tokenMayBeChosen`, `wordNamedAbsent` | The choice among allowed words: a token is picked only if it is allowed and is the next token of a given word; an allowed word the model has no tokens for is named | No token outside the allowed, off the given word or past its end; an absent allowed word is always named, a present one never |
| `mayBeShown` | Showing a model under CC-BY-4.0 | Never without its maker named |
| `suitsTheTask` | Whether a model suits a task | Never a model for another task; for translation never another source or target language |
| `routeWithin` | The person's one limit, "only on this device" | With it on: never compute elsewhere, never a hosted model, whatever is offered or agreed; nothing on the device is lost by it. The table does not grow |
| `route` (6 facts, 64 cases) | Who answers a task | A skill means no model; a kept answer comes before any model; nothing leaves without a yes; this device before anywhere else |

**What this proves and what it does not.** It proves that these rules, as written, have these properties. The facts they take (is this piece faulty, does it fit, does this model suit the task) are measured by code that does not exist yet. The file was printed by a script from each rule written once; the script is not part of the model.

**What `pick` does not weigh:** speed. No speed of a model on a device has been measured, so there is no fact to give it. It will be added only when speed is measured for each model on the device.

**Planted faults.** Thirty-two times, one rule in a scratch copy was changed to do a forbidden thing (run beyond the room, use an untested worker, let a question leave without a yes, choose without a licence, and so on). The check passed none of them. One fault, a wrong reason given, was at first caught only by the table of all cases; claims in words were added and now catch it too.

## Streaming by name

A design. Nothing in this section is built.

**What "streaming" can and cannot mean.** Every word a language model gives passes through all of its layers, so no word can come before the last piece of the model is here. vtensor-harness agrees with this: by its own records a first visit takes 772 to 899 s to "ready" before any answer. What it streams is (1) weights in 2 MiB pieces from the device's own store through a ring of slots into the calculation, reading only the parts a prompt selects, and (2) the answer's words to the caller as they are made. It shows a person nothing of an answer before the whole model is on the device. So this design never promises words before the last piece. It promises that as little as possible is left to do when the last piece lands.

BLAKE3 names a file by a tree over its bytes, so any piece can be checked against the file's name without the rest of the file. Six uses of that, each with its rule in the model:

| | What it gives | Rule and what is proved | What holohub allows today | Proved done by |
|---|---|---|---|---|
| a | A model is a tree of named pieces; each is checked on arrival without the whole file | `treePieceUsed`: no piece used that differs from its name or lies outside the model's tree | holohub names whole files by SHA-256, which cannot check a piece. `mayBeNamed` is the bridge: holohub hands out no BLAKE3 block lists today: in its signed index of 30 December, 497 of 506 models name no file by BLAKE3 and none carries a block list. So on first arrival the whole file is checked once against SHA-256; then the device makes the file's BLAKE3 tree itself and keeps it. Every later read, and every later arrival from another holder, is checked piece by piece. The first arrival is NOT checkable piece by piece | One wrong bit in any one piece of 600: that piece refused, the others kept |
| b | The question is worked through layer by layer while pieces arrive; at the last piece only the last layer and the output are left | `mayApplyBlock` (a step applies a named block of layers; an ordinary model applies each once): no step before its pieces, none skipped, none twice, the next starts as soon as it is here. NOT in this model: that the result equals working after everything arrived. That theorem belongs to the engine's arithmetic | Needs a model stored so that each layer's bytes are a run of pieces, in order. Whether a given stored file is laid out so is read from the file, not assumed | Same tokens as loading first; the first word at most X after the last piece, X fixed before the trial |
| c | Only the difference travels: versions or models that share pieces fetch each once | `pieceAsked`: a piece here is never asked again, whoever wants it | Works wherever two files share whole pieces at the same cut points. Unknown how often real model versions do | A second version of a model: bytes fetched equal the bytes that differ, counted |
| d | A cut line resumes at the missing piece | `askedNext`: never from the start, never a piece it has, never beyond the model | Byte ranges, which the upstream stores answer | Cut at 10 random places: bytes fetched in all equal the model's size, plus at most one piece per cut |
| e | The answer's words leave as named pieces on the same stream the screen uses | `answerPieceShown`: none without the right to read, none that differs from its name | Not a hub matter | A second window shows the same words from the same pieces; a window without the right shows none |
| f | Pieces from several sources at once | `takenFrom`: taking a piece depends on its bytes, never on who sent it; no source is trusted | Two upstream sources exist; a second device or a room member as a source is not built | Two sources, one giving wrong pieces at random: same model bytes, every wrong piece refused |

**A known gap of today's parts.** Two askers on one device, asking for the same model at the same moment, each fetch every block: in a trial of the existing block code, 518 blocks were asked for a model of 259. Nothing was wrong in what arrived; the work was done twice. The rule that a block being fetched is asked once, and every asker waits for it, is now in the model and proved; no code follows it yet.

Words held back until measured: "streams the model". "Streaming" for the answer's words is fine once it is measured.

## Trials, 30 December 2026

All in one desktop browser (Chromium engine), on one PC with other work running, one run each unless said. transformers.js 3.8.1 unchanged, pointed at holohub.io by one setting, 8-bit model files. The checking and choosing code around it was a hand-written measuring tool, not engine code.

### Level 0: an unchanged library on holohub

| Task | Model | First load | First run | Again |
|---|---|---|---|---|
| Text class | distilbert, SST-2 (68 MB) | 2.7 s | 81 ms | 14 ms |
| Embeddings | all-MiniLM-L6-v2 (23 MB) | 0.9 s | 32 ms | 5 ms |
| Text generation | distilgpt2 (85 MB) | 6.5 s | 343 ms for 20 tokens | 327 ms |

It works with one setting: every model file was asked of holohub.io and of nobody else. holohub forwarded each to an upstream store; two upstream sources gave the same bytes, equal to the hash holohub lists. **Nothing in this path checks the bytes by itself.** Level 0 gives the names and no protection.

### A checking door

For every file the library asks for, read holohub's own list, fetch the bytes, and hand them over only if hash and length equal the listed ones.

| Trial | Result |
|---|---|
| Four tasks: text class, embeddings, text generation, speech | All answered as before; 22 files, 378 MB, all checked, none refused |
| Cost of checking | 0.4 s for 378 MB, against about 14 s of loading |
| One wrong bit in a model file (planted) | No answer; the file refused by name |
| One wrong bit from the first source | Refused; the same file came from the second source by itself and the model answered as before |
| One wrong bit from both sources | No answer; one line said no source gave the listed bytes |

Stressed on one 23 MB model: 300 of 300 single wrong bits at random places refused; a file one byte short, one byte long, or with two bytes swapped refused; 20 of 20 whole loads with a wrong bit gave no answer; 1,000 runs in a row gave the same bits (typical 3.5 ms, worst 6.3 ms); 40 questions at once gave the same bits; empty, very long, emoji, zero-byte and right-to-left inputs each gave a well-formed answer.

**A gap found in these trials:** the door checked files arriving from the network, not files the library read back from the browser's own store. So "runs with the line cut" was shown without a second check. The engine must check what it reads from its own store, or keep it where nothing else can write.

**Seen and not explained:** the page's memory rose from 178 MB to 296 MB over 30 loads, though each model was dropped.

### A task in, a model chosen and run

| How it chose | Result |
|---|---|
| By task name, most downloaded first, open licence, under 350 MB | Quick (under 1 s to choose, 4 to 8 s to an answer) but poor: 1 useful answer of 4. A Chinese-to-English model was chosen for English to German; one task had no model that states a licence; one empty answer was the trial's own mistake |
| By what the task needs (the two languages), an open licence, and a small test with known answers | Both tasks tried got a right model; English to German was translated correctly; about 9 s from asking to the first answer |
| The same again with scores kept under the names of model and test | Second ask: nothing fetched, chosen in 0.17 s, answer 0.5 s after asking. A changed test reused no score |

What it shows: finding, fetching, checking and running by task works. Choosing well needs more: what a task needs should come from the model's own card, not its name; a six-question test did not tell three models apart; 11 of 15 models looked at stated no licence, which the decision above refuses.

### A scratch drop-in

A hand-written module that re-exports transformers.js's own names, with holohub wired in, every byte checked from the network and from its own store, and a second source taking over. The page sets nothing. **The arithmetic is still transformers.js's, so this is not the engine and not the drop-in of this design**; it tries the parts around the arithmetic. It is not in this repository. It has since been dropped: this repository already holds checked block fetching from several sources, and the scratch module was a weaker second copy of it.

| Trial | Result |
|---|---|
| One page of unchanged transformers.js calls, four tasks, 26 answers, run with the module and with the library | 26 of 26 equal. Expected, since the arithmetic is the same; it shows the names and the path change nothing |
| Files | 21 fetched once, 376 MB, each checked; every later read came from the own store and was checked again |
| The same ask again | 0 files fetched |
| One wrong bit from the first source | Refused; second source took over; same answer |
| One wrong bit from both sources | No answer; one sentence names the file |
| First source 6 s late, or silent | Given up after 4 s; second source took over; same answer |
| One wrong bit in the own store | Refused, fetched again, same answer |
| Line cut, model here / not here | Answer in 0.16 s / one sentence, no answer |
| 1,000 asks in a row | 1,000 of 1,000 the same bits; typical 4.4 ms, worst 7.1 ms; script memory 59 MB before and after |
| 30 loads, dropped each time; 30 more not dropped | Same bits 60 of 60; script memory 59 to 64 MB |

Not shown: a first answer before the whole model has arrived (transformers.js needs the whole file, so this waits for the engine); low memory; a second browser; a large model. The earlier rise in page memory is still not explained: the script's own memory stays flat, so the rise lies outside it, and that part was not measured.

## Order of the work, each step with its test

Each test must first fail on a planted fault.

| # | Step | Passes when |
|---|---|---|
| 1 | Loading in checked pieces | A 639 MB model loads with peak memory under 1,000 MB; one wrong bit in any piece: no word given, the piece asked again; a broken line resumes |
| 2 | Long input | A 3,000-character question is answered in Chromium, Firefox and WebKit |
| 3 | Conversation state as an object | A follow-up evaluates only its new tokens; same tokens as without the state |
| 4 | The kept answer | The same question twice: 0 tokens evaluated, under 10 ms; any changed input byte: evaluated afresh |
| 5 | `Graph`: a model's graph as an object | A second model family runs with no new hand-written line; an unknown operation is refused by name |
| 6 | Coverage | The share of holohub's models that resolve and run, counted by a program, published as it is |
| 7 | Whole numbers on the graphics card | Same tokens as the processor on two different cards; speed written beside the processor's |
| 8 | Drop-in | A page written for transformers.js runs with only its import line changed |
| 9 | Speed, said honestly | First word under one second on second use; tokens a second beside transformers.js on the same PC and model |
| 10 | A local service for coding agents | Unchanged agent tools finish a two-turn task with a tool against it; nothing listens beyond this device |
| 11 | Tools and fixed answer forms | 1,000 answers under a schema: 0 outside it; the engine itself starts 0 programs |
| 12 | Many callers at once | The same question from two callers: one evaluation, two answers; one cancels, the other is untouched |
| 13 | A very large model | A model larger than free memory answers, reading only what it selects |
| 14 | Across an update | A conversation continues after a new version; a state from another model, graph or machine is refused |
| 15 | Without Linux | The same generated code gives the same tokens inside Hologram's own kernel |
| 16 | Its figures | Every step leaves one record with 0 bytes of prompt or answer in it |

Further tests for the two halves of the drop-in: every byte used was checked; a model fetched once is fetched by no second program on the device; with the line cut, every model already here still runs; 1,000 prompts with 0 bytes leaving the device without a yes; from a wish to the first word, no setting opened and no key typed.

## Where the ideas came from

Several rules here (the ring with credits, the kept answer under the name of the exact question, a longer prompt paying only for its end, admission by measured memory) were studied in [vtensor-harness](https://github.com/afflom/vtensor-harness) by Alex Flom; see [studies/vtensor-harness.md](studies/vtensor-harness.md). Its author has given permission for its code to be used as a source. Nothing of it is copied here: each piece wanted is to be rewritten as a LexLean rule, with credit by file and commit.

## Not known

- Speed of any of this beside transformers.js: never measured.
- Whether whole-number work on the graphics card gives equal bits on every card.
- What share of holohub's models can run, and how many carry BLAKE3 names; holohub names files by SHA-256 and Git's hash today.
- Compute or storage offered by others through holohub: none was found.
- Not tried: a large model, low memory, a slow or silent source, a second browser, hours of use, voice from speech to speech.
