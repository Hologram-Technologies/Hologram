# Speech to speech

Talk to the agent in Prism IDE and hear its answer, with everything heard, decided and spoken in the browser tab. No server is involved and nothing leaves the device. This is the capability of [huggingface/speech-to-speech](https://github.com/huggingface/speech-to-speech) (voice activity, speech to text, a language model, text to speech, as one interruptible loop), rebuilt to run inside a holospace.

## 1. What the person sees

In the IDE's Agent panel there is one microphone button (or Ctrl/Cmd+Shift+Space).

1. The first press asks once: "The speech models download once (N MB) and stay on this device." On yes, they are fetched and kept.
2. The panel then listens. When the person speaks and pauses, their words appear as their own message in the thread and the agent answers in the current mode.
3. The answer to a spoken message is spoken as it streams, starting at its first clause. A typed message is never spoken.
4. Speaking over the answer stops the speech at once. The agent's work goes on, on its branch.
5. A second press stops everything and closes the microphone.

## 2. How it runs

| Stage | Engine | Where (the place word) | Measured, one machine (AMD RDNA 3, Chromium) |
|---|---|---|---|
| Voice activity | Silero VAD (MIT, 2 MB) | CPU, WebAssembly | 0.5 ms per 32 ms frame |
| Speech to text | Parakeet TDT 0.6B v3 (CC-BY-4.0, 670 MB, int8); on a phone, or where it does not open, Moonshine Base (MIT, 63 MB) | CPU, WebAssembly threads | Parakeet: 0.42 s for a 5 s utterance on four threads, about 1.1 s on one; 20.6% of words wrong on accented conversation where Moonshine Base has 33.5% |
| Phonemes | misaki dictionaries (Apache-2.0) and our own rules | JavaScript | under 1 ms per sentence |
| Voice | Kokoro 82M (Apache-2.0), voice af_heart | WebGPU (fp32, made right in the tab); else CPU (q8f16) | real-time factor 0.22 on the GPU; 0.42 on four CPU threads; 1.5 on one |
| Answer | the IDE's agent, or on the test page Qwen2.5 0.5B Instruct (wllama) | WebGPU; else CPU threads | the IDE's agent streams; Qwen first token about 0.3 s, 46 tokens/s |

The page that serves the IDE holds the microphone, the engines and the speaker (`shell/ide-voice.mjs`). The IDE runs walled off in its own origin, and its panel may neither open a microphone nor run the models. The panel's button sends `ai.voice` over holospace-ide/1. What the loop hears comes back as a `voice` event and is sent to the agent as the person's message, marked voice. The text the agent streams for that request is spoken.

Every file is pinned by the BLAKE3 label of its piece table (`shell/voice-models.mjs`, `shell/models/`). Each file is fetched by HTTP Range from its pinned revision, and every 1 MiB piece is admitted only as its own label and kept in the store, so the voice loads again offline. The weights word decides the fetch, with the person's yes. onnxruntime-web is the embedder's own pinned build, fetched once for both.

## 3. Decided by the voice kernel

Nothing in these modules decides on its own: they ask. The voice kernel (`voice/`, made with `npx prism-code init`, built and verified with prism-code 0.11.14: 34 of 34 theorems proved by Lean's kernel, 59 of 59 acceptance vectors) holds four words:

| Word | Decides | Some of what Lean proves |
|---|---|---|
| HK-70 voice | whether the microphone opens, and whether speech is transcribed or spoken in the tab or remotely | the microphone never opens for an agent, a model or another script, and never without the person's own action |
| HK-72 turn | the loop's next state after each event | the person's release always stops it; speech always interrupts the answer; the assistant never speaks over the person |
| HK-73 relay | what the IDE's voice sends to the agent and what it speaks | a typed request is never spoken; silence is never sent; nothing is sent or spoken once the person stops or speaks over it |
| HK-74 place | where each engine runs: GPU, try the GPU, or CPU | a GPU path never serves before its canary, or after failing it; the voice and the answer run on the GPU wherever it answers right |
| HK-88 hear | which transcriber hears: the larger, or the smaller | a phone or tablet is never given the larger one; one that did not open never hears |
| HK-89 speak | whether the voice gives its sound as it is made | never with fewer than four threads; never before its check or after failing it |
| HK-90 end (provisional number) | when the person's turn has ended | a pause alone never ends a turn; a long silence always does |
| HK-91 manner (provisional number) | in which manner a sentence is spoken | a manner that is not loaded is never spoken in; a plain sentence is never made lively or gentle |

`shell/test/kernels.test.mjs` holds the built kernel to each word's rule table on every request.

## 4. The GPU voice, made right in the tab

On onnxruntime-web's WebGPU path, the published Kokoro model speaks noise. Its fp16 export gives only NaN. Bisected tensor by tensor against the CPU, the fp32 model has two faults:

1. **Upsampling.** The generator's upsampling ConvTranspose (kernel 12, stride 6) returned 95% error from inputs that were right to 1e-6. It is rewritten as zero insertion, edge padding and an ordinary Conv with the kernel transposed and flipped. This is the same arithmetic, and the GPU computes it right.
2. **The harmonic source's sine.** It takes the sine of a phase that reaches thousands of radians, and the GPU's sine instruction is approximate (6.8e-3 relative error). The phase is rebuilt in cycles. Its exact fractional part is taken, and the sine is computed as an odd polynomial of multiplies and adds, with error below 4e-7.

`shell/voice-kokoro-gpu.mjs` makes this rewrite from the pinned fp32 bytes in 0.5 s, the same bytes every time. The rewritten model speaks every test sentence back to the transcriber word for word. On each machine a canary still checks it: a fixed phrase must be heard back by the transcriber, or the place word puts the voice on the CPU.

## 4a. Hearing the person, not itself

Measured in `docs/SPEECH-TO-SPEECH-TEST.md` (sections 9 and 10): a second voice under the person's is what makes the transcriber hear wrong words, and the commonest second voice is the answer's own, from the speaker.

* One detector hears speech begin and end. While the answer is spoken it is asked strictly (clearer and longer speech), so the answer's echo rarely interrupts it.
* The transcriber is told when a question began over the answer. What it hears then is compared with the words being spoken (`shell/voice-echo.mjs`): if it is those words it is dropped, and if it begins with them that beginning is taken off.
* Over the answer, 1 s of audio from before speech was detected is kept (500 ms otherwise), because detection takes longer there.
* The microphone is captured at 16 kHz in an audio context of its own, so the browser's resampler makes the engines' audio.
* On the test page, "Keep what the microphone hears" keeps each question's audio on the person's yes (the voice word's `keep`), by its BLAKE3 label, to save as one file and replay through the transcriber (`REPLAY=file` in `shell/test/voice-e2e.browser.test.mjs`).

## 5. Latency

These were measured on the test page with the whole loop, a spoken question fed at real time:

* From the end of speech to the transcript: 50 to 100 ms.
* To the first clause of the answer: 0.5 to 0.6 s.
* To the first sound: 2.1 to 2.9 s. On that page the voice shares the GPU with the page's own language model while both generate, which doubles the voice's time (real-time factor 0.46 against 0.22 alone). With the voice on four CPU threads, the first sound took 1.7 to 4.1 s.
* In the IDE the agent answers, so the voice has the GPU to itself. At 0.22 it takes about 0.75 s for a 3.4 s first clause. That figure is not yet measured end to end in the IDE.

The detector waits 500 ms of silence before it ends the question.

The answer is cut at its first clause, not its first sentence (`sentencer` in `shell/voice.mjs`), so the first sound waits for a few words.

## 6. Try it on this machine

```
cd shell
node voice-fetch.mjs     # the pinned files into test/.models, each checked by SHA-256
node voice-dev.mjs       # http://127.0.0.1:4318/, cross-origin isolated for threads
```

The test page (`shell/voice.html`) runs the same loop with its own language model and shows each stage's latency and where each engine runs. Add `?cpu` to the address to compare against the CPU.

## 7. Open

* A long first sentence with no clause in it is spoken whole, and it waits for its synthesis.
* The latency figures above were measured on one machine. Firefox and WebKit run the panel's voice flow in tests (`test/ide-panel.browser.test.mjs`), but the engines' speed there is not yet measured.
* English only (misaki's US dictionaries, one voice).
* In Agent mode, text the agent streams before a tool call is spoken too.

## Credits and licences of the models

Each is fetched only after the person's yes, from a pinned revision (a commit of its repository), every piece admitted by its BLAKE3 label (`shell/voice-models.mjs`, `shell/models/`): a change at the source cannot reach a tab, it can only fail to be admitted. This holds for the two taken from a person's repository and Space as for the publishers' own.

| Model | By | Licence | Source, pinned |
|---|---|---|---|
| Parakeet TDT 0.6B v3 (speech to text) | NVIDIA; ONNX export by istupakov | CC-BY-4.0 | `istupakov/parakeet-tdt-0.6b-v3-onnx` at `8f23f0c0` |
| Pocket TTS, english_2026-04 (the voice that streams) | Kyutai; ONNX export and voices file by KevinAHM | CC-BY-4.0 | `KevinAHM/pocket-tts-onnx` at `58a6d00c`; the Space `KevinAHM/pocket-tts-web` at `d0c0c79b` |
| Kokoro-82M (the voice that makes a piece whole) | hexgrad | Apache-2.0 | as pinned in `shell/voice-models.mjs` |
| Moonshine Base (speech to text, small) | Useful Sensors | MIT | as pinned there |
| Silero VAD | Silero | MIT | as pinned there |
| Smart Turn v3.2 (whether a turn has ended) | Pipecat (Daily) | BSD-2-Clause | `pipecat-ai/smart-turn-v3` at `f766f81d` |
| Q's streaming voice (speaker p244, unnamed; sentence 23), made in the tab from this one recording | CSTR VCTK Corpus, University of Edinburgh; published enhanced by Kyutai | CC-BY-4.0 | `kyutai/tts-voices` at `323332d3`, `vctk/p244_023_enhanced.wav` |
| Two recordings, "A Moment By" and "Announcer" (gentle and lively manners, only where the voice "alba" is chosen) | voice-acted by Alba MacKenna, published by Kyutai | CC-BY-4.0 | `kyutai/tts-voices` at `323332d3`, `alba-mackenna/` |

CC-BY-4.0 asks that the maker be credited: this table is that credit in the documents, and `shell/voice.html` carries it on the page. The home and the editor do not show it yet; a line in their settings or about page is owed before voice ships there.
