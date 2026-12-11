// The app's release (desktop-tauri/release.mjs) and the offline site hold exactly what precache.mjs lists. A module a
// page loads only when asked, by import("./x"), is in no static closure, so it is in the app only if it is listed.
// Two were not: agent-page.bundle.mjs, which the home page loads for "Connect an agent to Linux…" (the installed app
// answered "Failed to fetch dynamically imported module"), and holospace.bundle.mjs, the library the home page loads
// for its boot check and the desk. Every such import of the pages the app opens is held here.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { later, listed } from "../precache.mjs";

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
  const held = new Set([...(await listed()), ...(await later())]);
  const named = (file) => held.has(file) || (file.endsWith(".bundle.mjs") && source.includes(`"${file}"`));
  for (const page of PAGES) {
    const text = await readFile(new URL(`../${page}`, import.meta.url), "utf8");
    const asked = [...text.matchAll(/\bimport\(\s*"\.\/([^"]+)"\s*\)/g)].map((m) => m[1]);
    for (const file of asked) if (!UNBUILT_ONLY.has(file)) assert.ok(named(file), `${page} loads ${file} when asked, and the release does not hold it`);
  }
});
