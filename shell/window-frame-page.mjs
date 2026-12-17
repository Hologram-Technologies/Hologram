// window-frame.html's script: the window frame (window-frame.mjs) in the page, on the host this is (the app, or a browser tab).
import { mountOrb } from "./q/orb.mjs";
import { FRAME_CODES } from "./ui-surfaces.mjs";
import { frameShell } from "./window-frame.mjs";
import { openProof } from "./desk-kernel.mjs";

// The app gives its pages `hologramBrowser`; a browser tab has none (front-app.mjs tells them apart the same way).
const host = globalThis.hologramBrowser ? FRAME_CODES.host.app : FRAME_CODES.host.browser;
// The shell's own store is opened only once the frame is shown, so the start is not slowed by it.
let shown = () => {};
const afterStart = new Promise((done) => { shown = done; });
// The wallpaper at this screen's pixels, kept in the κ store under its BLAKE3 label: the next visit shows it from the
// device, and the store refuses bytes that no longer hash to the label. One photo is remembered at a time.
const WALL_HELD = "holo.wallpaper.held";
// The store this device keeps, opened with the pinned kernels; the wallpaper's bytes are kept in it.
async function openStoreHere() {
  const [{ openKernels, onDemandOf }, { openStore, bestBacking }, { ready: hashReady }] = await Promise.all([import("./kernel.mjs"), import("./store.mjs"), import("./hash.mjs")]);
  const base = new URL("./", import.meta.url);
  const bytes = async (path) => { const response = await fetch(new URL(path, base)); if (!response.ok) throw new Error(`${path} answered ${response.status}`); return new Uint8Array(await response.arrayBuffer()); };
  const pinned = JSON.parse(new TextDecoder().decode(await bytes("kernels/kernel.json")));
  await hashReady;
  const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
  return openStore(await bestBacking(), kernels, { discards: () => false });
}
let storeOnce = null;
const wallStore = () => (storeOnce ??= afterStart.then(openStoreHere));
const wallHeld = {
  async get(url) {
    let at = null;
    try { at = JSON.parse(localStorage.getItem(WALL_HELD) ?? "null"); } catch { return null; }
    if (!at || at.url !== url || typeof at.label !== "string") return null;
    const bytes = await (await wallStore()).getBlob(at.label);
    if (!bytes) return null;
    return new Promise((done) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.onerror = () => done(null); r.readAsDataURL(new Blob([bytes], { type: at.type || "image/webp" })); });
  },
  async keep(url) {
    const response = await fetch(url);
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    const { label } = await (await wallStore()).putBlob(bytes);
    try { localStorage.setItem(WALL_HELD, JSON.stringify({ url, label, type: response.headers.get("content-type") ?? "image/webp" })); } catch { /* this visit only */ }
    return label;
  },
};
// The Linux tab, in the app: the page that is only the Linux view (linux-view.html, which takes the machine from this
// page, the window's top page), where this release holds it; the machines page until then.
const LINUX_VIEW = "./linux-view.html";
const linuxPage = host !== FRAME_CODES.host.app ? null : await fetch(LINUX_VIEW, { method: "HEAD" }).then((r) => (r.ok ? `${LINUX_VIEW}?framed` : "./machines.html"), () => "./machines.html");
const frame = frameShell({ root: document.getElementById("frame"), host, liveOrb: mountOrb, wallHeld, width: () => innerWidth, chat: "./agents.html?framed", // The machines page is framed only in the app: a browser tab has no machine, and the frame says so itself.
  tabPages: { ...(host === FRAME_CODES.host.app ? { Linux: linuxPage } : {}), Browser: "./page/index.html?home&framed" } });
// Hologram always starts on its mark: the view is shown once the model has answered and the mark has had its three
// seconds (owner 2026-12-13: "give boot animation 3 seconds").
const STARTS_FOR = 3000;
// The boot also waits for the backdrop's first frame (window-frame-welcome.mjs), at most BACKDROP_WAIT more, so the
// welcome opens straight onto the moving video, never a still picture.
const BACKDROP_WAIT = 6000;
// The page only reports the two signals; the model (FrameShell bootAfter) ends the boot once it has both, in either order.
const backdropReady = new Promise((done) => {
  if (globalThis.hologramBackdropReady) return done();
  addEventListener("hologram:backdrop", done, { once: true });
  setTimeout(done, STARTS_FOR + BACKDROP_WAIT);
});
const timeUp = new Promise((done) => setTimeout(done, STARTS_FOR));
frame.settled().then(() => { timeUp.then(() => frame.started()); backdropReady.then(() => frame.send(FRAME_CODES.on.pictured)); });
Promise.all([frame.settled(), timeUp, backdropReady]).then(() => shown());
// The welcome asks which badge shows (window-frame-welcome.mjs) through the frame's one kernel worker.
frame.askProof = openProof();
globalThis.hologramFrame = frame;
