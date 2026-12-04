// The Agent panel outside an editor (agents.html frames this page). panel.js is the editor extension's own file,
// unchanged: it speaks to its host through acquireVsCodeApi().postMessage and hears it through window "message"
// events. Here the host is the page that frames it, of this same origin, and nothing else: a message from any other
// window or origin is stopped before the panel hears it, and the panel speaks to its parent's origin alone.
(() => {
  let kept = null;
  const host = window.parent;
  window.addEventListener("message", (event) => {
    if (event.source !== host || event.origin !== location.origin) event.stopImmediatePropagation();
  }, true);
  window.acquireVsCodeApi = () => ({
    getState: () => kept,
    setState: (value) => { kept = value; },
    postMessage: (message) => { if (host !== window) host.postMessage({ holospacePanel: 1, message }, location.origin); },
  });
})();
