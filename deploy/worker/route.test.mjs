// gethologram.ai/mcp's routing (route.mjs) with stand-ins for Cloudflare's containers, R2 and rate limiter. Each case
// names the defect it would catch.   node --test deploy/worker/route.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { PROFILE, hashOf, restoreIfMissing, route } from "./route.mjs";

function world({ kept = [], limit = Infinity } = {}) {
  const calls = [];
  const profiles = new Set(kept);
  let made = 0;
  const env = {
    PROFILES: { head: async (key) => (profiles.has(key) ? { key } : null) },
    CREATES: { limit: async () => ({ success: ++made <= limit }) },
  };
  const container = (name) => ({ fetch: async (request) => { calls.push({ name, request, body: await request.text() }); return Response.json({ jsonrpc: "2.0", id: 1, result: { from: name } }); } });
  return { env, calls, container, keep: (hash) => profiles.add(PROFILE(hash)) };
}
const post = (path, message, headers = {}) => new Request(`https://gethologram.ai${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(message) });
const create = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "account", arguments: { action: "create" } } };
const list = { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} };

test("no token: discovery goes to the lobby; a new account gets its own container, named by the hash of a token the Worker makes", async () => {
  const w = world();
  await route(post("/mcp", list), w.env, w.container);
  assert.equal(w.calls[0].name, "lobby");
  assert.equal(w.calls[0].request.headers.get("x-hologram-agent"), null);
  await route(post("/mcp", create), w.env, w.container);
  const issued = w.calls[1].request.headers.get("x-hologram-issue");
  assert.match(issued, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(w.calls[1].name, await hashOf(issued));
  assert.equal(w.calls[1].request.headers.get("x-hologram-agent"), w.calls[1].name);
  assert.equal(JSON.parse(w.calls[1].body).params.name, "account", "the body reaches the container whole");
});

test("a token: by header or in the address, to its own container, and only when its profile is kept", async () => {
  const token = "A".repeat(42) + "b";
  const hash = await hashOf(token);
  const w = world();
  // Defect: waking a container for a token no account has.
  assert.equal((await route(post("/mcp", list, { authorization: `Bearer ${token}` }), w.env, w.container)).status, 401);
  assert.equal(w.calls.length, 0);
  w.keep(hash);
  await route(post("/mcp", list, { authorization: `Bearer ${token}` }), w.env, w.container);
  await route(post(`/mcp/${token}`, list), w.env, w.container);
  assert.deepEqual(w.calls.map((c) => c.name), [hash, hash]);
  // Defects: what is not a token; a path past /mcp/<token>; another path of the site.
  assert.equal((await route(post("/mcp", list, { authorization: "Bearer nope" }), w.env, w.container)).status, 401);
  assert.equal((await route(post(`/mcp/${token}/x`, list), w.env, w.container)).status, 404);
  assert.equal((await route(post("/agent.html", list), w.env, w.container)).status, 404);
});

test("a caller cannot speak for the Worker: x-hologram- headers from the request never reach a container", async () => {
  const w = world();
  const token = "C".repeat(43);
  await route(post("/mcp", create, { "x-hologram-issue": token, "x-hologram-agent": "f".repeat(64) }), w.env, w.container);
  assert.notEqual(w.calls[0].request.headers.get("x-hologram-issue"), token, "the token is the Worker's, not the caller's");
  assert.notEqual(w.calls[0].name, "f".repeat(64));
  await route(post("/mcp", list, { "x-hologram-agent": "f".repeat(64) }), w.env, w.container);
  assert.equal(w.calls[1].name, "lobby");
  assert.equal(w.calls[1].request.headers.get("x-hologram-agent"), null);
});

test("new accounts are limited per address", async () => {
  const w = world({ limit: 2 });
  for (let i = 0; i < 2; i += 1) assert.equal((await route(post("/mcp", create), w.env, w.container)).status, 200);
  const third = await route(post("/mcp", create), w.env, w.container);
  assert.equal(third.status, 429);
  assert.equal(w.calls.length, 2, "no container is started for a refused account");
});

// A container that holds an agent's profile on its disk, or not, as hologram-mcp answers /_hologram/profile/<hash>.
function containerDisk() {
  const disk = new Map();
  const asked = [];
  const ask = async (request) => {
    const hash = new URL(request.url).pathname.split("/").pop();
    asked.push(request.method);
    if (request.method === "HEAD") return new Response(null, { status: disk.has(hash) ? 200 : 404 });
    if (request.method === "PUT") { disk.set(hash, new Uint8Array(await request.arrayBuffer())); return new Response(null, { status: 204 }); }
    return new Response(null, { status: 405 });
  };
  return { disk, asked, ask, restart: () => disk.clear() };
}

test("a container that restarted unseen gets the agent's profile back; one that holds it is left alone", async () => {
  const hash = "a".repeat(64);
  const kept = new Map([[PROFILE(hash), new Uint8Array([1, 2, 3])]]);
  const profiles = { get: async (key) => (kept.has(key) ? { body: new Blob([kept.get(key)]).stream() } : null) };
  const c = containerDisk();
  assert.equal(await restoreIfMissing(hash, c.ask, profiles), "restored");
  assert.deepEqual([...c.disk.get(hash)], [1, 2, 3]);
  assert.equal(await restoreIfMissing(hash, c.ask, profiles), "held");
  // Defect (found live, 2026-12-06): a flag said "restored" after the container had ended and started again empty,
  // so the account was refused after its container slept. The container is asked each time.
  c.restart();
  assert.equal(await restoreIfMissing(hash, c.ask, profiles), "restored");
  assert.ok(c.disk.has(hash));
  // An account being made has no copy kept yet: nothing is put.
  const fresh = containerDisk();
  assert.equal(await restoreIfMissing("b".repeat(64), fresh.ask, profiles), "new");
  assert.deepEqual(fresh.asked, ["HEAD"]);
});
