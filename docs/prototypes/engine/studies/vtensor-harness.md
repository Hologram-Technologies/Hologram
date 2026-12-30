# Study: vtensor-harness

30 December 2026. A reading of [vtensor-harness](https://github.com/afflom/vtensor-harness) by Alex Flom at commit `e1706eb`, and one small trial of its synthetic benchmark. Its author has given permission for its code to be used as a source; nothing of it is copied on this page or into Hologram. The model itself was not run here.

## The answer first

vtensor-harness is not a graphics or tensor library. It is "Prism", a large language model (Qwen, 35 billion weights, 18.54 GB) run on the processor alone: in a browser tab, as a Linux service, and as ARM firmware in an emulator. Its question: can one model give the same numbers on every host, with every piece of weight checked by its BLAKE3 name before use, and with no work done twice?

Its own measurements say: the same numbers, yes, on every case it tested; no work twice, yes, and that is where its speed is; fresh work is slow, about one word a second. It uses no graphics card. So Hologram takes its rules for reuse and for checking, not its speed.

## Parts and data flow

| Part | What it does |
|---|---|
| Model graph and manifest | Declares the app in fixed sections. A missing observation refuses the operation |
| Admission guest | A small WebAssembly program generated from the graph. It enforces the order admit, transfer, compute, release, and the credits, in whole numbers |
| Weight root | The ordered BLAKE3 names of the weight files give one name for the model. A catalogue binds each matrix to its place, length and name |
| Verifier | BLAKE3, built for the browser's vector instructions. Checks every read from storage, every piece a worker gets, every receipt |
| Ring and worker | Pieces of 2 MiB pass from the browser's private storage through a fixed ring of slots into the calculation. Only the parts a prompt selects are read |
| Row program | The arithmetic: no operating-system calls, no allocator. The same source runs native, in the browser and on bare ARM |
| Receipts | Each answer records the names of model, provider, input and receipt, and the work done |
| Scheduler | Admits another worker only when cores and measured free memory allow |
| Hosts | Browser (WebAssembly, processor only), Linux x86-64 service, ARM64 firmware (emulator only) |

Flow: weight files, named and checked; only the selected pieces through the ring; whole-number products; an ordered decimal sum; a word; a receipt.

## Features

- A local service in the style coding agents already speak: chat, tools, streaming.
- Exact prefix reuse: a prompt that extends an earlier one pays only for the new end.
- Receipt replay: the same checked input returns the kept answer with no work.
- A conversation survives a restart of the service, after its saved state is checked.
- Several callers share one evaluation until the first output; each caller's history is kept apart.
- Telemetry without prompt or reply text.

## Performance, by its own records

All figures are the repository's own, from its recorded trials. The test machine is not stated there, and it calls most figures single observations under varying load. They cannot be compared with another machine's.

| What | Figure | Input |
|---|---|---|
| Same prompt again | 7.32 ms browser, 6.29 ms Linux, against 4.74 s and 6.63 s fresh | 1 position |
| Replay of a kept answer by receipt | 8.94 ms after 19.84 s fresh; 40.18 ms after 30.68 s | One small task each |
| Follow-up that reuses the history | 45.76 s against 3,621.40 s for the first turn | 8,868 positions first; 8,876 of 8,901 reused second |
| Fresh answer, Linux | 27.81 s to first text, 1.2 words a second | Short coding tasks, mean of two |
| Fresh answer, browser | 48.60 to 58.30 s to first text, 0.42 to 0.69 words a second | Single runs |
| Same numbers on both hosts | 16,640 score and state words equal bit for bit | Fixed tests |
| First visit in the browser | 772 s and 899 s to ready; reopening 25 s and 53 s | Download and check of the weights |

Measured there: every row above. Stated there as not shown: a very long context window, a bound on memory, real ARM hardware, and equal numbers on every prompt (finite tests, not proof).

## What Hologram can use

1. **Exact numbers on every machine.** All products are whole numbers with a bound fixed at build time; the few decimal sums have one written order. That is what made browser and native agree bit for bit. The test to copy: compare every word, not a sample.
2. **An answer looked up under the name of the exact question.** The input's name is made after reading the files again, so a changed file can never hit an old answer; and a hit is checked against the kept receipt before any text is released. Its figures (milliseconds against seconds) are an outside measurement that a lookup pays.
3. **Work only on what changed.** A longer prompt pays only for its new end; a prepared piece is reused only while source, span, address and encoding all match; any overlapping write ends the reuse.
4. **Checked pieces from storage into the calculation.** Fixed slots, a credit returned for each finished read, a piece checked on arrival, a damaged piece never installed. One lesson from its records: where and how often a piece is checked decides the speed. Check once on entry, then pass the address.
5. **The machine in the name.** A saved state is tied to the host and the cores it was made with. Keep the machine in the name of states, out of the name of answers that are proved equal.
6. **Admit by measured memory.** Another worker starts only on measured free memory and outstanding promises, each promise counted once.
7. **Rules generated from the model.** Its admission guest is generated and enforces order and credit in whole numbers.

Not for speed on the graphics card: it has none. Not as Hologram's own first model: a fresh answer takes tens of seconds and the weights take 18.54 GB.

## Its synthetic benchmark, tried on one PC

A shallow clone, its Node packages without install scripts, then only the synthetic benchmark: made-up pieces, no model, no weights. The PC: 24 logical processors, 28 GiB memory, Windows 11, Node 22, and a Chromium-engine browser. Other work ran beside it, so speeds are single observations. The benchmark stores made-up pieces and passes them through a fixed ring of slots into a small WebAssembly calculation; it measures the passing, not a language model.

| Trial | Result |
|---|---|
| Node, pieces trusted after storing | 1.27 to 1.94 GB a second |
| Node, every piece checked by BLAKE3 on each load | 0.16 to 0.18 GB a second |
| Node, two runs against the repository's own record | Every result word and every count equal on a different machine and Node version, except one count of grouped reads (82 against 81) |
| Browser, heavy setting (2 MiB pieces, 453 MB passed) | 0.15 to 0.18 GB a second trusted; 0.09 checked |
| Browser, repeated pieces | 3.32 GB a second; 98 in 100 served from the ring without a read |
| Browser, nothing repeated | 0.13 to 0.14 GB a second; 0 in 100 from the ring |
| Browser, same setting three times | The same result word each time |
| Browser, memory and smoothness under the heavy setting | Script memory 32 to 79 MB; longest pause of the page 57 ms |

What this showed: the same result words on a second machine and across repeats; the ring held its memory (under 80 MB of script memory while 453 MB passed); a repeat is cheap (about 20 times faster, because most pieces never leave the ring). Not shown: a second browser engine; the model itself.

## Beside Hologram's own engine

The two were never run on the same machine or the same model, so no speed may be read across.

| | Hologram's engine | vtensor-harness |
|---|---|---|
| Aim | Replace transformers.js for open models; only the import line changes | One large model as a private chat and a local service for coding agents |
| Model shown | A small one, 8 bits, 639 MB | Qwen, 35 billion weights, 18.54 GB |
| Written in | LexLean, code generated from the model, with a small hand-written bridge | Rust and JavaScript on top of llama.cpp; its admission guard is generated |
| Arithmetic | Whole numbers only | Whole-number products, then decimal sums in one fixed order |
| Checked against | An outside reference implementation, token for token | Its own native build against its browser build |
| What is proved | Rules proved by Lean | Finite tests, and it says so |
| Loading weights | The whole file today; piece by piece is step 1 of the design | Piece by piece, each checked by its name |
| Reuse | Designed, not built | Same prompt in milliseconds; a longer prompt pays only for its end; a conversation survives a restart |
| Calls | transformers.js's call | A chat service with tools and fixed answer forms |
| Graphics card | Not started | None |

In one sentence each: Hologram's engine is the stricter one, generated from a model and equal to an outside reference; vtensor-harness is the more complete one, with a far larger model, loading in checked pieces, reuse at every level, and a service agents can already call.

What Hologram's engine should take from it first: loading piece by piece; a longer prompt paying only for its end; the kept answer under the name of the exact question; admission by measured memory.

## Not known

- The machine its figures were measured on.
- Whether its numbers are equal on a second processor make or on real ARM hardware.
- Its peak memory.
- How much of its reuse survives real, varied work; its reuse trials repeat or extend one prompt.

## Sources

- https://github.com/afflom/vtensor-harness at commit `e1706eb`: README.md and the notes under `prism/`, `decoder/` and `bare-metal/`, read in part.
- The trial records of the benchmark run described above.
