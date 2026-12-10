// agents.html's script: the home as one module (bundle.mjs). A checkout that has not built it runs agents.mjs and its
// imports as they are. A file, not inline: the page's policy runs no inline script.
// Served from this machine, the bundle is run only if it was made from the sources beside it (bundle-fresh.mjs); a
// published site, whose build made its bundles from the sources it ships, loads nothing more to run it.
const checkout = location.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
const fresh = checkout ? import("./bundle-fresh.mjs").then((m) => m.freshOrModules("./agents.bundle.mjs", import.meta.url)).catch(() => false) : Promise.resolve(true);
fresh.then((bundle) => (bundle ? import("./agents.bundle.mjs").catch((error) => (error instanceof TypeError && /module|fetch/i.test(error.message) ? import("./agents.mjs") : Promise.reject(error))) : import("./agents.mjs")));
