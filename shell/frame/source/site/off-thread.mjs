// Opens a holo in a worker, for every page that runs one (app.mjs, and holohub.io's home page).

// Verification belongs to the worker too: loading a large model can block
// the UI before the guest ever runs. Only unavailable/broken worker transport
// falls back to the same fully verified runtime on the page. A runtime refusal
// is final, not evidence that workers are unavailable.
export async function offThread(source) {
  const onPage = async () => {
    const { load } = await import("./vendor/prism-code/src/browser.mjs");
    return load(source);
  };
  if (typeof Worker !== "function") return onPage();
  let worker;
  try {
    worker = new Worker(new URL("./guest-worker.mjs", import.meta.url), { type: "module" });
  } catch {
    return onPage();
  }
  const waiting = new Map();
  let next = 0;
  let failure = null;
  const stop = () => {
    failure ??= Object.assign(new Error("the guest worker failed"), { code: "frame.worker" });
    worker.terminate();
    for (const settle of waiting.values()) settle.reject(failure);
    waiting.clear();
  };
  worker.onmessage = ({ data: reply }) => {
    const settle = waiting.get(reply?.id);
    if (!settle || typeof reply.ok !== "boolean") { stop(); return; }
    waiting.delete(reply.id);
    if (reply.ok) settle.resolve(reply.value);
    else settle.reject(Object.assign(new Error(reply.error), { code: reply.code, runtimeRefusal: true }));
  };
  worker.onerror = (event) => { event.preventDefault?.(); stop(); };
  worker.onmessageerror = stop;
  const call = (kind, payload = {}) => new Promise((resolve, reject) => {
    if (failure) { reject(failure); return; }
    const id = next++;
    waiting.set(id, { resolve, reject });
    try { worker.postMessage({ id, kind, ...payload }); } catch { stop(); }
  });
  let identities;
  try {
    identities = await call("init", { source });
  } catch (error) {
    worker.terminate();
    if (error.runtimeRefusal) throw error;
    return onPage();
  }
  return {
    identities,
    dispatch: (request) => call("dispatch", { request }),
    acceptance: () => call("acceptance"),
  };
}
