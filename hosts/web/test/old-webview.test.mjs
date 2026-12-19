// The guard for a web engine too old for the shell (old-webview.js): written so any engine parses it, loaded before
// the modules on the pages a phone opens first, and shown only when one of the site's own scripts is refused.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const text = (file) => readFile(new URL(`../${file}`, import.meta.url), "utf8");

test("old-webview.js is ES5: nothing an engine from before 2015 cannot parse", async () => {
  const code = (await text("old-webview.js")).replace(/\/\/.*$/gm, "").replace(/"(?:[^"\\]|\\.)*"/g, '""');
  for (const [word, pattern] of [["optional chaining", /\?\./], ["an arrow", /=>/], ["let or const", /\b(let|const)\s/], ["a template", /`/], ["a class", /\bclass\s/], ["spread", /\.\.\./], ["import or export", /\b(import|export)\b/]]) {
    assert.doesNotMatch(code, pattern, `no ${word}`);
  }
});

for (const page of ["agents.html", "index.html"]) {
  test(`${page} loads the guard as a plain script before any module`, async () => {
    const html = await text(page);
    const guard = html.indexOf('<script src="./old-webview.js"></script>');
    const module = html.indexOf('<script type="module"');
    assert.ok(guard > 0 && module > guard);
  });
}

/** Runs the guard against a page of the given address and user agent; returns the page and its error listener. */
async function load(agent, modern = false) {
  const body = { children: [], appendChild(child) { this.children.push(child); } };
  const element = () => ({ style: {}, attributes: {}, children: [], setAttribute(k, v) { this.attributes[k] = v; }, appendChild(child) { this.children.push(child); } });
  const root = element();
  let listener = null;
  const read = [];
  const window = { addEventListener(type, f) { if (type === "error") listener = f; } };
  const context = {
    location: { origin: "http://hologram.localhost" },
    navigator: { userAgent: agent },
    document: { body, documentElement: root, createElement: element, addEventListener(type, f) { if (type === "DOMContentLoaded") read.push(f); } },
    window,
    String,
  };
  runInNewContext(await text("old-webview.js"), context);
  // modern-syntax.js runs next, as the pages load it; an old engine refuses it, which is the same as not running it.
  if (modern) runInNewContext(await text("modern-syntax.js"), context);
  return { body, root, window, fire: (event) => listener(event), loaded: () => read.forEach((f) => f()) };
}

const OLD_ANDROID = "Mozilla/5.0 (Linux; Android 10; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/74.0.3729.185 Mobile Safari/537.36";

test("a syntax error in one of the site's scripts shows the update page, once, naming the WebView and Google Play", async () => {
  const page = await load(OLD_ANDROID);
  const refused = { error: { name: "SyntaxError" }, message: "Uncaught SyntaxError: Unexpected token .", filename: "http://hologram.localhost/agents-start.mjs" };
  page.fire(refused);
  page.fire(refused);
  assert.equal(page.body.children.length, 1);
  assert.equal(page.root.attributes["data-old-webview"], "74");
  const [box] = page.body.children;
  assert.match(box.children[1].textContent, /Android System WebView 74/);
  assert.equal(box.children[2].href, "https://play.google.com/store/apps/details?id=com.google.android.webview");
});

test("any other error, or a syntax error in a script from elsewhere, shows nothing", async () => {
  const page = await load(OLD_ANDROID);
  page.fire({ error: { name: "TypeError" }, message: "x is undefined", filename: "http://hologram.localhost/agents-start.mjs" });
  page.fire({ error: { name: "SyntaxError" }, message: "SyntaxError", filename: "https://elsewhere.example/a.js" });
  assert.equal(page.body.children.length, 0);
  assert.equal(page.root.attributes["data-old-webview"], undefined);
});

test("on an iPhone it points to Software Update, with no store link", async () => {
  const page = await load("Mozilla/5.0 (iPhone; CPU iPhone OS 12_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148");
  page.fire({ error: { name: "SyntaxError" }, message: "SyntaxError", filename: "http://hologram.localhost/home.mjs" });
  const [box] = page.body.children;
  assert.match(box.children[1].textContent, /Software Update/);
  assert.equal(box.children.length, 2);
});

test("modern-syntax.js is written in the shell's own syntax, so an engine that cannot parse the shell cannot run it", async () => {
  const code = (await text("modern-syntax.js")).replace(/\/\/.*$/gm, "");
  assert.match(code, /\?\./);
  assert.match(code, /\?\?/);
});

test("when the document is read, an unmarked page shows the update page and a marked one shows nothing", async () => {
  const old = await load(OLD_ANDROID);
  assert.equal(old.window.hologramOldWebviewGuard, true);
  old.loaded();
  assert.equal(old.body.children.length, 1);
  assert.equal(old.root.attributes["data-old-webview"], "74");
  const today = await load("Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36", true);
  assert.equal(today.window.hologramModernSyntax, true);
  today.loaded();
  assert.equal(today.body.children.length, 0);
});

for (const page of ["agents.html", "index.html"]) {
  test(`${page} loads modern-syntax.js right after the guard, before any module`, async () => {
    const html = await text(page);
    assert.ok(html.includes('<script src="./old-webview.js"></script>\n<script src="./modern-syntax.js"></script>'));
    assert.ok(html.indexOf("modern-syntax.js") < html.indexOf('<script type="module"'));
  });
}
