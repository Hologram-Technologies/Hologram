# Hologram's engine

The engine runs language models on the person's own device. It uses integers only, so the same prompt gives the same tokens on every device. Its model is `engine/app`, a LexLean project (module prefix `HologramEngine`). It covers the forward pass, generation (`Quant.Batch.generate`) and the block loader's choices (`Load.Plan.choice`). Its Rust is LexLean 0.4.6's own rust-std export (`engine/app/production/request.json`).

## The service: `hologram.engine/1`

This is the contract. Today the engine runs in a test tab and in CI; serving the contract to Q and apps is the next step, in the inference router and the shell. Q and every app reach the engine through this one service, and nothing calls the engine's files directly.

- `generate({ model, revision, prompt, max_new_tokens, onToken })` returns the new tokens. `prompt` is text or token ids. Decoding is greedy, so the same prompt gives the same tokens on every device. `onToken` is called as each token is produced.
- `models()` lists the models the engine can run. Today that is the GGUF 8-bit (Q8_0) files of Qwen3 models, for example `Qwen/Qwen3-0.6B-GGUF`.

The surface is compatible with transformers.js: `pipeline("text-generation", model)` and `TextStreamer` work against the same service (`kernels-trial/drop-in/transformers.mjs`).

**Who may call it.** An app calls `generate` only with a grant from the capability gate (the root model's `HolospaceCapabilityGate`). Q reaches the engine through the inference router, which lists it as the on-device provider, beside the remote ones it routes to through holohub.io.

## Everything by κ

- **Programs.** The engine's WebAssembly, its threaded build and `Load.Plan` (as `loader.wasm`) are published as UOR Containers block chains. One manifest block links them under the model's semantic id: `{ kind: "hologram.engine-programs/1", model, programs }`. A host is given only the manifest's CID, and checks every block before it compiles a program (`kernels-trial/tools/browser/programs.mjs`).
- **Weights.** The weights stream as κ-checked blocks: the block list comes from holohub.io, and the bytes are fetched as ranges from wherever the file lives. A block whose bytes do not hash to its name is refused.

## Checks

`.github/workflows/r4-kernel-lift.yml` checks every change. The tokens must be equal to llama.cpp's for the same file. An altered block must be refused. And the programs must be named from the model.

## What is still hand-written

All of it is debt, listed with the LexLean capability that would let it be generated (hub/model/hosts.toml):

| Debt | Lines | Capabilities that remove it |
| --- | --- | --- |
| The bridge (`kernels-trial/bridge`) | 1,045 | array-codegen, parallel-map, simd, nat-to-int |
| The tab host (`kernels-trial/tools/browser`) | 342 | js-projection, io-files, io-clock, io-http-client, crypto-hash, browser-dom, browser-messaging, wasm-exports |

The bridge only answers when it agrees with the code LexLean generated, and it exists only for speed.
