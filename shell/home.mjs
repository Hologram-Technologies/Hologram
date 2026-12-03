// index.html's script: the site's root opens Holospace on its agent-first home (agents.html): one box to say what to
// build, with the editor behind its IDE link (space.html#new). The root keeps no page of its own. A file, not inline:
// the page's policy runs no inline script.
//
// A link that names an app after # is carried as it is. One written for the page the root was before, the kernel
// console ("#blake3:…" or "#sha256:…@https://…", console.html's openLink), still opens there; anything else that
// names something is space.html's to read, and it refuses what it does not know. space.html with nothing named is
// still the start page with Recent on it. A deeplink ("#link=prompt&text=…", agent-link.mjs) is the agent's to read,
// so it goes to the home with the rest.
const CONSOLE_LINK = /^#(blake3:[0-9a-f]{64}|sha256:[0-9a-f]{64}@https:\/\/[^\s@]{1,2000})$/;

/** Where the root sends a visit: the page, with the visit's query and fragment unchanged. */
export function home({ search = "", hash = "" } = {}) {
  let name = hash;
  try { name = decodeURIComponent(hash); } catch { /* not a console link */ }
  if (hash === "" || hash === "#") return `./agents.html${search}`;
  if (/^#link=[a-z]+(&|$)/.test(hash)) return `./agents.html${search}${hash}`;
  return `./${CONSOLE_LINK.test(name) ? "console.html" : "space.html"}${search}${hash}`;
}

if (typeof location === "object" && typeof document === "object") location.replace(home(location));
