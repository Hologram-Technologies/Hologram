// The ui kernel, opened in a worker of its own for the window frame (desk-kernel.mjs uiKernel).
// Opening it compiles its WebAssembly, which a worker may do whatever the page's policy says. It opens the kernel,
// asked once so the first event finds it open, says it is ready or why it is not, and answers each `{ id, word, line }`
// with that word's answer. It decides nothing.
import { uiKernel } from "./desk-kernel.mjs";

const failure = (error) => ({ message: String(error?.message ?? error), code: error?.code ?? "desk.kernel" });
const opening = uiKernel();
opening.then(() => self.postMessage({ ready: true }), (error) => self.postMessage({ failed: failure(error) }));
self.onmessage = async ({ data }) => {
  const { id, word = "window", line } = data;
  try { self.postMessage({ id, answer: await (await opening).ask(word, line) }); } catch (error) { self.postMessage({ id, error: failure(error) }); }
};
