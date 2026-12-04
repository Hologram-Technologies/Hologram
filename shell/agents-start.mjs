// agents.html's script: the home as one module (bundle.mjs). A checkout that has not built it runs agents.mjs and its
// imports as they are. A file, not inline: the page's policy runs no inline script.
import("./agents.bundle.mjs").catch((error) => (error instanceof TypeError && /module|fetch/i.test(error.message) ? import("./agents.mjs") : Promise.reject(error)));
