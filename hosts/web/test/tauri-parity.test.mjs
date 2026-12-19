// Hologram's desktop app is the same Hologram as the tab (docs/TAURI-GPUI.md, "Browser parity"). Everything the app
// adds is listed in hosts/desktop/parity.json with its form in a plain browser tab, or its refusal there by name; this
// test holds that list to the app as built (its capabilities, commands and plugins) and to the shell (no module needs
// Tauri unless the list names its fallback). tauri-parity.browser.test.mjs checks each tab form in three engines.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

const repo = new URL("../../../", import.meta.url);
const read = (path) => readFile(new URL(path, repo), "utf8");

/** What the app reaches the page with, read from its sources (every file of the core, every capability file): capabilities, commands, plugins. */
export function appSurface(conf, mainRs, capabilityFiles = []) {
  const config = JSON.parse(conf);
  const capabilities = [...(config.app?.security?.capabilities ?? []), ...capabilityFiles.map((text) => JSON.parse(text))];
  const commands = [...mainRs.matchAll(/#\[tauri::command\][\s\S]*?fn\s+(\w+)/g)].map((m) => m[1]);
  const plugins = [...mainRs.matchAll(/\.plugin\(\s*tauri_plugin_(\w+)/g)].map((m) => m[1]);
  return { capabilities, commands, plugins, global: config.app?.withGlobalTauri === true };
}

/** Every way the app and the list disagree, or the shell needs the app without a listed fallback. Empty when parity holds. */
export function parityGaps(list, surface, shell) {
  const gaps = [];
  if (surface.global) gaps.push("withGlobalTauri puts Tauri's API on every page; the page must reach the core only by listed commands");
  for (const c of surface.capabilities) {
    const id = typeof c === "string" ? c : c.identifier;
    if (!list.capabilities.some((e) => e.capability === id)) gaps.push(`capability ${id} gives the page IPC, and no entry lists its tab form`);
  }
  for (const [name, c] of Object.entries(list.commands)) if (!list.capabilities.some((e) => e.id === c.capability)) gaps.push(`command ${name} names ${c.capability}, which is no entry`);
  for (const name of surface.commands) if (!list.commands[name]) gaps.push(`command ${name} has no tab form or refusal in parity.json`);
  for (const name of surface.plugins) if (!list.plugins[name]) gaps.push(`plugin ${name} is not in parity.json`);
  for (const [name, p] of Object.entries(list.plugins)) if (p.reach !== "core" && !list.capabilities.some((e) => e.id === p.reach)) gaps.push(`plugin ${name} reaches ${p.reach}, which is no entry`);
  for (const e of list.capabilities) {
    const b = e.browser ?? {};
    if (b.form === "module") {
      const text = shell.modules[b.module];
      if (text === undefined) gaps.push(`${e.id}: its tab form's module ${b.module} is not in the shell`);
      else if (!new RegExp(`export (async )?(function|const|class) ${b.export}(?![\\w$])`).test(text)) gaps.push(`${e.id}: ${b.module} does not export ${b.export}`);
    } else if (b.form === "refusal") {
      if (!/^[a-z]+\.[a-z-]+$/.test(b.refusal ?? "") || !Object.values(shell.modules).some((t) => t.includes(`"${b.refusal}"`))) gaps.push(`${e.id}: refusal ${b.refusal} is named by no shell module`);
    } else if (b.form !== "api" || !b.api) gaps.push(`${e.id}: no tab form (api, module or refusal)`);
    // The list is honest about speed: every entry says what the tab's form costs against the app's.
    if (typeof b.cost !== "string" || !b.cost.trim()) gaps.push(`${e.id}: says nothing of what its tab form costs`);
    if (b.form === "api" && b.refusal) {
      const by = shell.modules[b.refusedBy?.module] ?? "";
      if (!by.includes(`"${b.refusal}"`)) gaps.push(`${e.id}: refusal ${b.refusal} is not given by ${b.refusedBy?.module}`);
    }
  }
  for (const [name, text] of Object.entries(shell.modules)) {
    if (/__TAURI|@tauri-apps\//.test(text) && !list.hostModules?.[name]) gaps.push(`${name} reaches for Tauri, and parity.json names no fallback for it`);
  }
  return gaps;
}

async function shellModules() {
  const names = (await readdir(new URL("hosts/web/", repo))).filter((n) => n.endsWith(".mjs") && !n.endsWith(".bundle.mjs"));
  return { modules: Object.fromEntries(await Promise.all(names.map(async (n) => [n, await read(`hosts/web/${n}`)]))) };
}

const list = JSON.parse(await read("hosts/desktop/parity.json"));
const core = new URL("hosts/desktop/src-tauri/", repo);
const rust = (await readdir(new URL("src/", core))).filter((n) => n.endsWith(".rs")).sort();
const capabilityFiles = (await readdir(new URL("capabilities/", core)).catch(() => [])).filter((n) => n.endsWith(".json")).sort();
const surface = appSurface(
  await read("hosts/desktop/src-tauri/tauri.conf.json"),
  (await Promise.all(rust.map((n) => read(`hosts/desktop/src-tauri/src/${n}`)))).join("\n"),
  await Promise.all(capabilityFiles.map((n) => read(`hosts/desktop/src-tauri/capabilities/${n}`))),
);
const shell = await shellModules();

test("everything the desktop app adds has a form in the tab or a refusal by name, and the shell needs no app", () => {
  assert.deepEqual(parityGaps(list, surface, shell), []);
  assert.ok(list.capabilities.length >= 5);
  assert.ok(surface.commands.includes("browser_snapshot") && surface.capabilities.some((c) => c.identifier === "hologram-browser"), "the Browser's commands and capability are read");
});

test("planted defects: a command, a capability, a plugin and a Tauri-only module, each unlisted, are caught", () => {
  const planted = { ...surface, commands: [...surface.commands, "machine_unlisted"], capabilities: ["hologram"], plugins: [...surface.plugins, "sql"] };
  const withModule = { modules: { ...shell.modules, "native-only.mjs": "const t = window.__TAURI_INTERNALS__;" } };
  const gaps = parityGaps(list, planted, withModule);
  assert.ok(gaps.some((g) => g.startsWith("command machine_unlisted")), gaps.join("\n"));
  assert.ok(gaps.some((g) => g.startsWith("capability hologram")));
  assert.ok(gaps.some((g) => g.startsWith("plugin sql")));
  assert.ok(gaps.some((g) => g.startsWith("native-only.mjs")));
  const broken = { ...list, capabilities: list.capabilities.map((e) => (e.id === "machine" ? { ...e, browser: { ...e.browser, export: "startNothing" } } : e)) };
  assert.ok(parityGaps(broken, surface, shell).some((g) => g.includes("does not export startNothing")));
});
