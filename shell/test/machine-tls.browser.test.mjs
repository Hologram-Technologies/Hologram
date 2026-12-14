// The guest's HTTPS ended in the page, in Chromium, Firefox and WebKit: machine-net.mjs with the TLS module
// (machine-tls.mjs, machine-tls.wasm) and the holospace's authority (machine-ca.mjs storedAuthority, in IndexedDB) run in
// the page, under space.html's own policy, and Node's TLS client stands in for the guest: its bytes go into the page
// as the NAT's frames, and what the page sends back comes out to it. Checked: the authority is kept, its key not
// exportable; the client, trusting only that authority, gets a certificate for the name it asked for and an answer
// fetched with its method, headers and body; and the machine's worker loads with the TLS module among its imports.
// Playwright is taken from the global install (PLAYWRIGHT_MODULE overrides where).
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { Duplex } from "node:stream";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import * as tls from "node:tls";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const policy = /<meta http-equiv="Content-Security-Policy" content="[^"]+">/.exec(await readFile(join(root, "space.html"), "utf8"))[0];
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/tls-test.html") { response.setHeader("content-type", types[".html"]); return response.end(`<!doctype html>${policy}<meta charset="utf-8"><title>Guest HTTPS</title><body></body>`); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const site = `http://127.0.0.1:${server.address().port}/`;
test.after(() => server.close());

const enc = new TextEncoder();
const openHost = (id, host, port) => {
  const name = enc.encode(host);
  return [0x04, id >>> 24, (id >> 16) & 255, (id >> 8) & 255, id & 255, port >> 8, port & 255, ...name];
};
const data = (id, bytes) => [0x02, id >>> 24, (id >> 16) & 255, (id >> 8) & 255, id & 255, ...bytes];

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: the page ends a guest's HTTPS as the name asked for, and fetches the request out`, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      // What the page sends the guest, by connection: RDATA bytes to that connection's socket, CLOSED ends it.
      const sockets = new Map();
      const frames = [];
      await page.exposeFunction("toGuest", (f) => {
        frames.push(f);
        const id = ((f[1] << 24) | (f[2] << 16) | (f[3] << 8) | f[4]) >>> 0;
        const s = sockets.get(id);
        if (f[0] === 0x12) s?.push(Buffer.from(f.slice(5)));
        else if (f[0] === 0x13) s?.push(null);
      });
      await page.goto(site + "tls-test.html");
      const ready = await page.evaluate(async () => {
        const { machineNet } = await import("./machine-net.mjs");
        const { guestTls } = await import("./machine-tls.mjs");
        const { storedAuthority, pemOf } = await import("./machine-ca.mjs");
        const authority = await storedAuthority("blake3:test-space");
        const again = await storedAuthority("blake3:test-space");
        // The authority as the worker gets it (a structured clone, as postMessage makes): its key still signs there.
        const cloned = structuredClone(authority);
        const signs = (await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, cloned.privateKey, new Uint8Array(8))).byteLength === 64 && cloned.privateKey.extractable === false;
        const module = await WebAssembly.compile(await (await fetch("./machine-tls.wasm")).arrayBuffer());
        const server = await guestTls(module, authority);
        window.asked = [];
        // Each frame to the guest goes out in order; the next waits for the one before.
        let out = Promise.resolve();
        window.net = machineNet({
          send: (f) => { const copy = Array.from(f); out = out.then(() => window.toGuest(copy)); },
          object: async () => { throw new Error("no mirror"); },
          fetchOut: async (url, { method, headers, body }) => {
            window.asked.push({ url, method, headers, body: body ? new TextDecoder().decode(body) : "" });
            return { status: 201, statusText: "Created", headers: [["content-type", "text/plain"], ["x-from", "the web"]], body: new TextEncoder().encode(`${method} ${url}`) };
          },
          tls: server,
          authority: pemOf(authority.cert),
        });
        let workerLoaded;
        try {
          const { scriptURL } = await import("./trusted-types.mjs");
          const worker = new Worker(scriptURL(new URL("./machine-worker.mjs", location.href)), { type: "module" });
          workerLoaded = await new Promise((done) => {
            worker.onerror = (e) => done(`error: ${e.message ?? "the worker did not load"}`);
            worker.onmessage = ({ data }) => done(data.ok ? "answered" : `refused: ${data.error}`);
            worker.postMessage({ id: 1, kind: "lazyStatus" });
            setTimeout(() => done("no answer"), 10_000);
          });
          worker.terminate();
        } catch (e) {
          workerLoaded = `error: ${e.message}`;
        }
        return { pem: pemOf(authority.cert), kept: pemOf(again.cert) === pemOf(authority.cert), extractable: authority.privateKey.extractable, signs, workerLoaded };
      });
      assert.equal(ready.extractable, false, "the authority's key cannot be exported");
      assert.ok(ready.kept, "the authority is kept: asked again, the same one");
      assert.ok(ready.signs, "a clone of the authority, as a worker is given it, still signs and still cannot be exported");
      assert.equal(ready.workerLoaded, "answered", "the machine's worker loads, the TLS module among its imports");

      // The guest stand-in: Node's TLS client over the page's frames, trusting only the holospace's authority.
      let queue = Promise.resolve();
      const toPage = (frame) => { queue = queue.then(() => page.evaluate((f) => window.net.frame(new Uint8Array(f)), frame)); return queue; };
      await toPage(openHost(7, "example.com", 443));
      const socket = new Duplex({ read() {}, write(chunk, _, done) { toPage(data(7, [...chunk])).then(() => done(), done); } });
      sockets.set(7, socket);
      const started = performance.now();
      const { got, cert, protocol, handshakeMs } = await new Promise((done, fail) => {
        let shook = 0;
        const conn = tls.connect({ socket, servername: "example.com", ca: ready.pem }, () => {
          shook = performance.now() - started;
          conn.write("PUT /thing?x=1 HTTP/1.1\r\nHost: example.com\r\nContent-Length: 5\r\nX-Guest: yes\r\n\r\nhello");
        });
        let text = "";
        conn.on("data", (d) => {
          text += d;
          const head = text.indexOf("\r\n\r\n");
          const length = Number(/content-length: (\d+)/i.exec(text)?.[1] ?? -1);
          if (head > 0 && length >= 0 && text.length >= head + 4 + length) {
            done({ got: text, cert: new X509Certificate(conn.getPeerCertificate().raw), protocol: conn.getProtocol(), handshakeMs: shook });
            conn.destroy();
          }
        });
        conn.on("error", fail);
      });
      assert.equal(cert.subjectAltName, "DNS:example.com");
      assert.ok(cert.checkIssued(new X509Certificate(Buffer.from(ready.pem.replace(/-----[^-]+-----|\s/g, ""), "base64"))));
      assert.equal(protocol, "TLSv1.3");
      assert.match(got, /^HTTP\/1\.1 201 Created\r\n/);
      assert.match(got, /\r\nx-from: the web\r\n/);
      assert.match(got, /\r\n\r\nPUT https:\/\/example\.com\/thing\?x=1$/);
      const asked = await page.evaluate(() => window.asked);
      assert.deepEqual(asked.map(({ url, method, body }) => [url, method, body]), [["https://example.com/thing?x=1", "PUT", "hello"]]);
      assert.deepEqual(asked[0].headers, [["X-Guest", "yes"]]);
      assert.deepEqual(errors, []);
      console.log(`${name}: handshake ${handshakeMs.toFixed(0)} ms through the page (each frame a round trip to the browser)`);
    } finally {
      await browser.close();
    }
  });
}
