// The shell's worker as started (shell.mjs): the kernel's pin and holo are asked for at once, while the
// worker's bundle (worker.bundle.mjs, the largest file the visit loads) is still being fetched and compiled.
// The worker takes these responses in place of fetching again (worker.mjs, bytesOf); nothing is taken for
// where it came from: the kernel's bytes are held to its pin as always. Messages the page sends before the
// bundle has run are held here and handed to it in order.
// Each is { response, bytes }: the response, its body unread, for the worker to keep; and its bytes, read now.
const ahead = new Map();
const ask = (path) => {
  const url = new URL(path, location.href).href;
  if (!ahead.has(url)) {
    ahead.set(url, fetch(url).then((response) => {
      const bytes = response.clone().arrayBuffer();
      bytes.catch(() => {});
      return { response, bytes };
    }).catch(() => null));
  }
  return ahead.get(url);
};
ask("./kernels/kernel.json")
  .then(async (early) => (early?.response.ok ? JSON.parse(new TextDecoder().decode(await early.bytes)) : null))
  .then((pin) => { if (typeof pin?.holo === "string") ask(`./${pin.holo}`); })
  .catch(() => {});
// Each is given once: whoever asks again fetches again.
globalThis.holospaceWorkerAhead = (url) => {
  const key = new URL(url, location.href).href;
  const early = ahead.get(key) ?? null;
  ahead.delete(key);
  return early;
};
// The store's backing is opened too (backing.mjs, a small module: in some engines opening the origin's file
// system and checking that it holds what it is given takes longer than the kernel's check). The worker's store
// takes it, with the same checks made in the same code as when it opens one itself.
globalThis.holospaceWorkerBacking = import("./backing.mjs").then((module) => module.bestBacking());
globalThis.holospaceWorkerBacking.catch(() => {});
const held = [];
// Held only until the bundle answers messages itself (it sets onmessage), so none is handled twice.
const hold = (event) => { if (typeof self.onmessage !== "function") held.push(event); };
addEventListener("message", hold);
// Served from this machine, the bundle is run only if it was made from the sources beside it (bundle-fresh.mjs), else
// worker.mjs and its imports as they are; a published site loads nothing more to run it. A checker that cannot be
// loaded (offline, say) judges nothing, and the bundle is run as it was before there was one.
const checkout = location.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
// A worker has no service worker controller of its own to ask, so the page that starts it names it "controlled" when
// the service worker serves that page (shell.mjs): then it runs the kept release and loads no checker, which offline
// the worker would not have, and whose failed load WebKit reports as the page's own error.
const controlled = self.name === "controlled";
try {
  if (!checkout || controlled || (await import("./bundle-fresh.mjs").then((m) => m.freshOrModules("./worker.bundle.mjs", import.meta.url)).catch(() => true))) await import("./worker.bundle.mjs");
  else await import("./worker.mjs");
} finally {
  removeEventListener("message", hold);
  for (const event of held) dispatchEvent(new MessageEvent("message", { data: event.data, ports: [...event.ports] }));
}
