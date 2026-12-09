// A kernel, opened in a worker of its own for one of its words (desk-kernel.mjs): the ui kernel for the desk's windows
// and the AI settings panel, the scene kernel for the scene word.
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
// The page says which word this worker answers (`{ open: word }`, its first message); the kernel opened is the one
// whose pin lists that word, so a word with a small kernel of its own never loads the interface's.
const WARM = { desk: "0 0 0 0 0 0 0 0 0 0 0 0 0 0 0" };
const open = async (word) => {
  const pinned = await (await fetch(new URL("kernels/kernel.json", base))).json();
  const entry = onDemandOf(pinned, bytes).find((k) => k.words?.includes(word));
  if (!entry) throw Object.assign(new Error(`no kernel in kernels/kernel.json answers the ${word} word`), { code: "desk.kernel" });
  const kernel = onDemandKernel(entry);
  // One ask opens the kernel now, not at the first event: the desk's on the model's initial desk, another word's
  // with nothing, which its model refuses.
  await kernel.ask(word, WARM[word] ?? "");
  return kernel;
};
let opening = null;
self.onmessage = async ({ data }) => {
  if (data.open) {
    if (!opening) (opening = open(data.open)).then(() => self.postMessage({ ready: true }), (error) => self.postMessage({ failed: failure(error) }));
    return;
  }
  const { id, word = "desk", line } = data;
  try { self.postMessage({ id, answer: await (await (opening ??= open(word))).ask(word, line) }); } catch (error) { self.postMessage({ id, error: failure(error) }); }
};
