// The page @holospace/sdk embeds and opens (sdk.mjs): one project, run in this tab by @holospace/api. Its files come
// in the message that connects the page (embedProject, openProject), in the URL's fragment (openProject in this
// tab), or from GitHub (?github=owner/repo, by importGitHub). A `node` project is run as StackBlitz runs one: npm
// install, then its start scripts (`startScript`, or dev, or start), in jsh; a repository with no package.json and an
// index.html is served as a static site (static-server.mjs); any other template's files are mounted
// and shown, with a note that this page does not bundle them.
//
// What it answers over the port it was given (holospace-sdk/1): the VM's calls, each { id, type, payload } answered
// { id, result } or { id, error }. It takes a connection only from the page that framed or opened it. The preview pane
// draws the project's server at its preview origin (preview-host.mjs; the zones from ?zones=, else the pinned
// default); with no zone, it says what the server answers.
import { WebContainer } from "./api.mjs";
import { decodeProject, PROTOCOL, UI_THEMES, UI_VIEWS } from "./sdk.mjs";
import { scriptURL } from "./trusted-types.mjs";
import { rootOf, staticServerCode } from "./static-server.mjs";
import { parseSource } from "./github.mjs";
import { saved, unlockedHere } from "./account.mjs";
import { freshOf, previewName, sourceSpace, spaceName, startClean } from "./space-source.mjs";

const params = new URLSearchParams(location.search);
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
const body = document.body;

// ---- the frame of the page ----
// "Start clean" for a repository: the same page again with clean=1, which starts a new space for this person and source.
function startClean0() {
  const b = el("button", { type: "button", className: "clean", textContent: "Start clean", title: "Open this repository in a new, empty space: what it stored before stays in the old one" });
  b.addEventListener("click", () => { const at = new URL(location.href); at.searchParams.set("clean", "1"); location.assign(at); });
  return b;
}
const title = el("span", { className: "title", textContent: "Holospace project" });
const status = el("span", { className: "status", textContent: "waiting for a project" });
const nav = el("nav", { ariaLabel: "Files" });
const tabs = el("div", { className: "tabs", role: "tablist" });
const text = el("textarea", { spellcheck: false, ariaLabel: "Editor" });
const terminal = el("pre", { className: "terminal", ariaLabel: "Terminal" });
const address = el("input", { ariaLabel: "Preview address", value: "" });
const screen = el("div", { className: "screen" });
body.append(
  el("header", {}, title, status, ...(params.get("github") ? [startClean0()] : [])),
  el("main", {}, nav, el("section", { className: "editor" }, tabs, text, terminal), el("section", { className: "preview" }, el("div", { className: "bar" }, address), screen)),
);
screen.append(el("p", { textContent: "No server yet." }));

const ui = { theme: "dark", view: "default", sidebar: true, open: [], current: null, previewPath: "/", server: null };
function applyUi() {
  document.documentElement.dataset.theme = ui.theme;
  body.dataset.view = ui.view;
  body.dataset.sidebar = ui.sidebar ? "1" : "0";
}
ui.theme = UI_THEMES.includes(params.get("theme")) ? params.get("theme") : "dark";
ui.view = UI_VIEWS.includes(params.get("view")) ? params.get("view") : "default";
ui.sidebar = params.has("showSidebar") ? params.get("showSidebar") === "1" : params.get("hideExplorer") !== "1" && params.get("embed") !== "1";
body.dataset.nav = params.get("hideNavigation") === "1" ? "0" : "1";
// zenMode (the SDK passes it): once the app is drawn it has the whole page; the title line is there only until then.
body.dataset.zen = params.get("zenMode") === "1" ? "1" : "0";
if (params.has("terminalHeight")) body.style.setProperty("--term", `${Math.max(10, Math.min(90, Number(params.get("terminalHeight"))))}%`);
applyUi();

const say = (line) => { terminal.append(String(line).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").replace(/\r\n/g, "\n")); terminal.scrollTop = terminal.scrollHeight; };

// ---- the project ----
let container = null;
let started = null;
const ready = new Promise((resolve) => { started = resolve; });
const LEFT_OUT = new Set(["node_modules", ".git"]);

function filesOf(at = ".", out = []) {
  for (const entry of container.holospace.vfs.fs.readdir(`${container.workdir}/${at}`.replace(/\/\.$/, ""), { withFileTypes: true })) {
    if (LEFT_OUT.has(entry.name)) continue;
    const path = at === "." ? entry.name : `${at}/${entry.name}`;
    if (entry.isDirectory()) filesOf(path, out); else if (entry.isFile()) out.push(path);
  }
  return out.sort();
}
function drawFiles() {
  nav.replaceChildren(...filesOf().map((path) => el("button", { textContent: path, title: path, onclick: () => openFiles([path]), ariaCurrent: String(path === ui.current) })));
}
function drawTabs() {
  tabs.replaceChildren(...ui.open.map((path) => el("button", { role: "tab", textContent: path.split("/").pop(), title: path, ariaSelected: String(path === ui.current), onclick: () => show(path) })));
}
async function show(path) {
  ui.current = path;
  try { text.value = await container.fs.readFile(path, "utf-8"); text.disabled = false; } catch { text.value = ""; text.disabled = true; }
  drawTabs(); drawFiles();
}
async function openFiles(paths) {
  for (const path of paths) if (!ui.open.includes(path)) ui.open.push(path);
  if (paths.length) await show(paths.at(-1));
}
// What is typed is written to the tree a moment later, where running processes see it.
let saving = null;
text.addEventListener("input", () => { clearTimeout(saving); const path = ui.current; const value = text.value; saving = setTimeout(() => { if (path) container.fs.writeFile(path, value).catch(() => {}); }, 150); });

const asTree = (files) => {
  const root = {};
  for (const [path, contents] of Object.entries(files)) {
    const parts = path.replace(/^\/+/, "").split("/").filter(Boolean);
    let at = root;
    for (const part of parts.slice(0, -1)) { at[part] ??= { directory: {} }; at = at[part].directory; }
    at[parts.at(-1)] = { file: { contents } };
  }
  return root;
};

let shown = null;
async function describePreview() {
  if (!ui.server) return;
  const url = new URL(ui.previewPath, ui.server.url).href;
  address.value = url;
  // At a preview origin, the page itself.
  if (!url.startsWith(`http://localhost:${ui.server.port}/`)) {
    if (!shown || !shown.isConnected) { shown = el("iframe", { title: "Preview", className: "page", sandbox: "allow-scripts allow-same-origin allow-forms" }); screen.replaceChildren(shown); screen.classList.add("framed"); }
    if (shown.src !== url) shown.src = url;
    return;
  }
  try {
    const answer = await container.holospace.fetch(ui.server.port, ui.previewPath);
    const size = (await answer.clone().arrayBuffer()).byteLength;
    screen.replaceChildren(
      el("p", {}, el("strong", { textContent: `${answer.status} ${answer.statusText}` }), ` ${answer.headers.get("content-type") ?? ""}, ${size} bytes from port ${ui.server.port}`),
      el("p", { textContent: "No preview zone is set, so the page itself is not drawn: give one (?zones=, or the SDK's previewZones)." }),
    );
  } catch (error) { screen.replaceChildren(el("p", { className: "bad", textContent: `${url}: ${error.message}` })); }
}

async function start(project, { github = null } = {}) {
  let zones = (params.get("zones") ?? "").split(",").map((z) => z.trim()).filter(Boolean);
  // On this machine the listener that serves the shell may be its own preview zone (dev-serve.mjs, the desktop app): every
  // other name under localhost answers with the preview files. It is asked once; a listener that does not answer so
  // (any plain static host) leaves the page as it was, with no zone. The files are still held to their pins before use.
  if (!zones.length && location.protocol === "http:" && location.hostname === "localhost") {
    const here = await fetch(`http://holospace-zone.${location.host}/__holospace-sw.js`, { cache: "no-cache", signal: AbortSignal.timeout(1500) }).then((r) => r.ok, () => false);
    if (here) zones = [location.host];
  }
  // Inside the desktop app the app itself answers every other name with the preview files: hologram://<name>.localhost
  // on macOS and Linux, http://hologram.<name>.localhost on Windows and Android (desktop-tauri's hosts rule).
  if (!zones.length && location.protocol === "hologram:" && location.hostname === "localhost") zones = [{ zone: "localhost", scheme: "hologram" }];
  if (!zones.length && location.protocol === "http:" && location.host === "hologram.localhost") zones = [{ zone: "localhost", scheme: "http", prefix: "hologram." }];
  // A repository's previews are named by its space (space-source.mjs): the source and the person signed in here (the
  // session the shell already holds; none is a guest), never by its files. Inside the desktop app the name is opened
  // first by the app's own list (window.hologramNames), which refuses any name it was not asked to open.
  let space = null;
  if (github) {
    const { owner, repo } = parseSource(github);
    const person = unlockedHere() ? String(saved()?.prism ?? "") || null : null, source = `github:${owner}/${repo}`.toLowerCase();
    // "Start clean" (the catalogue's button): asked once by clean=1, which is then taken off the address so a reload does not ask again.
    if (params.get("clean") === "1") { startClean(source, person); const at = new URL(location.href); at.searchParams.delete("clean"); history.replaceState(null, "", at); }
    space = { ...sourceSpace({ source, person, fresh: freshOf(source, person) }), source, person };
    if (zones.length && globalThis.hologramNames?.open) {
      const name = spaceName(space.name);
      await globalThis.hologramNames.open({ name });
      addEventListener("pagehide", () => { globalThis.hologramNames.close?.({ name })?.catch?.(() => {}); }, { once: true });
    }
  }
  container = await WebContainer.boot(zones.length ? { preview: space ? { zones, name: (part) => previewName(space.name, part) } : { zones } } : {});
  container.on("error", ({ message }) => say(`\n${message}\n`));
  container.on("server-ready", (port, url) => { ui.server = { port, url }; status.textContent = `server on port ${port}`; describePreview(); });
  container.on("port", (port, type) => { if (type === "close" && ui.server?.port === port) { ui.server = null; status.textContent = "server stopped"; } });
  address.addEventListener("keydown", (event) => { if (event.key !== "Enter" || !ui.server) return; try { const at = new URL(address.value, ui.server.url); ui.previewPath = `${at.pathname}${at.search}`; describePreview(); } catch { /* not an address */ } });
  if (github) {
    status.textContent = `importing ${github}`;
    const report = await container.holospace.importGitHub(github);
    title.textContent = `${report.owner}/${report.repo}`;
    project = { title: title.textContent, template: "node", files: {} };
    if (space) say(`space ${space.label} (${space.source}, ${space.person ? "signed in" : "guest"})\n`);
    if (report.content) say(`content ${report.content}\n`);
    say(`imported ${report.files} files of ${report.owner}/${report.repo} at ${report.via === "jsdelivr" ? `${report.commit}, read from jsDelivr (GitHub's hourly limit is used up)` : report.commit.slice(0, 7)}\n`);
  } else {
    title.textContent = project.title || "Holospace project";
    await container.mount(asTree(project.files));
  }
  drawFiles();
  const asked = params.getAll("file").flatMap((f) => f.split(",")).filter(Boolean);
  const files = filesOf();
  await openFiles(asked.length ? asked.filter((f) => files.includes(f)) : files.includes("package.json") ? ["package.json"] : files.slice(0, 1));
  started(project);
  if (project.template !== "node" && !github) { say(`This is a "${project.template}" project. Its files are here; this page runs "node" projects (npm install, then a script) and does not bundle others.\n`); status.textContent = "files only"; return; }
  // npm install, then the start scripts, as StackBlitz starts a WebContainers project.
  let manifest = null;
  try { manifest = JSON.parse(await container.fs.readFile("package.json", "utf-8")); } catch { /* none */ }
  if (!manifest) {
    // No package.json: a static site, when one of the usual folders holds an index.html. It is served from the
    // project's own files by a small server run as a process here (static-server.mjs), and drawn like any other.
    const dir = rootOf(filesOf());
    if (dir === null) { screen.replaceChildren(el("p", { textContent: "Nothing to run here: this repository has no index.html and no package.json." })); status.textContent = "no package.json"; return; }
    say(`❯ serve ${dir || "."}
`);
    status.textContent = "starting";
    const served = await container.spawn("node", ["-e", staticServerCode(dir)]);
    served.output.pipeTo(new WritableStream({ write: (chunk) => say(chunk) })).catch(() => {});
    served.exit.then((code) => { if (!ui.server) status.textContent = `ended with ${code}`; });
    return;
  }
  const scripts = manifest.scripts ?? {};
  const wanted = (params.get("startScript") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const chosen = wanted.length ? wanted.filter((s) => typeof scripts[s] === "string") : ["dev", "start"].filter((s) => typeof scripts[s] === "string").slice(0, 1);
  const line = ["npm install", ...chosen.map((s) => `npm run ${s}`)].join(" && ");
  say(`❯ ${line}\n`);
  status.textContent = "installing";
  const run = await container.spawn("jsh", ["-c", line]);
  run.output.pipeTo(new WritableStream({ write: (chunk) => { say(chunk); if (/added \d+ package|up to date/.test(chunk)) status.textContent = chosen.length ? `running ${chosen.join(", ")}` : "installed"; } })).catch(() => {});
  run.exit.then((code) => { if (!ui.server) status.textContent = `ended with ${code}`; drawFiles(); });
}

// ---- the VM's calls ----
const CALLS = {
  "vm.applyFsDiff": async ({ create = {}, destroy = [] }) => {
    for (const [path, contents] of Object.entries(create)) {
      const dir = path.replace(/^\/+/, "").split("/").slice(0, -1).join("/");
      if (dir) await container.fs.mkdir(dir, { recursive: true });
      await container.fs.writeFile(path, String(contents));
    }
    for (const path of destroy) await container.fs.rm(path, { recursive: true, force: true });
    drawFiles();
    if (ui.current && (path => Object.hasOwn(create, path) || destroy.includes(path))(ui.current)) await show(ui.current);
    return null;
  },
  "vm.getFsSnapshot": async () => {
    const out = {};
    for (const path of filesOf()) { const bytes = await container.fs.readFile(path); out[path] = new TextDecoder().decode(bytes); }
    return out;
  },
  "vm.getDependencies": async () => { try { return JSON.parse(await container.fs.readFile("package.json", "utf-8")).dependencies ?? {}; } catch { return null; } },
  "editor.openFile": async ({ path }) => { const list = (Array.isArray(path) ? path : [path]).flatMap((p) => String(p).split(",")).filter(Boolean); await openFiles(list); return null; },
  "editor.setCurrentFile": async ({ path }) => { if (ui.open.includes(path)) await show(path); return null; },
  "editor.setTheme": async ({ theme }) => { ui.theme = theme === "light" ? "light" : "dark"; applyUi(); return null; },
  "editor.setView": async ({ view }) => { ui.view = UI_VIEWS.includes(view) ? view : "default"; applyUi(); return null; },
  "editor.showSidebar": async ({ visible = true }) => { ui.sidebar = Boolean(visible); applyUi(); return null; },
  "preview.getUrl": async () => (ui.server ? new URL(ui.previewPath, ui.server.url).href : null),
  "preview.setUrl": async ({ path = "/" }) => { if (!ui.server) return null; ui.previewPath = String(path).startsWith("/") ? String(path) : `/${path}`; await describePreview(); return null; },
};
function serve(port) {
  port.onmessage = async (event) => {
    const { id, type, payload } = event.data ?? {};
    try {
      if (!Object.hasOwn(CALLS, type)) throw Object.assign(new Error(`${type} is not a call of ${PROTOCOL}`), { code: "sdk.call" });
      await ready;
      port.postMessage({ id, result: await CALLS[type](payload ?? {}) });
    } catch (error) { port.postMessage({ id, error: { message: String(error?.message ?? error), code: error?.code ?? null } }); }
  };
}

// ---- where the project comes from ----
let connected = false;
let given = false;
// With clickToLoad, nothing runs until the button is pressed: a project given before then waits for it.
let waiting = params.get("clickToLoad") === "1";
let held = null;
const take = (project) => {
  if (given) return;
  if (waiting) { held = project; return; }
  given = true;
  start(project).catch((error) => { status.textContent = "failed"; say(`\n${error.message}\n`); });
};
window.addEventListener("message", (event) => {
  // Only the page that framed or opened this one is heard.
  if (event.source !== window.parent && event.source !== window.opener) return;
  if (event.data?.protocol !== PROTOCOL || event.data.type !== "init") return;
  if (event.data.project) take(event.data.project);
  const [port] = event.ports;
  if (!port || connected) return;
  connected = true;
  serve(port);
  port.postMessage({ type: "ready", previewOrigin: null });
});

const github = params.get("github");
const fragment = new URLSearchParams(location.hash.slice(1)).get("project");
const begin = () => {
  if (github) { given = true; start(null, { github }).catch((error) => { status.textContent = "failed"; say(`\n${error.message}\n`); if (!ui.server) screen.replaceChildren(el("p", { className: "bad", textContent: error.message })); }); }
  else if (held) take(held);
  else if (fragment) take(decodeProject(fragment));
  else if (window.opener && window.opener !== window) window.opener.postMessage({ protocol: PROTOCOL, type: "hello" }, "*");
};
// A page whose URL carries its project is cross-origin isolated by the site's service worker (sw.js): on a first
// visit no worker controls it yet, so the worker is installed and the page loaded again, once. Where that cannot be
// (no service worker, or it did not take), the project runs as before, and what needs shared memory is refused by name.
async function isolate() {
  if (globalThis.crossOriginIsolated || !("serviceWorker" in navigator) || params.get("embed") === "1" || !(github || fragment)) return;
  const once = `holospace-isolate ${location.href}`;
  try { if (sessionStorage.getItem(once)) return; } catch { return; }
  try { await navigator.serviceWorker.register(scriptURL("./sw.js")); await navigator.serviceWorker.ready; } catch { return; }
  try { sessionStorage.setItem(once, "1"); } catch { return; }
  status.textContent = "isolating this page";
  location.reload();
  await new Promise(() => {});
}
isolate().finally(() => {
  if (params.get("clickToLoad") === "1") {
    const load = el("div", { className: "load" }, el("button", { textContent: "Run this project", onclick: () => { load.remove(); waiting = false; begin(); } }));
    body.append(load);
  } else begin();
});
