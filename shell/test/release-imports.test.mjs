// The app's release (desktop-tauri/release.mjs) and the offline site hold exactly what precache.mjs lists. A module a
// page loads only when asked, by import("./x"), is in no static closure, so it is in the app only if it is listed.
// One was not: agent-page.bundle.mjs, which the home page loads for "Connect an agent to Linux…"; the installed app
// answered "Failed to fetch dynamically imported module". Every such import of the pages the app opens is held here.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { later, listed } from "../precache.mjs";

// Not held today, and left as found: home.mjs loads holospace.bundle.mjs for its boot check and the desk's runtime, and
// precache.mjs names it nowhere. Whether the app should hold it is the home page's owner's to say; it is named here so
// that a second file of this kind cannot be added unseen.
const NOT_HELD = new Set(["holospace.bundle.mjs"]);

const PAGES = ["home.mjs", "linux-entry.mjs", "linux-agent.mjs", "machine-native-display.mjs", "machine-display.mjs"];

test("every module a page of the app loads when asked is in the release", async () => {
  const held = new Set([...(await listed()), ...(await later())]);
  for (const page of PAGES) {
    const text = await readFile(new URL(`../${page}`, import.meta.url), "utf8");
    const asked = [...text.matchAll(/\bimport\(\s*"\.\/([^"]+)"\s*\)/g)].map((m) => m[1]);
    for (const file of asked) if (!NOT_HELD.has(file)) assert.ok(held.has(file), `${page} loads ${file} when asked, and the release does not hold it`);
  }
  for (const file of NOT_HELD) assert.ok(!held.has(file), `${file} is held now: take it out of NOT_HELD`);
});
