// What the service worker keeps at install is what a page needs with no network. A navigation is
// answered only from that list, so a page missing from it does not open offline at all.
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { listed } from "../precache.mjs";
import { siteFiles } from "./site-files.mjs";

const root = new URL("../", import.meta.url);
const text = (path) => readFile(new URL(path, root), "utf8");

test("the release kept at install holds both pages and every module the host page can reach", async () => {
  // The list alone: the version is a hash over the files and needs the bundles, which a test run may not have built.
  const files = ["./", ...(await listed()).filter((name) => name !== "index.html").map((name) => `./${name}`)];
  for (const needed of ["./", "./home.mjs", "./console.html", "./space.html", "./space.mjs", "./ide.mjs", "./holospace.mjs", "./store.mjs", "./store-worker.bundle.mjs", "./kappa-rules/kappa-storage.holo", "./kernels/kernel.json", "./kernels/holospace-kernel.holo", "./vendor/prism-code/src/index.mjs", "./vendor/prism-code/src/browser.mjs", "./vendor/prism-code/src/blake3.mjs"]) assert.ok(files.includes(needed), `${needed} is not kept`);
  // Every relative import written in a kept module is itself kept, or is a file the site does not have.
  for (const file of files.filter((name) => name.endsWith(".mjs") && !name.includes(".bundle."))) {
    const source = await text(file);
    for (const match of source.matchAll(/\bfrom\s*['"](\.[^'"]+)['"]/g)) {
      const target = new URL(match[1], new URL(file, root));
      if (!existsSync(target)) continue;
      const name = `./${target.href.slice(root.href.length)}`;
      // The shell page's own modules are listed by hand and load its worker as one bundle.
      if (["./shell.mjs", "./machine-worker.mjs", "./view.mjs", "./workspace.mjs"].includes(file)) continue;
      assert.ok(files.includes(name), `${file} imports ${name}, which is not kept`);
    }
  }
});

test("every file the release lists is one the site build publishes: a listed file that is not there would stop the worker installing", async () => {
  // The list alone: the version is a hash over the files and needs the bundles, which a test run may not have built.
  const files = ["./", ...(await listed()).filter((name) => name !== "index.html").map((name) => `./${name}`)];
  const lines = (await text("../../.github/workflows/pages.yml")).split("\n");
  // Every `cp -r <names> _site/<dir>/` that keeps each name's place: into _site/ itself, or into the folder the name is
  // already in (the frame into _site/frame/, Prism ID into _site/frame/source/identity/).
  // site-files.txt's names are copied into _site/ itself.
  const copied = siteFiles().concat(lines.filter((entry) => entry.includes("cp -r ")).flatMap((entry) => {
    const words = entry.split("cp -r ")[1].trim().split(/\s+/);
    const into = words.at(-1);
    if (!into.startsWith("_site/")) return [];
    const dir = into.slice("_site/".length);
    return words.slice(0, -1).filter((name) => dir === "" || `${name.split("/").slice(0, -1).join("/")}/` === dir);
  }));
  for (const file of files.filter((name) => name !== "./").map((name) => name.slice(2))) assert.ok(copied.some((entry) => file === entry || file.startsWith(`${entry}/`)), `${file} is listed and not published`);
});
