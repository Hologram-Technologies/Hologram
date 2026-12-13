// signer.mjs: the page's one door to the signer. Each call starts a fresh worker and ends it when it answers, so
// nothing the signer held outlives the call. The page's policy lets exactly one script address become a worker.
const policy = globalThis.trustedTypes?.createPolicy("hologram-wallet", { createScriptURL: (u) => { const fixed = new URL("./signer.worker.js", import.meta.url).href; if (u !== fixed) throw new TypeError("not the signer"); return u; } });
const scriptURL = () => { const u = new URL("./signer.worker.js", import.meta.url).href; return policy ? policy.createScriptURL(u) : u; };
export function call(op, payload = {}) {
  return new Promise((yes, no) => {
    const w = new Worker(scriptURL()), end = () => w.terminate();
    const timer = setTimeout(() => { end(); no(Object.assign(new Error("the signer did not answer"), { code: "signer.slow" })); }, 60000);
    w.onmessage = (e) => { clearTimeout(timer); end(); e.data?.ok !== undefined ? yes(e.data.ok) : no(Object.assign(new Error(e.data?.detail ?? "refused"), { code: e.data?.why ?? "signer.failed" })); };
    w.onerror = (e) => { clearTimeout(timer); end(); no(Object.assign(new Error(e.message || "the signer could not start"), { code: "signer.failed" })); };
    const secret = payload.secret ? payload.secret.slice() : null;   // the worker gets its own copy and overwrites it
    w.postMessage(secret ? { op, ...payload, secret } : { op, ...payload }, secret ? [secret.buffer] : []);
  });
}
