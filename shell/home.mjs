// index.html's script: the site's root opens Holospace on its start page (space.html with no app named, welcome in
// space.mjs). The root keeps no page of its own, so there is one start page, not two. A file, not inline: the page's
// policy runs no inline script.
//
// A link that names an app after # is carried as it is. One written for the page the root was before, the kernel
// console ("#blake3:…" or "#sha256:…@https://…", console.html's openLink), still opens there; anything else is
// space.html's to read, and it refuses what it does not know.
const CONSOLE_LINK = /^#(blake3:[0-9a-f]{64}|sha256:[0-9a-f]{64}@https:\/\/[^\s@]{1,2000})$/;

/** Where the root sends a visit: the page, with the visit's query and fragment unchanged. */
export function home({ search = "", hash = "" } = {}) {
  let name = hash;
  try { name = decodeURIComponent(hash); } catch { /* not a console link */ }
  return `./${CONSOLE_LINK.test(name) ? "console.html" : "space.html"}${search}${hash}`;
}

if (typeof location === "object" && typeof document === "object") location.replace(home(location));
