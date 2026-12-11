// window-frame.html's script: the frame as one module (bundle.mjs), one request where there were about a hundred and
// twenty. A checkout that has not built it runs window-frame-page.mjs and its imports as they are. A file, not
// inline: the page's policy runs no inline script.
import("./window-frame.bundle.mjs").catch((error) => (error instanceof TypeError && /module|fetch/i.test(error.message) ? import("./window-frame-page.mjs") : Promise.reject(error)));
