// The app's release (hosts/desktop/release.mjs) and the offline site hold exactly what precache.mjs lists. A module a
// page loads only when asked, by import("./x"), is in no static closure, so it is in the app only if it is listed.
// Two were not: agent-page.bundle.mjs, which the home page loads for "Connect an agent to Linux…" (the installed app
// answered "Failed to fetch dynamically imported module"), and holospace.bundle.mjs, the library the home page loads
// for its boot check and the desk. Every such import of the pages the app opens is held here.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { appFiles, closure, later, listed, ownModel } from "../precache.mjs";
import { existsSync } from "node:fs";
import { TOOLCHAIN } from "../toolchain-pin.mjs";

// home.mjs, the chat page's and the editor page's starts are the pages the app opens; the rest are the Linux tab's.
// agents-start.mjs asks for agents.bundle.mjs and, only in a checkout that has not built it, for agents.mjs as it is.
// A release always has the bundle, so the unbuilt source is rightly not in it. bundle-fresh.mjs is asked for only by a
// page served from a checkout on this machine (servedFromCheckout), to judge a bundle against the sources beside it; a
// release never asks for it.
const UNBUILT_ONLY = new Set(["agents.mjs", "bundle-fresh.mjs"]);
const PAGES = ["home.mjs", "agents-start.mjs", "space-start.mjs", "linux-view.mjs", "linux-entry.mjs", "linux-agent.mjs", "machine-native-display.mjs", "machine-display.mjs"];

test("every module a page of the app loads when asked is in the release", async () => {
  // later() gives only the files this checkout has, and a bundle is made by bundle.mjs, which a test run may not have
  // done: such a file counts as held when precache.mjs names it.
  const source = await readFile(new URL("../precache.mjs", import.meta.url), "utf8");
  const held = new Set([...(await listed()), ...(await later()), ...(await appFiles())]);
  const named = (file) => held.has(file) || (file.endsWith(".bundle.mjs") && source.includes(`"${file}"`));
  for (const page of PAGES) {
    const text = await readFile(new URL(`../${page}`, import.meta.url), "utf8");
    const asked = [...text.matchAll(/\bimport\(\s*"\.\/([^"]+)"\s*\)/g)].map((m) => m[1]);
    for (const file of asked) if (!UNBUILT_ONLY.has(file)) assert.ok(named(file), `${page} loads ${file} when asked, and the release does not hold it`);
  }
});

// A file a page fetches by its address is in no import at all, so it too is in the app only if it is listed. The boot
// app and Lean's kernel were not: the published preview (0.4.0-preview.1) showed a red shield at every start. Every
// address the pages' own sources write out is in the release, or named here with the reason it is not.
const NOT_IN_THE_APP = new Map([
  ["", "the release itself: a base other addresses are read against"],
  ["frame/published/", "built by frame/build.mjs, listed once it is there"],
  ["ide.json", "a site's own setting; without it the page goes on"],
  ["origin.json", "a site's own setting; without it the page goes on"],
  ["stores.json", "printed for the website by the entry model; without it no store is named"],
  ["machine/sources.json", "the Linux in the page, which the app does not carry"],
  ["machine/dist/", "the Linux in the page, which the app does not carry"],
  ["machine/dist/machine.json", "the Linux in the page, which the app does not carry"],
  ["node-worker.bundle.mjs", "no page starts a project's own programs, on the website or in the app"],
  ["precache.json", "the website's offline list"],
]);

test("every address a page of the app fetches is in the release, or named with the reason it is not", async () => {
  const source = await readFile(new URL("../precache.mjs", import.meta.url), "utf8");
  const held = [...(await listed()), ...(await later()), ...(await appFiles())];
  const missing = new Set();
  const root = new URL("../", import.meta.url).href;
  const packed = held.filter((name) => name.endsWith(".mjs") && !/^(vendor|self|toolchain)\//.test(name));
  // worker.mjs is the source of the kernel's bundle, so what it reads is read by the app.
  for (const module of new Set([...(await closure([...PAGES, "agents.mjs", "space.mjs", "holospace.mjs", "worker.mjs"])), ...packed])) {
    // Built files are made from the sources read here, and are not there in every checkout.
    if (module.startsWith("vendor/") || module.endsWith(".bundle.mjs")) continue;
    const at = new URL(`../${module}`, import.meta.url);
    if (!existsSync(at)) continue;
    const text = (await readFile(at, "utf8")).replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, "");
    // A file named in any string, and a folder whose file is chosen as the page runs: the boot screens, System
    // Console's kernels and the AI settings were each asked for this way, and were in no release.
    for (const [, address] of text.matchAll(/["'`](\.\/[\w./-]+\.(?:json|bundle\.mjs))["'`]/g)) {
      const path = new URL(address, at).href.slice(root.length);
      const named = held.includes(path) || (path.endsWith(".bundle.mjs") && source.includes(`"${path}"`));
      if (!named && !NOT_IN_THE_APP.has(path)) missing.add(`${path} (${module})`);
    }
    for (const [, address, suffix = ""] of text.matchAll(/["'`](\.\/(?:[\w.-]+\/)+)(?:\$\{[^}]*\}(\.\w+)?|["'`]\s*\+)/g)) {
      const folder = new URL(address, at), path = folder.href.slice(root.length);
      if (NOT_IN_THE_APP.has(path) || !existsSync(folder)) continue;
      const files = suffix ? (await readdir(folder)).filter((file) => file.endsWith(suffix)) : [];
      if (suffix ? files.some((file) => !held.includes(path + file)) : !held.some((file) => file.startsWith(path))) missing.add(`${path}*${suffix} (${module})`);
    }
    for (const [, address] of text.matchAll(/(?:\bnew URL\(\s*|\bfetch\(\s*|\bconst [A-Z_]+ = )"(\.\/[^"?]*)"/g)) {
      const path = new URL(address, at).href.slice(root.length);
      // A module this checkout does not have is missing on the website too; test 5 says the same of an import.
      if ((path.endsWith(".mjs") || path.endsWith("/")) && !existsSync(new URL(path, root))) continue;
      // As above, a file this checkout has not made counts when precache.mjs names it.
      const there = held.some((file) => file === path || (path.endsWith("/") && file.startsWith(path))) || source.includes(`"${path}`);
      if (!there && !NOT_IN_THE_APP.has(path)) missing.add(`${path} (${module})`);
    }
  }
  assert.deepEqual([...missing].sort(), [], "fetched by a page, and not in the release");
});

// The same for what a page's markup and styles name: a picture, a film, a font, a script.
const NOT_SHOWN_IN_THE_APP = new Map([
  ["llms.txt", "for agents reading the website"],
  [".well-known/mcp.json", "for agents reading the website"],
]);

test("every file the app's pages and styles name is in the release, or named with the reason it is not", async () => {
  const source = await readFile(new URL("../precache.mjs", import.meta.url), "utf8");
  const held = new Set([...(await listed()), ...(await later()), ...(await appFiles())]), missing = new Set();
  for (const file of [...held].filter((name) => /^[^/]+\.(html|css)$/.test(name))) {
    const text = (await readFile(new URL(`../${file}`, import.meta.url), "utf8")).replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, "");
    for (const [, address] of text.matchAll(/(?:\burl\(\s*["']?|\b(?:src|poster|href)=")(\.\/[^"')?#]+)/g)) {
      const path = address.slice(2);
      if (!held.has(path) && !source.includes(`"${path}`) && !NOT_SHOWN_IN_THE_APP.has(path)) missing.add(`${path} (${file})`);
    }
  }
  assert.deepEqual([...missing].sort(), [], "named by a page, and not in the release");
});

// A new project is the starter, and the builder asks for each of its files by the name its listing gives it.
test("every file a new project and its builder ask for is in the release", async () => {
  const held = new Set([...(await listed()), ...(await later()), ...(await appFiles())]);
  const space = await readFile(new URL("../space.mjs", import.meta.url), "utf8");
  const [, starter] = /const STARTER = "\.\/([^"]+)"/.exec(space);
  const listing = JSON.parse(await readFile(new URL(`../${TOOLCHAIN.listing}`, import.meta.url), "utf8"));
  const asked = [starter, TOOLCHAIN.listing, ...Object.values(listing.files).map((file) => `${TOOLCHAIN.kept}${file.kappa.slice("blake3:".length)}`)];
  assert.ok(asked.length > 100, "the listing names the builder's files");
  // "Hologram itself": the index of this commit's model and each piece it names (made by self.mjs, checkouts with git).
  // Before self.mjs has run there is no index to read; the list must name it all the same, and the release stops without it.
  assert.ok(held.has("self/index.json"), "the release reads the index of Hologram's own model");
  const self = new URL("../self/index.json", import.meta.url);
  if (existsSync(self)) for (const file of await ownModel()) held.add(file);
  if (existsSync(self)) asked.push(...Object.values(JSON.parse(await readFile(self, "utf8")).files).map(([label]) => `self/kappa/${label.slice("blake3:".length)}`));
  assert.deepEqual(asked.filter((file) => !held.has(file) || !existsSync(new URL(`../${file}`, import.meta.url))), []);
  assert.ok(Object.values(listing.files).every((file) => file.own), "a builder file fetched from elsewhere would not be in the app");
});

// The same for every module that is in the release, however it got there, and for the tables of models/, which are
// asked for by a computed address and so are seen by none of the tests above. The editor's terminal did not open:
// terminal.mjs was in the list by name, and what it imports was not.
test("what a packed module imports is in the release, and so are the tables of models/", async () => {
  const held = new Set([...(await listed()), ...(await later()), ...(await appFiles())]), missing = new Set();
  for (const module of [...held].filter((name) => name.endsWith(".mjs") && !name.endsWith(".bundle.mjs") && !/^(vendor|self|toolchain)\//.test(name))) {
    const at = new URL(`../${module}`, import.meta.url), root = new URL("../", import.meta.url).href;
    const text = (await readFile(at, "utf8")).replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, "");
    for (const [, address] of text.matchAll(/(?:^\s*(?:import|export)\s[^"'`;()]*?\bfrom\s*|^\s*import\s*|\bimport\(\s*)["'](\.\.?\/[^"'?#]+)["']/gm)) {
      const path = new URL(address, at).href.slice(root.length);
      // The start modules load the built bundles; the unbuilt sources they name beside them run in a checkout only. A name
      // with no file behind it is missing on the website too, and is not the release's gap.
      if (UNBUILT_ONLY.has(path) || path === "worker.mjs" || path.endsWith(".bundle.mjs") || !existsSync(new URL(path, root))) continue;
      if (!held.has(path)) missing.add(`${path} (${module})`);
    }
  }
  for (const file of await readdir(new URL("../models/", import.meta.url))) if (!held.has(`models/${file}`)) missing.add(`models/${file}`);
  assert.deepEqual([...missing].sort(), [], "asked for by the app, and not in the release");
});
