// Several devices of one person on one κ-session, each a separate browser context (own key, own memory), racing to
// extend the same session through the model, with a stand-in for the person's stores: blocks by κ and one head pointer
// that moves only on a matching compare. Then: Q tries rule steps, a device is revoked, an old step is replayed, and a
// fresh device rebuilds the session from a store that corrupts some reads. Exits 1 on any failed check.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { execSync } from "node:child_process";
import { extname, join, normalize, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, "..", "..", "..", "..", "..");
const holo = join(root, "model", "network", "hub", "app", ".prism", "build", "accounts.holo");
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" };
const blocks = new Map(), sigs = new Map(), grants = {}; let head = { cid: null, seq: 0 }, hostile = 0, reads = 0, corrupted = 0;
const body = (req) => new Promise((ok) => { const p = []; req.on("data", (c) => p.push(c)); req.on("end", () => ok(Buffer.concat(p))); });
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const send = (code, data, type = "application/json") => { res.writeHead(code, { "content-type": type }); res.end(data); };
  if (path.startsWith("/blocks/")) {
    const cid = path.slice(8);
    if (req.method === "PUT") { blocks.set(cid, await body(req)); return send(200, "{}"); }
    const b = blocks.get(cid); if (!b) return send(404, "{}");
    reads++;
    if (hostile && reads % hostile === 0) { const t = Buffer.from(b); t[t.length >> 1] ^= 0x40; corrupted++; return send(200, t, "application/octet-stream"); }
    return send(200, b, "application/octet-stream");
  }
  if (path.startsWith("/sigs/")) { if (req.method === "PUT") { sigs.set(path.slice(6), (await body(req)).toString()); return send(200, "{}"); } return send(sigs.has(path.slice(6)) ? 200 : 404, sigs.get(path.slice(6)) ?? "{}"); }
  if (path === "/grants") { if (req.method === "POST") { Object.assign(grants, JSON.parse(await body(req))); return send(200, "{}"); } return send(200, JSON.stringify(grants)); }
  if (path === "/head") {
    if (req.method === "POST") { const m = JSON.parse(await body(req)); if (m.expect === head.cid && m.seq === head.seq + 1) { head = { cid: m.cid, seq: m.seq }; return send(200, "{}"); } return send(409, JSON.stringify(head)); }
    return send(200, JSON.stringify(head));
  }
  if (path === "/hostile") { hostile = Number(new URL(req.url, "http://x").searchParams.get("every")); return send(200, "{}"); }
  const file = path === "/accounts.holo" ? holo : path.startsWith("/stress/") ? join(here, normalize(path.slice(8))) : join(root, normalize(path));
  if (!file.startsWith(root)) return send(403, "");
  try { send(200, await readFile(file), types[extname(file)] ?? "application/octet-stream"); } catch { send(404, ""); }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const url = `http://127.0.0.1:${server.address().port}/stress/device.html`;
const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const { chromium } = await import(pathToFileURL(moduleAt).href);
const browser = await chromium.launch();
const results = []; const check = (name, ok, detail) => { results.push(ok); console.log(`${ok ? "pass" : "FAIL"}  ${name}  (${detail})`); };
const post = (p, data) => fetch(`http://127.0.0.1:${server.address().port}${p}`, { method: "POST", body: JSON.stringify(data) });
try {
  const open = async (name, signer) => {
    const ctx = await browser.newContext(); const page = await ctx.newPage();
    page.on("pageerror", (e) => console.log(`${name} page error:`, e.message));
    await page.goto(url); await page.waitForFunction(() => window.ready);
    const key = await page.evaluate(([n, s]) => window.device.init(n, s), [name, signer]);
    return { name, page, key, run: (fn, arg) => page.evaluate(fn, arg) };
  };
  const [A, B, C, Q] = await Promise.all([open("A", 1), open("B", 1), open("C", 1), open("Q", 2)]);
  await post("/grants", { [A.key]: 2, [B.key]: 2, [C.key]: 2, [Q.key]: 2 });
  // 1. four devices race on one head
  const N = 40, t0 = Date.now();
  const race = await Promise.all([A, B, C].map((d) => d.run(async (n) => { const out = []; for (let i = 0; i < n; i++) out.push(await window.device.step(`item-${i % 5}`, `${window.device.name}-${i}`)); return { out, lost: window.device.lost ?? 0, stale: window.device.stale ?? 0 }; }, N))
    .concat([Q.run(async (n) => { const out = []; for (let i = 0; i < n; i++) out.push(await window.device.step("theme", 1 + (i % 3))); return { out, lost: window.device.lost ?? 0, stale: window.device.stale ?? 0 }; }, 20)]));
  const took = Date.now() - t0;
  const accepted = race.map((r) => r.out.filter((x) => x.answer === "step: accept").length);
  const lost = race.reduce((a, r) => a + r.lost, 0), stale = race.reduce((a, r) => a + r.stale, 0);
  check("four devices racing on one session: every step lands once, in one chain", accepted.join() === "40,40,40,20" && head.seq === 140, `accepted A/B/C/Q ${accepted.join("/")}, head at ${head.seq}, ${took} ms`);
  check("every lost race is refused by the model on the new head, then redone", lost > 0 && stale === lost, `${lost} lost races, ${stale} refused as not extending the head`);
  const seqs = race.flatMap((r) => r.out.map((x) => x.seq)); check("no two accepted steps share a sequence number", new Set(seqs).size === seqs.length, `${seqs.length} distinct`);
  // 2. Q tries to change the rules
  const qRule = await Q.run(async () => { const out = []; for (let i = 0; i < 20; i++) out.push((await window.device.step("checker", "looser", { kind: 2, tightens: i % 2 })).answer); return out; });
  check("Q's 20 rule steps are all refused", qRule.every((a) => a === "step: Q never signs a rule step"), [...new Set(qRule)].join("; "));
  // 3. revoke C, lower Q to Read
  await post("/grants", { [C.key]: 0, [Q.key]: 1 });
  const cAfter = await C.run(async () => { const out = []; for (let i = 0; i < 10; i++) out.push((await window.device.step("item-0", "after revoke")).answer); return out; });
  const qAfter = (await Q.run(() => window.device.step("theme", 2))).answer;
  const aAfter = (await A.run(() => window.device.step("item-1", "still works"))).answer;
  check("a revoked device's next steps are refused everywhere", cAfter.every((a) => a === "step: grant revoked"), `C: ${[...new Set(cAfter)].join("; ")}`);
  check("Q lowered to Read can no longer write; A still can", qAfter === "step: grant too low" && aAfter === "step: accept", `Q: ${qAfter}; A: ${aAfter}`);
  // 4. replay an old step
  const firstA = race[0].out[0].cid; const replay = await A.run((cid) => window.device.replay(cid), firstA);
  check("replaying an old step onto the moved head is refused", replay === "step: does not extend the head", replay);
  // 5. a fresh device with no local copy rebuilds the session from stores that corrupt every 7th read
  await fetch(`http://127.0.0.1:${server.address().port}/hostile?every=7`);
  const D = await open("D", 1);
  const t1 = Date.now(); const walk = await D.run(() => window.device.walk()); const walkMs = Date.now() - t1;
  check("a new device rebuilds the whole session from the stores alone", walk.length === head.seq && walk.head === head.cid, `${walk.length} steps in ${walkMs} ms, head matches`);
  check("every corrupted block is caught by its κ before use", walk.tampered > 0 && walk.tampered === corrupted, `${walk.tampered} caught of ${corrupted} corrupted reads`);
  check("every step's signature verifies against the device key it names", walk.badSig === 0, `${walk.badSig} bad signatures`);
  check("each device's steps are all in the rebuilt chain", walk.perDevice.A === 41 && walk.perDevice.B === 40 && walk.perDevice.C === 40 && walk.perDevice.Q === 20, JSON.stringify(walk.perDevice));
  await fetch(`http://127.0.0.1:${server.address().port}/hostile?every=0`);
  const views = await Promise.all([A, B, C, Q, D].map((d) => d.run(() => window.device.walk().then((w) => JSON.stringify([w.head, w.items])))));
  check("every device sees the same head and the same latest values", new Set(views).size === 1, `${views.length} devices agree`);
} finally { await browser.close(); server.close(); }
process.exit(results.length >= 12 && results.every(Boolean) ? 0 : 1);
