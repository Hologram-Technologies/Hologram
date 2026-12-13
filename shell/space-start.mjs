// space.html's script: the page as one module (bundle.mjs). A checkout that has not built it runs space.mjs and its
// imports as they are. A file, not inline: the page's policy runs no inline script.
// The kernel's pin and the Holospace kernel's holo start on their way at the page's first script, before the page's own
// module, which is the largest thing it loads and needs neither to arrive. space.mjs takes them from here
// (holospaceAhead); nothing is trusted for where it came from: the bytes are held to the pin as always.
const ahead = new Map();
const early = (path) => {
  const url = new URL(path, location.href).href;
  if (!ahead.has(url)) ahead.set(url, fetch(url).then((response) => (response.ok ? response.arrayBuffer() : null)).catch(() => null));
  return ahead.get(url);
};
early("./kernels/kernel.json").then((bytes) => {
  try { const pin = bytes && JSON.parse(new TextDecoder().decode(bytes)); if (typeof pin?.holo === "string") early(`./${pin.holo}`); } catch { /* space.mjs reads it again */ }
});
globalThis.holospaceAhead = (url) => ahead.get(url) ?? null;
// Served from this machine, the bundle is run only if it was made from the sources beside it (bundle-fresh.mjs); a
// published site, whose build made its bundles from the sources it ships, loads nothing more to run it.
const checkout = location.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
// A tab that measures the published site from a checkout says so (test/open.browser.test.mjs): its bundles were built
// for the run, and what it counts is what the published site asks for. A checker that cannot be loaded (offline, say)
// judges nothing, and the bundle is run as it was before there was one.
// A page the service worker controls is served the release it kept, not the checkout's files, so it does not load the
// checker at all: offline the worker has no copy of it, and WebKit reports that failed load as the page's own error.
const asPublished = () => { try { return sessionStorage.getItem("holospace:bundles") === "as-published"; } catch { return false; } };
const fresh = checkout && !navigator.serviceWorker?.controller && !asPublished() ? import("./bundle-fresh.mjs").then((m) => m.freshOrModules("./space.bundle.mjs", import.meta.url)).catch(() => true) : Promise.resolve(true);
fresh.then((bundle) => (bundle ? import("./space.bundle.mjs").catch((error) => (error instanceof TypeError && /module|fetch/i.test(error.message) ? import("./space.mjs") : Promise.reject(error))) : import("./space.mjs")));
