// Q's hands on the Browser tab (agent-web-tools.mjs): open, read, rewrite, each decided by the drive word's table.
import assert from "node:assert/strict";
import test from "node:test";
import { briefOf, withWebTools, WEB_TOOLS } from "../agent-web-tools.mjs";

function setup({ mode = "everything", granted = ["example.org"], tainted = false } = {}) {
  const asked = [];
  const session = { tainted };
  const base = { list: () => [{ name: "read_file" }], call: async (calls) => calls.map((c) => ({ id: c.id, name: c.name, answer: "ok", result: "theirs" })), taintBy: async () => { session.tainted = true; }, session };
  const web = {
    open: async (url, o = {}) => { const host = String(url).replace(/^https?:\/\//, "").split("/")[0]; asked.push(["open", url, o.pub?.(host) === true]); const to = /^https?:/.test(url) ? url : `https://${url}/`; return { url: to, title: "Example", label: "blake3:ab", page: "w2 heading: Example" }; },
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
  assert.deepEqual(asked, [["open", "https://example.org/docs", false]], "a granted site is not a public read");
  assert.equal(session.tainted, true);
  const [other] = await tools.call([{ id: "b", name: "read_file", input: {} }], caller());
  assert.equal(other.result, "theirs", "the agent's own tools still answer");
});

test("below Own a host nobody granted is refused, saying how to grant it; after a read, a navigation asks", async () => {
  const { tools, caller } = setup({ mode: "auto" });
  const [no] = await tools.call([{ id: "a", name: "web.open", input: { url: "evil.example.com" } }], caller());
  assert.equal(no.answer, "refuse");
  assert.match(no.result.why, /evil\.example\.com is not a host the person granted/);
  const tainted = setup({ mode: "auto", tainted: true });
  const [ask] = await tainted.tools.call([{ id: "c", name: "web.open", input: { url: "https://example.org/" } }], tainted.caller());
  assert.equal(ask.answer, "ask");
  const [yes] = await tainted.tools.call([{ id: "c", name: "web.open", input: { url: "https://example.org/" } }], tainted.caller("network", ["c"]));
  assert.equal(yes.answer, "ok", "the person's yes runs it");
});

test("at Own a host nobody granted is a public read: opened with none of the person's sign-ins; after untrusted text it asks", async () => {
  const own = setup({ mode: "everything" });
  const [go] = await own.tools.call([{ id: "a", name: "web.open", input: { url: "elsewhere.example" } }], own.caller());
  assert.equal(go.answer, "ok");
  assert.equal(go.result.untrusted, true);
  assert.deepEqual(own.asked, [["open", "elsewhere.example", true]], "read as a public read, not through the person's view");
  assert.equal(own.session.tainted, true);
  const [ask] = await own.tools.call([{ id: "b", name: "web.open", input: { url: "another.example" } }], own.caller());
  assert.equal(ask.answer, "ask", "an open of a site not granted, after untrusted text, is the person's to allow");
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

test("browser_snapshot, browser_click and browser_type: Playwright's names, the screen in front, below Own a link followed only where granted", async () => {
  const acted = [];
  const hands = {
    snapshot: async () => ({ snapshot: "blake3:s1", kind: "web page", yaml: '- link "Docs" [url=https://example.org/docs] [ref=w3]\n- link "Away" [url=https://evil.example.com/] [ref=w4]\n- textbox "Search" [ref=w5]' }),
    act: async (a) => { acted.push(a); return { done: true, snapshot: "blake3:s2" }; },
  };
  const session = { tainted: false };
  const base = { list: () => [], call: async () => [], taintBy: async () => { session.tainted = true; }, session };
  const tools = withWebTools(base, { web: {}, hands, granted: () => ["example.org"], mode: () => "auto" });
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
  // At Own a link to a site not granted is followed as a public read (a click on the granted page it is on)
  const own = withWebTools(base, { web: {}, hands, granted: () => ["example.org"], mode: () => "everything" });
  session.tainted = false;
  const [away2] = await own.call([{ id: "e", name: "browser_click", input: { snapshot: "blake3:s1", ref: "w4" } }], caller);
  assert.equal(away2.answer, "ok", "at Own a link to a site not granted is followed");
});

// web.ask: the names page in the Browser tab, asked as the person would ask it.
const PAGE = { ok: true, kind: "page", kappa: "blake3:aa", title: "tide pool", parts: [{ name: "https://en.wikipedia.org/w/x", kappa: "blake3:bb", view: "feed", type: "feed", place: "lead" }],
  linked: { "@type": "CollectionPage", hasPart: [{ name: "Wikipedia", itemListElement: [{ item: { name: "Tide pool", url: "https://en.wikipedia.org/wiki/Tide_pool", description: `A pool  left by\nthe tide. ${"x".repeat(400)}`, identifier: ["sha256:01", "blake3:cc"] } }] }] } };
function asking(answer, options = {}) {
  const asked = [];
  const session = { tainted: options.tainted === true };
  const base = { list: () => [], call: async () => [], taintBy: async () => { session.tainted = true; }, session };
  const tools = withWebTools(base, { web: {}, names: options.none ? null : async (text) => { asked.push(text); return answer; }, mode: () => options.mode ?? "everything" });
  const caller = (allowed = "network", consent = []) => ({ allowed, scope: "all", consent: new Set(consent) });
  return { tools, asked, session, caller };
}

test("web.ask gives the page the person sees as data: its κ, its parts and the things it lists, marked untrusted", async () => {
  const { tools, asked, session, caller } = asking(PAGE);
  const [said] = await tools.call([{ id: "a", name: "web.ask", input: { text: "tide pool" } }], caller());
  assert.equal(said.answer, "ok");
  assert.deepEqual(asked, ["tide pool"]);
  assert.equal(said.result.untrusted, true);
  assert.deepEqual([said.result.page, said.result.title, said.result.listed], ["blake3:aa", "tide pool", 1]);
  assert.deepEqual(said.result.parts, [{ name: "https://en.wikipedia.org/w/x", kappa: "blake3:bb", view: "feed" }]);
  const [thing] = said.result.things;
  assert.deepEqual([thing.from, thing.name, thing.url, thing.kappa], ["Wikipedia", "Tide pool", "https://en.wikipedia.org/wiki/Tide_pool", "blake3:cc"]);
  assert.ok(thing.text.startsWith("A pool left by the tide.") && thing.text.length <= 240);
  assert.equal(session.tainted, true, "what the web said taints the session");
});

test("web.ask says a refusal as a refusal, a site as opened, a name by its κ", async () => {
  const call = async (answer) => { const { tools, caller } = asking(answer); return (await tools.call([{ id: "a", name: "web.ask", input: { text: "x" } }], caller()))[0].result; };
  assert.deepEqual(await call({ ok: false, error: { code: "name.host", message: "not admitted" } }), { error: "name.host", message: "not admitted" });
  assert.equal((await call({ ok: true, kind: "site", url: "https://example.org/" })).opened, "https://example.org/");
  assert.deepEqual((await call({ ok: true, kind: "name", kappa: "blake3:dd", answer: "fixed", from: "network", binding: { object: { name: "pkg:npm/left-pad@1.3.0" } } })).name, "pkg:npm/left-pad@1.3.0");
  assert.equal(briefOf(null).error, "names.failed");
});

test("web.ask reaches the network: refused to a caller that may only read or write, asked first in a tainted session or a manual mode, and plain where no Browser tab is", async () => {
  const one = asking(PAGE);
  assert.equal((await one.tools.call([{ id: "a", name: "web.ask", input: { text: "x" } }], one.caller("write")))[0].answer, "refuse");
  const tainted = asking(PAGE, { tainted: true });
  assert.equal((await tainted.tools.call([{ id: "a", name: "web.ask", input: { text: "x" } }], tainted.caller()))[0].answer, "ask");
  assert.equal((await tainted.tools.call([{ id: "a", name: "web.ask", input: { text: "x" } }], tainted.caller("network", ["a"])))[0].answer, "ok");
  const manual = asking(PAGE, { mode: "ask" });
  assert.equal((await manual.tools.call([{ id: "a", name: "web.ask", input: { text: "x" } }], manual.caller()))[0].answer, "ask");
  assert.deepEqual(manual.asked, [], "nothing is asked before the person says yes");
  const none = asking(PAGE, { none: true });
  assert.equal((await none.tools.call([{ id: "a", name: "web.ask", input: { text: "x" } }], none.caller()))[0].result.error, "names.none");
});

// Hologram's Browser decides each action too (browser-act.mjs, BROWSER-01 to -09).
test("the Browser's rules: an old snapshot is taken again, a site not granted is refused, untrusted text asks first", async () => {
  const acted = [];
  let where = "https://example.org/docs";
  const hands = {
    snapshot: async () => ({ snapshot: "blake3:now", kind: "web page", where, yaml: '- textbox "Search" [ref=w5]\n- button "Go" [ref=w6]' }),
    act: async (a) => { acted.push(a); return { done: true, snapshot: "blake3:after" }; },
  };
  const session = { tainted: false };
  const base = { list: () => [], call: async () => [], taintBy: async () => { session.tainted = true; }, session };
  const tools = withWebTools(base, { web: { read: async () => ({ url: where, page: "w1 text" }) }, hands, granted: () => ["example.org"], mode: () => "auto" });
  const caller = (consent = []) => ({ allowed: "network", scope: "all", consent: new Set(consent) });

  const [old] = await tools.call([{ id: "a", name: "browser_click", input: { snapshot: "blake3:before", ref: "w6" } }], caller());
  assert.equal(old.answer, "refuse");
  assert.match(old.result.why, /take a new one with browser_snapshot/);
  const [clean] = await tools.call([{ id: "b", name: "browser_click", input: { snapshot: "blake3:now", ref: "w6" } }], caller());
  assert.equal(clean.answer, "ok", "a current snapshot on a granted site, nothing untrusted read: it goes");

  await tools.call([{ id: "c", name: "browser_snapshot", input: {} }], caller());
  assert.equal(session.tainted, true);
  const [ask] = await tools.call([{ id: "d", name: "browser_type", input: { snapshot: "blake3:now", ref: "w5", text: "lean" } }], caller());
  assert.equal(ask.answer, "ask", "after untrusted text, an action is put to the person");
  const [yes] = await tools.call([{ id: "d", name: "browser_type", input: { snapshot: "blake3:now", ref: "w5", text: "lean" } }], caller(["d"]));
  assert.equal(yes.answer, "ok", "their yes runs it");

  where = "https://elsewhere.example.net/";
  const [snap] = await tools.call([{ id: "e", name: "browser_snapshot", input: {} }], caller());
  const [read] = await tools.call([{ id: "f", name: "web.read", input: {} }], caller());
  const [click] = await tools.call([{ id: "g", name: "browser_click", input: { snapshot: "blake3:now", ref: "w6" } }], caller(["g"]));
  assert.deepEqual([snap.answer, read.answer, click.answer], ["refuse", "refuse", "refuse"], "a site not granted: not read, not acted on, even with a yes");
  assert.equal(acted.length, 2);
});

test("an open of a granted site that lands on another site is refused, and its text is not given back", async () => {
  const session = { tainted: false };
  const base = { list: () => [], call: async () => [], taintBy: async () => { session.tainted = true; }, session };
  const web = { open: async () => ({ url: "https://elsewhere.example.net/landing", label: "blake3:cc", page: "w1 secret text" }) };
  const tools = withWebTools(base, { web, granted: () => ["example.org"], mode: () => "auto" });
  const [r] = await tools.call([{ id: "a", name: "web.open", input: { url: "https://example.org/go" } }], { allowed: "network", scope: "all", consent: new Set() });
  assert.equal(r.answer, "refuse");
  assert.equal(JSON.stringify(r).includes("secret text"), false);
});

test("an open that lands on plain http, or names no web address, is refused with no text back", async () => {
  for (const landed of ["http://example.org/", "about:blank", "", null]) {
    const session = { tainted: false };
    const base = { list: () => [], call: async () => [], taintBy: async () => { session.tainted = true; }, session };
    const web = { open: async () => ({ url: landed, label: "blake3:cc", page: "w1 secret text" }) };
    const tools = withWebTools(base, { web, granted: () => ["example.org"], mode: () => "auto" });
    const [r] = await tools.call([{ id: "a", name: "web.open", input: { url: "https://example.org/" } }], { allowed: "network", scope: "all", consent: new Set() });
    assert.equal(r.answer, "refuse", String(landed));
    assert.equal(JSON.stringify(r).includes("secret text"), false);
  }
});

test("a paired caller is judged in its own run mode: at Own with asking off a read goes with no card; a caller with none uses the page's", async () => {
  const manual = setup({ mode: "ask" });
  const own = { allowed: "network", scope: "all", consent: new Set(), mode: "everything" };
  assert.equal((await manual.tools.call([{ id: "a", name: "web.read", input: {} }], own))[0].answer, "ok");
  assert.equal((await manual.tools.call([{ id: "b", name: "web.read", input: {} }], { ...own, mode: undefined }))[0].answer, "ask");
  assert.equal((await manual.tools.call([{ id: "c", name: "web.read", input: {} }], { ...own, mode: "nonsense" }))[0].answer, "ask");
  // a host nobody granted, after those reads: at Own it is the person's to allow; below Own it is refused
  assert.equal((await manual.tools.call([{ id: "d", name: "web.open", input: { url: "elsewhere.example" } }], own))[0].answer, "ask");
  assert.equal((await manual.tools.call([{ id: "e", name: "web.open", input: { url: "elsewhere.example" } }], { ...own, mode: "auto" }))[0].answer, "refuse");
});
