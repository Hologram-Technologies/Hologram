// window-frame.html's script: the frame as one module (bundle.mjs), one request where there were about a hundred and
// twenty. A checkout that has not built it runs window-frame-page.mjs and its imports as they are. A file, not
// inline: the page's policy runs no inline script.
// Where neither can be fetched (the connection went before the frame was whole), the old desktop opens instead.
const unreached = (error) => error instanceof TypeError && /module|fetch/i.test(error.message);
const or = (next) => (error) => (unreached(error) ? next() : Promise.reject(error));
import("./window-frame.bundle.mjs").catch(or(() => import("./window-frame-page.mjs"))).catch(or(() => location.replace("./?desktop")));
