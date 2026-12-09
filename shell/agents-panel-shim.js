// The Agent panel outside an editor (agents.html frames this page). panel.js is the editor extension's own file,
// unchanged: it speaks to its host through acquireVsCodeApi().postMessage and hears it through window "message"
// events. Here the host is the page that frames it, of this same origin, and nothing else: a message from any other
// window or origin is stopped before the panel hears it, and the panel speaks to its parent's origin alone.
(() => {
  // Framed by Hologram's window frame (agents.mjs FRAMED): the style sheet draws the composer as that frame has it.
  if (new URLSearchParams(location.search).has("framed")) document.documentElement.classList.add("framed");
  let kept = null;
  const host = window.parent;
  window.addEventListener("message", (event) => {
    if (event.source !== host || event.origin !== location.origin) event.stopImmediatePropagation();
  }, true);
  // Ctrl/Cmd+Shift+Space talks, as in the editor, when the keys are in this frame: the panel is told "talk" as its
  // host would tell it (agents.mjs does the same when the keys are in the page).
  window.addEventListener("keydown", (event) => {
    if (!((event.ctrlKey || event.metaKey) && event.shiftKey && event.code === "Space")) return;
    event.preventDefault();
    window.dispatchEvent(new MessageEvent("message", { data: { type: "talk" }, origin: location.origin, source: host }));
  });
  window.acquireVsCodeApi = () => ({
    getState: () => kept,
    setState: (value) => { kept = value; },
    postMessage: (message) => { if (host !== window) host.postMessage({ holospacePanel: 1, message }, location.origin); },
  });
})();
