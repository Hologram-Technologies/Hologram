// The shell page's handle on the secret worker (secret-worker.mjs). The page never holds a key: it asks the worker to
// send a request with one, and gets the response back as a stream. Only the shell's own UI calls grant and reveal,
// passing the person's yes; nothing of this module is offered over holospace-ide/1 or to a View.
let next = 0;

export function secrets(worker) {
  const pending = new Map();
  worker.addEventListener("message", ({ data }) => {
    const p = pending.get(data?.id); if (!p) return;
    if (data.error) { pending.delete(data.id); (p.controller ? p.controller.error.bind(p.controller) : p.reject)(Object.assign(new Error(data.error.message), data.error)); if (p.controller) p.reject(Object.assign(new Error(data.error.message), data.error)); return; }
    if ("value" in data) { pending.delete(data.id); p.resolve(data.value); return; }
    if ("status" in data) { p.resolve({ response: new Response(p.stream, { status: data.status, headers: data.headers }), path: data.path }); return; }
    if (data.chunk) p.controller.enqueue(new Uint8Array(data.chunk));
    if (data.done) { pending.delete(data.id); p.controller.close(); }
  });
  const call = (message) => new Promise((resolve, reject) => { const id = ++next; pending.set(id, { resolve, reject }); worker.postMessage({ ...message, id }); });
  return Object.freeze({
    grant: (secret) => call({ op: "grant", secret }),
    grantHost: (host) => call({ op: "grantHost", host }),
    revoke: (name) => call({ op: "revoke", name }),
    list: (names) => call({ op: "list", names }),
    reveal: (name, { principal, consent }) => call({ op: "reveal", name, principal, consent }),
    /** Same shape as the vault's send: { response, path }. The key never comes back. */
    send(name, url, init = {}, { principal = "worker", pack = "none" } = {}) {
      return new Promise((resolve, reject) => {
        const id = ++next;
        const entry = { resolve, reject };
        entry.stream = new ReadableStream({ start(controller) { entry.controller = controller; } });
        pending.set(id, entry);
        worker.postMessage({ op: "send", id, name, url, init, principal, pack }, init.body instanceof Uint8Array ? [] : []);
      });
    },
  });
}
