# Hologram's engine

The engine runs language models on the person's own device. It uses integers only, so the same prompt gives the same tokens on every device. Its model is `model/compute/engine/app`, a LexLean project (module prefix `HologramEngine`). It covers the forward pass, generation (`Quant.Batch.generate`) and the block loader's choices (`Load.Plan.choice`). Its Rust is LexLean 0.4.6's own rust-std export (`model/compute/engine/app/production/request.json`).

## The service: `hologram.engine/1`

This is the contract. Today the engine runs in a test tab and in CI; serving the contract to Q and apps is the next step, in the inference router and the shell. Q and every app reach the engine through this one service, and nothing calls the engine's files directly.

- `models()` returns `[{ model, revision, semantic_id, context_length }]`. Today that is the GGUF 8-bit (Q8_0) files of Qwen3 models, for example `Qwen/Qwen3-0.6B-GGUF`. The router names each one `hologram/<name>`.
- `generate({ model, revision, messages | prompt, max_new_tokens, onToken, signal })`:
  - `messages` go through the model's chat template (Qwen3's, with thinking off, ending at the assistant's opening); `prompt` is text or token ids.
  - `onToken({ id, text, position })` is called as each token is produced.
  - `signal` is an AbortSignal; a closed stream stops the run.
  - The call resolves with `{ tokens, prompt_tokens, completion_tokens, finish: "stop" | "length" }`.
  - Decoding is greedy and integer only, so any device can recompute a reply and compare.
- Choosing a device is the router's job, not the engine's.

The surface is compatible with transformers.js: `pipeline("text-generation", model)` and `TextStreamer` work against the same service (`tools/engine-harness/drop-in/transformers.mjs`). One thing is added: the caller names the programs by κ, and no program starts until its every block is checked.

```js
import { env, pipeline } from "./kernels-trial/drop-in/transformers.mjs";
env.programs = "<CID of the programs manifest>"; // printed by tools/engine-harness/tools/browser/programs.mjs
env.blocksUrl = "https://example.org/blocks/";   // where the blocks are held, each named by its CID
const generate = await pipeline("text-generation", "Qwen/Qwen3-0.6B-GGUF");
```

**Who may call it.** An app calls `generate` only with a grant from the capability gate (the root model's `HolospaceCapabilityGate`). Q reaches the engine through the inference router, which lists it as the on-device provider, beside the remote ones it routes to through holohub.io.

## Everything by κ

- **Programs.** The engine's WebAssembly, its threaded build and `Load.Plan` (as `loader.wasm`) are published as UOR Containers block chains. One manifest block links them under the model's semantic id: `{ kind: "hologram.engine-programs/1", model, programs }`. The transformers.js drop-in is given only the manifest's CID and starts three programs from it: the engine, and the two R4 programs that still do its tokenizing. No program starts until its every block is checked (`checkedProgram`). With no CID, another manifest's CID, or one changed byte, it does not start. The test page uses the same check when it is given the CID. The scripts that do the checking and start the programs (`transformers.mjs`, `worker.js`, the page) are not checked by κ themselves.
- **What is in a program.** A program is not made from the model alone. The engine and its threaded build also hold the hand-written `tools/engine-harness/bridge/q8.rs`, `tools/engine-harness/bridge/fast.rs` and `tools/engine-harness/tools/wasm_bench.rs`; the loader also holds `tools/engine-harness/tools/browser/loader_shim.rs`. The two R4 programs are not made from the model at all: they are the imported R4 runtime with the hand-written `tools/engine-harness/r4-engine` and `tools/engine-harness/r4-tokenizer`.
- **Weights.** On the test page the weights stream as κ-checked blocks: the block list comes from holohub.io, and the bytes are fetched as ranges from wherever the file lives. A block whose bytes do not hash to its name is refused. The drop-in does not check the weights yet: it fetches the file by address.

## Checks

`.github/workflows/r4-kernel-lift.yml` checks every change. The tokens must be equal to llama.cpp's for the same file. An altered block must be refused. And the programs must be named from the model.

## What is still hand-written

All of it is debt, listed with the LexLean capability that would let it be generated (model/network/hub/model/hosts.toml):

| Debt | Lines | Capabilities that remove it |
| --- | --- | --- |
| The bridge (`tools/engine-harness/bridge`) | 1,045 | array-codegen, parallel-map, simd, nat-to-int |
| The tab host (`tools/engine-harness/tools/browser`) | 342 | js-projection, io-files, io-clock, io-http-client, crypto-hash, browser-dom, browser-messaging, wasm-exports |

The bridge only answers when it agrees with the code LexLean generated, and it exists only for speed.
