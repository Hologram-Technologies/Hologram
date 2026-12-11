// The ui kernel, opened in a worker of its own for the desk's windows and the AI settings panel (desk-kernel.mjs).
// Opening it compiles its WebAssembly, which a worker may do whatever the page's policy says. It opens the kernel by the same fixed rule as
// anywhere (its pin in kernels/kernel.json beside it, both names, a verifying holo), asks it once so the first event
// finds it open, says it is ready, and answers each `{ id, word, line }` with that word's answer. It decides nothing.
import { onDemandKernel, onDemandOf } from "./kernel.mjs";

const base = new URL("./", import.meta.url);
const bytes = async (path) => {
  const answer = await fetch(new URL(path, base));
  if (!answer.ok) throw new Error(`${path} answered ${answer.status}`);
  return new Uint8Array(await answer.arrayBuffer());
};
const failure = (error) => ({ message: String(error?.message ?? error), code: error?.code ?? "desk.kernel" });
const opening = (async () => {
  const pinned = await (await fetch(new URL("kernels/kernel.json", base))).json();
  const entry = onDemandOf(pinned, bytes).find((k) => k.words?.includes("desk"));
  if (!entry) throw Object.assign(new Error("no kernel in kernels/kernel.json answers the desk word"), { code: "desk.kernel" });
  const kernel = onDemandKernel(entry);
  // An event on the model's initial desk: it opens the kernel now, not at the first pointer press.
  await kernel.ask("desk", "0 0 0 0 0 0 0 0 0 0 0 0 0 0 0");
  return kernel;
})();
opening.then(() => self.postMessage({ ready: true }), (error) => self.postMessage({ failed: failure(error) }));
self.onmessage = async ({ data }) => {
  if (data.open) return; // the page saying which word it opens for: this worker's kernel answers them all
  const { id, word = "desk", line } = data;
  try { self.postMessage({ id, answer: await (await opening).ask(word, line) }); } catch (error) { self.postMessage({ id, error: failure(error) }); }
};
