// gethologram.ai/mcp's routing (route.mjs) with stand-ins for Cloudflare's containers, R2 and rate limiter. Each case
// names the defect it would catch.   node --test deploy/worker/route.test.mjs
// With LIVE=https://gethologram.ai it also asks the published site, which alone has Cloudflare in front of it.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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

// Every file the site publishes whose path begins with mcp, read from what publishes it: the shell's list, and the
// copies into _site/mcp* that the pages workflow makes. Gives [path on the site, file here].
const read = (path) => readFile(new URL(`../../${path}`, import.meta.url));
async function published() {
  const listed = String(await read("hosts/web/site-files.txt")).split(/\r?\n/).filter((line) => line.startsWith("mcp"));
  const copies = [...String(await read(".github/workflows/pages.yml")).matchAll(/\bcp (?:-r )?([^&|;\n]+?) _site\/(mcp[^\s/]*)\//g)];
  const copied = copies.flatMap(([, files, to]) => files.split(/\s+/).map((file) => [`/${to}/${file.split("/").pop()}`, `hosts/web/${file}`]));
  return [...listed.map((file) => [`/${file}`, `hosts/web/${file}`]), ...copied];
}

test("the Worker forwards Host gethologram.ai and names that host in x-forwarded-host", async () => {
  const w = world();
  await route(post("/mcp", list), w.env, w.container);
  assert.equal(w.calls[0].request.url, "https://gethologram.ai/mcp");
  assert.equal(new URL(w.calls[0].request.url).host, "gethologram.ai");
  assert.equal(w.calls[0].request.headers.get("x-forwarded-host"), "gethologram.ai");
});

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
  // Defects: what is not a token; a path past /mcp/<token>.
  assert.equal((await route(post("/mcp", list, { authorization: "Bearer nope" }), w.env, w.container)).status, 401);
  assert.equal((await route(post(`/mcp/${token}/x`, list), w.env, w.container)).status, 404);
});

test("the site's own files whose path begins with mcp come from the site, wake no container and carry no token", async () => {
  // Defect (found live, 2026-12-17): the Worker answered 404 for mcp-bridge/hologram-core.json, so agent.html could not
  // answer MCP 2026-07-28. Tests that serve the files without the Worker cannot see it.
  const w = world();
  const asked = [];
  const site = async (request) => { asked.push(request); return new Response("the site's", { status: 404 }); };
  const ask = (path, init) => route(new Request(`https://gethologram.ai${path}`, init), w.env, w.container, site);
  const paths = (await published()).map(([path]) => path);
  for (const path of ["/mcp-bridge/hologram-core.json", "/mcp-bridge/hologram-core.wasm", "/mcp-peer.mjs"]) assert.ok(paths.includes(path), `${path} is read from the published files`);
  for (const path of [...paths, "/mcpx", "/mcp-none?x=1"]) {
    const headers = { authorization: `Bearer ${"A".repeat(43)}`, cookie: "a=b", "x-hologram-agent": "f".repeat(64) };
    const answer = await ask(path, { headers });
    assert.equal(await answer.text(), "the site's", path);
    const sent = asked.at(-1);
    assert.equal(sent.url, `https://gethologram.ai${path}`);
    assert.equal(sent.redirect, "manual", "the Worker follows nothing");
    assert.deepEqual([...sent.headers.keys()], [], "nothing that names a caller leaves the Worker");
  }
  // Defects: a HEAD or a write sent as a GET, so the site cannot refuse the write; a caller's body passed on; /mcp itself
  // sent to the site.
  for (const method of ["HEAD", "POST"]) {
    await ask("/mcpx", { method, ...(method === "POST" ? { body: "{}" } : {}) });
    assert.equal(asked.at(-1).method, method);
    assert.equal(asked.at(-1).body, null);
  }
  const before = asked.length;
  assert.equal(w.calls.length, 0, "no container was woken");
  for (const path of ["/mcp", "/mcp/", "/mcp?x=1"]) await ask(path, { method: "POST", body: JSON.stringify(list) });
  assert.deepEqual(w.calls.map((c) => c.name), ["lobby", "lobby", "lobby"]);
  assert.equal(asked.length, before, "/mcp is the Worker's");
});

// The site and this Worker are published by two workflows at once, so each answer is given 15 minutes to become right.
test("live: those files arrive byte for byte, an unknown path is the site's 404, and /mcp answers", { skip: !process.env.LIVE, timeout: 20 * 60_000 }, async () => {
  const until = Date.now() + 15 * 60_000;
  const held = async (check) => {
    for (;;) {
      try { return await check(); } catch (e) { if (Date.now() > until) throw e; }
      await new Promise((done) => setTimeout(done, 20_000));
    }
  };
  const ask = (path, init = {}) => fetch(new URL(path, process.env.LIVE), { redirect: "manual", signal: AbortSignal.timeout(90_000), ...init });
  for (const [path, file] of await published()) await held(async () => {
    const answer = await ask(`${path}?at=${Date.now()}`);
    assert.equal(answer.status, 200, path); // a loop back into the Worker is an error status
    assert.ok(Buffer.from(await answer.arrayBuffer()).equals(await read(file)), `${path} is not the file published`);
  });
  await held(async () => {
    const answer = await ask(`/mcp-none-${Date.now()}`);
    assert.equal(answer.status, 404);
    assert.match(answer.headers.get("content-type") ?? "", /^text\/html/, "the 404 is the site's page, not the Worker's");
  });
  await held(async () => assert.equal((await ask("/mcp-peer.mjs", { method: "POST", body: "{}" })).status, 405, "the site refuses a write"));
  await held(async () => {
    const answer = await ask("/mcp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(list) });
    assert.equal(answer.status, 200);
    assert.ok((await answer.json()).result.tools.some((tool) => tool.name === "account"));
  });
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
