// theme.js: the page's first script, a plain one in the head after its style sheets, so it runs before anything is
// drawn. A frame that shows this page can say which theme it is in, by a word in the address (?framed&theme=dark or
// light, and ground=rrggbb for the dark ground) and later by a message (app.mjs calls hologramTheme). The page then
// shows dark or light as told, not as the system setting says. Its light rules are the style sheets' own, under a
// media condition; that condition is set to always or never. In dark the ground is the frame's, when it is six hex
// digits; anything else is ignored. A page not framed is not told and keeps following the system setting.
(function () {
  "use strict";
  var LIGHT = /prefers-color-scheme:\s*light/;
  function set(theme, ground) {
    var light = theme === "light", s, r, rules, rule;
    for (s = 0; s < document.styleSheets.length; s++) {
      try { rules = document.styleSheets[s].cssRules; } catch (e) { continue; }
      for (r = 0; r < rules.length; r++) {
        rule = rules[r];
        if (rule instanceof CSSMediaRule && (rule.hologramLight || LIGHT.test(rule.conditionText))) { rule.hologramLight = true; rule.media.mediaText = light ? "all" : "not all"; }
      }
    }
    var hex = !light && typeof ground === "string" ? /^#?([0-9a-f]{6})$/i.exec(ground) : null;
    // On the frame's ground the page's own placeholder colour for a picture not yet loaded is nearly the ground itself, and
    // an empty picture reads as a hole; it is made a step lighter than the ground instead.
    var root = document.documentElement.style;
    if (hex) { root.setProperty("--frame-ground", "#" + hex[1]); root.setProperty("--frame-hold", "color-mix(in srgb, #" + hex[1] + " 88%, white)"); }
    else { root.removeProperty("--frame-ground"); root.removeProperty("--frame-hold"); }
    return light ? "light" : "dark";
  }
  window.hologramTheme = set;
  var q = new URLSearchParams(location.search), t = q.get("theme");
  if (q.has("framed") && window.parent !== window && (t === "dark" || t === "light")) set(t, q.get("ground"));
})();
