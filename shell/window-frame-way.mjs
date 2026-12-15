// The ways between the front page (index.html) and Hologram's window frame (window-frame.html), on the website only.
//
// Someone who is in, signed in on this tab or a guest of it, belongs in the frame: coming in takes them there, and so
// does opening the front page again. The old desktop stays at an address of its own, index.html?desktop, which the
// frame's column opens in this same tab, so the person is still in when they get there; it holds what the frame has
// no place for yet (Add a device, the recovery kit, the guardian's link, Lock, the person's own icons and folders,
// and the old voice assistant). The desktop app and the phone's keep the front page as it was: the frame does not
// reach the app's Browser.
import { unlockedHere } from "./account.mjs";

export const FRAME = "./window-frame.html";
export const OLD_DESKTOP = "./index.html?desktop";
const GUEST = "holo.guest"; // login.mjs's own key: this tab chose to be a guest
const CALLED = "holo.callme"; // what the person asks to be called, kept on this device (window-frame.mjs personNow)

/** Whether this page is inside the app: the desktop's (hologramBrowser) or the phone's, which has only Tauri's own bridge. */
export const inApp = (g = globalThis) => Boolean(g.hologramBrowser || g.__TAURI_INTERNALS__);

/** Whether someone is in on this tab: signed in, or a guest. */
export const isIn = () => { try { return unlockedHere() || sessionStorage.getItem(GUEST) === "1"; } catch { return false; } };

/** Whether an address asks for the old desktop by name. */
export const asksOld = ({ search = "" } = {}) => new URLSearchParams(search).has("desktop");

/** Taken on into the frame, from a press that came in; inside the app the person stays where they are. */
export const enter = () => { if (!inApp()) location.assign(FRAME); };

/**
 * Where opening the front page leads: where its address already sends it (`to`, home.mjs), else the frame for someone
 * who is in, else null, and the front page is shown. The old desktop, asked for by name, is always shown.
 */
export const wayIn = (to, place = globalThis.location, { app = inApp, there = isIn } = {}) => to ?? (!app() && !asksOld(place) && there() ? FRAME : null);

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

/** Someone already in pressed on: the chat page inside the app, as before, and the frame on the website. */
export const goOn = (openApp) => { if (inApp()) openApp("assistant"); else location.assign(FRAME); };
