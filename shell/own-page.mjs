// One of Hologram's own pages, opened from another (the agents page's "IDE" link opens the editor, space.html).
//
// In a browser tab it opens in a new tab, as it always has. In the desktop app there is no other tab to open it in:
// the core shows no new window (ui/app/src/HologramWindow.lex.tex, a_new_window_is_never_shown_here) and sends a web
// address that asks for one to the person's own browser, where the app's origin does not exist. So in the app the
// page goes there itself: a navigation of Hologram's own page to its own origin, which the window's model shows.
// A site framed in the page cannot do the same (its frame is sandboxed without top navigation), and the core is not
// asked to trust who wanted a new window, which it cannot know.
//
// Nothing here decides what may be shown: the address is one the caller already had, and the window's model judges the
// navigation as it judges every other. `window.hologramBrowser` is the core's own mark that the host is the app
// (desktop-tauri/src-tauri/src/browser.rs).

/** Whether `href` is a page of this page's own origin. */
export function isOwnPage(href, win = globalThis) {
  try { return new URL(href, win.location.href).origin === win.location.origin; } catch { return false; }
}

/**
 * Open one of Hologram's own pages: here, in the app; in a new tab, in a browser. Gives "here", "tab", or "refused"
 * for an address that is not this origin's (the caller's other links are not this function's to open).
 */
export function openOwnPage(href, win = globalThis) {
  if (!isOwnPage(href, win)) return "refused";
  if (win.hologramBrowser) { win.location.assign(new URL(href, win.location.href).href); return "here"; }
  win.open(href, "_blank", "noopener");
  return "tab";
}

/** Make a link to one of Hologram's own pages open through openOwnPage in the app; in a browser the link is left as it is. */
export function ownPageLink(link, win = globalThis) {
  link.addEventListener("click", (event) => {
    if (!win.hologramBrowser || event.defaultPrevented) return;
    if (openOwnPage(link.href, win) === "here") event.preventDefault();
  });
}
