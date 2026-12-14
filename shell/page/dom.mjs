// dom.mjs: the two places where this page hands text to a sink that Trusted Types guards, behind one named policy.
// 1. Reading: a feed or a page fetched from a source is parsed into a document that is never shown and runs nothing
//    (a DOMParser document is inert: its scripts do not run, its pictures are not fetched). Only text and attribute
//    values are taken out of it. Inline event handlers (on…= attributes) are removed from the text before it is
//    parsed: they could never run here, but the browser reports each one against the page's policy, and an outlet's
//    page can carry hundreds.
// 2. Building: markup written in this page's own source files (a card's fixed skeleton, an icon) is parsed the same
//    inert way and its nodes are then copied into the page. Text that came from a source or from the model never
//    goes this way: it reaches the page through text nodes and attribute setters only.
// The policy also makes script addresses, for this page's own files only (a worker, a script of this folder).
const sameOrigin = (input) => { const url = new URL(String(input), location.href); if (url.origin !== location.origin) throw new TypeError("not a script of this page's own origin"); return url.href; };
const HANDLER = /\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const quiet = (text) => text.replace(HANDLER, "");
let policy = null;
try { policy = globalThis.trustedTypes?.createPolicy?.("hologram-page", { createHTML: quiet, createScriptURL: sameOrigin }) ?? null; } catch { policy = null; }
const trusted = (text) => (policy ? policy.createHTML(text) : quiet(text));

/** An inert document read from text. `type` is "text/html" or "application/xml". */
export const readDoc = (text, type = "text/html") => new DOMParser().parseFromString(trusted(String(text ?? "")), type);
/** Replaces an element's children with nodes made from markup written in this page's own code. */
export function setMarkup(element, markup) { element.replaceChildren(...document.importNode(readDoc(`<body>${markup}`).body, true).childNodes); return element; }
/** The address of one of this page's own script files, as a worker or a script element takes it. */
export const scriptURL = (input) => (policy ? policy.createScriptURL(String(input instanceof URL ? input.href : input)) : sameOrigin(input));
