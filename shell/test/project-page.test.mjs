// The SDK's project page (shell/project.mjs projectPage) as a projection of its model, ui/app/src/ProjectPage.lex.tex
// (UI-18, UI-19): the words and codes the page carries are the model's (ui-surfaces.mjs, written by ui-sync.mjs),
// every answer comes from the ui kernel's project word, and the screen project.mjs draws (layout, status, tabs, the
// current file) is the model's view of the state it holds, which a host keeping its own list of tabs is caught failing.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { PROJECT_CODES, PROJECT_SAYS } from "../ui-surfaces.mjs";
import { readProjectPage } from "../project-page-read.mjs";
import { openProject } from "../desk-kernel.mjs";
import { readAnswer } from "../page-word.mjs";
import { PROTOCOL } from "../sdk.mjs";
import { projectPage, projectSay, projectView } from "../project.mjs";

const shell = new URL("../", import.meta.url);
const model = await readFile(new URL("../ui/app/src/ProjectPage.lex.tex", shell), "utf8");
const ask = openProject({ bytes: async (path) => new Uint8Array(await readFile(new URL(path, shell))) });
const { on: ON, do: DO, chose: CHOSE } = PROJECT_CODES;
const read = async (line) => { const { state, view } = readAnswer("project", PROJECT_CODES, await ask(line)); return { state, view: projectView(view) }; };
const answer = async (events) => {
  let state = "", last = null;
  for (const event of events) {
    const nums = Array.from({ length: PROJECT_CODES.eventNumbers }, (_, i) => event[i] ?? 0).join(" ");
    last = await read(state ? `${nums} ${state}` : nums);
    state = last.state;
  }
  return last;
};

test("the words and codes project.mjs carries are the model's", () => {
  const words = readProjectPage(model);
  assert.deepEqual([...PROJECT_SAYS], words.says);
  assert.deepEqual(JSON.parse(JSON.stringify(PROJECT_CODES)), words.codes);
});

test("the project word answers what the model's theorems state", async () => {
  // a_project_given_before_the_click_waits_for_it; only_the_first_project_given_is_started
  const held = await answer([[ON.clickToLoad, 1], [ON.given]]);
  assert.deepEqual([held.view.waiting, held.view.effect], [1, DO.hold]);
  assert.equal((await answer([[ON.clickToLoad, 1], [ON.given], [ON.click]])).view.effect, DO.begin);
  assert.equal((await answer([[ON.given], [ON.given]])).view.effect, 0);
  // one_port_is_served
  assert.equal((await answer([[ON.connect]])).view.effect, DO.serve);
  assert.equal((await answer([[ON.connect], [ON.connect]])).view.effect, 0);
  // a_file_opened_twice_is_one_tab_and_current; only_an_open_file_is_made_current
  const twice = await answer([[ON.open, 3], [ON.open, 5], [ON.open, 3]]);
  assert.deepEqual([twice.view.current, twice.view.tabs], [3, [{ file: 3, selected: true }, { file: 5, selected: false }]]);
  assert.equal((await answer([[ON.open, 3], [ON.current, 4]])).view.current, 3);
  // the_preview_moves_only_with_a_server; a_server_that_stops_is_said_and_an_end_with_a_server_is_not
  assert.equal((await answer([[ON.setPath]])).view.effect, 0);
  assert.equal((await answer([[ON.serverReady, 3000], [ON.setPath]])).view.effect, DO.preview);
  const stopped = await answer([[ON.serverReady, 3000], [ON.portClosed, 3000]]);
  assert.equal(projectSay(stopped.view.status), "server stopped");
  assert.equal(projectSay((await answer([[ON.serverReady, 3000], [ON.exited, 1]])).view.status, { port: 3000 }), "server on port 3000");
  // a_project_that_is_not_node_shows_its_files_only; the_scripts_named_are_run_else_dev_else_start
  const other = await answer([[ON.template, 0]]);
  assert.deepEqual([projectSay(other.view.status), other.view.effect], ["files only", DO.note]);
  const dev = await answer([[ON.scripts, 1, 0, 1, 1]]);
  assert.deepEqual([dev.view.effect, dev.view.effectArg], [DO.install, CHOSE.dev]);
  assert.equal(projectSay((await answer([[ON.scripts, 0]])).view.status), "no package.json");
  // the_terminal_height_is_kept_between_ten_and_ninety; an_unknown_theme_is_dark_and_an_unknown_view_is_the_default
  assert.deepEqual([(await answer([[ON.term, 4]])).view.term, (await answer([[ON.term, 96]])).view.term], [10, 90]);
  assert.equal((await answer([[ON.view, 9]])).view.view, 0);
  assert.match(await ask("1 2"), /^refused: ask project with its numbers$/);
});

test("an ask is fast enough for a click", async () => {
  const times = [];
  for (let i = 0; i < 200; i++) {
    const t = performance.now();
    await ask(`${ON.open} ${(i % 40) + 1} 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 ${(i % 7) + 1}`);
    times.push(performance.now() - t);
  }
  times.sort((a, b) => a - b);
  const at = (q) => times[Math.floor(q * (times.length - 1))];
  console.log(`project ask, uncached: median ${at(0.5).toFixed(2)} ms, p95 ${at(0.95).toFixed(2)} ms, max ${at(1).toFixed(2)} ms`);
  assert.ok(at(0.5) < 50);
});

// ---- a page and a machine, in memory ----
function fakeElement(tag) {
  const node = {
    tagName: tag, children: [], dataset: {}, isConnected: true, scrollTop: 0, scrollHeight: 0, textContent: "", value: "",
    style: { props: {}, setProperty(k, v) { this.props[k] = v; } }, classList: { add() {} }, listeners: {},
    append(...kids) { for (const kid of kids) node.children.push(kid); },
    replaceChildren(...kids) { node.children = kids; },
    addEventListener(type, fn) { node.listeners[type] = fn; },
    remove() { node.isConnected = false; },
  };
  return node;
}
function fakeWindow(search) {
  const listeners = {};
  const parent = {};
  const win = {
    location: { search, hash: "", href: `https://example.test/project.html${search}`, reload() {} },
    parent, opener: null, crossOriginIsolated: false, navigator: {}, sessionStorage: { getItem: () => null, setItem() {} },
    addEventListener(type, fn) { listeners[type] = fn; },
  };
  return { win, parent, message: (data, ports) => listeners.message({ source: parent, data, ports }) };
}
function fakeMachine(files) {
  const tree = new Map(Object.entries(files));
  const on = {};
  let say, end;
  const container = {
    workdir: "/home/project",
    on(type, fn) { on[type] = fn; },
    async mount(root) {
      const walk = (at, prefix) => { for (const [name, entry] of Object.entries(at)) entry.directory ? walk(entry.directory, `${prefix}${name}/`) : tree.set(`${prefix}${name}`, entry.file.contents); };
      walk(root, "");
    },
    fs: {
      async readFile(path, how) { if (!tree.has(path)) throw new Error(`no ${path}`); const text = tree.get(path); return how ? text : new TextEncoder().encode(text); },
      async writeFile(path, text) { tree.set(path, text); }, async mkdir() {}, async rm(path) { tree.delete(path); },
    },
    holospace: {
      vfs: { fs: { readdir(dir, _) {
        const at = dir.replace(/^\/home\/project\/?/, "").replace(/^\.$/, "");
        const prefix = at ? `${at}/` : "";
        const names = new Map();
        for (const path of tree.keys()) if (path.startsWith(prefix)) { const rest = path.slice(prefix.length); const [name, ...more] = rest.split("/"); names.set(name, more.length > 0); }
        return [...names].map(([name, dir]) => ({ name, isDirectory: () => dir, isFile: () => !dir }));
      } } },
      fetch: async () => new Response("hello", { status: 200, headers: { "content-type": "text/plain" } }),
    },
    async spawn() {
      return { output: new ReadableStream({ start(c) { say = (s) => c.enqueue(s); } }), exit: new Promise((done) => { end = done; }) };
    },
  };
  return { WebContainer: { boot: async () => container }, emit: (type, ...args) => on[type](...args), say: (s) => say(s), end: (code) => end(code) };
}
const pause = (ms = 30) => new Promise((done) => setTimeout(done, ms));
const PROJECT = { title: "demo", template: "node", files: { "package.json": JSON.stringify({ scripts: { dev: "node src/a.js", start: "node b.txt" } }), "src/a.js": "1", "b.txt": "2" } };

/** The screen equals view(state): the layout, the status line, the tabs and the current file are the model's view. */
async function screenIsTheView(start) {
  const doc = { documentElement: fakeElement("html"), body: fakeElement("body"), createElement: fakeElement };
  const page = fakeWindow("?theme=light&view=editor&file=src/a.js&terminalHeight=30");
  const machine = fakeMachine({});
  const port = { sent: [], postMessage(m) { port.sent.push(m); } };
  const host = start({ doc, win: page.win, WebContainer: machine.WebContainer, ask });
  await host.settled();
  await page.message({ protocol: PROTOCOL, type: "init", project: PROJECT }, [port]);
  for (let i = 0; i < 20 && !port.onmessage; i++) await pause();
  await pause(100);
  machine.say("added 3 packages");
  machine.emit("server-ready", 3000, "http://localhost:3000/");
  await pause();
  const call = async (type, payload) => { await port.onmessage({ data: { id: type, type, payload } }); await pause(); };
  await call("editor.openFile", { path: "b.txt" });
  await call("editor.setCurrentFile", { path: "src/a.js" });
  await call("editor.setView", { view: "preview" });
  await host.settled();
  const { view } = await read(`${ON.look} 0 0 0 0 ${host.state().state}`);
  const [header, main] = doc.body.children;
  const status = header.children[1], nav = main.children[0], tabs = main.children[1].children[0];
  const screen = {
    theme: doc.documentElement.dataset.theme, view: doc.body.dataset.view, sidebar: doc.body.dataset.sidebar, nav: doc.body.dataset.nav,
    term: doc.body.style.props["--term"], status: status.textContent,
    tabs: tabs.children.map((tab) => [tab.title, tab.ariaSelected]), current: nav.children.filter((b) => b.ariaCurrent === "true").map((b) => b.title),
  };
  const pathOf = host.pathOf;
  const wanted = {
    theme: view.theme ? "light" : "dark", view: ["default", "editor", "preview"][view.view], sidebar: view.sideHidden ? "0" : "1", nav: view.navHidden ? "0" : "1",
    term: `${view.term}%`, status: projectSay(view.status, { port: view.server, code: view.code, scripts: "dev" }),
    tabs: view.tabs.map(({ file, selected }) => [pathOf(file), String(selected)]), current: [pathOf(view.current)],
  };
  assert.deepEqual(screen, wanted, "the screen is not the model's view of the state the host holds");
  assert.deepEqual([wanted.theme, wanted.view, wanted.term, wanted.status, wanted.current], ["light", "preview", "30%", "server on port 3000", ["src/a.js"]]);
  assert.equal(port.sent[0].type, "ready");
  return wanted;
}

test("the screen project.mjs draws is view(state)", async () => {
  const shown = await screenIsTheView(projectPage);
  assert.deepEqual(shown.tabs, [["src/a.js", "true"], ["b.txt", "false"]]);
});

test("a call for a file that is not open is refused by the model: the current file stays", async () => {
  const { view } = await answer([[ON.open, 1], [ON.current, 2]]);
  assert.deepEqual([view.current, view.tabs.length], [1, 1]);
});

test("a host that keeps its own list of tabs is caught: its screen is not view(state)", async () => {
  // The planted defect: project.mjs drawing the tabs from a list it keeps itself, filled by editor.openFile, as the
  // page before it did; the file the page opened first is not in it.
  const source = await readFile(new URL("project.mjs", shell), "utf8");
  const drawn = "tabs.replaceChildren(...view.tabs.map(({ file, selected }) =>";
  const called = "\"editor.openFile\": async ({ path }) => {";
  assert.ok(source.includes(drawn) && source.includes(called), "project.mjs draws the model's tabs");
  const planted = source.replace(drawn, "tabs.replaceChildren(...ownTabs.map((p) => ({ file: numberOf(p), selected: false })).map(({ file, selected }) =>")
    .replace("const fill = {", "const ownTabs = [];\n  const fill = {").replace(called, `${called} ownTabs.push(...[path].flat());`)
    .replace(/from "(\.\.?\/[^"]+)"/g, (_, file) => `from ${JSON.stringify(new URL(file, shell).href)}`);
  const dir = await mkdtemp(join(tmpdir(), "planted-project-"));
  try {
    await writeFile(join(dir, "project.mjs"), planted);
    const { projectPage: plantedPage } = await import(pathToFileURL(join(dir, "project.mjs")).href);
    const caught = await screenIsTheView(plantedPage).then(() => null, (error) => error);
    assert.match(String(caught?.message), /the screen is not the model.s view/);
    console.log(`planted: ${caught.message.split("\n").filter((l) => /^[+-]/.test(l.trim())).map((l) => l.trim()).join(" ")}`);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
