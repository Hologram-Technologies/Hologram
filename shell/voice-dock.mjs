// One thing sounds at a time (the frame's widget dock, contract 0.1): the spoken voice tells the page that frames it
// when it begins to sound and when it ends, as every other source of sound does, and falls silent when that page says
// another source has begun. The notice goes to the parent at this page's own origin and nowhere else; a pause is
// taken only from that parent or the top page, at that origin, under this voice's own key. A page with no parent says nothing.
// The voice has nothing to show, so its notice is `quiet`: it is counted and has no card.

/** The fixed text this source is named by, and its label: the same key at every visit. test/voice-dock.test.mjs holds them equal. */
export const VOICE_DESCRIPTOR = "hologram/widget/1 voice: the spoken voice of Q\n";
export const VOICE_KEY = "blake3:8805a1ed4e3294b28adfb6a65e4d949f7c393f538156d87df9d8338f18d11cae";

/**
 * `onPause` is called when the frame says another source has begun. Gives { sounding(yes), close() }: `sounding`
 * tells the frame once per change; `close` says the voice is silent and stops listening for the frame.
 */
export function voiceDock({ win = globalThis.window, onPause = () => {} } = {}) {
  const parent = win?.parent;
  if (!win || !parent || parent === win || typeof parent.postMessage !== "function") return { sounding() {}, close() {} };
  const origin = win.location.origin;
  // Framed directly by the frame, the parent is the frame. Nested one page deeper, the frame is the top page and it
  // is the one that says pause, so the top page is heard as well, at the same origin.
  let top = null;
  try { top = win.top && win.top !== win ? win.top : null; } catch { top = null; }
  let told = false;
  const heard = (event) => {
    const d = event?.data;
    if ((event.source !== parent && event.source !== top) || event.origin !== origin) return;
    if (d?.hologramFrame === 1 && d.type === "widget" && d.key === VOICE_KEY && d.do === "pause") onPause();
  };
  win.addEventListener("message", heard);
  const sounding = (yes) => {
    if (yes === told) return;
    told = yes;
    parent.postMessage({ hologramFrame: 1, type: "widget", key: VOICE_KEY, name: "Voice", state: yes ? "playing" : "paused", quiet: true }, origin);
  };
  return { sounding: (yes) => sounding(yes === true), close() { sounding(false); win.removeEventListener("message", heard); } };
}
