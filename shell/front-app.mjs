// The front door's hand-over to the Hologram app: once someone is in (logged in, or a guest), the Linux desktop is
// the app's, on the computer's own processor. No Linux is run in the page.
//
//   in the app             nothing here: the app's own desktop is what the person sees
//   in a browser           the app is asked to open (a hologram: link); a page cannot learn whether a program answers
//                          one, so if the page still has the person's attention two seconds later, it says how to get
//                          the app, in place, with "I have it: open again"
//   no app for the system  one sentence saying so (phones, tablets)
//
// The two-second test can be wrong both ways (a slow first start, a browser that asks before it opens the app), so the
// prompt always offers to open again, and coming back from the app closes it. Nothing technical is shown.
import { appLink, nextStep, RELEASE_PAGE } from "./get-app.mjs";

/** The link that opens the app on its own desktop (desktop-tauri/src-tauri/src/links.rs maps it to its release's page). */
export const APP_LINK = "hologram://open/index.html";
const OPENED = "holo.opened-in-app"; // this browser has opened the app before: which button leads, never a gate
const LATER = "holo.front-later"; // this tab chose "Not now"

/**
 * What the front door does for someone who is in. `inApp`: the page is inside the app; `installer`: appLink()'s answer
 * for this system; `gesture`: they have just pressed Log in or Guest (a browser opens a program only on a press);
 * `later`: this tab already chose "Not now".
 *   nothing | open (ask the app, then the prompt if it does not take over) | prompt | none (no app for this system)
 */
export function frontPlan({ inApp, installer, gesture, later }) {
  if (inApp || later) return "nothing";
  if (!installer || installer.href === RELEASE_PAGE) return "none";
  return gesture ? "open" : "prompt";
}

/**
 * Whether a page of `origin` is inside the app: the app serves its release on its own scheme, which no website has
 * (`hologram://localhost` on macOS, Linux and iOS; `http://hologram.localhost` on Windows and Android, Tauri's custom
 * protocol; desktop-tauri/src-tauri/src/lib.rs `release_url`). The desktop's Browser bridge is not the test: the
 * phones' core does not inject it, and a phone in the app was told there is no app for it (PR 238, measured).
 */
export function inAppOrigin(origin) {
  return origin === "hologram://localhost" || origin === "http://hologram.localhost";
}

/** This page's origin; a custom scheme's origin is opaque ("null") in some engines, so its protocol and host say it. */
function originHere() {
  try {
    const origin = globalThis.location?.origin ?? "";
    return origin === "null" ? `${location.protocol}//${location.host}` : origin;
  } catch { return ""; }
}

/**
 * The page is inside the app: given the desktop's Browser bridge, or on exactly the app's own origin. The one answer
 * the front door (here) and the top bar's "Get Hologram" (get-app.mjs) both use.
 */
export function inApp({ origin = originHere(), bridge = globalThis.hologramBrowser } = {}) {
  return Boolean(bridge) || inAppOrigin(origin);
}

const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const kept = (store, key) => { try { return store.getItem(key) === "1"; } catch { return false; } };
const keep = (store, key) => { try { store.setItem(key, "1"); } catch { /* a browser that keeps nothing */ } };

/** The installer for this system (get-app.mjs), asked as the "Get the app" button asks. */
export async function installerHere(nav = navigator) {
  let arch = "";
  try { arch = (await nav.userAgentData?.getHighEntropyValues?.(["architecture"]))?.architecture ?? ""; } catch { /* the user agent says enough */ }
  return appLink({ platform: nav.userAgentData?.platform ?? nav.platform ?? "", arch, ua: nav.userAgent });
}

/**
 * Start the hand-over in `layer` (an empty element over the page). Gives { state, enter(gesture), leave() }: enter when
 * someone comes in, leave when they go. state.phase: idle | opening | prompt | none | handed.
 */
export function startFrontApp({ layer, inApp: here = inApp(), installer = installerHere(), wait = 2000, open = (href) => { el("a", { href }).click(); } }) {
  const state = { phase: "idle", plan: null };
  let timer = null, away = false;
  const noteAway = () => { if (document.visibilityState === "hidden" || !document.hasFocus()) away = true; };
  // Coming back after the app took over: it is installed; the prompt has nothing left to say.
  const back = () => { if (away && (state.phase === "opening" || state.phase === "prompt") && document.visibilityState === "visible") { keep(localStorage, OPENED); state.phase = "handed"; hide(); } };
  const hide = () => { clearTimeout(timer); layer.hidden = true; layer.replaceChildren(); };

  const tryOpen = () => {
    away = false;
    state.phase = "opening";
    hide();
    // A moment after the press, not inside it: the press is over before the browser is asked to leave for the app.
    setTimeout(() => { try { open(APP_LINK); } catch { /* no program answers: the prompt follows */ } }, 0);
    timer = setTimeout(() => { if (away) { keep(localStorage, OPENED); state.phase = "handed"; } else prompt(); }, wait);
  };

  const card = (words, ...rest) => {
    const box = el("div", { className: "front-card" });
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "Hologram app");
    box.append(el("p", { className: "front-words", textContent: words }), ...rest);
    layer.replaceChildren(box);
    layer.hidden = false;
  };
  const later = () => el("button", { type: "button", className: "front-later", textContent: "Not now", onclick: () => { keep(sessionStorage, LATER); state.phase = "idle"; hide(); } });

  const prompt = async () => {
    state.phase = "prompt";
    const { href } = await installer;
    const step = el("p", { className: "front-step", hidden: true });
    const get = el("a", { className: "front-get", href, textContent: "Get the Hologram app", onclick: () => { step.textContent = nextStep(href); step.hidden = false; } });
    const again = el("button", { type: "button", className: "front-open", textContent: kept(localStorage, OPENED) ? "Open Hologram" : "I have it: open again", onclick: tryOpen });
    const row = el("div", { className: "front-row" });
    // Whoever has opened the app from this browser before is offered that first.
    row.append(...(kept(localStorage, OPENED) ? [again, get] : [get, again]));
    card("Your Linux desktop runs in the Hologram app, at your computer's full speed.", row, step, later());
  };

  const none = () => {
    state.phase = "none";
    card("Your Linux desktop runs in the Hologram app on a Windows, Mac or Linux computer. There is no app for this device yet.", el("button", { type: "button", className: "front-later", textContent: "OK", onclick: () => { keep(sessionStorage, LATER); state.phase = "idle"; hide(); } }));
  };

  addEventListener("blur", noteAway);
  document.addEventListener("visibilitychange", () => { noteAway(); back(); });
  addEventListener("focus", back);

  return {
    state,
    async enter(gesture) {
      state.plan = frontPlan({ inApp: here, installer: await installer, gesture, later: kept(sessionStorage, LATER) });
      if (state.plan === "open") tryOpen();
      else if (state.plan === "prompt") prompt();
      else if (state.plan === "none") none();
    },
    leave() { state.phase = "idle"; hide(); },
  };
}
