// What a hologram:// link opens: a page of Hologram's own origin, and nothing else.
// hologram://open/agents.html?x  ->  <origin>/agents.html?x;  hologram://open  ->  <origin>/agents.html (the home).
"use strict";
const HOME = "/agents.html";

/** The page a link names on `origin`, or null when it is not a hologram:// link to a page of that origin. */
function pageOf(link, origin) {
  try {
    const u = new URL(link);
    if (u.protocol !== "hologram:") return null;
    const rest = `${u.host === "open" ? "" : `/${u.host}`}${u.pathname}`.replace(/^\/+/, "/");
    const to = new URL(`${rest === "/" || rest === "" ? HOME : rest}${u.search}${u.hash}`, origin);
    return to.origin === origin ? to.href : null;
  } catch { return null; }
}
module.exports = { pageOf, HOME };
