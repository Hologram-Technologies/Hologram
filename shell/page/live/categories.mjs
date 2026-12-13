// categories.mjs: categories a person makes. A category is a name, and the name is what it looks for: pressing it sends
// the model the same two events the page's own tabs and search field send (show every category; look for these words),
// so what is listed is decided by the model's own rule. The items the page already holds are listed at once; the
// sources that can be searched are then asked for the same words, and what they send joins the list. Kept in this browser only.
const KEY = "hologram.home.categories", LIMIT = 12;
const read = () => { try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? l.filter((x) => typeof x === "string").slice(0, LIMIT) : []; } catch { return []; } };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function mount(page, send, look = null) {
  const lab = (window.lab ??= {}), box = el("div", "k-mine");
  let list = read(), active = null, adding = false;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} };
  const choose = (name) => { const t0 = performance.now(); active = name; send(0, 0, ""); send(2, 0, name ?? ""); lab.categories.lastMs = +(performance.now() - t0).toFixed(1); paint(); if (name && look) look(name).then((r) => { lab.categories.looked = r; }).catch(() => {}); };
  function add(raw) {
    const name = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 30);
    adding = false;
    if (!name) { paint(); return false; }
    const same = list.find((x) => x.toLowerCase() === name.toLowerCase());
    if (!same && list.length < LIMIT) { list.push(name); save(); }
    choose(same ?? name);
    return true;
  }
  function paint() {
    const rows = list.map((name) => {
      const row = el("div", "k-row"), tab = el("button", "tab mine", name), x = el("button", "k-x", "×");
      tab.type = "button"; tab.setAttribute("aria-pressed", String(active === name)); tab.onclick = () => choose(name);
      x.type = "button"; x.setAttribute("aria-label", `Remove the category ${name}`); x.title = "Remove";
      x.onclick = () => { list = list.filter((n) => n !== name); save(); if (active === name) choose(null); else paint(); };
      row.append(tab, x); return row;
    });
    let last;
    if (adding) {
      last = el("input", "k-new"); last.type = "text"; last.maxLength = 30; last.placeholder = "Name it: Space, Arsenal, AI…"; last.setAttribute("aria-label", "Name of the new category"); last.autocomplete = "off"; last.spellcheck = false;
      last.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") add(last.value); else if (e.key === "Escape") { adding = false; paint(); } };
      last.onblur = () => { if (adding) { if (last.value.trim()) add(last.value); else { adding = false; paint(); } } };
      queueMicrotask(() => last.focus({ preventScroll: true }));
    } else if (list.length < LIMIT) {
      last = el("button", "tab add", "New category"); last.type = "button"; last.onclick = () => { adding = true; paint(); };
    }
    box.replaceChildren(...rows, ...(last ? [last] : []));
  }
  box.addEventListener("click", (e) => e.stopPropagation()); box.addEventListener("input", (e) => e.stopPropagation()); box.addEventListener("change", (e) => e.stopPropagation());
  // The list the model draws is redrawn by the renderer; this part is put back under it whenever it is not there.
  const ensure = () => { const nav = page.querySelector("nav.explore"); if (nav && box.parentNode !== nav) nav.append(box); };
  new MutationObserver(ensure).observe(page, { childList: true, subtree: true });
  // One of the page's own tabs pressed while a made category is on: the words are cleared first.
  page.addEventListener("click", (e) => { if (active && !box.contains(e.target) && e.target.closest?.("nav.explore .tab")) { active = null; send(2, 0, ""); paint(); } }, true);
  lab.categories = { list: () => [...list], add, choose, active: () => active, lastMs: null };
  paint(); ensure();
}
