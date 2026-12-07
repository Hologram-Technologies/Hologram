// Q's hands in a Browser tab of the Tauri app, run by the core in the tab's page (src/browser.rs, eval_with_callback),
// on every OS. It answers in the form the Electron app's CDP hands give (desktop/browser-views.cjs) and the shell reads
// (agents-aside.mjs): the page as Playwright's ARIA snapshot (`- role "name" [ref=eN]`), and an act on one ref.
//
// What differs from CDP, said plainly (docs/TAURI-GPUI.md, "Browser parity"):
//   - the tree is read from the DOM (explicit roles, then the tags' implicit ones), not from the engine's own
//     accessibility tree;
//   - input is DOM events dispatched at the element, not OS-level mouse and keys, so a page that checks isTrusted
//     sees them as script;
//   - the refs live in the page's own world under a symbol, so the page could reach them; the shell names each
//     snapshot by its κ and refuses an act on one the page has moved on from (QHands.lex.tex) all the same.
// The core calls `__HOLOGRAM_AGENT__` with one request and reads back the JSON string it returns. Nothing is awaited:
// WebView2 returns a script's value, not a promise's.
(function (request) {
  const KEY = Symbol.for("hologram.agent.refs");
  const refs = (window[KEY] ??= new Map());
  const ACTABLE = new Set(["link", "button", "textbox", "searchbox", "combobox", "checkbox", "radio", "tab", "menuitem", "option", "switch", "slider"]);
  const LANDMARK = { NAV: "navigation", MAIN: "main", HEADER: "banner", FOOTER: "contentinfo", ASIDE: "complementary", FORM: "form", DIALOG: "dialog", UL: "list", OL: "list", LI: "listitem", TABLE: "table", TR: "row", TD: "cell", TH: "columnheader" };
  const roleOf = (el) => {
    const explicit = el.getAttribute("role");
    if (explicit) return explicit.split(/\s+/)[0];
    const tag = el.tagName;
    if (tag === "A" && el.hasAttribute("href")) return "link";
    if (tag === "BUTTON" || (tag === "INPUT" && /^(button|submit|reset|image)$/.test(el.type))) return "button";
    if (tag === "INPUT") return { checkbox: "checkbox", radio: "radio", search: "searchbox", range: "slider", hidden: null }[el.type] ?? (el.type === "hidden" ? null : "textbox");
    if (tag === "TEXTAREA") return "textbox";
    if (tag === "SELECT") return "combobox";
    if (tag === "OPTION") return "option";
    if (/^H[1-6]$/.test(tag)) return "heading";
    if (tag === "IMG" && el.getAttribute("alt")) return "img";
    return LANDMARK[tag] ?? null;
  };
  const text = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
  const nameOf = (el, role) => {
    const label = el.getAttribute("aria-label");
    if (label) return text(label);
    const by = el.getAttribute("aria-labelledby");
    if (by) return text(by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" "));
    if (el.tagName === "IMG") return text(el.getAttribute("alt"));
    if (el.labels?.length) return text([...el.labels].map((l) => l.textContent).join(" "));
    if (/^(link|button|heading|tab|menuitem|option|listitem|cell|columnheader)$/.test(role)) return text(el.innerText ?? el.textContent);
    return text(el.getAttribute("placeholder") ?? el.getAttribute("title") ?? "");
  };
  const hidden = (el) => {
    if (el.closest("[aria-hidden='true'],[hidden]")) return true;
    const style = getComputedStyle(el);
    return style.display === "none" || style.visibility === "hidden";
  };
  const fail = (code, message) => JSON.stringify({ ok: false, code, message });

  if (request.op === "page") {
    const nav = window.navigation;
    return JSON.stringify({ url: location.href, title: document.title, back: nav?.canGoBack ?? history.length > 1, forward: nav?.canGoForward ?? false });
  }

  if (request.op === "snapshot") {
    refs.clear();
    const lines = [];
    let k = 0;
    const walk = (node, depth) => {
      for (const el of node.children) {
        if (lines.length >= 1200) return;
        if (hidden(el)) continue;
        const role = roleOf(el);
        const name = role ? nameOf(el, role).slice(0, 200) : "";
        const kept = role && (name || ACTABLE.has(role) || role === "heading");
        if (kept) {
          const attrs = [];
          if (role === "heading") attrs.push(`[level=${Number(el.getAttribute("aria-level") ?? el.tagName.slice(1)) || 2}]`);
          if (role === "checkbox" || role === "radio" || role === "switch") attrs.push(`[checked=${el.checked ?? el.getAttribute("aria-checked") === "true"}]`);
          if (role === "link" && el.href) attrs.push(`[url=${el.href}]`);
          let ref = "";
          if (ACTABLE.has(role)) { k += 1; ref = ` [ref=e${k}]`; refs.set(`e${k}`, new WeakRef(el)); }
          const secret = el.type === "password";
          const value = (role === "textbox" || role === "searchbox" || role === "combobox") && el.value && !secret ? `: ${JSON.stringify(String(el.value).slice(0, 200))}` : "";
          lines.push(`${"  ".repeat(Math.min(depth, 12))}- ${role}${name ? ` ${JSON.stringify(name)}` : ""}${attrs.length ? ` ${attrs.join(" ")}` : ""}${ref}${value}`);
          // A link's or a button's own text is its name: what is inside it is not listed again.
          if (role === "link" || role === "button" || role === "heading") continue;
        }
        walk(el, kept ? depth + 1 : depth);
      }
    };
    walk(document.body ?? document.documentElement, 0);
    return JSON.stringify({ url: location.href, title: document.title, yaml: lines.join("\n") });
  }

  if (request.op === "act") {
    const el = refs.get(request.ref)?.deref();
    if (!el || !el.isConnected) return fail("snapshot.ref", `no element ${request.ref} on this page now`);
    el.scrollIntoView({ block: "center", inline: "center" });
    if (request.act === "click") {
      const r = el.getBoundingClientRect();
      const at = { bubbles: true, cancelable: true, composed: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
      el.focus?.();
      for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"]) el.dispatchEvent(new (type.startsWith("pointer") ? PointerEvent : MouseEvent)(type, at));
      el.click();
      return JSON.stringify({ ok: true });
    }
    if (request.act === "type") {
      if (el.type === "password") return fail("snapshot.secret", "a password field is never typed into");
      const all = String(request.value ?? "");
      const send = all.endsWith("\n");
      const value = send ? all.slice(0, -1) : all;
      el.focus?.();
      // Whatever the field held is replaced, as Playwright's fill does, through the element's own setter so a framework
      // that watches it sees the change.
      const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      if (el.isContentEditable) el.textContent = value; else if (setter) setter.call(el, value); else el.value = value;
      el.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertText", data: value }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      if (send) {
        for (const type of ["keydown", "keypress", "keyup"]) el.dispatchEvent(new KeyboardEvent(type, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true }));
        el.form?.requestSubmit?.();
      }
      return JSON.stringify({ ok: true });
    }
    return fail("snapshot.act", `no verb ${request.act}`);
  }
  return fail("hands.op", `no op ${request.op}`);
})
