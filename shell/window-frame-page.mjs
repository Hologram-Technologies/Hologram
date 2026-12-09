// window-frame.html's script: the window frame (window-frame.mjs) in the page, on the host this is (the app, or a browser tab).
import { FRAME_CODES } from "./ui-surfaces.mjs";
import { frameShell } from "./window-frame.mjs";
import { openMemoryStore } from "./window-frame-memory.mjs";

// The app gives its pages `hologramBrowser`; a browser tab has none (front-app.mjs tells them apart the same way).
const host = globalThis.hologramBrowser ? FRAME_CODES.host.app : FRAME_CODES.host.browser;
// Q's memory is kept in the shell's own store, opened only once the frame is shown, so the start is not slowed by it.
let shown = () => {};
const afterStart = new Promise((done) => { shown = done; });
const frame = frameShell({ root: document.getElementById("frame"), host, openMemory: () => afterStart.then(openMemoryStore), width: () => innerWidth, chat: "./agents.html?framed", // The machines page is framed only in the app: a browser tab has no machine, and the frame says so itself.
  tabPages: { ...(host === FRAME_CODES.host.app ? { Linux: "./machines.html" } : {}), Browser: "./page/index.html?home&framed" } });
// Hologram always starts on its mark: the view is shown once the model has answered and the mark has had its moment.
const STARTS_FOR = 1100;
Promise.all([frame.settled(), new Promise((done) => setTimeout(done, STARTS_FOR))]).then(() => { frame.started(); shown(); });
globalThis.hologramFrame = frame;
