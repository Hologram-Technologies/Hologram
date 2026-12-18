// TEST ONLY: stands in for the Dashboard's own "Your terms" nav item and #/terms route, which the Dashboard session
// is asked to add (its model draws the rail; this adds one link to it and mounts the section on #/terms).
import { mount } from "/terms/terms-section.mjs";
import { current, agreementText } from "/terms/terms.mjs";

const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"></path><path d="M14 3v5h5M10 13l2 2 4-4"></path></svg>';
const parties = async () => (await (await fetch("/providers", { cache: "no-store" })).json()).map((p) => (p.name === "feather.example"
  ? { ...p, reagree: async () => {
      const t = await current();
      const record = await agreementText(2, t, p.name, { train: 0, keep: 0, log: 0, share: 0, track: 0, copy: 1 });
      const r = await fetch(`/providers/${p.name}/agree`, { method: "POST", body: JSON.stringify({ record }) });
      if (!r.ok) throw new Error("Feather did not agree.");
    } }
  : p));

let mounting = false;
async function place() {
  const app = document.getElementById("app");
  const rail = app.querySelector(".d-rail");
  if (rail && !rail.querySelector('a[href="#/terms"]')) {
    const files = rail.querySelector('a[href="#/files"]');
    const a = Object.assign(document.createElement("a"), { href: "#/terms", innerHTML: `${ICON}Your terms` });
    files ? files.before(a) : rail.append(a);
  }
  const here = location.hash === "#/terms";
  rail?.querySelectorAll("a").forEach((a) => (a.getAttribute("href") === "#/terms" ? (here ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")) : here && a.removeAttribute("aria-current")));
  const main = app.querySelector(".d-main");
  if (!here || !main || main.dataset.terms || mounting) return;
  mounting = true;
  try {
    const box = document.createElement("section");
    box.className = "d-main";
    box.dataset.terms = "1";
    const list = await parties();
    await mount(box, { parties: list.map((p) => (p.reagree ? { ...p, reagree: async () => { await p.reagree(); location.reload(); } } : p)) });
    app.querySelector(".d-main")?.replaceWith(box);
  } finally { mounting = false; }
}
new MutationObserver(() => place()).observe(document.getElementById("app"), { childList: true, subtree: true });
addEventListener("hashchange", () => place());
place();
