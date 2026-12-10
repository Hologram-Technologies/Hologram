// What an app's own address is answered with in the desktop app is the preview site, the same files a browser's
// preview host answers with (shell/preview/route.mjs), and the app's release carries each of them.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { APP_SITE, releasePaths } from "../../desktop-tauri/release.mjs";
import { FILES } from "../preview/route.mjs";

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

test("the app's release carries the preview site, file for file", () => {
  assert.deepEqual([...APP_SITE].sort(), Object.keys(FILES).map((path) => `preview/site${path}`).sort());
  for (const path of APP_SITE) assert.ok(existsSync(at(path)), path);
  const paths = releasePaths({ files: ["./", "./agents.html"], later: [] });
  for (const path of APP_SITE) assert.ok(paths.includes(path), path);
});

test("the app's rule names the same files and types as the browser's", () => {
  const rule = readFileSync(fileURLToPath(new URL("../../desktop-tauri/src-tauri/src/hosts.rs", import.meta.url)), "utf8");
  for (const [path, { type, cache }] of Object.entries(FILES)) {
    if (path === "/index.html") { assert.ok(rule.includes(`("preview/site/index.html", "${type}", "${cache}")`), path); continue; }
    assert.ok(rule.includes(`("${path}", ("preview/site${path}", "${type}", "${cache}"))`), path);
  }
});
