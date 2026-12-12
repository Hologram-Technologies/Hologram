// "Your terms" in the holohub Dashboard: the person's choices, who agreed, and change or withdraw.
// Every word on it is the terms app's (mode 5); every "can act for you" is the same check every request runs.
// The host gives the parties it knows (provider rows, storage providers, sellers, Q), each { name, kind, terms, reagree? }.
import { english, setWords, fill, current, setTerms, withdraw, check, agreements, signed, CHOICES, DEFAULTS } from "./terms.mjs";
export { signed };
export { useIdentity, accountsIdentity, useVault } from "./terms.mjs";

// The screen's words: the English record, through the host's translator when it gives one.
const say = async (tr) => Object.fromEntries(Object.entries(await english()).map(([k, t]) => [k, tr ? String(tr.say(t) ?? t) : t]));

const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "on") for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn);
    else if (k === "class") e.className = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
  return e;
};
const STYLE = `.t-sw{position:relative;display:inline-flex;align-items:center;gap:10px;cursor:pointer;font-size:13px;color:var(--hh-text-dim)}
.t-sw input{appearance:none;width:38px;height:22px;border-radius:999px;background:var(--hh-fill);border:1px solid var(--hh-line);margin:0;cursor:pointer;transition:background .15s}
.t-sw input::after{content:"";position:absolute;width:16px;height:16px;border-radius:50%;background:var(--hh-text-dim);margin:2px;transition:transform .15s}
.t-sw input:checked{background:var(--hh-accent,#e8603c);border-color:transparent}
.t-sw input:checked::after{transform:translateX(16px);background:#fff}
.t-sw input:focus-visible{outline:2px solid var(--hh-accent,#e8603c);outline-offset:2px}
.t-sw b{font-weight:500;min-width:26px;color:var(--hh-text)}
.t-hint{display:block;margin-top:3px;font-size:13px;color:var(--hh-text-dim)}
.t-acts{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:16px;padding-top:16px;border-top:1px solid var(--hh-line)}
.t-why{white-space:normal;color:var(--hh-text-dim);font-size:13px;max-width:420px}
.d-table td.t-wrap{white-space:normal}
.t-label{display:inline-flex;align-items:center;gap:8px;position:relative}
.t-info{display:inline-grid;place-items:center;width:20px;height:20px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--hh-text-faint,#71717a);cursor:pointer;transition:color .15s,background .15s}
.t-info svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round}
.t-info:hover,.t-info:focus-visible,.t-info[aria-expanded=true]{color:var(--hh-text);background:var(--hh-fill)}
.t-info:focus-visible{outline:2px solid var(--hh-accent,#e8603c);outline-offset:1px}
.t-tip{position:absolute;left:0;top:calc(100% + 8px);z-index:20;width:max-content;max-width:320px;padding:10px 12px;border-radius:10px;border:1px solid var(--hh-line);background:var(--hh-surface,#18181b);box-shadow:0 10px 30px #0008;font:400 13px/1.45 Barlow,system-ui,sans-serif;color:var(--hh-text);white-space:normal;display:none;pointer-events:none}
@keyframes t-in{from{opacity:0;transform:translateY(-3px)}}
.t-label:hover .t-tip,.t-info:focus-visible+.t-tip,.t-info[aria-expanded=true]+.t-tip{display:block;animation:t-in .12s ease-out}
.t-wrap .t-tip{left:auto;right:0}
/* A panel with an open note sits above the next panel, so the note is never covered. */
.t-panel{position:relative;margin:16px 0 0}
.t-panel:first-of-type{margin-top:24px}
.t-panel:has(.t-label:hover),.t-panel:has(.t-info:focus-visible),.t-panel:has(.t-info[aria-expanded=true]){z-index:3}
.t-panel .t-head{margin:0 0 6px}
.t-panel .d-row{align-items:center;padding:12px 0}
.t-panel .d-row+.d-row{border-top:1px solid var(--hh-line)}
.t-panel .d-table{margin-top:4px}
.t-panel .d-table td{vertical-align:middle;padding:14px 10px}
.t-panel .d-table th:first-child,.t-panel .d-table td:first-child{padding-left:0}
.t-panel .d-table th:last-child,.t-panel .d-table td:last-child{padding-right:0}
.t-party{display:flex;flex-direction:column;gap:2px}
.t-party .t-hint{margin:0}
.t-status{display:inline-flex;align-items:center;gap:8px;font-size:14px}
.t-head{display:flex;align-items:center;gap:8px}
.t-head h2{margin:0}
.d-name.t-name{overflow:visible}`;
const INFO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 11v5M12 8h.01"></path></svg>';
let tips = 0;
// A short summary, then a small icon at its end that shows more on hover, keyboard focus or tap.
const more = (summary, detail, label) => {
  const id = `t-tip-${++tips}`;
  const tip = h("span", { class: "t-tip", role: "tooltip", id }, detail);
  const btn = h("button", { class: "t-info", type: "button", "aria-label": label, "aria-describedby": id, "aria-expanded": "false",
    on: { click: (e) => { const open = btn.getAttribute("aria-expanded") !== "true"; document.querySelectorAll('.t-info[aria-expanded=true]').forEach((b) => b.setAttribute("aria-expanded", "false")); btn.setAttribute("aria-expanded", String(open)); e.stopPropagation(); },
          keydown: (e) => { if (e.key === "Escape") btn.setAttribute("aria-expanded", "false"); } } });
  btn.innerHTML = INFO;
  return h("span", { class: "t-label" }, summary, btn, tip);
};
addEventListener("click", () => document.querySelectorAll('.t-info[aria-expanded=true]').forEach((b) => b.setAttribute("aria-expanded", "false")));

const date = (s) => (s ? new Date(s * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) + ", " + new Date(s * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : "—");

// The Dashboard calls mount(el) after every draw of its page, with its own heading above el (class d-terms), so mount
// is safe to call again: the unsaved choices and the last note live here, not in the element.
let draft = null;
let note = "";
export async function mount(el, { parties, partiesUrl, words: tr, heading = !el.classList?.contains("d-terms") } = {}) {
  if (tr) setWords(tr);
  const w = await say(tr);
  if (!parties) parties = partiesUrl ? await fetch(partiesUrl).then((r) => (r.ok ? r.json() : []), () => []) : [];
  async function draw() {
    const t = await current();
    if (!draft) draft = { ...(t.set ? t.choices : DEFAULTS) };
    const changed = !t.set || CHOICES.some((c) => draft[c] !== t.choices[c]);
    const status = t.withdrawn ? w.withdrawn : changed ? (t.set ? w.unsaved : w.defaults) : fill(w.saved, { version: t.version, 0: t.version });
    const rows = CHOICES.map((c) => h("div", { class: "d-row" },
      h("div", { class: "d-name t-name" }, more(w[`choice.${c}`], w[`hint.${c}`], w.more)),
      h("span"),
      h("label", { class: "t-sw" }, h("b", {}, draft[c] ? w.yes : w.no),
        h("input", { type: "checkbox", role: "switch", "aria-label": w[`choice.${c}`], checked: Boolean(draft[c]), disabled: t.withdrawn, on: { change: (e) => { draft[c] = e.target.checked ? 1 : 0; draw(); } } }))));
    // After a save or withdraw, the host hears the new signed body (event "hologram:terms") and can pass it on.
    const told = async () => el.dispatchEvent(new CustomEvent("hologram:terms", { bubbles: true, detail: await signed() }));
    const busy = (fn, tell = false) => async (e) => { e.target.disabled = true; try { await fn(); if (tell) await told(); } catch (err) { note = String(err?.message ?? err); } await draw(); };
    const acts = h("div", { class: "t-acts" },
      t.withdrawn
        ? h("button", { class: "d-btn primary", type: "button", on: { click: busy(async () => { await setTerms(draft); note = ""; }, true) } }, w.restore)
        : h("button", { class: "d-btn primary", type: "button", disabled: !changed, on: { click: busy(async () => { await setTerms(draft); note = ""; }, true) } }, w.save),
      t.set && !t.withdrawn ? h("button", { class: "d-btn", type: "button", on: { click: busy(async () => { await withdraw(); }, true) } }, w.withdraw) : null,
      h("span", { class: "d-note", role: "status", style: "margin:0" }, note || status));

    const lines = [];
    for (const p of parties) {
      const r = await check({ kind: p.kind, party: p });
      const held = await agreements();
      const a = held[String(p.name).toLowerCase()];
      const how = p.terms?.agreement ? w["how.signed"] : p.terms?.policy ? w["how.published"] : w["how.none"];
      const older = (r.code === 3 || r.code === 5) && p.reagree;
      lines.push(h("tr", {},
        h("td", {}, h("div", { class: "t-party" }, h("span", {}, p.label ?? p.name), p.role ? h("span", { class: "t-hint" }, p.role) : null)),
        h("td", {}, how),
        h("td", { class: "r" }, a ? date(a.at) : "—"),
        h("td", { class: "t-wrap" }, h("span", { class: "t-status" }, h("span", { class: `d-dot ${r.unstated ? "" : r.go ? "ok" : "warn"}` }), more(r.unstated ? w["now.unstated"] : r.go ? w["now.ok"] : w["now.no"], r.reason.replace(/\s+[^.]+\.$/, ""), w.more)),
          older ? h("div", { style: "margin-top:10px" }, h("button", { class: "d-btn small", type: "button", on: { click: busy(async () => { await p.reagree(); }) } }, w.ask)) : null)));
    }
    el.replaceChildren(...[
      h("style", {}, STYLE),
      heading ? h("div", { class: "d-head" }, h("div", {}, h("h1", {}, w.title), h("p", { class: "d-sub" }, w.sub)), h("div", { class: "d-tools" })) : null,
      h("section", { class: "d-panel t-panel" }, h("div", { class: "t-head" }, more(h("h2", {}, w.group), w.intro, w.more)), ...rows, acts),
      h("section", { class: "d-panel t-panel" }, h("div", { class: "t-head" }, more(h("h2", {}, w.agreed), w["agreed.sub"], w.more)),
        parties.length ? h("table", { class: "d-table" }, h("thead", {}, h("tr", {}, h("th", {}, w["col.party"]), h("th", {}, w["col.how"]), h("th", { class: "r" }, w["col.when"]), h("th", {}, w["col.now"]))), h("tbody", {}, lines))
          : h("p", { class: "d-note" }, w.empty)),
      h("p", { class: "d-source" }, h("span", { class: "d-dot ok" }), " ", w.source)].filter(Boolean));
  }
  await draw();
  return { refresh: async () => { draft = null; await draw(); } };
}
