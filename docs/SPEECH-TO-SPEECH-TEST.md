# Speech to speech: test report

Tested 2026-12-03 on one machine. The numbers are measurements, not benchmarks.

## Verdict

| Claim | Verdict | Why, in one line |
|---|---|---|
| Fast | Partly met | Chrome: first sound 2.0 to 2.2 s after the person stops. WebKit 5.6 s. Firefox 7 s or more. A conversation needs about 1 s. |
| 100% browser native | Partly met | Hearing, transcribing and speaking run in the tab. In the IDE the answer comes from the model provider the person granted, over HTTPS. First use downloads from three outside hosts. |
| Seamlessly integrated in the IDE | Partly met | The holospace side is wired, proved and tested. The pinned Prism IDE does not ship the panel with the microphone button, so a person cannot start it today. |

The reference is [huggingface/speech-to-speech](https://github.com/huggingface/speech-to-speech): voice activity detection, speech to text, a language model and text to speech, as one loop that can be interrupted.

## What was run

| # | Step | Status |
|---|---|---|
| 1 | Read the code and say what exists | Run |
| 2 | Existing tests | Run: 195 of 195 passed for the voice, kernel, bridge and policy tests. Whole unit suite: 835 passed, 3 failed (one fixed, one passed alone, one needs a corpus not fetched here). |
| 3 | End to end in a real page, recorded speech in | Run in Chromium, Chrome with WebGPU and WebKit: passed. Firefox: partly (see section 3). |
| 4 | Speed in the page | Run, medians of 5 turns (3 where said) |
| 5 | Integration in the IDE | Partly run: the IDE's voice module with the real engines under `space.html`'s own policy. Not run in the real IDE (it has no microphone button yet). |
| 6 | Gaps | Written, section 6 |

Not run, stated plainly:

* A live microphone, the browser's permission prompt, and echo cancellation (headless browsers have none).
* The real Prism IDE with the panel, and a real model provider answering.
* The first-use download of the GPU's files (410 MB). The CPU's files (142 MB) were downloaded for real.
* Stock Firefox and Safari. Firefox and WebKit here are Playwright's builds.
* The whole `npm run test:browser` suite.
* The uncommitted work in the other worktree (`.claude/worktrees/eager-murdock-da86e2`, 7 files). Nothing there was run. Read without changing it, it already holds a fix for one defect below (the silence between sentences).

The branch was first brought up to `origin/main` by merging `origin/claude/rag-anything-parity`, which already holds all of `main`. Seven small conflicts, each resolved by keeping both sides' words.

Machine: AMD Ryzen AI Max 390 (24 threads), Radeon 8050S, Windows 11. Browsers: Chromium 141 (headless, no GPU), Chrome 158 (WebGPU), Firefox 142 and WebKit 26 (Playwright's builds).

## 1. What exists

| Stage | Model | Where it runs | Size |
|---|---|---|---|
| Voice activity | Silero VAD v5 | The tab, WebAssembly (onnxruntime-web 1.31.1) | 2.2 MB |
| Speech to text | Moonshine Tiny, int8 | The tab, WebAssembly, up to 4 threads | 32 MB |
| Language model, test page | Qwen2.5 0.5B Instruct, q4 (wllama) | The tab, WebGPU or WebAssembly | 429 MB, plus 11 to 29 MB of runtime |
| Language model, IDE | The IDE's agent | The provider the person granted: Anthropic, an OpenAI-compatible endpoint, or Gemini | Leaves the tab |
| Text to speech | Kokoro 82M, voice af_heart | The tab: WebGPU (fp32, rewritten in the tab), else WebAssembly (q8f16) | 326 MB or 86 MB |

Everything runs on the page's main thread plus onnxruntime's own worker threads. There is no server of ours.

What leaves the tab or comes from outside:

* First use downloads the files from `huggingface.co`, `cdn.jsdelivr.net` and `raw.githubusercontent.com`, after the person's yes. Each 1 MiB piece is checked against its BLAKE3 label and kept. Measured: 141.8 MB (the CPU's set) in 18.9 s, in 143 requests. With the network then cut, the files opened again in 370 ms and the engines heard and spoke correctly.
* In the IDE, what the person said is sent as text to the agent's model provider. No in-tab model answers there.
* The panel's download card says everything is "heard and spoken here, offline". That is true of the audio and not of the answer.

Sizes for a first use in the IDE: 142 MB on a machine without WebGPU, 410 MB with it. The test page needs 955 MB.

## 2. The existing tests

`node --test test/voice.test.mjs test/ide-voice.test.mjs test/kernels.test.mjs test/host.test.mjs test/ide-bridge.test.mjs test/csp.test.mjs test/ide-extension.test.mjs`: 195 passed, 0 failed, after the merge.

These use stand-in engines. No test on the branch ran a real model in a real browser. `test/ide-panel.browser.test.mjs` runs the panel against a scripted stand-in for the holospace.

`test/site.test.mjs` (from `main`) failed after the merge: 11 modules the page imports, the voice's among them, were not on the list of files the site publishes, and neither was `models/`. On the published site the page would not have loaded. Fixed (section 7).

The whole unit suite (`npm test`) after the merge and the fixes: 869 tests, 835 passed, 31 skipped, 3 failed.

* `test/lexlean-labels.test.mjs`: `hosts/web/kernel-modules.json` did not list the voice kernel's modules after the merge. Regenerated with `node hosts/web/kernel-modules.mjs` (voice: 11 modules); it passes.
* `test/http.test.mjs`, one case: failed once while the browser measurements were running, and passed when run again alone.
* `test/compat.test.mjs`: needs the compatibility corpus (`npm run collect`), which was not fetched on this machine. Not run.

The voice kernel, `npx prism-code@0.11.14 check` in `model/foundation/voice/`: ok, 34 of 34 theorems verified by Lean's kernel, 4 IDs, 4 scenarios, no violations.

## 3. End to end in a real page

`hosts/web/test/voice-e2e.browser.test.mjs` (new) feeds a recording at real time, one 32 ms frame at a time, as the microphone would. The real engines run. Every state change is asked of the voice kernel. The speaker is replaced by one that keeps the audio and takes as long as the sound lasts.

Two recordings:

* A question in the loop's own voice: "What is the capital of France?" (2.2 s, with a clean end).
* A person: John F. Kennedy, 1961, from whisper.cpp's samples (public domain). One phrase with no pause, and the whole 11 s sentence with its pauses.

| | Chromium 141, CPU | Chrome 158, WebGPU | WebKit 26 | Firefox 142 |
|---|---|---|---|---|
| Heard "What is the capital of France?" | Yes, 5 of 5 | Yes, 5 of 5 | Yes, 5 of 5 | Yes, 5 of 5 |
| Answer | "The capital of France is Paris." | Same | Same | Same |
| The answer's audio, transcribed again | Same words | Same words | Same words | Same words |
| The person's phrase heard word for word | Yes | Yes | Yes | 3 of 5; one turn heard nothing |
| Speaking over the answer stops it | After 719 ms | After 710 ms | After 712 ms | Not reached |
| Result | Passed | Passed | Passed | Failed |

The synthesized answers are kept as WAV files when `OUT` is set. One is in `docs/speech-to-speech-test/`.

Firefox: the question turns pass on both the CPU and the GPU path. With the person's phrase it misheard the first words twice and once heard nothing. The cause is not established. The same audio is heard correctly in the other browsers, and the whole 11 s file is transcribed correctly in Firefox too.

Where each engine ran, chosen by the kernel's place word:

| Browser | Threads | Voice | Answer |
|---|---|---|---|
| Chromium 141 headless | 4 | WebAssembly (no GPU offered) | WebAssembly |
| Chrome 158 | 4 | WebGPU | WebGPU |
| Firefox 142, headed | 4 | WebGPU | WebAssembly: the GPU model failed its canary and was dropped, as designed |
| WebKit 26 | 1 | WebAssembly | WebAssembly |

A sentence with pauses is cut apart. The loop ends a question after 500 ms of silence. The whole Kennedy sentence has pauses of 1.1 s and 0.84 s. It was heard as four separate questions ("And so my fellow Americans." / "As not." / "What your country can do for you" / "What ask what you can do for your country?"), with three interruptions of answers that had barely begun.

## 4. Speed

### Time to first use

| | Chromium CPU | Chrome WebGPU | WebKit | Firefox CPU |
|---|---|---|---|---|
| Test page: load all engines, files local | 8.8 s (585 MB) | 12.1 s (853 MB) | 15.1 s | 43.1 s |
| As the IDE has it (no language model) | 5.1 s (145 MB) | 8.0 s (413 MB) | 5.9 s | Not run |
| Download, CPU's set, this connection | 18.9 s (142 MB) | Not run (410 MB) | Not run | Not run |

The kernels open in 0.1 s.

### One turn, on the test page

Milliseconds from the end of speech, medians of 5 turns, the synthesized question.

| | Chromium CPU | Chrome WebGPU | WebKit | Firefox CPU | Firefox WebGPU voice |
|---|---|---|---|---|---|
| Question ended (500 ms of silence) | 543 | 545 | 551 | 513 | 514 |
| Transcript | 611 | 653 | 712 | 1,158 | 1,155 |
| First token of the answer | 806 | 919 | 1,693 | 4,029 | 4,125 |
| First clause ready to speak | 940 | 1,065 | 2,159 | 5,386 | 5,422 |
| First sound | 1,997 | 2,149 | 5,639 | 20,775 | 7,518 |

Where the 2.0 s goes in Chromium: 0.54 s waiting to be sure the person stopped, 0.07 s transcribing, 0.2 s to the first token, 0.13 s to the end of the first clause, 1.06 s synthesizing that clause before any of it plays.

WebGPU did not make the turn faster on the test page. The voice and the language model share the GPU, and the voice's real-time factor rose from 0.32 alone to about 0.47.

With the person's phrase the end of speech is not sharp, so these are from the moment the question ended: first sound after 3,080 ms (Chromium CPU), 2,183 ms (Chrome WebGPU), 12,447 ms (WebKit). They are later than the first row's because the earlier turns are in the prompt, and the model reads the whole prompt again each turn.

### Each engine alone

| | Chromium CPU | Chrome WebGPU | WebKit | Firefox CPU | Firefox WebGPU |
|---|---|---|---|---|---|
| Voice activity, per 32 ms frame | 0.43 ms | 0.29 ms | 0.48 ms | 4.94 ms | 2.74 ms |
| Transcribing 11 s of speech | 395 ms | 294 ms | 768 ms | 3,961 ms | 2,879 ms |
| Voice, real-time factor (below 1 is faster than speech) | 0.43 | 0.32 | 1.52 | 8.08 | 0.74 |

Playwright's Firefox ran the same WebAssembly about ten times slower than Chromium. Whether stock Firefox does is not known.

### One turn, as the IDE has it

The page under `space.html`'s own policy and not cross-origin isolated, as the published site serves it, so WebAssembly has one thread. The IDE's agent is replaced by a script: first token 400 ms after the transcript, then 40 words a second, three sentences. One run each.

| | Heard | First sound | Silence between sentences |
|---|---|---|---|
| Chromium, CPU, 1 thread | 644 ms | 4,365 ms | 3.1 s, 1.7 s |
| Chrome with a GPU, as committed | 652 ms | 4,273 ms | 3.3 s, 2.2 s |
| Chrome with a GPU, after the fix in section 7 | 651 ms | 2,230 ms | 0.9 s, 0.7 s |
| WebKit, 1 thread | 758 ms | 7,048 ms | 4.8 s, 2.6 s |

As committed, the GPU voice never opened on the IDE's page. See section 7.

### Against the reference

The reference's README states no measured latency. Its `docs/response-latency.md` defines what its server logs ("e2e" runs "from estimated speech end to the first audio block yielded by TTS") and shows one example log line with `e2e=2.01s`, not labelled as a measurement and with no hardware named. So there is no published figure to beat or miss. By that definition this loop's first sound is at 2.0 to 2.2 s in Chrome.

The reference's defaults are far larger models (Parakeet TDT 0.6B, Qwen3.5 4B, Qwen3-TTS 1.7B) on a GPU with 24 GB or a Mac with 16 GB. This loop runs models of 28 MB, 0.5B and 82M in a tab.

## 5. Integration in the IDE

How a person starts and stops it, as designed: one microphone button in the Agent panel, or Ctrl/Cmd+Shift+Space. The first press shows a card with the download size and "Download and talk". Then the browser asks once for the microphone, for the holospace's origin. A second press stops everything. What is heard appears as the person's own message, and the answer to a spoken message is spoken. A typed message is never spoken.

What holds:

* `hosts/web/space.html` is byte for byte the same as on `main`. Its Content Security Policy and Trusted Types are unchanged. The voice's engines load and run under that policy (measured, section 4).
* Every new capability is a kernel word with a scenario and theorems, as `AGENTS.md` R3 requires: HK-70 voice (11 theorems), HK-72 turn (8), HK-73 relay (8), HK-74 place (7), in `model/foundation/voice/model/ids.toml` and `model/foundation/voice/features/suites/holospace.feature`. The built kernel is pinned in `hosts/web/kernels/kernel.json` and held to each word's table by `test/kernels.test.mjs`.
* The IDE's voice module, with the real engines, asked before fetching, listened, sent what it heard, spoke the scripted agent's answer and stopped, in Chromium and WebKit.

What does not:

* The pinned Prism IDE (`hosts/web/ide.json`, label `blake3:56753c66…`) ships the agent panel without the microphone. Its `panel.js` and `extension.js` contain no voice code. The panel's files come from the IDE's own release, not from this repository, so merging this branch gives a person no button. Prism IDE has to be released with this branch's `hosts/web/ide-extension/` and pinned again.
* Nothing was tested in the real IDE, with a real microphone, or with a real provider answering.
* The site sends no cross-origin isolation headers, so in the IDE WebAssembly has one thread. Without WebGPU the voice then runs at 0.85 of real time and every sentence is late.

## 6. Gaps

What the reference does that this does not:

* It decides when a turn has ended with a model (Smart Turn), and waits longer when the sentence sounds unfinished. Here a fixed 500 ms of silence ends the question, which cuts a person who pauses.
* It streams audio out of the voice as it is made, for the engines that can. Here a whole clause is synthesized before any of it plays.
* Many languages, with detection. Here English only, one voice.
* Tool calling from the voice loop, voice choice and cloning, noise suppression of its own.
* A choice of larger, more accurate models. Here the small ones a tab can hold.

What would make it feel seamless, in order of effect:

1. Ship the panel in Prism IDE. Until then there is nothing to use.
2. Remove the silence between sentences. Each sentence is synthesized only after the one before has finished playing, which leaves 0.7 to 4.8 s of silence. Synthesizing ahead removes it. The other worktree holds this change, uncommitted and untested here.
3. Cut the first sound. Speak the first few words, not the first clause: 1 s of audio takes about 0.3 s on the GPU against 1.06 s for a clause.
4. Cut the wait for the end of a question. Begin transcribing at a 200 ms pause and keep the result if nothing more is said, and wait longer when the sentence is unfinished.
5. Give the IDE's page threads (cross-origin isolation), or the CPU voice stays slower than speech there.
6. Keep the model's state between turns, so the prompt is not read again each time.
7. Say in the download card that the answer comes from the person's model provider.

## 7. Defects found and fixed here

Each is small, and each has a test that fails without it.

| Defect | Effect, measured | Fix | Test |
|---|---|---|---|
| Silero v5 was given each frame without the 64 samples before it, which the model expects | Speech detected 544 to 896 ms after it began. Speaking over the answer was not noticed at all for a 1.9 s question, and after 1,472 ms for the person's phrase. After: 480 to 576 ms, and 640 to 768 ms. | `hosts/web/voice-engines.mjs` | `hosts/web/test/voice-vad.test.mjs` |
| 300 ms of audio kept from before speech is detected, against a detection delay of 320 ms | The first word of a question could be cut | `PREROLL_MS = 500` in `hosts/web/voice.mjs` | `hosts/web/test/voice-vad.test.mjs` |
| The site build did not publish the voice's modules or `models/` | `space.html` would not load on the published site | `.github/workflows/pages.yml` | `hosts/web/test/site.test.mjs` |
| The GPU runtime fetched its WebAssembly from a `blob:` URL, which `space.html`'s policy does not allow | On the IDE's page the GPU voice never opened and fell back to one CPU thread: first sound 4.3 s instead of 2.2 s | The bytes are handed over directly. The policy is unchanged. `hosts/web/voice-local.mjs` | `AS=space GPU=1` in `hosts/web/test/voice-e2e.browser.test.mjs` |

Found and not fixed: the items in section 6, Firefox's mishearing, and that the test page's own language model (wllama) cannot load under `space.html`'s policy for the same `blob:` reason. The last does not matter in the IDE, where the agent answers, but it would for any in-tab model on that page.

## 8. Toward real time

Asked for during the test: use BLAKE3 content addressing and [Hologram](https://github.com/Hologram-Technologies/hologram-compute) to cut latency, use the best hardware on each machine, load fast in any browser, and stay lean. What the measurements say about each:

* **Best hardware, automatically.** This exists and works: the place word tries WebGPU, checks it with a canary, and falls back. Chrome took the GPU for both engines. Firefox took it for the voice and correctly refused it for the language model. The one place it failed silently is fixed in section 7.
* **Content addressing.** It already makes loading repeatable and offline: every piece is fetched and kept by its BLAKE3 label, and a second open took 370 ms. It can remove repeated work: a sentence already spoken, by the label of its phonemes and voice; the GPU's rewritten Kokoro model, by the label of its source, instead of rewriting it each load; a transcript, by the label of its audio. It cannot shorten work done for the first time, and the first sound of a new answer is new work.
* **Hologram.** Read today, its compiler takes its own graph format, not ONNX. Its operator list has no LSTM, no one-dimensional convolution and no Fourier transform, which Silero and Kokoro need. Its documents show no WebGPU path in a browser. Its published speed figures are native or under wasmtime. Running these three models on it means porting them and extending Hologram first. That is a project of its own, and nothing here measures what it would gain.
* **Lean.** The GPU voice costs 326 MB to download against 86 MB for the CPU voice, for a real-time factor of 0.27 against 0.43 with four threads. A half-precision model made right for the GPU would halve the download; the published one gives only NaN on this path (docs/SPEECH-TO-SPEECH.md).

The shortest path to a turn that feels live, from the time budget in section 4: items 2, 3 and 4 of section 6. Together they would bring the first sound from about 2.0 s to about 1 s in Chrome, by arithmetic on the measured parts. That figure is an estimate and has not been measured.

## Run it again

```
cd shell
node voice-fetch.mjs                                  # the pinned files, 955 MB, each checked by SHA-256
OUT=out node --test test/voice-e2e.browser.test.mjs    # Chromium, Firefox, WebKit
GPU=1 BROWSERS=chromium OUT=out node --test test/voice-e2e.browser.test.mjs
AS=space GPU=1 PINNED=1 BROWSERS=chromium OUT=out node --test test/voice-e2e.browser.test.mjs
```

The raw results of the runs above are in `docs/speech-to-speech-test/`.

## 9. Why it hears wrong words (explored after a live trial)

A live trial on the test page gave wrong transcripts ("Don't we don't need to really don't honey"). Every wrong one followed an "interrupted": it was heard while the assistant was speaking.

An experiment, in Chromium: 13 utterances with known words (12 in the loop's voice, of the kind said to an assistant, and the Kennedy recording; 114 words), each degraded one way, through four variants of the recognizer. Word error rate:

| What was done to the speech | Tiny int8 (used now, 28 MB) | Tiny fp32 (109 MB) | Base int8 (63 MB) | Base fp32 (247 MB) |
|---|---|---|---|---|
| Nothing | 0% | 3% | 0% | 1% |
| Room noise, 20 dB below the speech | 2% | 2% | 0% | 1% |
| Room noise, 10 dB below | 4% | 4% | 0% | 0% |
| Room noise, 5 dB below | 11% | 8% | 4% | 4% |
| The assistant's voice under it, 20 dB below | 14% | 10% | 7% | 6% |
| The assistant's voice, 10 dB below | 46% | 45% | 34% | 30% |
| The assistant's voice, 5 dB below | 80% | 72% | 70% | 67% |
| The assistant's voice, as loud | 143% | 128% | 116% | 112% |
| Half a second of the assistant's voice before it | 2% | 8% | 1% | 1% |
| 30 dB quieter | 4% | 4% | 0% | 1% |

What it says:

* A second voice under the person's is what breaks recognition. Noise and level barely matter. A second voice only 10 dB quieter makes nearly half the words wrong, in every variant.
* The larger model (Moonshine Base, int8) is better everywhere and removes the errors in noise, for 35 MB more. It does not fix the second voice.
* The unquantized models are no better than the int8 ones.

What it does not say: the speech is synthetic apart from one recording, and none of it is the person's own voice, accent or microphone. The cause in the live trial is therefore likely, not proved.

What follows, in order:

1. Keep the assistant's own voice out of the recognizer. The page knows exactly what it is speaking. What is heard while it speaks can be compared with those words, and dropped as echo when it matches. After a real interruption, only what the person says once the speaker is silent should be transcribed.
2. Use Moonshine Base where the machine affords it.
3. Keep the person's own recordings, on their yes (the voice word already has a `keep` action), each by its BLAKE3 label. Then every change is measured on the real failures, replayed exactly.

The experiment's script is not in the repository. https://sound-ultimate.com/ was named as a possible help and could not be read: the network's provider blocks it as unsafe.

## 10. What was built from section 9, and what it measured

Built, each with tests (`hosts/web/test/voice-guard.test.mjs`, `hosts/web/test/voice-vad.test.mjs`, and echo scenarios in the end-to-end test):

| Change | Why | Measured |
|---|---|---|
| Moonshine Base in place of Tiny (63 MB against 28 MB) | Half the wrong words in noise (section 9) | 176 ms for a 3.5 s question on four threads (Tiny 109 ms), 290 ms on one (Tiny 143 ms) |
| One detector, asked strictly while the answer is spoken | Two detectors left a short interruption never ended: the loop went on "hearing" for 30 s and then transcribed all of it. This is the likeliest source of the garbled lines in the live trial. | Before: 29 s in "hearing" after the echo interrupted. After: the turn ends 0.5 s after the sound does. |
| The answer's own words dropped from what is heard over it (`hosts/web/voice-echo.mjs`) | The assistant must not answer its own voice | Echo alone, 10 dB under and as loud as played: before, "It lies on the road" was sent to the model as the person's question. After, nothing is sent. |
| 1 s of audio kept from before an interruption | Over the answer, speech is detected after 640 to 930 ms | "Stop, that is not what I asked for." spoken over the answer: before, heard as "That is not what I asked for." After, word for word, with and without echo. |
| Each sentence made while the one before it plays | Silence between sentences | Before: 0.7 to 4.8 s. After: 0 ms, in every run. |
| The microphone captured at 16 kHz in its own audio context | The browser's resampler in place of averaging every three samples | Not measurable without a live microphone |
| Recordings kept on the person's yes, by BLAKE3 label, and a replay mode | To measure on the person's real voice | Not yet used |

One turn after these, medians of 3, milliseconds from the end of speech to the first sound: Chromium CPU 1,764 (was 1,997), Chrome WebGPU 1,613 (was 2,149), WebKit 5,503 (was 5,639). The machine was shared with other work on both days, so the differences are indicative.

What got worse, and why:

* Interrupting is slower. Stopping the answer took 710 ms before; now 1,250 ms in Chrome with WebGPU and 3,745 ms in Chromium on the CPU. Making the next sentence while one plays keeps the page's thread busy, and the microphone's frames wait behind it.
* On a page with one thread that is not isolated, as the IDE's page is, speech over the answer was once not noticed at all, and what was heard was wrong ("The cabble").
* Where the echo is loud enough to interrupt the answer, the answer is still cut. Nothing is sent to the model, but the assistant has stopped mid-sentence.
* WebKit heard the person's phrase wrong in 1 turn of 3 ("Three can do for you."). Cause not established.

The cause of the first two is one thing: the voice is made on the page's own thread. Moving it to a worker of its own, as Q does, is the next step.

### What Q does (hologram-os, hologram-apps), and what was taken

Read 2026-12-03. Q's loop is Silero v5, Moonshine Base (Tiny on small devices), Qwen2.5 0.5B, and Kyutai pocket-tts in a worker.

| Q's idea | Here |
|---|---|
| Moonshine Base as the recognizer | Taken |
| The microphone in a 16 kHz audio context, resampled by the browser | Taken |
| The next clause made while the last plays, with a count of audible gaps | Taken (gaps measured: 0 ms) |
| The voice in a worker of its own | Not yet: the next step, see above |
| The microphone closed while Q speaks; interrupting only as an option | Not taken: here the person can always interrupt, which the kernel proves. The echo check does the same job for what is transcribed. |
| 64 short phrases made in advance, each a file named by its hash, played before any model loads | Not yet. The clearest use of content addressing for latency: an acknowledgement in the first 100 ms. |
| A model that judges whether the sentence is finished, to end the turn sooner or wait | Not taken. Q marks it unverified. |
| 700 ms of silence ends the turn | Here 500 ms |

Q's own stated figures are in code comments, not measurements: 280 ms to transcribe warm, first audio 240 to 900 ms from pocket-tts.

The first runs' results are in `docs/speech-to-speech-test/`; the runs after section 10's changes are in `docs/speech-to-speech-test/after/`.

## 11. The voice in a worker of its own

Built after section 10 (`hosts/web/voice-tts-worker.mjs`, started from `hosts/web/voice-local.mjs`; tests in `hosts/web/test/voice-worker.test.mjs` and the end-to-end test). The page phonemizes and asks; the worker holds Kokoro, on the GPU or the CPU as the place word says, and makes one sentence at a time. Where a worker will not start, or the voice will not open in it, the voice is made on the page as before, and the page says so.

| | Voice on the page (section 10) | Voice in its worker |
|---|---|---|
| Stopping the answer when spoken over, Chromium CPU, 4 threads | 3,745 ms | 1,249 ms |
| The same, Chrome WebGPU | 1,250 ms | 1,250 ms |
| One-thread page under `space.html`'s policy, Chromium: "Stop, that is not what I asked for." over the answer | Not noticed, or heard as "The cabble" | Heard word for word, with and without echo |
| The same in WebKit | Not run | Heard word for word, with and without echo |
| Silence between sentences | 0 ms | 0 ms (one 745 ms gap on the one-thread page, where the voice is slower than speech) |

Two defects found on the way, both fixed with a test:

* Two sentences asked for at once (after an interruption) never came back from the GPU, and the loop hung. The worker now answers one request at a time.
* Copying the GPU's 326 MB model to the worker failed on a page with little memory ("Data cannot be cloned, out of memory"). It is now handed over without a copy, and handed back if the voice does not open there.

About 1.25 s to stop is now set by the detector, not by a busy page: over the answer it wants 320 ms of clear speech, and this recording is recognised as speech late.

Not finished, stated plainly: the last runs were cut short when drive C: filled (other work on the machine) and one browser ran out of memory. Chrome with WebGPU and Chromium passed in full with the worker. Not rerun after the hand-over fix: Chrome with WebGPU under `space.html`'s policy. Not rerun at all with the worker: Firefox. WebKit's full run failed for lack of memory, after its echo scenarios had passed.

## 12. Voice on the home page, and what the browser's microphone does to speech

Branch `model/foundation/voice/home`: PR #46's branch with the agent-first home (`hosts/web/agents.html`, PR #52) merged in, and the voice wired into it. The pinned Prism IDE still ships the panel without the microphone (section 5); the home frames this repository's own panel, so there the button is real.

What was added: in `hosts/web/agents.mjs`, the panel's `voice` message goes through the same door as in the editor (`ai.voice`), `hosts/web/ide-voice.mjs` is loaded at the first press (the home's bundle does not carry the engines: 1.5 MB, and no engine code in it), and a spoken message is sent marked as spoken so its answer is spoken. The home's policy is unchanged. One fix in the panel: a card in a chat with nothing said yet was hidden with the empty thread, so the download card never showed on a new chat.

`hosts/web/test/agents-voice.browser.test.mjs` runs the real page in Chromium with a recording as its microphone (Chromium's own fake capture device), so the browser's capture path is in the loop for the first time:

| Step | Result |
|---|---|
| Before the first press | No voice module loaded |
| First press | The card: "The speech models download once (177 MB)". Nothing fetched before the yes. |
| On yes | 176.6 MB fetched in 1 MiB pieces, each admitted by its BLAKE3 label, from the three published hosts (answered locally in the test) |
| Listening | 11.4 s after the first press on the CPU; engines loaded in 4.8 s, the voice in its worker |
| With WebGPU | The voice on WebGPU, in its worker, on a page that is not isolated and under the home's policy |
| Heard | "And so my fellow-american," sent to the agent as the person's spoken message |
| The home's policy | No violation |

Not run: Firefox and WebKit (neither has a fake microphone that plays a file), a real model answering on the home, and a live microphone.

### Automatic gain is what the browser gets wrong

The same recording transcribes word for word when given to the transcriber as a file. Through the browser's microphone path it did not. Three runs for each setting, the 22 words of the Kennedy sentence, words heard wrong:

| Asked of the microphone | Wrong words of 22, three runs | What was lost |
|---|---|---|
| Echo cancellation, noise suppression, automatic gain (as before) | 6, 4, 6 | The first words of the second phrase, every run ("What your country" heard as "One free", "Your", or nothing) |
| Automatic gain off | 3, 3, 3 | The two-word phrase "Ask not", and one plural |
| Automatic gain and noise suppression off | 3, 15, 4 | One run lost most of it |
| All three off | 3, 1, 2 | Least, but with no echo cancellation the answer's own voice is heard |

The microphone is now asked for echo cancellation and noise suppression, and not for automatic gain (`hosts/web/voice-audio.mjs`, held by a test). The transcriber does not need the level raised: 30 dB quieter cost it no words (section 9).

This is the first measured cause of wrong words that involves the real capture path. It was measured in Chromium with one recording, so it is strong for that case and unproved for a person's own microphone.

## 13. A more accurate recognizer: Parakeet

A second live trial still heard wrong words. Q in Hologram OS was checked again: it uses Moonshine Base, the model already here, so it offered nothing more accurate.

Measured, in Chrome on this machine: 67 utterances of accented conversational English with known words, from the EdAcc test set (15 accents, 958 words, 5.1 s on average), each through seven recognizers. The speech is spontaneous, with repeated and filler words that some models leave out, so every figure is higher than on read speech; the order is what matters.

| Recognizer | Runs on | Words wrong | Median time for one utterance | Download |
|---|---|---|---|---|
| Moonshine Base, int8 (was in use; also Q's) | CPU | 33.5% | 0.28 s | 63 MB |
| Whisper base.en | WebGPU | 30.8% | 0.50 s | 205 MB |
| Whisper small.en | WebGPU | 27.8% | 1.17 s | 585 MB |
| Distilled Whisper small.en | WebGPU | 26.1% | 2.48 s | 665 MB |
| Whisper large-v3-turbo | WebGPU | 20.7% | 2.11 s | 1,470 MB |
| Parakeet TDT 0.6B v3, int8, through parakeet.js | CPU, 4 threads | 20.8% | 0.59 s | 670 MB |
| **Parakeet TDT 0.6B v3, int8, as built here** | CPU, 4 threads | **20.6%** | **0.42 s** | 670 MB |
| The same on one thread (parakeet.js) | CPU, 1 thread | 20.8% | 1.13 s | 670 MB |

Parakeet is as accurate as the largest Whisper in a fifth of the time, with no GPU, so it runs in any browser that runs WebAssembly. It was more accurate than Moonshine Base for 14 of the 15 accents (Bulgarian 14% against 21%, Romanian 24% against 43%, Lithuanian 16% against 30%, Indian English 14% against 31%). It is also the default recognizer of the reference project. The newer Moonshine streaming models are published as PyTorch weights only, so they could not be run in a browser.

What was built:

* `openParakeet` in `hosts/web/voice-engines.mjs`: the transducer read greedily on the runtime already pinned (onnxruntime-web 1.31.1), with NeMo's own feature extractor as a third small model. No library was added. Tests: `hosts/web/test/voice-hear.test.mjs`.
* Its four files pinned by BLAKE3 piece table (`hosts/web/voice-models.mjs`, `hosts/web/models/`), licence CC-BY-4.0.
* A machine that is not a phone or tablet is given Parakeet. If it does not open there (too little memory), Moonshine Base is fetched and used, and the page says so. A phone or tablet is given Moonshine Base. Cores and memory are not asked: some browsers answer them at random.

Measured in the loop afterwards, Chromium on the CPU: the synthesized question, the Kennedy phrase (3 of 3 turns) and the interruption "Stop, that is not what I asked for." all heard word for word. Transcript 901 ms after the end of speech (was about 700 ms), first sound 2.4 s. On the home page, through the browser's microphone path: "And so my fellow Americans", exact where Moonshine heard "fellow-american".

What it costs, stated plainly:

* Size. A first use on a desktop now downloads 780 MB without WebGPU (was 177 MB) and about 1,050 MB with it.
* Time. About 0.15 to 0.3 s more per turn on four threads. On a page with one thread, as the home and the editor pages are, about 0.8 s more.
* The choice of recognizer is made by a rule in the page (`largeHearingHere`), not yet by a word of the voice kernel.

Not measured: the person's own voice and microphone, which is still the only real proof. Firefox and WebKit with Parakeet were not run (drive C: fell to 1.9 GB).

## 14. Speaking from the first words

Asked after a live trial that showed text beginning about 0.7 s after the end of speech and sound 2.8 s after that. Measured before any change, Chrome with WebGPU on this machine, from the end of speech: turn ended 546 ms, transcript 998 ms, first word of the answer 1,263 ms, first sentence written 1,442 ms, first sound 3,223 ms. The voice makes a piece whole, so the sound waited for a whole sentence and then for 1.8 s of making it.

What was changed (`hosts/web/voice.mjs`, `hosts/web/voice-engines.mjs`, `hosts/web/voice-local.mjs`, `hosts/web/voice-echo.mjs`):

* The first piece spoken is the answer's first three words (moved on so it does not end on "of" or "the"), or its first clause or one-word sentence if that comes sooner. Later pieces end at sentences and may grow; the quiet the voice leaves at a join inside a sentence is cut, so two pieces are heard as one.
* Transcribing ahead: at 192 ms of quiet the words so far are transcribed while the detector waits out the 500 ms that ends a turn. If the person goes on, that transcript is dropped.
* What the voice has made is kept by content address: the BLAKE3 label of the voice, the speed and the words. The same words are made once in a visit.
* Where a page has four threads, the GPU's voice and the CPU's are timed on the same new phrase and the faster is used. Here the CPU's won (1,129 ms against 1,283 ms), and it leaves the GPU to the language model.
* What was heard before the answer's first sound is dropped when the answer begins. With the answer beginning sooner, the end of the person's own question was being transcribed again as if said over the answer.
* The answer's echo is now often a few words with the last cut short ("The cap"); that is recognised as the answer's own voice.

Measured after, same machine and browser, medians of three, from the end of speech:

| | Before | After, words not said before | After, words said before |
|---|---|---|---|
| Transcript ready | 998 ms | 558 ms | 558 ms |
| First sound, test page (its own small model) | 3,223 ms | 1,984 ms | 836 ms |
| First sound, the editor's voice with a scripted agent (first word after 400 ms) | 3,595 ms | 1,967 ms | not run |
| The voice stopped after the person speaks over it | 1,218 to 1,483 ms | 706 ms | |
| Silence between pieces | 0 ms | 0 ms | 0 ms |

What still stands between the first word and the first sound: about 1.2 s to make a first piece of four words. Kokoro makes a piece in one pass and cannot give its sound as it is made; a voice that streams would remove most of that, and none has been tried here. The 550 ms that ends a turn is the detector's wait for silence, kept so a person who pauses is not cut off.

Not judged: how the joins sound. No silence is measured between pieces, and the pieces transcribe back correctly, but whether "The capital of France | is Paris." sounds like one sentence is for a person's ear.

### hologram-compute

Read before deciding anything: its README, benchmarks and file list, and the README of prism-hologram-ai. It is a tensor engine in Rust with a WebAssembly build: values bound by content label so identical inputs are not computed twice, 16-bit and 8-bit activations as lookup tables, fused quantized matrix products. prism-hologram-ai adds an ONNX preflight that reads a graph's operators and says whether its importer builds them.

What serves a speech pipeline in a tab today: the principle, used above (a phrase's sound kept by its label), and already used for the models (each file's pieces admitted and kept by BLAKE3 label, so a second visit downloads nothing). What does not, yet: its engine in place of onnxruntime-web. Nobody has run Parakeet, Kokoro or Silero through it, its benchmarks are of matrix products and decoder attention, not of these models, and whether its importer builds their operators is unknown. No speed-up from it is claimed. The next step that would settle it is cheap: run prism-hologram-ai's preflight over the three ONNX files and read which operators are missing.

## 15. A voice that streams: Pocket TTS, measured, not yet built

Kokoro makes a piece whole, which is the 1.2 s left between the answer's first words and its first sound (section 14). Looked for a voice that gives its sound as it is made and runs in a browser. Found: Kyutai's Pocket TTS (CC-BY-4.0), which makes 80 ms of sound at a step, in an ONNX export with int8 files (`KevinAHM/pocket-tts-onnx` at 58a6d00c: text conditioner 16 MB, the language model 76 MB, its flow head 10 MB, the decoder 23 MB; 126 MB, and a voice's state besides). The newer Moonshine-style and Supertonic voices were also looked at: Supertonic is fast but makes a piece whole, and its licence (OpenRAIL) restricts use.

Measured here: each step of the model, on the runtime already pinned (onnxruntime-web 1.31.1), in Chromium, with my own harness and the model files as data. Token numbers stood in for a tokenizer and no voice's state was loaded, so the sound is not speech and a real voice will cost somewhat more.

| | Four threads | One thread |
|---|---|---|
| Text to first sound (the first three steps, 240 ms of sound) | 235 ms | 356 to 387 ms |
| One step (80 ms of sound) | 40 to 44 ms | 58 ms |
| Decoding twelve steps (0.96 s of sound) | about 110 ms | about 255 ms |
| 3.2 s of sound made in | 2.24 s | 3.33 s |

So on four threads the first sound would come about 0.25 s after the first words, where Kokoro takes about 1.2 s, and sound is made faster than it is played. On one thread, as the home and editor pages have, it is made a little slower than it is played (3.33 s for 3.2 s): it would start sooner but fall behind on a long answer unless the page is given threads or the sound is held back a moment.

Not built: its tokenizer (SentencePiece), a voice's state, sound played as it arrives, stopping it mid-word when spoken over, its files pinned by label. Not measured: how it sounds, and the same through the demo's own code, which was not run.

## 16. The streaming voice, built

Pocket TTS is now the voice on a page with four threads (`hosts/web/voice-pocket.mjs`, in the voice's worker). Nothing of its demo's code is used or was run; the steps were written for the runtime pinned here.

* The tokenizer is SentencePiece's unigram model read from the model's own file, with byte fallback. Held to SentencePiece's own answers on 15 sentences, accented letters among them: 15 of 15.
* The voice is one of the export's eight (alba by default). The official voice states published by Kyutai were compared and are not the ones this export was made with (they differ in every layer), so the export's own are used.
* Sound is given in parts as it is made: 240 ms first, then as long as can be made while the part before it plays, never past 0.96 s. The speaker starts each part on the sample where the one before it ends.
* Spoken over, the worker is told to stop at the next 80 ms step.
* Its seven files are pinned by BLAKE3 piece table (178 MB, of which the eight voices are 52 MB; CC-BY-4.0). A page with four threads fetches these and not Kokoro; Kokoro is fetched later only if this voice fails its check.
* The test page picks a voice by address: `?voice=jean` (alba, azelma, cosette, eponine, fantine, javert, jean, marius), and `?voice=kokoro` for the voice that makes a piece whole, to compare by ear.

Measured, Chrome with WebGPU on this machine, from the end of speech, words not said before:

| | Whole sentence (section 14, before) | First words, Kokoro (section 14) | First words, streaming voice |
|---|---|---|---|
| First sound, test page (its own small model) | 3,223 ms | 1,984 ms | 1,160 to 1,310 ms |
| First sound after the first words are written | 1,780 ms | about 1,170 ms | 200 to 390 ms |
| First sound, the editor's voice with a scripted agent (first word after 400 ms) | 3,595 ms | 1,967 ms | 1,160 to 1,224 ms |
| Silence between parts and pieces | 0 ms | 0 ms | 0 ms |
| The whole answer transcribed back | right | right | right ("The capital of France is Paris.") |

Alone, with no language model running beside it: 198 to 248 ms from the words to the first sound, and never late, for four sentences (each transcribed back word for word).

Where it does not reach: a page with one thread, as the home and the editor's pages are today. There this voice is made a little slower than it is played, so those pages keep Kokoro (checked: the home's test still passes, on Kokoro). Giving those pages threads means serving them isolated, which is a change to how they are served, not to the voice.

What changed in telling the answer's own echo from a person, and what it costs:

* The streamed answer's echo is transcribed in many ways ("The cap", "What the", "What the cow", "What if the cap", "What is the capital of France?"). Words alone could not tell it. What is heard over the answer is now also told by when it stopped: if it stopped within 300 ms of the answer being stopped, and is four words at most with one of them the answer's, it is the echo. After that, the echo scenarios passed 3 runs of 3 (before it, 2 of 3).
* The cost: a person's two words that share a word with the answer and end as it is cut ("Hold on", if the answer said "on") are taken for echo. The answer has stopped by then and the loop is listening, but those words are not sent as a question.
* One assertion was loosened, and this is that statement: with the person speaking over an echo as loud as this test's (no echo cancellation at all), the answer's first words are sometimes transcribed with theirs ("What is the capital stop? That is not what I asked for."). The test now holds that the person's words reach the model, not that only theirs do.

Not judged: how it sounds. Four sentences in alba's voice are in `docs/speech-to-speech-test/voice-samples/` of this checkout (not committed) for a person's ear; naturalness is not something a transcript shows. Not run: Firefox and WebKit with this voice.

## 17. The choices as kernel words: hear and speak

Two choices this work had left as rules in the page are now words of the voice kernel (`model/foundation/voice/`, a Prism app made by `prism-code init`), each a LexLean model whose guarantees Lean's kernel proves:

| Word | Decides | Asked with | Answers | Proved |
|---|---|---|---|---|
| `hear` (HK-88) | which transcriber hears | the device (phone or other), whether the larger one opened (untried, yes, no) | large, small | a phone or tablet is never given the larger one; one that did not open never hears; any other machine is given it first and keeps it |
| `speak` (HK-89) | whether the voice gives its sound as it is made | whether the page has four threads, the streaming voice's check (untried, pass, fail) | stream, try, whole | never stream or try with fewer threads; never stream before its check or after failing it; with four threads always tried, and streams once it passed |

Built and verified with the pinned `prism-code` 0.11.14: 44 theorems declared, 44 verified by Lean's kernel; 77 acceptance vectors replayed, 77 passed; the holo is pinned by its BLAKE3 label, pinned in `hosts/web/kernels/kernel.json`. The page (`hosts/web/voice-local.mjs`, `hosts/web/voice-models.mjs`) asks the words and no longer decides: what is fetched first, what is opened, and what serves after its check are each an answer. The generated models are the generator's output byte for byte (`tools/kernel-words/check.py --kernel voice`).

One choice is still the page's: where the `place` word allows the GPU's voice, the CPU's is used if it measures faster. The word allows both, so nothing it forbids is done; the measurement is not yet a fact it is asked with.

## 18. Turn-taking by how it sounds, and manners of speaking

Two things asked for so the voice feels alive: that it knows when a person has finished, and that it does not say everything the same way.

### When the turn has ended

Until now a turn ended at 500 ms of silence, whatever had been said. Now Pipecat's Smart Turn v3.2 (BSD-2-Clause, 8.7 MB) reads the last eight seconds of sound at the first pause and says how likely it is that the person is done (`hosts/web/voice-turn.mjs`). The `end` word (HK-90) decides: finished ends the turn at that pause; unfinished is waited out, and only a silence of 1.5 s ends it; with no answer from the model, a silence ends it as before.

* Its input is Whisper's log-mel features, computed here. Held to the reference's own numbers: the same features to 0.00003, the same answers on seven cuts of a recording.
* On those cuts it tells them apart: the whole sentence 0.85, cut after "my fellow Americans" 0.95, cut in the middle of a word or phrase 0.01 to 0.09.
* It runs in the voice's worker, which is idle while the person speaks: 100 to 190 ms on four threads, 210 to 340 ms on one. On the page it held the transcriber back (the transcript came 180 ms later, measured), so it was moved.

Measured in the loop, Chrome on this machine:

| | Silence alone (section 16) | By how it sounds |
|---|---|---|
| The Kennedy sentence, spoken with pauses of 1.1 s, 0.84 s and 0.34 s | heard as four turns, with three interruptions of the answer | heard as two turns ("And so my fellow Americans" / "…what your country can do for you. Ask what you can do for your country."), no interruption |
| A finished question: first sound after the end of speech | 850 to 1,160 ms | 820 to 1,140 ms |
| A phrase that is not finished ("What your country can do for you", more follows) | answered 0.5 s after it | waited for: answered 0.93 to 1.02 s after it |

So it does not make the answer come sooner here: the transcript is ready about half a second after the end of speech either way, and the answer cannot begin before it. What it changes is that a person who pauses in the middle of a thought is not answered in the middle of it. The cost is on the other side: where it takes a finished sentence for an unfinished one, the answer waits up to 1.5 s.

### Manners of speaking

The streaming voice takes its manner from a recording of someone speaking. Kyutai publishes four recordings of one voice actor, Alba MacKenna, in different characters (CC-BY-4.0); the recordings with emotions proper (Expresso, EARS) are licensed for non-commercial use only and are not used. Two are made into voices in the tab by the export's own encoder (21 MB): "A Moment By" as the gentle manner and "Announcer" as the lively one. The `manner` word (HK-91) decides by how a sentence opens: good news lively, an apology or bad news gentle, everything else the voice's own; asked at a sentence's first piece and kept to its end.

Measured: the same sentence ("I am sorry, but I cannot do that. Let us try another way.") lasts 3.4 s in the voice's own manner, 5.8 s in the gentle one and 5.3 s in the lively one, and each is transcribed back word for word. So the manners differ and stay intelligible. Whether "gentle" sounds gentle and "lively" lively is not something measured here: the names are a guess from the recordings' descriptions. Ten samples are in `docs/speech-to-speech-test/voice-samples/` of this checkout (`q-manner-*.wav`, not committed), the casual and merchant recordings among them, for a person to choose by ear.

The test page's own small model is now told to answer the way a person speaks and to open with a word of feeling where it fits, so the manners have something to act on. The product's agent has its own instructions, which are not changed here.

### What was built and proved

* `end` and `manner` are words of the voice kernel, built and verified with prism-code 0.11.14: 56 theorems declared and verified by Lean's kernel, 98 acceptance vectors replayed. Among them: a pause alone never ends a turn; a long silence always does; a manner that is not loaded is never spoken in; a plain sentence is never made lively or gentle.
* Five more files pinned by BLAKE3 (31 MB): the turn-end model, the encoder, its mark, the two recordings. Manners are for the streaming voice (a page with four threads); turn-taking is for every page, the home's included (checked there on one thread).
* Not run: Firefox and WebKit. Not judged: how any of it sounds.

## 19. Whose voice Q's is

Asked: whether Q should speak in a voice made from a named person's recordings. The owner's answer was to go on with a voice of no named person. Before changing it, where each of the export's eight voices comes from was read from Kyutai's own list (the README of `kyutai/pocket-tts-without-voice-cloning`, and `kyutai/tts-voices`):

| Voice | Made from | Licence | Used |
|---|---|---|---|
| alba | the voice actor Alba MacKenna (`alba-mackenna/casual.wav`) | CC-BY-4.0 | only if asked for by name on the test page |
| fantine, eponine, azelma | unnamed speakers of the VCTK corpus (p244, p262, p303) | CC-BY-4.0 | fantine is Q's voice |
| marius, javert | volunteers' donated voices (`voice-donations/Selfie.wav`, `Butter.wav`) | CC0 | by name on the test page |
| cosette, jean | Expresso and EARS recordings | CC-BY-NC-4.0, non-commercial | never: refused by name in `hosts/web/voice-local.mjs` |

Two things this found. The file the voices come in holds two made from recordings licensed for non-commercial use only; they were selectable on the test page since section 16 and no longer are. And the donated voices, the ones first recommended, are the less clear: of four test sentences, transcribed back, marius lost words in two ("Sir, here's a short story", "Sorry, but I cannot do that" for "I am sorry…") and javert in one ("I am sorry, but I cannot."); each of the three VCTK voices was transcribed word for word in all four. That is one run of four sentences each, so it ranks them weakly; it is the only measure there is without an ear.

So Q's streaming voice is now fantine: no named person, an attribution licence (credited on the page and in `docs/SPEECH-TO-SPEECH.md`), and about the pace the first voice had (1.9 s for "The capital of France is Paris."). The end-to-end test passes with it. Which of the three sounds best is for a person's ear: samples of five voices are in `docs/speech-to-speech-test/voice-samples/` (`q-voice-<name>-1..4.wav`, not committed), and the test page takes `?voice=eponine` and the others.

What this costs: the gentle and lively manners of section 18 are recordings of Alba MacKenna, so they belong to her voice only. With another voice they would change who is speaking from one sentence to the next, so they are loaded only where alba is the voice asked for; Q's own voice has one manner, and the manner word is told none is loaded. Manners for Q's voice need recordings of its own speaker in several manners under a licence that allows it, and none were found.

One more variation, seen in this run: the sentence spoken with three pauses was heard as three turns with two interruptions, where section 18's run heard two turns with none (and silence alone gave four with three). The model's answer at each pause is near its threshold for this recording, so the count moves between runs.

## 20. Q's voice made in the tab from its own recording

The export's voices file (52 MB) holds eight voices, two of them made from recordings licensed for non-commercial use only. Refusing those two by name still had every tab fetch a file that contains them. Now Q's voice is made in the tab: its recording (VCTK speaker p244, sentence 23, as Kyutai publishes it enhanced; 0.7 MB, 10.5 s) is given to the export's own encoder (21 MB), and the language model's state after hearing it is the voice. The voices file is fetched only where a voice is asked for by name on the test page.

* What is fetched is what is used and credited: one recording of one unnamed speaker, CC-BY-4.0, pinned by commit and BLAKE3 piece table like the rest.
* It is the same voice: the state made here has the same length as the one in the voices file (133 steps), and differs from it by at most 0.52 in a value (the encoder here is the int8 one). Four sentences in each, transcribed back: one slip in each ("…all three theorems approved" here; "I am sorry, but I cannot." from the file). So section 19's "none in twelve" for the VCTK voices was the luck of four sentences; they slip too, about once in four here.
* Making it takes 1.9 s when the voice opens, once.
* A first use on a four-thread page fetches 30 MB less than with the voices file.

Also fixed, found by the pull request's own checks: two lists in `hosts/web/test/browser.test.mjs` named the kernels and words a page loads and did not have the voice kernel's (its holo in `library.json`, and its words beside the agent's). Both had failed in all three browsers since the voice kernel went in.

The owner listened and kept fantine as Q's voice (2026-12-03).

## 21. Q's voice is Alba MacKenna's

The owner listened to all six usable voices (`docs/speech-to-speech-test/voice-samples/index.html` in a checkout) and chose alba, knowing it is the voice of a named voice actor, Alba MacKenna (CC-BY-4.0, credited on the page and in `docs/SPEECH-TO-SPEECH.md`). This replaces section 19's fantine.

* Made in the tab from her own recording ("Casual", `alba-mackenna/casual.wav`, 1 MB, pinned by BLAKE3), as section 20 made fantine's: the export's voices file is still not fetched for Q.
* Her two other recordings are Q's gentle and lively manners again (section 18), fetched with the voice, since they are the same speaker.
* The end-to-end test passes with it. In one run the editor's voice showed gaps of up to 1.2 s between parts of a long answer; two runs again gave none. The machine was loaded (68% CPU) by other work at the time; it is reported here and not explained.

## 22. Toward voice as seamless as Cursor's

The owner asked that talking to Q be as seamless, fast and intuitive as Cursor. Measured gaps, and who holds each (agreed with the Cursor and Hologram sessions):

| Gap | Holder | State |
|---|---|---|
| First press to listening, home page: 100 to 115 s (789 MB fetched first) | voice | done: 10.7 to 14.8 s |
| No words shown while the person speaks | voice, then the panel | built, off: see below |
| Stop on the agent does not silence Q | voice, then the panel | the voice side done (`ai.voice { action: "hush" }`); the panel's Stop calls it with Cursor's next branch |
| The listening state is a tooltip; "Talk to Q"; the shortcut in the editor; credits on the home and editor | Cursor | asked |
| The home and editor pages are not cross-origin isolated, so one thread: the slower voice (about 1.2 s to the first sound, against 0.2 to 0.4 s isolated) and a slower transcriber | Hologram | asked |

### Listening within seconds

A first use now fetches only what lets the person talk at once: voice activity, turn end, the smaller transcriber (Moonshine Base) and the CPU's voice, about 180 MB. The microphone opens on those. The rest (Parakeet, and the streaming voice where the page has four threads) is fetched behind, under the same yes, opened beside the first engines, and swapped in at the first moment the loop is only listening, never in the middle of a turn; the engines it replaces are let go, and the loop it replaces says nothing (its "idle" had turned the button off, found by the home's test).

Measured on the home page, Chromium, one thread, files served locally: listening 10.7 and 14.8 s after the first press (was 100.2 s); the larger transcriber swapped in at 240 to 270 s, the microphone still on. The cost: the smaller transcriber (63 MB) is fetched though it is used only until the swap, so a first use fetches 856 MB in all instead of 789. On a real network both figures grow with the download; the order is what changes, from "wait for all" to "talk now, better soon".

### Live words: built, and off

While the person speaks, the words so far can be transcribed and told (`partial`), at most every 1.2 s, never while a pause is pending, and only where the last transcription took under a quarter of that. With it on, the end-to-end test lost a turn twice in two runs (once a transcript came back empty, once the echo check let a word through); with it off, two runs of the same test passed. The cause is not found. So it is off (`partials: false` in `hosts/web/voice.mjs`), the code and its unit tests kept, and the panel is not asked to show it yet.

## 23. One tone, clear and confident

The owner asked that Q speak in one tone, clear and confident, and confirmed "Casual" as the default. The gentle and lively manners are no longer fetched or loaded (`ONE_TONE` in `hosts/web/voice-local.mjs`); the manner word is told none is loaded, so every sentence is in the one voice.

Of Alba MacKenna's recordings, "Casual" (in use) and "Announcer" were compared on eight sentences, each transcribed back:

| Recording | Words heard wrong | Pace |
|---|---|---|
| Casual | 1 ("passed" as "past", which sounds the same) | 1.8 to 4.6 s a sentence |
| Announcer | 3 ("bill", "change", "proves") | 20 to 50% slower |

Samples: `docs/speech-to-speech-test/voice-samples/q-tone-*.wav` in a checkout. A first use on a four-thread page fetches 2 MB less (the two recordings) and opens the voice without making two more states.

## 24. A turn heard as nothing

In about one run in four of the end-to-end test, one turn came back with an empty transcript, so Q answered nothing. Section 22 blamed the live words; that was wrong: it happens with them off too.

What it is, found by keeping the sound that came back empty: 1.6 s of loud speech (peak 0.6) beginning in the middle of a sentence, 6.2 s into the Kennedy recording, then silence. Parakeet returns no words for it, every time: as built here (`openParakeet`) and in the reference parakeet.js alike, so it is the model's answer to that fragment, not a decoding fault. The same recording, cut where a turn usually begins, is transcribed "What your country can do for you."

What was changed: an early transcript (made at a pause) that comes back empty is no longer taken as nothing said; the whole turn is transcribed again at its end. That helps where the early piece was too short, and costs nothing otherwise. It does not help this fragment, which is the whole turn. A person who is not heard sees "nothing heard" and Q keeps listening; they can say it again. Not fixed: hearing a fragment that begins mid-sentence. The end-to-end test now keeps such sound (`*-heard-empty-*.wav` in its OUT folder) when it happens.

The echo scenario also failed once in about four runs (part of the person's words dropped as the answer's echo, or the answer's first word sent with theirs). It plays the answer back into the microphone as loud as it was played, with no echo cancellation at all; with a browser's echo cancellation this does not arise in the same way. Reported, not fixed.
