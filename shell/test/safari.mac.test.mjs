// The site in Safari, as a person on a Mac meets it (the owner's answer to Q14: Safari on a Mac, no phones). Playwright's
// WebKit is not Safari, so this drives Safari itself through safaridriver, by plain WebDriver over HTTP: no dependency.
// It runs only on macOS (`process.platform === "darwin"`), where CI's Mac job has run `sudo safaridriver --enable`;
// anywhere else every test here is skipped, so `npm test` on Linux and Windows passes over it.
//
// The site is served from shell/ by its own node:http server, as the browser tests serve it. Every HTML page it serves
// gets one script first, /__probe.js, a file of this server's ('self' under each page's policy), which records the
// page's uncaught errors, unhandled rejections and policy violations: WebDriver has no event for them.
//
// What it holds: the root sends a visit to the home; the home and the chat frame inside it load under their own
// policies with no error and no violation; the message box takes typing.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const ON_MAC = process.platform === "darwin";
const skip = ON_MAC ? false : "Safari runs only on macOS";
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const ELEMENT = "element-6066-11e4-a52e-4f735466cecf";

const PROBE = `(() => {
  const seen = (window.__probe = []);
  addEventListener("error", (e) => seen.push("error: " + (e.message || e.error || "?")));
  addEventListener("unhandledrejection", (e) => seen.push("rejection: " + (e.reason && e.reason.message || e.reason)));
  document.addEventListener("securitypolicyviolation", (e) => seen.push("violation: " + e.violatedDirective + " " + e.blockedURI));
})();`;

const asked = [];
export function serve() {
  const server = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, "http://localhost").pathname;
      asked.push(pathname);
      if (pathname === "/__probe.js") return response.writeHead(200, { "content-type": "text/javascript" }).end(PROBE);
      const path = resolve(root, "." + (pathname === "/" ? "/index.html" : pathname));
      assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
      let body = await readFile(path);
      // The probe goes first in <head>, after the policy and charset, so it sees the page's own scripts fail.
      if (extname(path) === ".html") body = String(body).replace(/<title>/, '<script src="/__probe.js"></script><title>');
      response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
      response.end(body);
    } catch { asked.push(`404:${request.url}`); response.writeHead(404).end(); }
  });
  return new Promise((done) => server.listen(0, "127.0.0.1", () => done(server)));
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** safaridriver on a free port, and a WebDriver client for one Safari session on it. */
async function safari() {
  const port = 4440 + Math.floor(Math.random() * 500);
  const driver = spawn("safaridriver", ["--port", String(port)], { stdio: "ignore" });
  const base = `http://127.0.0.1:${port}`;
  const call = async (method, path, body) => {
    const response = await fetch(base + path, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const answer = await response.json();
    if (!response.ok) throw new Error(`${method} ${path}: ${answer.value?.error} ${answer.value?.message}`);
    return answer.value;
  };
  for (let i = 0; ; i++) {
    try { if ((await call("GET", "/status")).ready !== false) break; } catch (error) { if (i > 100) { driver.kill(); throw error; } }
    await sleep(100);
  }
  const { sessionId } = await call("POST", "/session", { capabilities: { alwaysMatch: { browserName: "safari" } } });
  const s = (path) => `/session/${sessionId}${path}`;
  const run = (script, ...args) => call("POST", s("/execute/sync"), { script, args });
  return {
    go: (url) => call("POST", s("/url"), { url }),
    at: () => call("GET", s("/url")),
    title: () => call("GET", s("/title")),
    run,
    /** Wait until `script` returns something truthy, and return it. */
    until: async (script, what, ms = 60_000) => {
      const end = Date.now() + ms;
      let last = null;
      for (;;) {
        let value;
        try { value = await run(script); } catch (error) { last = error; /* the page is between documents */ }
        if (value) return value;
        if (Date.now() > end) throw new Error(`timed out waiting for ${what}${last ? ` (last: ${last.message})` : ""}`);
        await sleep(200);
      }
    },
    find: async (css) => (await call("POST", s("/element"), { using: "css selector", value: css }))[ELEMENT],
    type: (element, text) => call("POST", s(`/element/${element}/value`), { text }),
    frame: (element) => call("POST", s("/frame"), { id: element === null ? null : { [ELEMENT]: element } }),
    close: async () => { try { await call("DELETE", s("")); } finally { driver.kill(); } },
  };
}

test("Safari: the root opens the window frame, the old front page boots at its own address, the home (Q's window) and its chat load clean, and the message box takes typing", { skip, timeout: 600_000 }, async () => {
  const server = await serve();
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await safari();
  try {
    // The root opens the window frame, whose welcome is the one welcome.
    await browser.go(url);
    await browser.until("return location.pathname.endsWith('/window-frame.html') && Boolean(document.getElementById('welcome'))", "the root to open the frame's welcome");
    // The old front page, by its own address: it boots, and the greeter's way in is there.
    await browser.go(`${url}?desktop`);
    await browser.until("return document.body.classList.contains('up') && Boolean(document.getElementById('cta-login'))", "the homepage to boot");
    assert.equal(await browser.title(), "Hologram");
    // The home is Q's window's page.
    await browser.go(`${url}agents.html`);
    assert.equal(await browser.title(), "Hologram");

    // The chat frame has its own document; wait for its message box there.
    // (A boolean: an element of another frame's document is not one WebDriver will hand back from this one.)
    await browser.until("const d = document.querySelector('#chat')?.contentDocument; return Boolean(d && d.querySelector('textarea'))", "the chat's message box")
      .catch(async (error) => {
        // What the home and its frame saw, so a failure here says why.
        const seen = await browser.run("const f = document.querySelector('#chat'); const d = f?.contentDocument; return { home: window.__probe, frame: f?.getAttribute('src') ?? null, state: d?.readyState ?? null, chat: d?.defaultView?.__probe ?? null, body: d?.body?.innerHTML.slice(0, 400) ?? null }").catch((e) => String(e));
        throw new Error(`${error.message}: ${JSON.stringify(seen)}; asked of the server: ${asked.join(" ")}`);
      });
    assert.deepEqual(await browser.run("return window.__probe"), [], "the home loads with no error and no violation");

    await browser.frame(await browser.find("#chat"));
    const box = await browser.find("textarea");
    await browser.type(box, "Build a counter");
    assert.equal(await browser.run("return document.querySelector('textarea').value"), "Build a counter");
    assert.deepEqual(await browser.run("return window.__probe"), [], "the chat loads and takes typing with no error and no violation");
    await browser.frame(null);
    assert.deepEqual(await browser.run("return window.__probe"), [], "nothing went wrong on the home meanwhile");
  } finally {
    await browser.close();
    server.close();
  }
});
