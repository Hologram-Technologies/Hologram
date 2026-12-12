// Which pages may sign a session with this origin's device outside the frame (front-session.mjs): the front page and
// the phone's frame only, never a page that shows strangers' text (Messenger, the catalog, the Browser app, agents).
// Every file the site serves is read; a file outside the list that loads front-session.mjs, or machine-devices.mjs
// (its one caller), fails the build.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));
// Who may load it: machine-devices.mjs (its one caller), the front page's module (index.html runs home.mjs), and the
// phone's frame (window-frame.html runs window-frame.mjs and window-frame-phone.mjs).
const MAY_SIGN = Object.freeze(["machine-devices.mjs", "home.mjs", "window-frame.mjs", "window-frame-phone.mjs"]);
const SKIP = new Set(["test", "node_modules", "vendor", "self", "published"]);

async function* files(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (/\.(mjs|js|html)$/.test(entry.name) && !/\.bundle\.mjs$/.test(entry.name)) yield path;
  }
}

/** Whether `text` loads `file`: an import, static or dynamic, or a script's src. A mention in a comment loads nothing. */
export const loads = (text, file) => new RegExp(`(?:\\bfrom|\\bimport\\s*\\(|\\bsrc=)\\s*["'\`][^"'\`]*${file.replace(".", "\\.")}["'\`]`).test(text);

test("only the front page and the phone's frame load front-session.mjs", async () => {
  const naming = [];
  for await (const path of files(root)) {
    const name = relative(root, path).split(sep).join("/");
    const text = await readFile(path, "utf8");
    if (loads(text, "front-session.mjs") || loads(text, "machine-devices.mjs")) naming.push(name);
  }
  assert.ok(naming.includes("machine-devices.mjs"), "the check sees machine-devices.mjs's own import");
  const outside = naming.filter((name) => !MAY_SIGN.includes(name));
  assert.deepEqual(outside, [], `pages that may not sign outside the frame load it: ${outside.join(", ")}`);
});

test("what counts as loading it, and the pages that show strangers' text are not on the list", () => {
  assert.ok(loads('import { frontSession } from "./front-session.mjs";', "front-session.mjs"));
  assert.ok(loads('await import("./machine-devices.mjs")', "machine-devices.mjs"));
  assert.ok(loads('<script type="module" src="./front-session.mjs">', "front-session.mjs"));
  assert.ok(!loads("// a page without the frame signs one that way (front-session.mjs)", "front-session.mjs"));
  for (const name of ["messenger.mjs", "agents.mjs", "space.mjs", "browser-app.mjs", "catalog.mjs"]) assert.ok(!MAY_SIGN.includes(name), name);
});
