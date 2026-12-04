// The desktop's own windows: About Hologram, Pricing, the Boot log, Send feedback, Enterprise, Wallpaper and About
// this computer open in windows of their own, as a computer's do, once the desktop is the person's (logged in or a
// guest); before then they are the welcome screen's panels. A window borrows the panel's own content, so its forms and
// buttons work as they do, and hands it back when it closes.

/** Each window: its title, its size, and where its content lives when it is not in a window. */
export const PANELS = Object.freeze({
  about: { title: "About Hologram", from: "#about", size: { w: 520, h: 300 } },
  pricing: { title: "Pricing", from: "#pricing", size: { w: 860, h: 560 } },
  wallpaper: { title: "Theme", from: "#wallpaper", size: { w: 720, h: 700 } },
  feedback: { title: "Send Feedback", from: "#feedback > .login-card", size: { w: 560, h: 560 } },
  enterprise: { title: "Enterprise", from: "#enterprise > .login-card", size: { w: 600, h: 660 } },
  "boot-log": { title: "Boot Log", from: "#details", size: { w: 760, h: 520 } },
  system: { title: "About This Computer", size: { w: 460, h: 470 } },
});

/** Which window a click asks for, from the control clicked; null for one that isn't the desktop's to take. */
export function panelFor(control) {
  if (!control) return null;
  const target = control.getAttribute("popovertarget");
  if (target === "about" || target === "pricing") return target;
  const act = control.dataset?.do;
  if (act === "wallpaper") return "wallpaper";
  if (act === "boot-log") return "boot-log";
  if (act === "about-computer") return "system";
  if (control.hasAttribute("data-feedback")) return "feedback";
  if (control.id === "tier-sales") return "enterprise";
  return null;
}

/** `facts()` gives About this computer's rows; `prepare` what a window needs when it opens (the wallpaper's photos). */
export function startPanels({ windows, facts = () => [], prepare = {} }) {
  const inSession = () => document.body.classList.contains("in-session");
  const borrowed = new Map(); // name -> { nodes, home }

  const rows = () => {
    const list = document.createElement("dl");
    list.className = "facts";
    for (const [name, value, state] of facts()) {
      const row = document.createElement("div");
      if (state) row.dataset.state = state;
      row.append(Object.assign(document.createElement("dt"), { textContent: name }), Object.assign(document.createElement("dd"), { textContent: value }));
      list.append(row);
    }
    return list;
  };

  const open = (name) => {
    const panel = PANELS[name];
    if (!panel) return false;
    for (const menu of document.querySelectorAll(".pop:popover-open")) menu.hidePopover();
    const id = `panel:${name}`;
    if (windows.isOpen(id)) { windows.openView({ id }); return true; }
    const body = document.createElement("div");
    body.className = `panel-win panel-${name}`;
    if (panel.from) {
      const home = document.querySelector(panel.from);
      if (!home) return false;
      // A popover or a sheet lends its children; a card lends itself.
      const lendsItself = !home.hasAttribute("popover") && home.id !== "details";
      const nodes = lendsItself ? [home] : [...home.childNodes];
      const anchor = lendsItself ? Object.assign(document.createComment(name), {}) : null;
      if (anchor) home.replaceWith(anchor); 
      body.append(...nodes);
      borrowed.set(name, { nodes, home: anchor ?? home, lendsItself });
    } else body.append(rows());
    windows.openView({
      id, title: panel.title, body, size: panel.size,
      onClose: () => {
        const lent = borrowed.get(name);
        if (!lent) return;
        borrowed.delete(name);
        if (lent.lendsItself) lent.home.replaceWith(...lent.nodes); else lent.home.append(...lent.nodes);
      },
    });
    prepare[name]?.(body);
    return true;
  };

  // In a session, the controls that opened panels open windows instead: before the control's own handler runs.
  document.addEventListener("click", (event) => {
    if (!inSession()) return;
    const control = event.target.closest?.("button, a");
    const name = panelFor(control);
    if (!name) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    open(name);
  }, true);

  return { open };
}
