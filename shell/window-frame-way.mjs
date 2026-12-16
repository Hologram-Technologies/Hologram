// The ways between the front page (index.html) and Hologram's window frame (window-frame.html).
//
// Hologram has one welcome, the frame's (owner 2026-12-16: "one welcome screen", "for both browser and local
// Hologram"): on the website, opening the front page leads there for everyone, in or not, and so does coming in. The
// old desktop stays at an address of its own, ./?desktop, which the frame's column opens in this same tab, so the
// person is still in when they get there; it holds what the frame has no place for yet (Add a device, the recovery
// kit, the guardian's link, Lock, the person's own icons and folders, and the old voice assistant). The front page's
// own sign-in is seen only there, and where the frame cannot open. The desktop app and the phone's keep the front page
// until their release carries the interface kernel the frame needs (ui-kernel, which their build does not make yet).
import { unlockedHere } from "./account.mjs";

export const FRAME = "./window-frame.html";
// The front page under the name the service worker keeps it by (./, sw.js), so it opens with no network too.
export const OLD_DESKTOP = "./?desktop";
const GUEST = "holo.guest"; // login.mjs's own key: this tab chose to be a guest
const CALLED = "holo.callme"; // what the person asks to be called, kept on this device (window-frame.mjs personNow)

/** Whether this page is inside the app: the desktop's (hologramBrowser) or the phone's, which has only Tauri's own bridge. */
export const inApp = (g = globalThis) => Boolean(g.hologramBrowser || g.__TAURI_INTERNALS__);

/** Whether someone is in on this tab: signed in, or a guest. */
export const isIn = () => { try { return unlockedHere() || sessionStorage.getItem(GUEST) === "1"; } catch { return false; } };

/** Whether an address asks for the old desktop by name. */
export const asksOld = ({ search = "" } = {}) => new URLSearchParams(search).has("desktop");

// What the frame needs before it can start, each from this site. A test holds the page's own files to this list.
export const NEEDS = ["./window-frame.html", "./window-frame-welcome.css", "./window-frame-theme.css", "./window-frame-bar.css", "./window-frame-start.mjs", "./window-frame-welcome.mjs", "./window-frame-bar.mjs", "./surface-render.mjs", "./surface.mjs", "./ui-surfaces.mjs", "./window-frame.bundle.mjs", "./desk-worker.bundle.mjs", "./ui-kernel/listing.json", "./ui-kernel/hologram-ui.holo"];
const RELEASE = "holospace-shell-", WHOLE = "./__whole"; // the service worker's own names for a release it holds (sw.js)
const WAIT = 1500; // a press waits no longer than this for a site that does not answer

/** Whether the release this device would open with no network holds everything the frame needs, not some of it. */
export async function kept(store = globalThis.caches, needs = NEEDS) {
  try {
    let held = null; // the newest whole release, as sw.js chooses it
    for (const name of await store.keys()) {
      const cache = name.startsWith(RELEASE) ? await store.open(name) : null;
      if (await cache?.match(WHOLE)) held = cache;
    }
    return held !== null && (await Promise.all(needs.map((file) => held.match(file)))).every(Boolean);
  } catch { return false; }
}

/** Whether the site answers now. The service worker passes a HEAD on, so this is the network's answer, never a kept one. */
export const reachable = async (ask = fetch, online = globalThis.navigator?.onLine) => online !== false && ask(FRAME, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(WAIT) }).then((r) => r.ok, () => false);

/** Whether the frame can open: all of it is on this device, or the site answers. */
export const opens = async (held = kept, site = reachable) => (await held()) || site();

/**
 * A press that came in: on into the frame, or `show`, which puts this page's own desktop up. It is settled while the
 * sign-in page still stands: once the desktop is on screen the person may have clicked or typed there, so they are
 * never moved from it. Inside the app, and where the frame cannot open (no network, and not all of it kept), it is
 * `show`; the next opening decides again.
 */
export const enter = async (show, { app = inApp, can = opens, go = (to) => location.assign(to) } = {}) => { if (!app() && (await can())) go(FRAME); else show(); };

/**
 * Where opening the front page leads: where its address already sends it (`to`, home.mjs), else the frame, whose
 * welcome is the only one, where it can open, else null, and the front page is shown. The old desktop, asked for by
 * name, always is.
 */
export const wayIn = async (to, place = globalThis.location, { app = inApp, can = opens } = {}) => to ?? (!app() && !asksOld(place) && (await can()) ? FRAME : null);

/** The name a guest typed on the way in is what Hologram calls them (the frame's greeting), on this device only. */
export function keepName(typed, storage = globalThis.localStorage) {
  const name = String(typed ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  if (name) { try { storage.setItem(CALLED, name); } catch { /* not kept */ } }
}

/**
 * The front page's hand-over to the app. Inside the app it is the app's own. On the website it is offered on the old
 * desktop, to someone already in; never to a press that came in, which is on its way to the frame: a hologram: link is
 * a navigation too and would cancel that one.
 */
export const handOver = (front, justIn, place = globalThis.location, app = inApp) => { if (app()) front.enter(justIn); else if (!justIn && asksOld(place)) front.enter(false); };

/** Someone already in pressed on: the frame, or the chat page inside the app, as before, and where the frame cannot open. */
export const goOn = async (openApp) => { if (!inApp() && (await opens())) location.assign(FRAME); else openApp("assistant"); };
