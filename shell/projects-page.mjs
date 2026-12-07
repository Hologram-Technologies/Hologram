// The project list (projects.html): the projects on this device, and the windows of the one that is open.
// It decides nothing: projects.mjs holds the project object and its list, wm.mjs holds the windows.
import { APPS, appOf, startWindows } from "./wm.mjs";
import { WINDOWS_KEY, openProjects } from "./projects.mjs";

const BAR = 48;
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
const list = document.getElementById("projects");
const apps = document.getElementById("apps");
const note = document.getElementById("projects-note");
const form = document.getElementById("new-project");
const input = document.getElementById("new-name");

let projects = null;
let keeping = null;
// The window manager says when a window opens or closes; the open project's windows are kept a moment after, once
// the manager has written them down.
const changed = () => { clearTimeout(keeping); keeping = setTimeout(() => projects?.keepWindows().then(paint, () => {}), 50); };
const windows = startWindows({ layer: document.getElementById("windows"), dock: apps, key: () => WINDOWS_KEY, bar: () => BAR, onChange: changed });
projects = openProjects({ storage: localStorage, windows, apps: APPS.map((app) => app.id) });

const say = (text) => { note.textContent = text; note.hidden = false; };

function paint() {
  const open = projects.current;
  list.replaceChildren(...projects.list().map(({ name, kappa }) => {
    // The κ is shown short; its kind and whole value are the button's title.
    const button = el("button", { type: "button", title: `${kappa.kind} ${kappa.value}` }, name, el("small", { textContent: kappa.value.slice(0, 8) }));
    button.dataset.project = name;
    button.setAttribute("aria-current", String(name === open));
    button.addEventListener("click", () => show(name));
    return button;
  }));
  apps.hidden = open === null;
  if (open !== null) note.hidden = windows.count() > 0; else say(projects.list().length ? "No project is open. Choose one above." : "No project yet. Name one above and add it.");
  if (open !== null && windows.count() === 0) say(`${open} has nothing open. Open something from the bar above.`);
}

async function show(name) {
  try { await projects.open(name); } catch (error) { say(error?.message ?? "That project could not be opened."); return; }
  const { project } = await projects.get(name);
  apps.replaceChildren(...project.capabilities.map(({ id }) => appOf(id)).filter(Boolean).map((app) => {
    const button = el("button", { type: "button", textContent: app.title });
    button.dataset.app = app.id; // the window manager answers a press on its dock: open, bring to front, or minimise
    return button;
  }));
  paint();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = input.value.trim();
  if (!name) return;
  try { await projects.create(name); } catch (error) { say(error?.message ?? "That project could not be added."); return; }
  input.value = "";
  await show(name);
});
addEventListener("pagehide", () => { projects.keepWindows().catch(() => {}); });

paint();
