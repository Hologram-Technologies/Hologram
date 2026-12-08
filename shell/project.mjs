// The page @holospace/sdk embeds and opens (sdk.mjs): one project, run in this tab by @holospace/api. Its files come
// in the message that connects the page (embedProject, openProject), in the URL's fragment (openProject in this
// tab), or from GitHub (?github=owner/repo, by importGitHub). A `node` project is run as StackBlitz runs one: npm
// install, then its start scripts (`startScript`, or dev, or start), in jsh; any other template's files are mounted
// and shown, with a note that this page does not bundle them.
//
// What it answers over the port it was given (holospace-sdk/1): the VM's calls, each { id, type, payload } answered
// { id, result } or { id, error }. It takes a connection only from the page that framed or opened it. The preview pane
// draws the project's server at its preview origin (preview-host.mjs; the zones from ?zones=, else the pinned
// default); with no zone, it says what the server answers.
//
// This page is a host for its model, ui/app/src/ProjectPage.lex.tex, asked through the ui kernel's project word: the
// model decides the layout (theme, view, sidebar, navigation, the terminal's height), the tabs and the current file,
// the server and the status line, when a project given is started (on a click to load, the first only), the one port
// served, which files open first and which scripts run. The host reads facts for it (a parameter, a file exists, a
// script is named, a port, an exit code), carries out the effect its view names and draws the view. Files are numbered
// for the model by the order the host first meets their paths.
import { decodeProject, PROTOCOL, UI_VIEWS } from "./sdk.mjs";
import { openProject } from "./desk-kernel.mjs";
import { sayFrom, sender } from "./page-word.mjs";
import { PROJECT_CODES, PROJECT_SAYS } from "./ui-surfaces.mjs";

const { on: ON, do: DO, pick: PICK, chose: CHOSE, from: FROM } = PROJECT_CODES;
export const projectSay = sayFrom(PROJECT_SAYS);
const VIEWS = ["default", ...UI_VIEWS];
/** The project word's view, by name: the layout, the current file, the server, the status, the effect, the tabs. */
export const projectView = (nums) => {
  const [theme, view, sideHidden, navHidden, term, current, server, status, code, effect, effectArg, waiting, count] = nums;
  const tabs = Array.from({ length: count }, (_, i) => ({ file: nums[13 + 2 * i], selected: nums[14 + 2 * i] === 1 }));
  return { theme, view, sideHidden, navHidden, term, current, server, status, code, effect, effectArg, waiting, tabs };
};

/**
 * The page: `doc` and `win` are its document and window, `WebContainer` boots the project's machine, `ask` the project
 * word. Returns { state, settled, view, pathOf }.
 */
export function projectPage({ doc, win, WebContainer, scriptURL = (u) => u, ask = openProject() }) {
  const params = new URLSearchParams(win.location.search);
  const el = (tag, props = {}, ...children) => { const node = Object.assign(doc.createElement(tag), props); node.append(...children); return node; };
  const body = doc.body;

  // ---- the frame of the page ----
  const title = el("span", { className: "title", textContent: "Holospace project" });
  const status = el("span", { className: "status", textContent: projectSay(1) });
  const nav = el("nav", { ariaLabel: "Files" });
  const tabs = el("div", { className: "tabs", role: "tablist" });
  const text = el("textarea", { spellcheck: false, ariaLabel: "Editor" });
  const terminal = el("pre", { className: "terminal", ariaLabel: "Terminal" });
  const address = el("input", { ariaLabel: "Preview address", value: "" });
  const screen = el("div", { className: "screen" });
  body.append(
    el("header", {}, title, status),
    el("main", {}, nav, el("section", { className: "editor" }, tabs, text, terminal), el("section", { className: "preview" }, el("div", { className: "bar" }, address), screen)),
  );
  screen.append(el("p", { textContent: "No server yet." }));
  const say = (line) => { terminal.append(String(line).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").replace(/\r\n/g, "\n")); terminal.scrollTop = terminal.scrollHeight; };

  // Paths by the number the model knows them by (1, 2, ...), in the order the host first meets them.
  const paths = [];
  const numberOf = (path) => { const at = paths.indexOf(path); if (at >= 0) return at + 1; paths.push(path); return paths.length; };
  const pathOf = (n) => paths[n - 1] ?? null;
  const fill = { github: "", scripts: "", template: "" };
  let container = null;
  let shownView = null;
  const words = sender({ word: "project", codes: PROJECT_CODES, ask, view: projectView, draw: (view) => {
    shownView = view;
    doc.documentElement.dataset.theme = view.theme ? "light" : "dark";
    body.dataset.view = VIEWS[view.view] ?? "default";
    body.dataset.sidebar = view.sideHidden ? "0" : "1";
    body.dataset.nav = view.navHidden ? "0" : "1";
    if (view.term) body.style.setProperty("--term", `${view.term}%`);
    status.textContent = projectSay(view.status, { port: view.server, code: view.code, ...fill });
    tabs.replaceChildren(...view.tabs.map(({ file, selected }) => el("button", { role: "tab", textContent: pathOf(file).split("/").pop(), title: pathOf(file), ariaSelected: String(selected), onclick: () => send(ON.current, file) })));
    drawFiles();
  } });
  // Each answer's effect is carried out after it is drawn.
  const send = async (...event) => { const view = await words.send(...event); await perform(view); return view; };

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
    if (!container) return;
    const current = pathOf(shownView?.current ?? 0);
    nav.replaceChildren(...filesOf().map((path) => el("button", { textContent: path, title: path, onclick: () => send(ON.open, numberOf(path)), ariaCurrent: String(path === current) })));
  }
  // What is typed is written to the tree a moment later, where running processes see it.
  let saving = null;
  text.addEventListener("input", () => { clearTimeout(saving); const path = pathOf(shownView?.current ?? 0); const value = text.value; saving = setTimeout(() => { if (path) container.fs.writeFile(path, value).catch(() => {}); }, 150); });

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

  // The server's address by its port, and the preview's path: the data the model's server and preview are drawn with.
  const servers = new Map();
  let previewPath = "/";
  let pendingPath = "/";
  let shown = null;
  async function describePreview() {
    const port = shownView?.server;
    if (!port || !servers.has(port)) return;
    const url = new URL(previewPath, servers.get(port)).href;
    address.value = url;
    // At a preview origin, the page itself.
    if (!url.startsWith(`http://localhost:${port}/`)) {
      if (!shown || !shown.isConnected) { shown = el("iframe", { title: "Preview", className: "page" }); screen.replaceChildren(shown); screen.classList.add("framed"); }
      if (shown.src !== url) shown.src = url;
      return;
    }
    try {
      const answer = await container.holospace.fetch(port, previewPath);
      const size = (await answer.clone().arrayBuffer()).byteLength;
      screen.replaceChildren(
        el("p", {}, el("strong", { textContent: `${answer.status} ${answer.statusText}` }), ` ${answer.headers.get("content-type") ?? ""}, ${size} bytes from port ${port}`),
        el("p", { textContent: "No preview zone is set, so the page itself is not drawn: give one (?zones=, or the SDK's previewZones)." }),
      );
    } catch (error) { screen.replaceChildren(el("p", { className: "bad", textContent: `${url}: ${error.message}` })); }
  }
  const askPath = (path) => { pendingPath = path; return send(ON.setPath); };

  // ---- the effects the model names ----
  let started = null;
  const ready = new Promise((resolve) => { started = resolve; });
  let given = null;
  let heldProject = null;
  let port = null;
  const github = params.get("github");
  const fragment = new URLSearchParams(win.location.hash.slice(1)).get("project");
  let picked = { asked: [], files: [] };
  const fail = (error) => { say(`\n${error.message}\n`); words.send(ON.failed).catch(() => {}); };
  async function perform(view) {
    if (view.effect === DO.show) {
      const path = pathOf(view.effectArg);
      try { text.value = await container.fs.readFile(path, "utf-8"); text.disabled = false; } catch { text.value = ""; text.disabled = true; }
    }
    if (view.effect === DO.preview) { previewPath = pendingPath; await describePreview(); }
    if (view.effect === DO.start) start(view.effectArg === FROM.held ? heldProject : view.effectArg === FROM.fragment ? decodeProject(fragment) : given).catch(fail);
    if (view.effect === DO.startGithub) start(null, { github }).catch(fail);
    if (view.effect === DO.hold) heldProject = given;
    if (view.effect === DO.hello) win.opener.postMessage({ protocol: PROTOCOL, type: "hello" }, "*");
    if (view.effect === DO.serve) { serve(port); port.postMessage({ type: "ready", previewOrigin: null }); }
    if (view.effect === DO.begin) await begin();
    if (view.effect === DO.openPicked) {
      const list = view.effectArg === PICK.asked ? picked.asked.filter((f) => picked.files.includes(f)) : view.effectArg === PICK.manifest ? ["package.json"] : view.effectArg === PICK.first ? picked.files.slice(0, 1) : [];
      for (const path of list) await send(ON.open, numberOf(path));
    }
  }

  async function start(project, { github = null } = {}) {
    const zones = (params.get("zones") ?? "").split(",").map((z) => z.trim()).filter(Boolean);
    container = await WebContainer.boot(zones.length ? { preview: { zones } } : {});
    container.on("error", ({ message }) => say(`\n${message}\n`));
    container.on("server-ready", (at, url) => { servers.set(at, url); send(ON.serverReady, at).catch(() => {}); });
    container.on("port", (at, type) => { if (type === "close") send(ON.portClosed, at).catch(() => {}); });
    address.addEventListener("keydown", (event) => { if (event.key !== "Enter") return; try { const at = new URL(address.value, servers.get(shownView?.server) ?? undefined); askPath(`${at.pathname}${at.search}`); } catch { /* not an address */ } });
    if (github) {
      fill.github = github;
      await send(ON.importing);
      const report = await container.holospace.importGitHub(github);
      title.textContent = `${report.owner}/${report.repo}`;
      project = { title: title.textContent, template: "node", files: {} };
      say(`imported ${report.files} files of ${report.owner}/${report.repo} at ${report.commit.slice(0, 7)}\n`);
    } else {
      title.textContent = project.title || "Holospace project";
      await container.mount(asTree(project.files));
    }
    drawFiles();
    const asked = params.getAll("file").flatMap((f) => f.split(",")).filter(Boolean);
    const files = filesOf();
    picked = { asked, files };
    await send(ON.picked, asked.length ? 1 : 0, files.includes("package.json") ? 1 : 0, files.length ? 1 : 0);
    started(project);
    fill.template = project.template;
    if ((await send(ON.template, project.template === "node" || github ? 1 : 0)).effect === DO.note) { say(`${projectSay(PROJECT_SAYS.length, fill)}\n`); return; }
    // npm install, then the start scripts, as StackBlitz starts a WebContainers project.
    let manifest = null;
    try { manifest = JSON.parse(await container.fs.readFile("package.json", "utf-8")); } catch { /* none */ }
    const scripts = manifest?.scripts ?? {};
    const exists = (s) => typeof scripts[s] === "string";
    const wanted = (params.get("startScript") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    const named = wanted.length === 0;
    const chosen = await send(ON.scripts, manifest ? 1 : 0, wanted.some(exists) ? 1 : 0, named && exists("dev") ? 1 : 0, named && exists("start") ? 1 : 0);
    if (chosen.effect !== DO.install) return;
    const list = chosen.effectArg === CHOSE.wanted ? wanted.filter(exists) : chosen.effectArg === CHOSE.dev ? ["dev"] : chosen.effectArg === CHOSE.start ? ["start"] : [];
    fill.scripts = list.join(", ");
    const line = ["npm install", ...list.map((s) => `npm run ${s}`)].join(" && ");
    say(`❯ ${line}\n`);
    const run = await container.spawn("jsh", ["-c", line]);
    run.output.pipeTo(new WritableStream({ write: (chunk) => { say(chunk); if (/added \d+ package|up to date/.test(chunk)) words.once(ON.installed); } })).catch(() => {});
    run.exit.then((code) => { send(ON.exited, code).catch(() => {}); });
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
      const current = pathOf(shownView?.current ?? 0);
      await send(ON.changed, current !== null && (Object.hasOwn(create, current) || destroy.includes(current)) ? 1 : 0);
      return null;
    },
    "vm.getFsSnapshot": async () => {
      const out = {};
      for (const path of filesOf()) { const bytes = await container.fs.readFile(path); out[path] = new TextDecoder().decode(bytes); }
      return out;
    },
    "vm.getDependencies": async () => { try { return JSON.parse(await container.fs.readFile("package.json", "utf-8")).dependencies ?? {}; } catch { return null; } },
    "editor.openFile": async ({ path }) => { for (const p of (Array.isArray(path) ? path : [path]).flatMap((x) => String(x).split(",")).filter(Boolean)) await send(ON.open, numberOf(p)); return null; },
    "editor.setCurrentFile": async ({ path }) => { await send(ON.current, numberOf(path)); return null; },
    "editor.setTheme": async ({ theme }) => { await send(ON.theme, theme === "light" ? 1 : 0); return null; },
    "editor.setView": async ({ view }) => { await send(ON.view, UI_VIEWS.indexOf(view) + 1); return null; },
    "editor.showSidebar": async ({ visible = true }) => { await send(ON.sidebar, visible ? 1 : 2); return null; },
    "preview.getUrl": async () => (shownView?.server && servers.has(shownView.server) ? new URL(previewPath, servers.get(shownView.server)).href : null),
    "preview.setUrl": async ({ path = "/" }) => { await askPath(String(path).startsWith("/") ? String(path) : `/${path}`); return null; },
  };
  function serve(at) {
    at.onmessage = async (event) => {
      const { id, type, payload } = event.data ?? {};
      try {
        if (!Object.hasOwn(CALLS, type)) throw Object.assign(new Error(`${type} is not a call of ${PROTOCOL}`), { code: "sdk.call" });
        await ready;
        at.postMessage({ id, result: await CALLS[type](payload ?? {}) });
      } catch (error) { at.postMessage({ id, error: { message: String(error?.message ?? error), code: error?.code ?? null } }); }
    };
  }

  // ---- where the project comes from ----
  win.addEventListener("message", async (event) => {
    // Only the page that framed or opened this one is heard.
    if (event.source !== win.parent && event.source !== win.opener) return;
    if (event.data?.protocol !== PROTOCOL || event.data.type !== "init") return;
    if (event.data.project) { given = event.data.project; await send(ON.given); }
    const [offered] = event.ports ?? [];
    if (!offered) return;
    port = offered;
    await send(ON.connect);
  });
  const begin = () => send(ON.begin, github ? 1 : 0, fragment ? 1 : 0, win.opener && win.opener !== win ? 1 : 0);

  // A page whose URL carries its project is cross-origin isolated by the site's service worker (sw.js): on a first
  // visit no worker controls it yet, so the worker is installed and the page loaded again, once. Where that cannot be
  // (no service worker, or it did not take), the project runs as before, and what needs shared memory is refused by name.
  async function isolate() {
    const could = !win.crossOriginIsolated && "serviceWorker" in win.navigator && params.get("embed") !== "1" && Boolean(github || fragment);
    const once = `holospace-isolate ${win.location.href}`;
    let tried = true;
    try { tried = Boolean(win.sessionStorage.getItem(once)); } catch { /* storage refused: as tried */ }
    if ((await send(ON.isolate, could ? 1 : 0, tried ? 1 : 0)).effect !== DO.isolate) return;
    try { await win.navigator.serviceWorker.register(scriptURL("./sw.js")); await win.navigator.serviceWorker.ready; } catch { return; }
    try { win.sessionStorage.setItem(once, "1"); } catch { return; }
    win.location.reload();
    await new Promise(() => {});
  }
  const opened = (async () => {
    await send(ON.theme, params.get("theme") === "light" ? 1 : 0);
    await send(ON.view, UI_VIEWS.indexOf(params.get("view")) + 1);
    await send(ON.sidebar, params.has("showSidebar") ? (params.get("showSidebar") === "1" ? 1 : 2) : 0, params.get("hideExplorer") === "1" || params.get("embed") === "1" ? 1 : 0);
    await send(ON.nav, params.get("hideNavigation") === "1" ? 1 : 0);
    const height = Number(params.get("terminalHeight"));
    await send(ON.term, params.has("terminalHeight") && Number.isFinite(height) ? Math.max(0, Math.round(height)) + 1 : 0);
    await send(ON.clickToLoad, params.get("clickToLoad") === "1" ? 1 : 0);
    await isolate();
    if (shownView.waiting) {
      const load = el("div", { className: "load" }, el("button", { textContent: "Run this project", onclick: () => { load.remove(); send(ON.click).catch(fail); } }));
      body.append(load);
    } else await begin();
  })();
  opened.catch(fail);
  return { state: words.last, view: () => shownView, pathOf, settled: async () => { await opened.catch(() => {}); await words.settled(); }, send };
}

if (typeof document === "object" && typeof document.createElement === "function" && document.body && !globalThis.__projectPageTest) {
  const [{ WebContainer }, { scriptURL }] = await Promise.all([import("./api.mjs"), import("./trusted-types.mjs")]);
  projectPage({ doc: document, win: window, WebContainer, scriptURL });
}
