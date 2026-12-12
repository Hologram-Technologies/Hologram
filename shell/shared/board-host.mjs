// The board's own page: runs mountBoard in an iframe at its own origin and talks to the frame only by posts.
// The frame's origin is named in this page's address (?frame=<origin>); a post is taken only when it comes from the
// parent window and that exact origin, and is sent only to them.
//
//   frame -> board  { type: "space", first: { label, bytes } | checkpoint: { mark, bytes }, author, actor }   once
//                   { type: "heard", label, bytes, said }   each entry the frame admitted
//   board -> frame  { type: "ready" }                       once, before anything else
//                   { type: "entry", label, bytes }         each entry this device writes
//                   { type: "wants", labels }               entries cited here and not held
//                   { type: "label", label, entries }        answer to { type: "label" }: the state's address
//
// Every entry's bytes are held to their label by the replica (in the worker) before anything else reads them.
import { drawBoard } from "./board-view.mjs";

const FRAME = new URLSearchParams(location.search).get("frame");
const BYTES = (value) => value instanceof Uint8Array && value.length <= 65_536;
const LABEL = (value) => typeof value === "string" && /^blake3:[0-9a-f]{64}$/.test(value);
const ACTORS = new Set(["person", "agent"]);
const post = (message) => { if (FRAME && parent !== window) parent.postMessage(message, FRAME); };

// The replica and its fold run in a worker (board-worker.mjs); this page checks posts and draws.
export function start(element) {
  const worker = new Worker(new URL("./board-worker.mjs", import.meta.url), { type: "module" });
  let view = null;
  let begun = false;
  worker.addEventListener("message", (event) => {
    const m = event.data;
    if (m.type === "view") view?.show(m.snap);
    else if (m.type === "entry" || m.type === "wants" || m.type === "label") post(m);
  });
  addEventListener("message", (event) => {
    if (!FRAME || event.source !== parent || event.origin !== FRAME) return;
    const m = event.data;
    if (!m || typeof m !== "object") return;
    if (m.type === "space" && !begun) {
      if (typeof m.author !== "string" || !ACTORS.has(m.actor)) return;
      if (m.first && LABEL(m.first.label) && BYTES(m.first.bytes)) worker.postMessage({ type: "space", first: { label: m.first.label, bytes: m.first.bytes }, author: m.author, actor: m.actor });
      else if (m.checkpoint && BYTES(m.checkpoint.bytes) && m.checkpoint.mark) worker.postMessage({ type: "space", checkpoint: { mark: m.checkpoint.mark, bytes: m.checkpoint.bytes }, author: m.author, actor: m.actor });
      else return;
      begun = true;
      view = drawBoard(element, { write: (op) => worker.postMessage({ type: "write", op }) });
      return;
    }
    // The frame may ask which state this board holds, to compare devices; the answer is only the state's address.
    if (m.type === "label" && begun) { worker.postMessage({ type: "label" }); return; }
    if (m.type === "heard" && begun && LABEL(m.label) && BYTES(m.bytes)) {
      // `said` is what the frame learned of how the entry was signed; only its known fields are passed on.
      const said = {};
      for (const key of ["proof", "sealed", "key", "press"]) if (typeof m.said?.[key] === "string") said[key] = m.said[key];
      worker.postMessage({ type: "heard", label: m.label, bytes: m.bytes, said });
    }
  });
  post({ type: "ready" });
}
