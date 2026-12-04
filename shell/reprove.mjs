// A holo's proof record, proved again here by Lean's kernel (prism-code's reprove, prismpm#853).
//
// The kernel is the one a holo's kernel-proof statement names: the package's own MODEL_KERNEL_FILES,
// three files each held to the BLAKE3 label of its decoded bytes (model-kernel-pins.mjs). Where the
// bytes come from changes nothing: they are taken only if they are that label. By default they come
// from lean-kernel/ beside this module, copied from the commit the package names; a site that carries
// the library and serves the kernel elsewhere says where (`base`). Admitted bytes are kept in `store`
// by their label, so the kernel is fetched once and opens with no network after that.
//
// The kernel is opened once, on the first holo to prove, and reset before each; holos are proved one
// at a time, in order. A holo that cannot be judged is answered { passed: false, reason }, never thrown.
//
// What the kernel says of a holo is a function of the holo's bytes and the kernel's pins alone, so it is
// worked out once per holo: a holo asked again by its BLAKE3 label, as when a build is judged to replace
// what runs and then opened for the IDE's preview, is given the same answer without the kernel. Only an
// answer the kernel gave is kept; a kernel that could not be opened is tried again next time.
import { labelOf } from "./store.mjs";
import { reprove } from "./vendor/prism-code/src/journey/proof-record.mjs";
import { loaderFromBlob, openKernelFrom } from "./vendor/prism-code/src/journey/prove-core.mjs";
import { MODEL_KERNEL_FILES } from "./vendor/prism-code/src/journey/model-kernel-pins.mjs";

/** The pins openKernelFrom takes, from the package's own, at `base`. */
export function kernelPins(base = new URL("./lean-kernel/", import.meta.url)) {
  const at = typeof base === "string" ? new URL(base, globalThis.location?.href) : base;
  const pin = (name) => Object.freeze({ kappa: MODEL_KERNEL_FILES[name].kappa, url: new URL(name, at).href, encoding: MODEL_KERNEL_FILES[name].encoding });
  return Object.freeze({ loader: pin("lean-kernel.mjs"), kernel: pin("lean-kernel.wasm.gz"), library: pin("base.ndjson.gz") });
}

/**
 * reprove(holoBytes) -> { passed, theorems, semantic_id, kernel, library, reason }, with Lean's kernel opened
 * from its pins. `store` keeps admitted bytes ({ get(label), put(bytes) }); `fetch` and `load` are the page's
 * by default (a page imports the kernel's loader from a blob: address). `proofs` ({ get(key), put(key, bytes) },
 * stores.mjs storeProofs) gives the model's proofs by its key where a store holds them: the kernel judges them, each
 * held to its statement, instead of finding them again, and sets aside any it does not accept. `open` opens the kernel
 * from its pins (openKernelFrom; a test gives one that traps).
 */
const KEPT_ANSWERS = 64;
/** How many times a holo is put to Lean's kernel, each on a kernel opened afresh, while the kernel traps. */
const TRAPPED_TRIES = 3;

/** The kernel as reprove takes it, telling `trap` of any WebAssembly trap it throws (and throwing it on). */
function watched(kernel, trap) {
  const guard = (call) => (...args) => {
    try {
      const out = call(...args);
      return out && typeof out.then === "function" ? out.catch((error) => { if (error instanceof WebAssembly.RuntimeError) trap(error); throw error; }) : out;
    } catch (error) { if (error instanceof WebAssembly.RuntimeError) trap(error); throw error; }
  };
  // A function is a kernel to be opened (reprove calls it): the kernel it gives is the one watched.
  if (typeof kernel === "function") return async (...args) => watched(await kernel(...args), trap);
  return Object.assign(Object.create(kernel), { check: guard(kernel.check.bind(kernel)) });
}

export function pinnedReprover({ base, store = null, fetch = (url) => globalThis.fetch(url), load = loaderFromBlob, proofs = null, open = openKernelFrom } = {}) {
  const pins = kernelPins(base);
  let kernel = null;
  let queue = Promise.resolve();
  // The answers given, by the label of the holo they are about: the most recent KEPT_ANSWERS, oldest dropped first.
  const answered = new Map();
  const prove = (holoBytes) => {
    const label = labelOf(holoBytes);
    const known = answered.get(label);
    if (known) return known;
    const turn = queue.then(async () => {
      for (let tries = 1; ; tries += 1) {
        let trapped = null;
        try {
          kernel ??= open(pins, { store, fetch, load, resettable: true });
          const opened = await kernel;
          opened.reset?.();
          const answer = await reprove(holoBytes, { kernel: watched(opened, (error) => { trapped = error; }), proofs });
          // A trap is not the kernel's answer: reprove reports it as "did not finish", which would read as a refused
          // proof. The kernel is opened afresh and asked again (WebKit traps in it at times under memory pressure).
          if (trapped === null) return answer;
          kernel = null;
          if (tries < TRAPPED_TRIES) continue;
          answered.delete(label);
          return { ...answer, trapped: true };
        } catch (error) {
          kernel = null; // a kernel that did not open is opened afresh next time
          answered.delete(label);
          return { passed: false, theorems: [], semantic_id: null, kernel: null, library: null, reason: `Lean's kernel could not be opened here: ${error?.message ?? error}` };
        }
      }
    });
    answered.set(label, turn);
    while (answered.size > KEPT_ANSWERS) answered.delete(answered.keys().next().value);
    queue = turn.catch(() => {});
    return turn;
  };
  return Object.assign(prove, { pins });
}
