// The person's devices in Chromium, Firefox and WebKit (Phase 1.7, A4; relay.mjs, device-sync.mjs). Two browser
// contexts stand in for two devices, each with storage of its own, both on space.html with the same app. Each is told
// to use a relay stub on this machine's loopback (the setting, kept in the store and admitted by the page's policy),
// which answers as ntfy does: POST /<topic>, GET /<topic>/json?poll=1, a WebSocket on /<topic>/ws. Nothing here talks
// to ntfy.sh. The second joins the first's Prism ID through the frame's own link and six-digit code, then:
//   - the two find a direct path over WebRTC, signalled on the relay, and a stored object moves over the data channel,
//     with no request to the relay from the moment the path is open until it has arrived (where the engine has WebRTC);
//   - with the direct path blocked (no route: ICE may use relay candidates only, and there is no TURN server), they
//     fall back, and the object goes over the relay, sealed;
//   - with relaying turned off, nothing reaches the relay and sharing is refused.
// Playwright is taken from the global install (PLAYWRIGHT_MODULE overrides where). Run `npm run precache` first.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { labelOf } from "../store.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".holo": "application/octet-stream", ".wasm": "application/wasm", ".jpg": "image/jpeg" };

const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname.replace(/\/$/, "/index.html");
    if (pathname === "/ide.json" || pathname === "/origin.json") { response.statusCode = 404; return response.end("none"); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    const body = await readFile(path);
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;

// The relay stub: ntfy's three calls, in memory, every request recorded. A WebSocket is answered by hand (RFC 6455):
// the handshake, then each new message on its topic as one unmasked text frame.
function relayStub() {
  const topics = new Map();
  const sockets = new Set();
  const log = [];
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST" };
  const frameOf = (text) => {
    const payload = Buffer.from(text);
    const head = payload.length < 126 ? Buffer.from([0x81, payload.length]) : payload.length < 65536 ? Buffer.from([0x81, 126, payload.length >> 8, payload.length & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x81; b[1] = 127; b.writeBigUInt64BE(BigInt(payload.length), 2); return b; })();
    return Buffer.concat([head, payload]);
  };
  const relay = createServer((request, response) => {
    const at = new URL(request.url, "http://relay");
    const name = at.pathname.split("/")[1];
    if (request.method === "OPTIONS") return response.writeHead(204, cors).end();
    log.push({ method: request.method, path: at.pathname, at: Date.now() });
    if (request.method === "POST") {
      const chunks = [];
      request.on("data", (chunk) => chunks.push(chunk));
      request.on("end", () => {
        const message = Buffer.concat(chunks).toString("utf8");
        topics.set(name, [...(topics.get(name) ?? []), message]);
        const event = JSON.stringify({ event: "message", message });
        for (const socket of sockets) if (socket.name === name) socket.raw.write(socket.sse ? event : frameOf(event));
        response.writeHead(200, { ...cors, "content-type": "application/json" }).end("{}");
      });
      return;
    }
    // ntfy's server-sent events: the stream the frame listens on (RelayEvents). Each new message is one event.
    if (request.method === "GET" && at.pathname.endsWith("/sse")) {
      response.writeHead(200, { ...cors, "content-type": "text/event-stream", "cache-control": "no-cache" });
      response.write(`event: open
data: ${JSON.stringify({ event: "open" })}

`);
      const socket = { name, raw: { write: (event) => response.write(`data: ${event}

`), destroy: () => response.destroy() }, sse: true };
      sockets.add(socket);
      request.on("close", () => sockets.delete(socket));
      return;
    }
    if (request.method === "GET" && at.pathname.endsWith("/json")) {
      const body = (topics.get(name) ?? []).map((message) => JSON.stringify({ event: "message", message })).join("\n");
      return response.writeHead(200, { ...cors, "content-type": "application/x-ndjson" }).end(body);
    }
    response.writeHead(404, cors).end();
  });
  relay.on("upgrade", (request, raw) => {
    const at = new URL(request.url, "http://relay");
    log.push({ method: "WS", path: at.pathname, at: Date.now() });
    const accept = createHash("sha1").update(`${request.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
    raw.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const socket = { name: at.pathname.split("/")[1], raw };
    sockets.add(socket);
    // What the browser sends is only its close; the stub ends the socket then.
    raw.on("data", (data) => { if ((data[0] & 0x0f) === 0x8) raw.end(); });
    raw.on("close", () => sockets.delete(socket));
    raw.on("error", () => sockets.delete(socket));
  });
  return {
    log,
    // What the relay was handed, opened as far as the relay can open it: stitch's frames put together, and the bus's
    // envelope read. What is inside is the page's sealed text.
    carried() {
      const whole = new Map();
      for (const messages of topics.values()) for (const message of messages) {
        const frame = JSON.parse(message);
        const key = `${frame.s} ${frame.m}`;
        if (!whole.has(key)) whole.set(key, { count: frame.n, parts: new Map() });
        whole.get(key).parts.set(frame.i, Buffer.from(frame.x, "base64url"));
      }
      // A message whose frames are still on their way is left out.
      return [...whole.values()].filter(({ count, parts }) => parts.size === count)
        .map(({ count, parts }) => Buffer.concat(Array.from({ length: count }, (_, i) => parts.get(i))))
        .map((bytes) => Buffer.from(JSON.parse(bytes.toString("utf8")).bytes, "base64url").toString("utf8"));
    },
    listen: () => new Promise((done) => relay.listen(0, "127.0.0.1", () => done(`http://127.0.0.1:${relay.address().port}`))),
    close: () => { for (const socket of sockets) socket.raw.destroy(); relay.close(); },
  };
}

const loan = labelOf(new Uint8Array(await readFile(join(root, "fixtures/evaluator-loan.holo"))));
const page = `${url}space.html#app=${loan}&holo=./fixtures/evaluator-loan.holo`;

// The direct path blocked: ICE may use relay candidates only, and no TURN server is named, so there is no route.
const NO_ROUTE = () => {
  const Real = window.RTCPeerConnection;
  if (!Real) return;
  window.RTCPeerConnection = class extends Real { constructor(config = {}) { super({ ...config, iceTransportPolicy: "relay" }); } };
};

// The frame fetches its panels and Prism ID from where it is published (frame/build.mjs bakes the site's address in):
// they are answered from this build's frame/published/, which is what the site would serve once released.
// Where the built frame fetches its parts (frame/build.mjs, its `host`): answered here from frame/published.
const PUBLISHED = "https://gethologram.ai/frame/published/";
// The service worker is kept out: a request it answers is not one the context's route sees (Playwright), and opening
// an app does not need it.
// A stand-in for the app's machine bridge (machine.rs's calls, as machine-link.mjs carries them): a 64x64 screen in
// machine.rs's look layout, a push every 50 ms while watched, and the input it is given kept in `__machineInputs`.
const STAND_IN_MACHINE = () => {
  const look = (shade) => {
    const buffer = new ArrayBuffer(52 + 16 + 64 * 64 * 4), view = new DataView(buffer);
    [64, 64, 2, 1, 0, 0, 0, 0, 0].forEach((v, i) => view.setUint32(i * 4, v, true));
    [0, 0, 64, 64].forEach((v, i) => view.setUint32(52 + i * 4, v, true));
    new Uint8Array(buffer, 68).fill(shade);
    return buffer;
  };
  window.__machineInputs = [];
  let n = 0;
  window.hologramMachine = {
    scenes: 0,
    async watch(args, fn) { const every = setInterval(() => fn(look(n++ % 255)), 50); return () => clearInterval(every); },
    async look() { return look(n % 255); },
    async input(args) { window.__machineInputs.push(args); },
    async screen() {},
  };
};

async function device(browser, relayUrl, { machine = false } = {}) {
  const context = await browser.newContext({ serviceWorkers: "block" });
  if (machine) await context.addInitScript(`(${STAND_IN_MACHINE})()`);
  await context.route(`${PUBLISHED}**`, async (route) => {
    const path = resolve(root, "frame/published", "." + new URL(route.request().url()).pathname.slice(new URL(PUBLISHED).pathname.length - 1));
    try { await route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": types[extname(path)] ?? "application/octet-stream" }, body: await readFile(path) }); } catch { await route.fulfill({ status: 404, body: "" }); }
  });
  const tab = await context.newPage();
  const errors = [];
  // Playwright's own blocking of service workers throws in the View's opaque sandbox; that is the harness, not the page.
  tab.on("pageerror", (error) => { if (!/Service ?worker is disabled because the context is sandboxed/i.test(String(error))) errors.push(String(error)) && (errors.stacks ??= []).push(String(error.stack)); });
  await tab.goto(page);
  await tab.waitForFunction(() => window.holospace?.ready === true && window.holospace.devices, null, { timeout: 90_000 });
  const chosen = await tab.evaluate((relay) => window.holospace.devices.choose({ relay }).then((s) => s.relay), relayUrl);
  assert.equal(chosen, relayUrl);
  // The visitor's first key press: the frame makes the Prism ID, with nothing to click.
  await tab.keyboard.press("Shift");
  await tab.locator("#account.signed-in").waitFor({ timeout: 30_000 });
  return { context, tab, errors };
}
const account = (tab) => tab.evaluate(() => document.querySelector("prism-frame").account);
const peers = (tab) => tab.evaluate(() => window.holospace.devices.peers());

// The second device joins the first's Prism ID: a link, then the six digits, as identity/test.mjs does it.
async function joinId(first, second) {
  await second.locator("#account").click();
  await second.locator("#account-join").click();
  await first.locator("#account").click();
  await first.locator("#account-link").click();
  await first.locator("#account-offer").waitFor({ timeout: 15_000 });
  const uri = await first.locator("#account-offer").textContent();
  await second.locator("#account-uri").fill(uri);
  await second.locator("#account-join-go").click();
  await second.locator("#account-join-code").waitFor({ timeout: 15_000 });
  const code = /(\d{6})/.exec(await second.locator("#account-join-code").textContent())[1];
  await first.locator("#account-code").waitFor({ timeout: 15_000 });
  await first.locator("#account-code").fill(code);
  await first.locator("#account-accept").click();
  const id = (await account(first)).id;
  await second.waitForFunction((want) => document.querySelector("prism-frame").account?.id === want, id, { timeout: 20_000 });
  await first.keyboard.press("Escape");
  await second.keyboard.press("Escape");
  return id;
}

// The browsers a run names (BROWSERS, as every other browser test here reads it; ENGINES is the older name).
for (const name of (process.env.BROWSERS ?? process.env.ENGINES ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: two devices of one Prism ID sync a stored object directly, fall back to the relay, and keep off the relay when it is off`, { timeout: 300_000 }, async (t) => {
    // The browser first: one that is not installed fails here, before the relay listens. A relay left listening keeps
    // this file from ever ending (CI, where each job has one browser: three hours with nothing said).
    const browser = await playwright[name].launch();
    const stub = relayStub();
    const relayUrl = await stub.listen();
    // A step that never settles outlives the test's time limit, and the browser it waits on would then keep this file
    // from ever ending (CI ran two hours with nothing said). At the limit the browser and the relay are closed, so
    // what was waiting fails, and the step it was at is said.
    let at = "the first device";
    const pair = []; // both devices, for what is said when a step fails
    let finished = false; // the signal is also raised when the test ends as it should
    t.signal.addEventListener("abort", () => { if (finished) return; console.log(`# ${name}: the time limit passed at: ${at}`); browser.close().catch(() => {}); stub.close(); });
    try {
      const a = await device(browser, relayUrl, { machine: true });
      const b = await device(browser, relayUrl);
      pair.push(a, b);
      const id = await joinId(a.tab, b.tab);
      assert.notEqual((await account(a.tab)).key, (await account(b.tab)).key, "two devices");
      // Both pages' sync runs on the joined id; starting again finds each other.
      for (const d of [a, b]) await d.tab.evaluate(() => window.holospace.devices.start());
      const rtc = await a.tab.evaluate(() => typeof RTCPeerConnection === "function");
      t.diagnostic(`${name}: RTCPeerConnection ${rtc ? "present" : "absent"}`);

      const step = (what) => { at = what; if (process.env.DEVICES_TRACE) console.error(`${name} ${new Date().toISOString()} ${what}`); };
      step("joined");
      // 1. The direct path.
      const settled = (tab) => tab.waitForFunction(() => window.holospace.devices.peers().some((p) => p.path === "direct" || p.path === "relay"), null, { timeout: 30_000 });
      await Promise.all([settled(a.tab), settled(b.tab)]);
      const direct = (await peers(a.tab)).some((p) => p.path === "direct") && (await peers(b.tab)).some((p) => p.path === "direct");
      t.diagnostic(`${name}: direct path ${direct ? "open" : "not open"}: a ${JSON.stringify(await peers(a.tab))}, b ${JSON.stringify(await peers(b.tab))}`);
      if (rtc) assert.equal(direct, true, `${name} has WebRTC: the two devices reach each other directly on loopback`);
      if (direct) {
        const before = stub.log.length;
        const object = `an object kept on the first device, ${name}, ${Date.now()}`;
        const shared = await a.tab.evaluate((text) => window.holospace.devices.share(new TextEncoder().encode(text)), object);
        assert.deepEqual(shared.direct, [(await account(b.tab)).key]);
        assert.equal(shared.relay, false, "nothing went to the relay");
        await b.tab.waitForFunction((label) => window.holospace.devices.received.some((r) => r.label === label), shared.label, { timeout: 20_000 });
        assert.deepEqual(stub.log.slice(before), [], "no request reached the relay from the open path to the object's arrival");
        const got = await b.tab.evaluate((label) => ({ received: window.holospace.devices.received.find((r) => r.label === label), has: null }), shared.label);
        assert.equal(got.received.via, "direct");
        assert.equal(await b.tab.evaluate((label) => window.holospace.devices.has(label), shared.label), true, "kept in the second device's store");
        assert.equal(shared.label, labelOf(new TextEncoder().encode(object)));
        // The link: the second device keeps an object and sends it nowhere; the first asks for it by its label and
        // gets it over the direct path as a self-verifying stream, each frame judged by the net kernel's flow word.
        const size = 4 * 1024 * 1024;
        const kept = await b.tab.evaluate((n) => { const bytes = new Uint8Array(n); for (let at = 0; at < n; at += 65536) crypto.getRandomValues(bytes.subarray(at, at + 65536)); return window.holospace.devices.keep(bytes); }, size);
        assert.equal(await a.tab.evaluate((label) => window.holospace.devices.has(label), kept), false, "not on the first device yet");
        const asked = stub.log.length;
        const wanted = await a.tab.evaluate((label) => window.holospace.devices.want(label), kept);
        assert.deepEqual([wanted.label, wanted.via, wanted.bytes], [kept, "direct", size]);
        assert.deepEqual(stub.log.slice(asked), [], "no request reached the relay while the object was asked for and arrived");
        assert.equal(await a.tab.evaluate((label) => window.holospace.devices.has(label), kept), true, "kept on the first device, as its label");
        t.diagnostic(`${name}: 4 MiB asked for by label over the link: ${wanted.ms.toFixed(0)} ms in all (arrived verified in ${wanted.parts.arrive.toFixed(0)} ms, ${(size / 1048576 / (wanted.parts.arrive / 1000)).toFixed(1)} MB/s; kept in the store in ${wanted.parts.keep.toFixed(0)} ms)`);
        // A second object, with the kernel's answers and the path already warm.
        const again = await b.tab.evaluate((n) => { const bytes = new Uint8Array(n); for (let at = 0; at < n; at += 65536) crypto.getRandomValues(bytes.subarray(at, at + 65536)); return window.holospace.devices.keep(bytes); }, size);
        const second = await a.tab.evaluate((label) => window.holospace.devices.want(label), again);
        t.diagnostic(`${name}: a second 4 MiB: arrived verified in ${second.parts.arrive.toFixed(0)} ms, ${(size / 1048576 / (second.parts.arrive / 1000)).toFixed(1)} MB/s; kept in ${second.parts.keep.toFixed(0)} ms`);
        assert.equal((await a.tab.evaluate((label) => window.holospace.devices.want(label), kept)).via, "held");
        // The budgets, measured in the page (performance.now), same machine, loopback; the median of five.
        const median = (list) => list.slice().sort((x, y) => x - y)[Math.floor(list.length / 2)];
        // A file-sized object asked for by its label: asked, sent, verified, admitted and kept.
        const firsts = [];
        for (let i = 0; i < 5; i++) {
          const label = await b.tab.evaluate(() => window.holospace.devices.keep(crypto.getRandomValues(new Uint8Array(4096))));
          firsts.push((await a.tab.evaluate((l) => window.holospace.devices.want(l), label)).ms);
        }
        // Connect: device sync started again on one device (the other is running), to the direct path open.
        const connects = [];
        for (let i = 0; i < 5; i++) {
          const ms = await a.tab.evaluate(async (relay) => {
            const d = window.holospace.devices;
            const began = performance.now();
            await d.choose({ relay });
            while (!d.peers().some((p) => p.path === "direct")) { if (performance.now() - began > 15_000) return null; await new Promise((r) => setTimeout(r, 5)); }
            return performance.now() - began;
          }, relayUrl);
          assert.notEqual(ms, null, "the direct path opened again");
          connects.push(ms);
        }
        t.diagnostic(`${name}: connect to a linked device, median of 5: ${median(connects).toFixed(0)} ms (target 1,000; each ${connects.map((n) => n.toFixed(0)).join(", ")})`);
        t.diagnostic(`${name}: a 4 KiB object asked for by label, median of 5: ${median(firsts).toFixed(0)} ms (target 1,000 for a first file; each ${firsts.map((n) => n.toFixed(0)).join(", ")})`);
        assert.ok(median(connects) < 4000, "a direct path opens before the fallback would");
        await b.tab.waitForFunction(() => window.holospace.devices.peers().some((p) => p.path === "direct"), null, { timeout: 15_000 });

        // Linux on the person's devices (machine-share-panel.mjs): the first device has the machine. Shared by the
        // person's press there, the second sees it over the link; it may touch it only once the first ticks it.
        step("machine share");
        await a.tab.evaluate(() => { document.getElementById("devices").hidden = false; document.getElementById("devices").open = true; });
        await b.tab.evaluate(() => { document.getElementById("devices").hidden = false; document.getElementById("devices").open = true; });
        const shareBox = a.tab.locator("#machine-share label", { hasText: "Share this computer's Linux" }).locator("input");
        // The Your devices box is not laid out on screen in this page, so its controls are pressed by click().
        const press = (locator) => locator.evaluate((node) => node.click());
        await shareBox.waitFor({ state: "attached", timeout: 15_000 });
        await press(shareBox);
        const see = b.tab.locator("#machine-share button", { hasText: "See Linux on" });
        await see.waitFor({ state: "attached", timeout: 15_000 });
        await press(see);
        const screen = b.tab.locator(".machine-view canvas");
        await screen.waitFor({ timeout: 20_000 });
        const box = await screen.boundingBox();
        const point = async () => { await b.tab.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3); await b.tab.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6); await b.tab.mouse.down(); await b.tab.mouse.up(); };
        await point();
        await a.tab.waitForTimeout(1500);
        assert.deepEqual(await a.tab.evaluate(() => window.__machineInputs), [], "seeing gave no control");
        const controlBox = a.tab.locator("#machine-share label", { hasText: "Control from" }).locator("input");
        await controlBox.waitFor({ state: "attached", timeout: 15_000 });
        await press(controlBox);
        await b.tab.waitForTimeout(2200); // the viewer asks for the input port again 2 s after a refusal
        await point();
        await a.tab.waitForFunction(() => window.__machineInputs.length > 0, null, { timeout: 15_000 });
        t.diagnostic(`${name}: the second device saw the first's Linux over the link, and touched it only once given control`);
        await press(controlBox);
        await b.tab.locator(".machine-view button", { hasText: "Close" }).click();
        await press(shareBox);
      }

      step("direct done");
      // 2. The direct path blocked: both fall back to the relay, and the object goes over it, sealed.
      for (const d of [a, b]) await d.tab.evaluate(`(${NO_ROUTE})()`);
      // Choosing the same relay again starts device sync again, now with no route.
      const blocked = Date.now();
      for (const d of [a, b]) await d.tab.evaluate((relay) => window.holospace.devices.choose({ relay }), relayUrl);
      const fallen = (tab) => tab.waitForFunction(() => window.holospace.devices.peers().some((p) => p.path === "relay"), null, { timeout: 40_000 });
      try { await Promise.all([fallen(a.tab), fallen(b.tab)]); } catch (error) {
        for (const d of [a, b]) t.diagnostic(JSON.stringify({ peers: await peers(d.tab), trail: await d.tab.evaluate(() => window.holospace.devices.trail()) }));
        throw error;
      }
      t.diagnostic(`${name}: with no route, both devices said "relayed" ${Date.now() - blocked} ms after sync was started again on both (target 4,000 from one device's start)`);
      const posted = stub.log.filter((r) => r.method === "POST").length;
      const object = `an object for the relay, ${name}, ${Date.now()}`;
      const shared = await a.tab.evaluate((text) => window.holospace.devices.share(new TextEncoder().encode(text)), object);
      assert.deepEqual(shared.direct, []);
      assert.equal(shared.relay, true);
      await b.tab.waitForFunction((label) => window.holospace.devices.received.some((r) => r.label === label && r.via === "relay"), shared.label, { timeout: 30_000 });
      assert.ok(stub.log.filter((r) => r.method === "POST").length > posted, "the object went to the relay");
      const relayed = shared.label;
      assert.equal(await b.tab.evaluate((label) => window.holospace.devices.has(label), shared.label), true);
      // The relay saw no plaintext: opened as far as it can open them, its messages are sealed text alone, with no
      // signal, no object part and none of the object's bytes in the clear.
      const carried = stub.carried();
      assert.ok(carried.length > 0);
      for (const text of carried) {
        assert.doesNotMatch(text, /holospace\/(signal|sync)\/1|v=0|a=fingerprint/, "no signal or object part in the clear");
        assert.ok(!text.includes(Buffer.from(object).toString("base64url").slice(0, 24)) && !text.includes(object), "none of the object's bytes");
      }

      step("relay done");
      // 3. Relaying off: sharing is refused, and nothing reaches the relay. The second device is closed first, so
      // whatever reaches the relay from here is the first device's.
      const second = (await account(b.tab)).id;
      await b.context.close();
      step("second closed");
      // What was already on its way (the last signals of step 2) is let arrive first.
      for (let last = -1; last !== stub.log.length; ) { last = stub.log.length; await a.tab.waitForTimeout(1500); }
      const quiet = stub.log.length;
      const off = await a.tab.evaluate(() => window.holospace.devices.choose({ relay: null }).then((s) => s.relay));
      assert.equal(off, null);
      const refused = await a.tab.evaluate(() => window.holospace.devices.share(new TextEncoder().encode("never sent")).then(() => "sent", (error) => error.code));
      assert.equal(refused, "sync.off");
      await a.tab.evaluate(() => document.querySelector("prism-frame").appChannel(() => {}).then((c) => c.send({ probe: true })));
      await a.tab.waitForTimeout(1000);
      assert.deepEqual(stub.log.slice(quiet).filter((r) => r.method !== "WS"), [], "nothing reached the relay once it was off");
      assert.equal(await a.tab.evaluate(() => window.holospace.devices.setting().relay), null, "kept");
      step("off checked");
      // Kept in the store across a reload.
      await a.tab.reload();
      await a.tab.waitForFunction(() => window.holospace?.ready === true && window.holospace.devices, null, { timeout: 90_000 });
      // Only where the engine kept this context's storage across the reload: the object step 2 kept is the witness.
      if (await a.tab.evaluate((label) => window.holospace.devices.has(label), relayed)) {
        assert.deepEqual(await a.tab.evaluate(() => window.holospace.devices.setting()), { relay: null, ice: [], kept: "chosen" });
        assert.match(await a.tab.locator("#relay-now").textContent(), /Relaying is off/);
      } else t.diagnostic(`${name}: the context's storage was not kept across a reload, so the kept setting is not checked here`);
      if (a.errors.length + b.errors.length) t.diagnostic(JSON.stringify([...(a.errors.stacks ?? []), ...(b.errors.stacks ?? [])]));
      assert.deepEqual([...a.errors, ...b.errors], []);
      assert.equal(id, second);
    } catch (error) {
      t.diagnostic(`${name}: failed at: ${at}`);
      for (const d of pair) t.diagnostic(await d.tab.evaluate(() => JSON.stringify({ now: Date.now(), peers: window.holospace.devices.peers(), trail: window.holospace.devices.trail().slice(-60) })).catch(() => "a device's page could not be asked"));
      throw error;
    } finally {
      finished = true;
      await browser.close();
      stub.close();
    }
  });
}

test.after(() => server.close());
