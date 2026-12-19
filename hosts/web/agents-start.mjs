// agents.html's script: the home as one module (bundle.mjs). A checkout that has not built it runs agents.mjs and its
// imports as they are. A file, not inline: the page's policy runs no inline script.
// Served from this machine, the bundle is run only if it was made from the sources beside it (bundle-fresh.mjs); a
// published site, whose build made its bundles from the sources it ships, loads nothing more to run it.
const checkout = location.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
// A tab that measures the published site from a checkout says so (test/open.browser.test.mjs): its bundles were built
// for the run, and what it counts is what the published site asks for. A checker that cannot be loaded (offline, say)
// judges nothing, and the bundle is run as it was before there was one.
// A page the service worker controls is served the release it kept, not the checkout's files, so it does not load the
// checker at all: offline the worker has no copy of it, and WebKit reports that failed load as the page's own error.
const asPublished = () => { try { return sessionStorage.getItem("holospace:bundles") === "as-published"; } catch { return false; } };
const fresh = checkout && !navigator.serviceWorker?.controller && !asPublished() ? import("./bundle-fresh.mjs").then((m) => m.freshOrModules("./agents.bundle.mjs", import.meta.url)).catch(() => true) : Promise.resolve(true);
fresh.then((bundle) => (bundle ? import("./agents.bundle.mjs").catch((error) => (error instanceof TypeError && /module|fetch/i.test(error.message) ? import("./agents.mjs") : Promise.reject(error))) : import("./agents.mjs")));
