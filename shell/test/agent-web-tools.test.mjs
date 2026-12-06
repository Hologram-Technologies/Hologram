// Q's hands on the Browser tab (agent-web-tools.mjs): open, read, rewrite, each decided by the drive word's table.
import assert from "node:assert/strict";
import test from "node:test";
import { withWebTools, WEB_TOOLS } from "../agent-web-tools.mjs";

function setup({ mode = "everything", granted = ["example.org"], tainted = false } = {}) {
  const asked = [];
  const session = { tainted };
  const base = { list: () => [{ name: "read_file" }], call: async (calls) => calls.map((c) => ({ id: c.id, name: c.name, answer: "ok", result: "theirs" })), taintBy: async () => { session.tainted = true; }, session };
  const web = {
    open: async (url) => { asked.push(["open", url]); return { url, title: "Example", label: "blake3:ab", page: "w2 heading: Example" }; },
    read: async () => ({ url: "https://example.org/", label: "blake3:ab", page: "w2 heading: Example" }),
    patch: async (patches) => { asked.push(["patch", patches]); return { rewrites: 1 }; },
  };
  const tools = withWebTools(base, { web, granted: () => granted, mode: () => mode });
  const caller = (allowed = "network", consent = []) => ({ allowed, scope: "all", consent: new Set(consent) });
  return { tools, asked, session, caller };
}

test("the three tools are listed beside the agent's own", () => {
  const { tools } = setup();
  assert.deepEqual(tools.list().map((t) => t.name), ["read_file", ...Object.keys(WEB_TOOLS)]);
});

test("a granted host is opened and read as untrusted, and reading taints the session", async () => {
  const { tools, asked, session, caller } = setup();
  const [open] = await tools.call([{ id: "a", name: "web.open", input: { url: "https://example.org/docs" } }], caller());
  assert.equal(open.answer, "ok");
  assert.equal(open.result.untrusted, true);
  assert.deepEqual(asked, [["open", "https://example.org/docs"]]);
  assert.equal(session.tainted, true);
  const [other] = await tools.call([{ id: "b", name: "read_file", input: {} }], caller());
  assert.equal(other.result, "theirs", "the agent's own tools still answer");
});

test("a host nobody granted is refused, saying how to grant it; after a read, a navigation asks", async () => {
  const { tools, caller } = setup();
  const [no] = await tools.call([{ id: "a", name: "web.open", input: { url: "evil.example.com" } }], caller());
  assert.equal(no.answer, "refuse");
  assert.match(no.result.why, /evil\.example\.com is not a host the person granted/);
  const tainted = setup({ tainted: true });
  const [ask] = await tainted.tools.call([{ id: "c", name: "web.open", input: { url: "https://example.org/" } }], tainted.caller());
  assert.equal(ask.answer, "ask");
  const [yes] = await tainted.tools.call([{ id: "c", name: "web.open", input: { url: "https://example.org/" } }], tainted.caller("network", ["c"]));
  assert.equal(yes.answer, "ok", "the person's yes runs it");
});

test("the person's limits come first: read-only cannot rewrite, write cannot reach the network, manual mode asks", async () => {
  const { tools, caller } = setup();
  assert.equal((await tools.call([{ id: "a", name: "web.patch", input: { patches: [] } }], caller("read")))[0].answer, "refuse");
  assert.equal((await tools.call([{ id: "b", name: "web.open", input: { url: "example.org" } }], caller("write")))[0].answer, "refuse");
  const manual = setup({ mode: "ask" });
  assert.equal((await manual.tools.call([{ id: "c", name: "web.read", input: {} }], manual.caller()))[0].answer, "ask");
  const [patched] = await setup().tools.call([{ id: "d", name: "web.patch", input: { patches: [{ remove: "w9" }] } }], caller("write"));
  assert.deepEqual(patched.result, { rewrites: 1 });
});

test("browser_snapshot, browser_click and browser_type: Playwright's names, the screen in front, a link followed only where granted", async () => {
  const acted = [];
  const hands = {
    snapshot: async () => ({ snapshot: "blake3:s1", kind: "web page", yaml: '- link "Docs" [url=https://example.org/docs] [ref=w3]\n- link "Away" [url=https://evil.example.com/] [ref=w4]\n- textbox "Search" [ref=w5]' }),
    act: async (a) => { acted.push(a); return { done: true, snapshot: "blake3:s2" }; },
  };
  const session = { tainted: false };
  const base = { list: () => [], call: async () => [], taintBy: async () => { session.tainted = true; }, session };
  const tools = withWebTools(base, { web: {}, hands, granted: () => ["example.org"], mode: () => "everything" });
  const caller = { allowed: "network", scope: "all", consent: new Set() };
  const [seen] = await tools.call([{ id: "a", name: "browser_snapshot", input: {} }], caller);
  assert.equal(seen.result.untrusted, true, "a web page's text is untrusted");
  assert.equal(session.tainted, true);
  session.tainted = false;
  const [docs] = await tools.call([{ id: "b", name: "browser_click", input: { snapshot: "blake3:s1", ref: "w3" } }], caller);
  assert.equal(docs.answer, "ok");
  const [away] = await tools.call([{ id: "c", name: "browser_click", input: { snapshot: "blake3:s1", ref: "w4" } }], caller);
  assert.equal(away.answer, "refuse", "a link to a host nobody granted is not followed");
  const [typed] = await tools.call([{ id: "d", name: "browser_type", input: { snapshot: "blake3:s1", ref: "w5", text: "lean" } }], caller);
  assert.equal(typed.result.snapshot, "blake3:s2");
  assert.deepEqual(acted, [{ snapshot: "blake3:s1", ref: "w3", act: "click", value: undefined }, { snapshot: "blake3:s1", ref: "w5", act: "type", value: "lean" }]);
});
