// Tauri apps in a tab (hosts/web/tauri/): Tauri's own scripts held to the bytes their tags hold, the window's one script held
// to its policy's hash, and every call of an app asked of the seven proved words through its capabilities: each refusal
// of section 6.5 by its name, and two planted defects caught (a deny scope ignored; an undeclared command allowed).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appAnswers, decisionOf, REASONS } from "../electron/decide.mjs";
import { grantOfTauri, PATH_VARIABLES } from "../app/tauri-grant.mjs";
import { DEFAULT_SETS, expandDefaults, REFUSED_PLUGINS, requestsOf } from "../tauri/permissions.mjs";
import { pluginsOf, readProject } from "../tauri/host.mjs";
import { kernels } from "./helpers.mjs";

const decide = decisionOf(await appAnswers((word, line) => kernels[word].decide(line)));
const here = (path) => new URL(path, import.meta.url);
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function project(name) {
  const files = new Map();
  const { readdir } = await import("node:fs/promises");
  const root = here(`./tauri-apps/${name}/`);
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const full = `${entry.parentPath ?? entry.path}/${entry.name}`.replace(/\\/g, "/");
    const base = decodeURIComponent(root.pathname).replace(/^\/([A-Za-z]:)/, "$1");
    files.set(`/${full.slice(base.length).replace(/^\//, "")}`, new Uint8Array(await readFile(full)));
  }
  return readProject(files);
}

/** A call of window `win` asked as the host asks it: its channel, then its effect. The first refusal's name, or "allow". */
function answerOf(grant, cmd, args, { win = "main", picks = [], skipChannel = false } = {}) {
  const asked = requestsOf(cmd, args, { roots: PATH_VARIABLES, windowLabel: win });
  if (asked.refuse) return decide(grant, picks, 1, { kind: "notSupported", api: asked.refuse }).reason;
  for (const request of asked.requests) {
    if (skipChannel && request.kind === "ipc") continue;
    const answer = decide(grant, picks, 1, request);
    if (!answer.allow) return answer.reason;
  }
  return "allow";
}

test("Tauri's own scripts are the bytes their tags hold", async () => {
  const sources = JSON.parse(await readFile(here("../tauri/vendor/SOURCES.json"), "utf8"));
  for (const [name, source] of Object.entries(sources.files)) assert.equal(sha256(await readFile(here(`../tauri/vendor/${name}`))), source.sha256, name);
  assert.deepEqual(Object.keys(sources.files).sort(), ["bundle.global.js", "core.js", "plugin-dialog.js", "plugin-fs.js", "plugin-http.js", "plugin-opener.js"]);
});

test("the window's one script is the one its policy admits, and the page may not reach the network", async () => {
  const html = await readFile(here("../tauri/window.html"), "utf8");
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
  const policy = /content="([^"]+)"/.exec(html)[1];
  assert.ok(policy.includes(`'sha256-${createHash("sha256").update(script).digest("base64")}'`));
  assert.match(policy, /connect-src 'none'/);
  assert.match(policy, /default-src 'none'/);
});

test("the vanilla template's project reads as one grant: its window, core and opener, and its own command", async () => {
  const { config, frontend, capabilities } = await project("vanilla");
  assert.equal(config.app.withGlobalTauri, true);
  assert.ok(frontend["/index.html"] && frontend["/main.js"] && frontend["/assets/tauri.svg"]);
  const grant = grantOfTauri(expandDefaults(capabilities));
  assert.deepEqual(pluginsOf(expandDefaults(capabilities)), ["opener"]);
  assert.equal(answerOf(grant, "plugin:event|listen", { event: "x", target: { kind: "Any" }, handler: 1 }), "allow");
  assert.equal(answerOf(grant, "plugin:app|version", {}), "allow");
  assert.equal(answerOf(grant, "greet", { name: "Ada" }), "notSupported(nativeCommand)", "its Rust command is refused by name");
  assert.equal(answerOf(grant, "plugin:window|set_title", { label: "main", value: "x" }), "undeclaredChannel", "core:default gives the window's getters only");
});

test("notes: its folder written, its secret folder denied, the person's files outside, one web API, and its picks", async () => {
  const { capabilities } = await project("notes");
  const grant = grantOfTauri(expandDefaults(capabilities));
  const write = (path, baseDir) => answerOf(grant, "plugin:fs|write_text_file", { path, options: { baseDir } });
  assert.equal(write("notes.txt", 14), "allow");
  assert.equal(answerOf(grant, "plugin:fs|read_text_file", { path: "notes.txt", options: { baseDir: 14 } }), "allow");
  assert.equal(answerOf(grant, "plugin:fs|mkdir", { path: "", options: { baseDir: 14, recursive: true } }), "allow");
  assert.equal(write("secret/key.txt", 14), "deniedRoot");
  assert.equal(answerOf(grant, "plugin:fs|read_text_file", { path: "secret/key.txt", options: { baseDir: 14 } }), "deniedRoot", "deny holds for reads too, as in Tauri");
  assert.equal(write("note.txt", 21), "undeclaredRoot");
  assert.equal(write("../../files/x", 14), "pathEscapesRoot");
  assert.equal(answerOf(grant, "plugin:fs|read_text_file", { path: "/files/Documents/a.txt" }), "undeclaredRoot");
  assert.equal(answerOf(grant, "plugin:fs|read_text_file", { path: "/files/Documents/a.txt" }, { picks: ["/files/Documents/a.txt"] }), "allow", "a path the person picked");
  assert.equal(answerOf(grant, "plugin:fs|remove", { path: "notes.txt", options: { baseDir: 14 } }), "undeclaredChannel");
  assert.equal(answerOf(grant, "plugin:http|fetch", { url: "https://api.example.test/hello", method: "GET" }), "allow");
  assert.equal(answerOf(grant, "plugin:http|fetch", { url: "https://other.example.test/", method: "GET" }), "undeclaredOrigin");
  assert.equal(answerOf(grant, "plugin:dialog|open", { options: {} }), "allow");
  assert.equal(answerOf(grant, "plugin:opener|open_url", { url: "https://tauri.app" }), "undeclaredChannel");
  assert.equal(answerOf(grant, "plugin:fs|write_text_file", { path: "notes.txt", options: { baseDir: 14 } }, { win: "settings" }), "notGrantedToWindow", "a window its capability does not name");
});

test("each plugin with no web form, and an app's own command, is refused by its name (6.5)", () => {
  const grant = grantOfTauri(expandDefaults([{ identifier: "all", permissions: ["core:default"] }]));
  const expected = { tray: "tray", "global-shortcut": "globalShortcut", updater: "autoUpdater", autostart: "autostart", "single-instance": "singleInstance", "deep-link": "deepLink", positioner: "positioner", sql: "sql", menu: "menu" };
  assert.deepEqual(REFUSED_PLUGINS, expected);
  for (const [plugin, api] of Object.entries(expected)) {
    const reason = answerOf(grant, `plugin:${plugin}|anything`, {});
    assert.equal(reason, `notSupported(${api})`, plugin);
    assert.ok(Object.hasOwn(REASONS, reason), `${reason} is a registered refusal`);
  }
  assert.equal(answerOf(grant, "plugin:shell|spawn", { program: "sh" }), "notSupported(sidecar)");
  assert.equal(answerOf(grant, "plugin:shell|execute", { program: "sh" }), "notSupported(sidecar)");
  assert.equal(answerOf(grant, "save_settings", {}), "notSupported(nativeCommand)");
});

test("planted defect 1: a host that ignored the deny scope would be caught", async () => {
  const { capabilities } = await project("notes");
  const grant = grantOfTauri(expandDefaults(capabilities));
  const call = ["plugin:fs|write_text_file", { path: "secret/key.txt", options: { baseDir: 14 } }];
  assert.equal(answerOf(grant, ...call), "deniedRoot");
  // The defect: the grant read without its deny scopes. The check above then fails, as this shows.
  const defective = { ...grant, denyRoots: [] };
  assert.equal(answerOf(defective, ...call), "allow", "with the defect the secret folder is written");
  assert.notEqual(answerOf(defective, ...call), answerOf(grant, ...call));
});

test("planted defect 2: a host that did not ask the channel would allow an undeclared command, and is caught", async () => {
  const grant = grantOfTauri(expandDefaults([{ identifier: "read-only", windows: ["main"], permissions: ["fs:default"] }]));
  const call = ["plugin:fs|write_text_file", { path: "notes.txt", options: { baseDir: 14 } }];
  assert.equal(answerOf(grant, ...call), "undeclaredChannel", "fs:default reads; it does not write");
  assert.equal(answerOf(grant, ...call, { skipChannel: true }), "allow", "with the defect the write goes through");
});

test("each default set names only commands the plugin's own script sends", async () => {
  for (const [set, members] of Object.entries(DEFAULT_SETS)) {
    const plugin = set.replace(/^core:/, "").split(":")[0];
    if (!["fs", "dialog", "http", "opener"].includes(plugin)) continue;
    const script = await readFile(here(`../tauri/vendor/plugin-${plugin}.js`), "utf8");
    for (const m of members) {
      const id = typeof m === "string" ? m : m.identifier;
      if (id === "opener:allow-default-urls") continue; // a scope set, no command
      const command = id.split(":allow-")[1].replace(/-/g, "_");
      assert.ok(script.includes(`plugin:${plugin}|${command}`), `${set}: ${id} is a command of plugin-${plugin}.js`);
    }
  }
});
