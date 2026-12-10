// A web engine too old for the shell. The shell's modules are written in today's JavaScript (optional chaining,
// Chrome 80 and Safari 13.1 on); an older engine refuses to parse them, and the page would stay blank. This file is
// the one script written for any engine (ES5, no module): it listens before the modules load, and when one of the
// site's own scripts is refused as a syntax error it shows what to do instead. On Android the system WebView is an
// app of its own, updated from Google Play; on an iPhone or iPad the engine comes with the system.
// Two ways to know: modern-syntax.js, loaded next, marks the page only where the shell's syntax parses, so an unmarked
// page is read when the document is (the way that does not depend on how an engine reports a module it refused); and a
// syntax error reported from one of the site's own scripts.
// It writes through the DOM alone (no HTML strings), so it needs nothing the pages' policies do not already allow.
(function () {
  var shown = false;
  window.hologramOldWebviewGuard = true;
  function own(file) { return !file || file.indexOf(location.origin) === 0; }
  function show() {
    if (shown || !document.body) return;
    shown = true;
    var android = /Android/.test(navigator.userAgent);
    var chrome = navigator.userAgent.match(/Chrome\/(\d+)/);
    document.documentElement.setAttribute("data-old-webview", chrome ? chrome[1] : "1");
    var box = document.createElement("div");
    box.setAttribute("role", "alert");
    box.style.cssText = "position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483647;display:flex;flex-direction:column;" +
      "justify-content:center;padding:32px;background:#000;color:#fff;font:17px/1.45 -apple-system,Roboto,system-ui,sans-serif";
    var title = document.createElement("h1");
    title.style.cssText = "font-size:24px;font-weight:600;margin:0 0 12px";
    title.textContent = "Update to open Hologram";
    var words = document.createElement("p");
    words.style.cssText = "margin:0 0 24px;color:#bbb";
    words.textContent = android
      ? "This phone's web engine, Android System WebView" + (chrome ? " " + chrome[1] : "") + ", is too old for Hologram. Update Android System WebView in Google Play, then open Hologram again."
      : "This device's web engine is too old for Hologram. Update the system in Settings, General, Software Update, then open Hologram again.";
    box.appendChild(title);
    box.appendChild(words);
    if (android) {
      var link = document.createElement("a");
      link.href = "https://play.google.com/store/apps/details?id=com.google.android.webview";
      link.textContent = "Open in Google Play";
      link.style.cssText = "align-self:flex-start;padding:12px 20px;border-radius:20px;background:#d0bcff;color:#381e72;text-decoration:none;font-weight:500";
      box.appendChild(link);
    }
    document.body.appendChild(box);
  }
  document.addEventListener("DOMContentLoaded", function () {
    if (window.hologramModernSyntax !== true) show();
  });
  window.addEventListener("error", function (e) {
    var error = e.error, said = String(e.message || "");
    var syntax = (error && error.name === "SyntaxError") || said.indexOf("SyntaxError") >= 0;
    if (!syntax || !own(e.filename)) return;
    if (document.body) show(); else document.addEventListener("DOMContentLoaded", show);
  }, true);
})();
