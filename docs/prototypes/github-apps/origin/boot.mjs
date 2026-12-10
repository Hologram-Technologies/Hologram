// The app origin's door. It takes pieces from the Hologram page by message, hashes each (BLAKE3) and keeps only those
// that match their address, in this origin's own store. The Hologram page and the app do not share an origin, so the
// app cannot read the Hologram page's storage and the page's policy does not apply to the app.
// Messages are taken only from the Hologram page's origin (the same host on the port named in ?from=).
import { kappa } from "./lib/blake3.mjs";

const STORE = "hologram.kappa", from = `${location.protocol}//${location.hostname}:${new URLSearchParams(location.search).get("from")}`;
const ready = Promise.resolve().then(() => navigator.serviceWorker.register("/app-sw.js", { type: "module", scope: "/" })).then(() => navigator.serviceWorker.ready);
const key = (address) => `/kappa/${address.slice(7)}`;

addEventListener("message", async (event) => {
  if (event.origin !== from) return;
  const { id, have, give, policy, spoil } = event.data ?? {}, store = await caches.open(STORE), reply = (body) => event.source.postMessage({ id, ...body }, from);
  try {
    if (have) { const missing = []; for (const address of have) if (!(await store.match(key(address)))) missing.push(address); await ready.catch(() => {}); reply({ missing }); }
    else if (give) {
      let held = 0, refused = 0;
      for (const { address, bytes } of give) { if (kappa(bytes) !== address) { refused++; continue; } await store.put(key(address), new Response(bytes, { headers: { "content-type": "application/octet-stream" } })); held++; }
      if (policy) await store.put(`/policy/${policy.manifest.slice(7)}`, new Response(JSON.stringify({ hosts: policy.hosts, libraries: policy.libraries ?? [] }), { headers: { "content-type": "application/json" } }));
      const worker = (await ready.catch(() => null))?.active; if (policy) worker?.postMessage({ forget: policy.manifest.slice(7) });
      reply({ held, refused });
    } else if (spoil) {   // for the test: one byte of a kept piece is changed in place
      const had = await store.match(key(spoil)), bytes = new Uint8Array(await had.arrayBuffer()); bytes[0] ^= 1;
      await store.put(key(spoil), new Response(bytes)); reply({ spoiled: spoil });
    }
  } catch (error) { reply({ failed: String(error?.message ?? error) }); }
});
// The door opens with or without the worker. Without one, the server answers /run/ with the stage page (stage.mjs),
// which shows the app from the same checked pieces.
ready.then(() => parent.postMessage({ door: "open", worker: true }, from), (error) => parent.postMessage({ door: "open", worker: false, why: String(error?.message ?? error).slice(0, 200) }, from));
