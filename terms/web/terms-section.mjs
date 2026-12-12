// "Your terms" in the holohub Dashboard: the person's choices, who agreed, and change or withdraw.
// Every word on it is the terms app's (mode 5); every "can act for you" is the same check every request runs.
// The host gives the parties it knows (provider rows, storage providers, sellers, Q), each { name, kind, terms, reagree? }.
import { ask, current, setTerms, withdraw, check, agreements, CHOICES, DEFAULTS } from "./terms.mjs";

let words = null;
const say = async () => (words ??= Object.fromEntries((await ask("5")).split("\n").filter(Boolean).map((l) => { const i = l.indexOf(" "); return [l.slice(0, i), l.slice(i + 1)]; })));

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
.t-acts{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:18px}
.t-why{white-space:normal;color:var(--hh-text-dim);font-size:13px;max-width:420px}
.d-table td.t-wrap{white-space:normal}`;

const date = (s) => (s ? new Date(s * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) + ", " + new Date(s * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : "—");

export async function mount(el, { parties = [] } = {}) {
  const w = await say();
  let draft = null;
  let note = "";
  async function draw() {
    const t = await current();
    if (!draft) draft = { ...(t.set ? t.choices : DEFAULTS) };
    const changed = !t.set || CHOICES.some((c) => draft[c] !== t.choices[c]);
    const status = t.withdrawn ? w.withdrawn : changed ? (t.set ? w.unsaved : w.defaults) : w.saved.replace("{0}", String(t.version));
    const rows = CHOICES.map((c) => h("div", { class: "d-row" },
      h("div", { class: "d-name" }, w[`choice.${c}`], h("span", { class: "t-hint" }, w[`hint.${c}`])),
      h("span"),
      h("label", { class: "t-sw" }, h("b", {}, draft[c] ? w.yes : w.no),
        h("input", { type: "checkbox", role: "switch", "aria-label": w[`choice.${c}`], checked: Boolean(draft[c]), disabled: t.withdrawn, on: { change: (e) => { draft[c] = e.target.checked ? 1 : 0; draw(); } } }))));
    const busy = (fn) => async (e) => { e.target.disabled = true; try { await fn(); } catch (err) { note = String(err?.message ?? err); } await draw(); };
    const acts = h("div", { class: "t-acts" },
      t.withdrawn
        ? h("button", { class: "d-btn primary", type: "button", on: { click: busy(async () => { await setTerms(draft); note = ""; }) } }, w.restore)
        : h("button", { class: "d-btn primary", type: "button", disabled: !changed, on: { click: busy(async () => { await setTerms(draft); note = ""; }) } }, w.save),
      t.set && !t.withdrawn ? h("button", { class: "d-btn", type: "button", on: { click: busy(async () => { await withdraw(); }) } }, w.withdraw) : null,
      h("span", { class: "d-note", role: "status", style: "margin:0" }, note || status));

    const held = await agreements();
    const lines = [];
    for (const p of parties) {
      const r = await check({ kind: p.kind, party: p });
      const a = held[String(p.name).toLowerCase()];
      const how = p.terms?.agreement ? w["how.signed"] : p.terms?.policy ? w["how.published"] : w["how.none"];
      const older = (r.code === 3 || r.code === 5) && p.reagree;
      lines.push(h("tr", {},
        h("td", {}, h("div", {}, p.label ?? p.name), h("span", { class: "t-hint" }, p.role ?? "")),
        h("td", {}, how),
        h("td", { class: "r" }, a ? date(a.at) : "—"),
        h("td", { class: "t-wrap" }, r.go ? h("span", { class: "d-tag ok" }, w["now.ok"])
          : h("div", { class: "t-why" }, h("span", { class: "d-dot warn", style: "margin-right:8px" }), r.reason.replace(/\s+[^.]+\.$/, ""),
            older ? h("div", { style: "margin-top:8px" }, h("button", { class: "d-btn small", type: "button", on: { click: busy(async () => { await p.reagree(); }) } }, w.ask)) : null))));
    }
    el.replaceChildren(
      h("style", {}, STYLE),
      h("div", { class: "d-head" }, h("div", {}, h("h1", {}, w.title), h("p", { class: "d-sub" }, w.sub)), h("div", { class: "d-tools" })),
      h("section", { class: "d-panel", style: "margin-top:20px" }, h("h2", {}, w.group), h("p", { class: "d-note", style: "margin-top:0" }, w.intro), ...rows, acts),
      h("section", { class: "d-panel" }, h("h2", {}, w.agreed), h("p", { class: "d-note", style: "margin-top:0" }, w["agreed.sub"]),
        parties.length ? h("table", { class: "d-table" }, h("thead", {}, h("tr", {}, h("th", {}, w["col.party"]), h("th", {}, w["col.how"]), h("th", { class: "r" }, w["col.when"]), h("th", {}, w["col.now"]))), h("tbody", {}, lines))
          : h("p", { class: "d-note" }, w.empty)),
      h("p", { class: "d-source" }, h("span", { class: "d-dot ok" }), " ", w.source));
  }
  await draw();
  return { refresh: async () => { draft = null; await draw(); } };
}
