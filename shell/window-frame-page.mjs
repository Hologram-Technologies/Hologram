// window-frame.html's script: the window frame (window-frame.mjs) in the page, on the host this is (the app, or a browser tab).
import { FRAME_CODES } from "./ui-surfaces.mjs";
import { frameShell } from "./window-frame.mjs";

// The app gives its pages `hologramBrowser`; a browser tab has none (front-app.mjs tells them apart the same way).
const host = globalThis.hologramBrowser ? FRAME_CODES.host.app : FRAME_CODES.host.browser;
const frame = frameShell({ root: document.getElementById("frame"), host, width: () => innerWidth, chat: "./agents.html?framed", // The machines page is framed only in the app: a browser tab has no machine, and the frame says so itself.
  tabPages: { ...(host === FRAME_CODES.host.app ? { Linux: "./machines.html" } : {}), Browser: "./page/index.html?home&framed" } });
// The start's splash is not settled; until it is, the view is shown as soon as the model first answers.
frame.settled().then(() => frame.started());
globalThis.hologramFrame = frame;
