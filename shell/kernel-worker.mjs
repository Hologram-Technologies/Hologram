// The pinned kernels, opened in a worker of their own for a page that uses @holospace/api (api.mjs). Opening a kernel
// compiles its WebAssembly; in a worker that needs nothing of the page's Content Security Policy, so a page need not
// allow 'wasm-unsafe-eval' to run a holospace. The worker opens the kernels by the same fixed rule as anywhere (the
// pins in kernels/kernel.json beside it, both names, a verifying holo) and answers each `{ id, kernel, line }` with
// the kernel's answer word, or the refusal. It decides nothing itself.
import { onDemandOf, openKernels } from "./kernel.mjs";

const base = new URL("./", import.meta.url);
const bytes = async (path) => new Uint8Array(await (await fetch(new URL(path, base))).arrayBuffer());
const opening = (async () => {
  const pinned = await (await fetch(new URL("kernels/kernel.json", base))).json();
  return openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors ?? null, onDemand: onDemandOf(pinned, bytes) });
})();
const failure = (error) => ({ message: String(error?.message ?? error), code: error?.code ?? "kernel.open" });

opening.then(
  (kernels) => self.postMessage({ opened: { address: kernels.address, sha256: kernels.sha256, vectors: kernels.vectors, names: Object.keys(kernels).filter((key) => typeof kernels[key]?.decide === "function") } }),
  (error) => self.postMessage({ failed: failure(error) }),
);
self.onmessage = async ({ data: { id, kernel, line } }) => {
  try {
    const kernels = await opening;
    if (typeof kernels[kernel]?.decide !== "function") throw Object.assign(new Error(`no kernel word ${kernel}`), { code: "kernel.word" });
    self.postMessage({ id, answer: await kernels[kernel].decide(line) });
  } catch (error) { self.postMessage({ id, error: failure(error) }); }
};
