// The mirror's page capture (mirror-capture.js) in a real engine: a change beside <html>, a form whose fields shadow
// the element's own properties, and a change inside a shadow root are each read, and the page keeps streaming.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const capture = await readFile(new URL("../mirror-capture.js", import.meta.url), "utf8");

const PAGE = `<!doctype html><form id="f"><input name="attributes"><input name="childNodes"><input name="localName"></form>
<div id="host"></div><p id="p">one</p>
<img srcset="https://img.example/I/61R._AC_SX1500,QL54_.jpg 1500w, /b.jpg 2x,https://img.example/c,d.jpg,">`;

test("capture reads past the document, clobbered forms and shadow roots", async () => {
  const browser = await playwright.chromium.launch();
  try {
    const page = await browser.newPage();
    await page.addInitScript(capture);
    await page.goto(`data:text/html,${encodeURIComponent(PAGE)}`);
    const first = await page.evaluate(() => window.__holoCapture(true));
    const form = Object.values(first.changed).find((r) => r[1] === "form");
    assert.deepEqual(form[2], [["id", "f"]], "the form's own attributes, not its fields");
    assert.equal(form[3].length, 3, "the form's own children");
    const img = Object.values(first.changed).find((r) => r[1] === "img");
    const srcset = Object.fromEntries(img[2]).srcset;
    assert.equal(srcset.split(", ")[0], "https://img.example/I/61R._AC_SX1500,QL54_.jpg 1500w", "a comma inside an address stays in it");
    assert.equal(srcset.split(", ").length, 3);
    assert.ok(srcset.endsWith("https://img.example/c,d.jpg"));

    const next = await page.evaluate(() => {
      document.insertBefore(document.createComment("added beside html"), document.documentElement);
      document.getElementById("host").attachShadow({ mode: "open" }).innerHTML = "<b>inside</b>";
      document.getElementById("p").textContent = "two";
      return new Promise((resolve) => setTimeout(() => resolve(window.__holoCapture()), 50));
    });
    assert.ok(next, "a frame after the changes");
    assert.equal(next.skipped, 0);
    const texts = Object.values(next.changed).filter((r) => r[0] === "t").map((r) => r[1]);
    assert.ok(texts.includes("two"), "the paragraph's new text streams");
    const host = Object.values(next.changed).find((r) => r[1] === "div");
    assert.ok(host?.[4], "the shadow root is carried on its host");
  } finally {
    await browser.close();
  }
});
