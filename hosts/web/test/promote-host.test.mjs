// Promote moves the branch base from the old listing and the promoted paths. The bridge refuses a forged Host.
// The Worker route is the production forwarding code: it names gethologram.ai as Host and as x-forwarded-host.
import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import test from "node:test";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { filesOf, openBranch, standingOf, treeLabelOf } from "../agent-branch.mjs";
import { mcpHandler } from "../mcp-bridge/hologram-mcp.mjs";
import { route } from "../../../deploy/worker/route.mjs";
import { kernels } from "./helpers.mjs";

const judged = (branch) => branch.judged("", async () => ({ status: 0, out: "{\"ok\":true}", err: "" }));
async function opened(session, save) {
  const live = createVfs();
  live.fs.mkdir("/workspace/app/src", { recursive: true });
  live.fs.writeFile("/workspace/prism.toml", "[application]\nname = \"kept\"\n");
  live.fs.writeFile("/workspace/app/src/Note.lex.tex", "old\n");
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session, save });
  return { live, store, branch, opened: branch.base };
}

test("promote moves the branch base, so diff is empty and a second promote is not a conflict", async () => {
  const { branch } = await opened("promote-base");
  await branch.write("app/src/Note.lex.tex", "\\begin{lexlean}{Note}\n\\end{lexlean}\n");
  await judged(branch);
  const first = await branch.promote({ grant: true });
  assert.equal(first.answer, "apply", JSON.stringify(first));
  assert.deepEqual(branch.diff(), []);
  const second = await branch.promote({ grant: true });
  assert.equal(second.answer, "apply", JSON.stringify(second));
});

test("promote of a deleted file moves the base, and a later read of base is the new label", async () => {
  const { live, store, branch, opened: before } = await opened("promote-del");
  await branch.remove("app/src/Note.lex.tex");
  await judged(branch);
  const done = await branch.promote({ grant: true });
  assert.equal(done.answer, "apply", JSON.stringify(done));
  assert.equal(live.fs.exists("/workspace/app/src/Note.lex.tex"), false);
  assert.deepEqual(branch.diff(), []);
  assert.notEqual(branch.base, before);
  assert.equal(branch.base, treeLabelOf(filesOf(live, "/workspace")).label);
  const point = await branch.checkpoint("after delete");
  const record = JSON.parse(new TextDecoder().decode(await store.getBlob(point.label)));
  assert.equal(record.base, branch.base);
});

test("promote with only part of the changes leaves the rest on the branch", async () => {
  const live = createVfs();
  live.fs.mkdir("/workspace", { recursive: true });
  live.fs.writeFile("/workspace/one.txt", "one\n");
  live.fs.writeFile("/workspace/two.txt", "two\n");
  const branch = await openBranch({ kernels, store: openStore(memoryBacking(new Map()), kernels), live, session: "promote-only" });
  branch.vfs.fs.writeFile("/workspace/one.txt", "one kept\n");
  branch.vfs.fs.writeFile("/workspace/two.txt", "two later\n");
  const part = await branch.promote({ grant: true, only: ["one.txt"] });
  assert.equal(part.answer, "apply", JSON.stringify(part));
  assert.equal(new TextDecoder().decode(live.fs.readFile("/workspace/one.txt")), "one kept\n");
  assert.equal(new TextDecoder().decode(live.fs.readFile("/workspace/two.txt")), "two\n");
  assert.deepEqual(branch.diff().map((c) => c.path), ["two.txt"]);
  const rest = await branch.promote({ grant: true });
  assert.equal(rest.answer, "apply", JSON.stringify(rest));
  assert.deepEqual(branch.diff(), []);
});

test("a person's edit between two promotes is still a conflict, including an edit during keep", async () => {
  const { live, branch } = await opened("promote-edit");
  await branch.write("app/src/Note.lex.tex", "first\n");
  await judged(branch);
  assert.equal((await branch.promote({ grant: true })).answer, "apply");
  live.fs.writeFile("/workspace/app/src/Note.lex.tex", "person\n");
  await branch.write("app/src/Note.lex.tex", "second\n");
  await judged(branch);
  const clash = await branch.promote({ grant: true });
  assert.equal(clash.answer, "conflict", JSON.stringify(clash));
  assert.equal(new TextDecoder().decode(live.fs.readFile("/workspace/app/src/Note.lex.tex")), "person\n");

  let gap = false;
  const hold = {};
  Object.assign(hold, await opened("promote-gap", async () => {
    if (gap) hold.live.fs.writeFile("/workspace/person.txt", "during keep\n");
  }));
  await hold.branch.write("app/src/Note.lex.tex", "promoted\n");
  await judged(hold.branch);
  gap = true;
  assert.equal((await hold.branch.promote({ grant: true })).answer, "apply");
  assert.equal(hold.live.fs.exists("/workspace/person.txt"), true);
  await hold.branch.write("app/src/Note.lex.tex", "again\n");
  await judged(hold.branch);
  const after = await hold.branch.promote({ grant: true });
  assert.equal(after.answer, "conflict", JSON.stringify(after));
});

test("undo after promote puts the base back, and another promote is not a conflict", async () => {
  const { live, branch } = await opened("promote-undo");
  await branch.write("app/src/Note.lex.tex", "promoted\n");
  await judged(branch);
  const done = await branch.promote({ grant: true });
  assert.equal(done.answer, "apply");
  const undone = await branch.undoPromote(done.undo, { as: standingOf(filesOf(live, "/workspace")) });
  assert.equal(undone.answer, "apply", JSON.stringify(undone));
  assert.equal(new TextDecoder().decode(live.fs.readFile("/workspace/app/src/Note.lex.tex")), "old\n");
  await judged(branch);
  const again = await branch.promote({ grant: true });
  assert.equal(again.answer, "apply", JSON.stringify(again));
  assert.equal(new TextDecoder().decode(live.fs.readFile("/workspace/app/src/Note.lex.tex")), "promoted\n");
});

const post = (port, body, headers = {}) => new Promise((resolve, reject) => {
  const req = request({ host: "127.0.0.1", port, path: "/mcp", method: "POST", headers: { "content-type": "application/json", host: `127.0.0.1:${port}`, ...headers } }, (res) => {
    let text = "";
    res.on("data", (c) => { text += c; });
    res.on("end", () => resolve({ status: res.statusCode, body: text ? JSON.parse(text) : null }));
  });
  req.on("error", reject);
  req.end(JSON.stringify(body));
});

test("the bridge admits the Host the Worker forwards, and refuses a forged Host and a forged Origin", async () => {
  const calls = [];
  const env = { PROFILES: { head: async () => ({}) } };
  const container = (name) => ({ fetch: async (forwarded) => { calls.push(forwarded); return new Response("ok"); } });
  const incoming = new Request("https://gethologram.ai/mcp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  });
  await route(incoming, env, container);
  const forwardedHost = new URL(calls[0].url).host;
  assert.equal(forwardedHost, "gethologram.ai");
  assert.equal(calls[0].headers.get("x-forwarded-host"), "gethologram.ai");

  const page = { mcp: async (m) => ({ jsonrpc: "2.0", id: m.id, result: { tools: [] } }) };
  const pool = { of: async () => page, lobby: async () => page, exists: async () => true };
  const server = createServer(mcpHandler({ pool, base: "https://gethologram.ai/mcp", hosts: ["gethologram.ai"] }));
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  try {
    const port = server.address().port;
    const list = { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} };
    const ok = await post(port, list, { host: forwardedHost, "x-forwarded-host": calls[0].headers.get("x-forwarded-host") });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    const forgedHost = await post(port, list, { host: "evil.example" });
    assert.equal(forgedHost.status, 403, JSON.stringify(forgedHost.body));
    assert.match(JSON.stringify(forgedHost.body), /invalid Host/);
    const forgedOrigin = await post(port, list, { host: "gethologram.ai", origin: "https://evil.example" });
    assert.equal(forgedOrigin.status, 403, JSON.stringify(forgedOrigin.body));
  } finally {
    server.closeAllConnections();
    await new Promise((ok) => server.close(ok));
  }
});
