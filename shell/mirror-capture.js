// mirror-capture.js: runs inside the page a real browser engine has loaded (mirror-host.mjs injects it), and reports
// the page as it is drawn, as records keyed by a number per node: an element's record names its children by their
// numbers. After the first report only the nodes that changed are read again and sent, so a change costs what it
// touches, not the size of the page. It reads only and sends nothing itself. It changes no node, but it does wrap four
// methods a page can see: CSSStyleSheet's insertRule, deleteRule, replace and replaceSync, and Element's attachShadow,
// so that a sheet's new rules and a new shadow root are noticed. A page that inspects those methods can tell.
// What a mirrored page may draw is decided on the host (mirror-draw.mjs, from MirrorDraw.lex.tex).
//
// Two readers call it. The mirror host's engine calls __holoCapture(force). The desktop app's own webview calls
// __holoCapture.take(), only in a tab the person switched capture on for; from the first take() the capture is private:
// what a person types is never read (no input value or value attribute, no text inside a textarea, a select's chosen
// option or a contenteditable region). The element stays; what was typed is dropped.
(() => {
  if (window.__holoCapture) return;
  let next = 1;
  const idOf = new WeakMap();
  const nodeOf = new Map(); // id -> WeakRef(node)
  let dirty = new Set();
  let full = true;
  let privately = false;
  // Inside something a person types into, in private capture: the element is kept, its typed contents are not.
  const typedInto = (n) => { for (let e = n.nodeType === 1 ? n : n.parentElement; e; e = e.parentElement) { const t = nameOf.call(e); if (t === "textarea" || e.isContentEditable) return true; } return false; };
  const stat = { skipped: 0 };
  const id = (n) => { let i = idOf.get(n); if (!i) { i = next++; idOf.set(n, i); nodeOf.set(i, new WeakRef(n)); dirty.add(n); } return i; };
  // A change is kept on the element that holds it: one inside a shadow root on its host, one beside <html> (a comment
  // or node added to the document itself) on <html>.
  const owner = (n) => (n instanceof ShadowRoot ? n.host : n.nodeType === 9 ? n.documentElement : n);
  const observer = new MutationObserver((records) => { for (const r of records) dirty.add(owner(r.target)); });
  const watch = (root) => { try { observer.observe(root, { subtree: true, childList: true, attributes: true, characterData: true }); } catch {} };
  const touch = (event) => { const t = event.composedPath?.()[0] ?? event.target; if (t && t.nodeType === 1) dirty.add(t); };
  for (const e of ["load", "input", "change"]) addEventListener(e, touch, true);
  // Attaching a shadow root changes no node the observer sees, so the host is marked here and its root watched.
  const attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (...args) { const root = attach.apply(this, args); dirty.add(this); if (!idOf.has(root)) { idOf.set(root, -1); watch(root); } return root; };
  // Rules a script inserts into a sheet change no node; the sheet's node is read again when they change.
  for (const m of ["insertRule", "deleteRule", "replace", "replaceSync"]) {
    const was = CSSStyleSheet.prototype[m];
    if (typeof was !== "function") continue;
    CSSStyleSheet.prototype[m] = function (...args) { const out = was.apply(this, args); if (this.ownerNode) dirty.add(this.ownerNode); else sheetsChanged = true; return out; };
  }
  let sheetsChanged = true;
  // The document itself is watched from the first moment, so what the parser adds streams while the page loads.
  watch(document);

  const abs = (v) => { try { return new URL(v, document.baseURI).href; } catch { return v; } };
  // A srcset as the HTML spec reads it: an address runs to the next space (it may hold commas, as many image hosts' do),
  // then its sizes run to the next comma. Each address is made absolute; the rest is kept.
  const srcsetAbs = (s) => {
    const out = []; let i = 0;
    while (i < s.length) {
      while (i < s.length && /[\s,]/.test(s[i])) i += 1;
      if (i >= s.length) break;
      let j = i; while (j < s.length && !/\s/.test(s[j])) j += 1;
      let url = s.slice(i, j), desc = "";
      if (/,+$/.test(url)) { url = url.replace(/,+$/, ""); i = j; }
      else { let k = j, depth = 0; while (k < s.length && (s[k] !== "," || depth)) { if (s[k] === "(") depth += 1; else if (s[k] === ")") depth -= 1; k += 1; } desc = s.slice(j, k).trim(); i = k + 1; }
      out.push(desc ? `${abs(url)} ${desc}` : abs(url));
    }
    return out.join(", ");
  };
  const URL_ATTRS = new Set(["href", "src", "poster", "action", "background", "data"]);
  const rulesOf = (sheet) => { try { return [...sheet.cssRules].map((r) => r.cssText).join("\n"); } catch { return null; } };
  const kidsOf = (list) => [...list].filter((c) => c.nodeType === 1 || c.nodeType === 3);
  // A form's named fields can hide its own properties (a field named "attributes" or "childNodes"), so these are read
  // through the prototypes, which a page cannot shadow on one element.
  const attrNames = Element.prototype.getAttributeNames, attrOf = Element.prototype.getAttribute;
  const childrenOf = Object.getOwnPropertyDescriptor(Node.prototype, "childNodes").get;
  const nameOf = Object.getOwnPropertyDescriptor(Element.prototype, "localName").get;

  function record(n) {
    if (n.nodeType === 3) return ["t", privately && typedInto(n) ? "" : n.data];
    const tag = nameOf.call(n);
    const attrs = [];
    for (const name of attrNames.call(n)) {
      if (privately && ((tag === "input" && name === "value") || (tag === "option" && name === "selected"))) continue;
      const a = { name, value: attrOf.call(n, name) ?? "" };
      let v = a.value;
      if (URL_ATTRS.has(a.name) && v && !v.startsWith("#") && !v.startsWith("data:")) v = abs(v);
      else if (a.name === "srcset") v = srcsetAbs(v);
      attrs.push([a.name, v]);
    }
    // An image with a set of sizes keeps the set, so the screen that draws it picks its sharpest; one without keeps the
    // address the engine resolved.
    if (tag === "img" && n.currentSrc && !n.hasAttribute("srcset") && n.parentElement?.localName !== "picture") { const i = attrs.findIndex(([k]) => k === "src"); if (i >= 0) attrs[i] = ["src", n.currentSrc]; else attrs.push(["src", n.currentSrc]); }
    if (!privately && (tag === "input" || tag === "textarea") && n.type !== "password" && typeof n.value === "string") attrs.push(["value", n.value]);
    if (!privately && tag === "input" && (n.type === "checkbox" || n.type === "radio") && n.checked) attrs.push(["checked", ""]);
    if (tag === "style") return ["e", tag, attrs, [], null, (n.sheet && rulesOf(n.sheet)) ?? n.textContent];
    const out = ["e", tag, attrs, kidsOf(childrenOf.call(n)).map(id), null];
    if (n.shadowRoot) {
      if (!idOf.has(n.shadowRoot)) { idOf.set(n.shadowRoot, -1); watch(n.shadowRoot); }
      out[4] = ["s", kidsOf(n.shadowRoot.childNodes).map(id), (n.shadowRoot.adoptedStyleSheets ?? []).map(rulesOf).filter(Boolean)];
    }
    return out;
  }

  window.__holoCapture = (force = false) => {
    const d = document.documentElement;
    if (!d) return null;
    if (force) { full = true; dirty = new Set([d]); for (const i of [...nodeOf.keys()]) { const n = nodeOf.get(i).deref(); if (n) dirty.add(n); else nodeOf.delete(i); } }
    if (!dirty.size && !sheetsChanged) return null;
    const changed = {};
    const root = id(d);
    while (dirty.size) {
      const batch = dirty;
      dirty = new Set();
      for (const n of batch) {
        if (!n || (n.nodeType !== 1 && n.nodeType !== 3) || !(n.isConnected || n === d)) continue;
        // One node a page has made unreadable is left out; the rest of the page still streams.
        try { changed[id(n)] = record(n); } catch { stat.skipped = (stat.skipped ?? 0) + 1; }
      }
    }
    const out = { full, root, changed, url: location.href, title: document.title, skipped: stat.skipped };
    if (sheetsChanged) { out.adopted = (document.adoptedStyleSheets ?? []).map(rulesOf).filter(Boolean); sheetsChanged = false; }
    full = false;
    return out;
  };
  // The app's pull: a JSON string { root, changed }, or null when nothing changed. The first call turns private capture
  // on for good and reads the whole page again under it, so nothing read before is sent.
  window.__holoCapture.take = () => {
    if (!privately) { privately = true; const got = window.__holoCapture(true); return got ? JSON.stringify({ root: got.root, changed: got.changed }) : null; }
    const got = window.__holoCapture(false);
    return got ? JSON.stringify({ root: got.root, changed: got.changed }) : null;
  };
  window.__holoNode = (i) => nodeOf.get(i)?.deref() ?? null;
  // The picture regions on screen: a canvas, a video, or a frame from another site, as much of each as is in view, in
  // CSS pixels of the screen. They are sent as tiles (mirror-tiles.mjs), since what they show is not markup.
  window.__holoRegions = () => {
    const out = [];
    for (const el of document.querySelectorAll('canvas, video, iframe, embed, object')) {
      const r = el.getBoundingClientRect();
      const x = Math.max(0, Math.floor(r.left)), y = Math.max(0, Math.floor(r.top));
      const w = Math.min(innerWidth, Math.ceil(r.right)) - x, h = Math.min(innerHeight, Math.ceil(r.bottom)) - y;
      if (w < 8 || h < 8) continue;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) continue;
      out.push({ id: id(el), x, y, w, h, ex: r.left, ey: r.top });
      if (out.length >= 12) break;
    }
    return out;
  };
})();
