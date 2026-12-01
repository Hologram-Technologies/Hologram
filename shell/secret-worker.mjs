// The secret worker (docs/CURSOR-PARITY.md 1.2, D9): the one place a person's provider keys are opened.
//
// Started by the shell's page from its own origin, where no IDE, extension, View or app code runs (the IDE is framed
// from its own origin and reaches the holospace only over holospace-ide/1, which carries no secret call). It opens the
// pinned kernels itself, by the same fixed rule as anywhere (kernels/kernel.json beside it), so no page can answer
// for the kernel. Secrets are kept in this worker's IndexedDB, sealed under a non-extractable AES-GCM key
// (agent-vault.mjs). A model reply is streamed back to the page in parts; a key never is.
//
// Messages: { id, op: "grant" | "revoke" | "list" | "reveal" | "send", ... }. Answers: { id, value } or { id, error },
// and for send { id, status, headers } then { id, chunk } (transferred) and { id, done }.
import { onDemandOf, openKernels } from "./kernel.mjs";
import { createVault } from "./agent-vault.mjs";

const base = new URL("./", import.meta.url);
const bytes = async (path) => new Uint8Array(await (await fetch(new URL(path, base))).arrayBuffer());
const failure = (error) => ({ message: String(error?.message ?? error), code: error?.code ?? "vault.error", answer: error?.answer });

function idbStorage(name = "holospace-vault") {
  const db = new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("kv");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const run = (mode, act) => db.then((d) => new Promise((resolve, reject) => {
    const tx = d.transaction("kv", mode); const r = act(tx.objectStore("kv"));
    tx.oncomplete = () => resolve(r?.result); tx.onerror = () => reject(tx.error);
  }));
  return { get: (k) => run("readonly", (s) => s.get(k)), set: (k, v) => run("readwrite", (s) => s.put(v, k)), delete: (k) => run("readwrite", (s) => s.delete(k)) };
}

const opening = (async () => {
  const pinned = await (await fetch(new URL("kernels/kernel.json", base))).json();
  const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors ?? null, onDemand: onDemandOf(pinned, bytes) });
  return createVault({ kernels, storage: idbStorage(), fetch: (...a) => fetch(...a), relays: {} });
})();

self.onmessage = async ({ data }) => {
  const { id, op } = data ?? {};
  try {
    const vault = await opening;
    if (op === "grant") return self.postMessage({ id, value: await vault.grant(data.secret) });
    if (op === "grantHost") return self.postMessage({ id, value: await vault.grantHost(data.host) });
    if (op === "revoke") return self.postMessage({ id, value: await vault.revoke(data.name) });
    if (op === "list") return self.postMessage({ id, value: await vault.list(data.names ?? []) });
    if (op === "reveal") return self.postMessage({ id, value: await vault.reveal(data.name, { principal: data.principal, consent: data.consent === true }) });
    if (op === "send") {
      const { response, path } = await vault.send(data.name, data.url, data.init ?? {}, { principal: data.principal ?? "worker", pack: data.pack ?? "none" });
      self.postMessage({ id, status: response.status, headers: [...response.headers], path });
      if (response.body) {
        const reader = response.body.getReader();
        for (;;) { const { value, done } = await reader.read(); if (done) break; self.postMessage({ id, chunk: value }, [value.buffer]); }
      }
      return self.postMessage({ id, done: true });
    }
    throw Object.assign(new Error(`${JSON.stringify(op)} is not an operation of the secret worker`), { code: "vault.op" });
  } catch (error) { self.postMessage({ id, error: failure(error) }); }
};
