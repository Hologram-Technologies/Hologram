// Q on the web with no model: a page Q opens has each redirect judged before it is followed (web-page.mjs webFetch's
// hop), and the phrases that follow a link by its words, read a page by its parts, and go back and forward reach the
// web tools that do it (agent-phrases.mjs, agent-web-tools.mjs), each judged as an agent's act.
import assert from "node:assert/strict";
import test from "node:test";
import { webFetch } from "../web-page.mjs";
import { withWebTools, pressablesOf, partsOf } from "../agent-web-tools.mjs";
import { phraseBook, phraseRecord } from "../agent-phrases.mjs";

// A stand-in web: each address answers a page or a move, and every request is written down.
function web(routes) {
  const asked = [];
  const fetch = async (url, init) => {
    asked.push(new URL(url).host);
    const r = routes[url];
    if (!r) return new Response("no", { status: 404 });
    if (r.opaque) return { type: "opaqueredirect", status: 0, headers: new Headers(), arrayBuffer: async () => new ArrayBuffer(0) };
    if (r.to) {
      if (init.redirect === "follow") return fetch(new URL(r.to, url).href, init);
      return new Response(null, { status: 302, headers: { location: r.to } });
    }
    return new Response(r.page, { status: 200, headers: { "content-type": "text/html" } });
  };
  return { fetch, asked };
}
const granted = (...hosts) => (h) => hosts.includes(h);
const code = async (p) => { try { await p; return "none"; } catch (e) { return e.code; } };

test("a page Q opens is not followed to a host the person did not grant: no request reaches it", async () => {
  const w = web({ "https://a.org/": { to: "https://evil.example/x" }, "https://evil.example/x": { page: "secret" } });
  assert.equal(await code(webFetch("https://a.org/", { fetch: w.fetch, hop: granted("a.org") })), "web.redirect");
  assert.deepEqual(w.asked, ["a.org"]);
});

test("a move inside granted hosts is followed, hop by hop, and the page says where it landed", async () => {
  const w = web({ "https://a.org/": { to: "/home" }, "https://a.org/home": { to: "https://www.a.org/" }, "https://www.a.org/": { page: "<p>hi</p>" } });
  const got = await webFetch("https://a.org/", { fetch: w.fetch, hop: granted("a.org", "www.a.org") });
  assert.equal(got.url, "https://www.a.org/");
  assert.equal(got.hops, 2);
  assert.deepEqual(w.asked, ["a.org", "a.org", "www.a.org"]);
});

test("a move to plain http, off the web, or past five hops is refused; a hidden move is refused too", async () => {
  const down = web({ "https://a.org/": { to: "http://a.org/" } });
  assert.equal(await code(webFetch("https://a.org/", { fetch: down.fetch, hop: granted("a.org") })), "web.redirect");
  const off = web({ "https://a.org/": { to: "file:///etc/passwd" } });
  assert.equal(await code(webFetch("https://a.org/", { fetch: off.fetch, hop: granted("a.org") })), "web.redirect");
  const loop = web({ "https://a.org/": { to: "https://a.org/" } });
  assert.equal(await code(webFetch("https://a.org/", { fetch: loop.fetch, hop: granted("a.org") })), "web.redirect");
  assert.equal(loop.asked.length, 6);
  const hidden = web({ "https://a.org/": { opaque: true } });
  assert.equal(await code(webFetch("https://a.org/", { fetch: hidden.fetch, hop: granted("a.org") })), "web.redirect");
});

test("the person's own browsing still follows moves as a browser does", async () => {
  const w = web({ "https://a.org/": { to: "https://b.org/" }, "https://b.org/": { page: "<p>b</p>" } });
  const got = await webFetch("https://a.org/", { fetch: w.fetch });
  assert.equal(new TextDecoder().decode(got.bytes), "<p>b</p>");
});

// The tools, on stand-in hands: a snapshot with two links and a button, and a page with three parts.
const YAML = '- heading "Docs"\n- link "Sign in" [url=https://a.org/login] [ref=e3]\n- button "Search" [ref=e7]\n- link "About us" [url=https://a.org/about] [ref=e9]\n- link "About the team" [url=https://b.org/team] [ref=e11]';
const PAGE = "w0 heading: Docs\nw1 text: Start here. Then more.\nw2 subheading: Install\nw3 text: Run the installer.\nw4 subheading: Use\nw5 text: Open it.";
function setup({ grantedHosts = ["a.org"], tainted = false, at = "https://a.org/", mode = "auto" } = {}) {
  const did = [];
  const session = { tainted };
  const base = { list: () => [], call: async () => [], taintBy: async () => { session.tainted = true; }, session };
  const pageWeb = {
    open: async (url, o) => { did.push(["open", url, typeof o?.hop]); return { url, page: PAGE }; },
    read: async () => ({ url: at, page: PAGE }),
    back: async () => { did.push(["back"]); return { url: at, page: PAGE }; },
    forward: async () => { did.push(["forward"]); return { url: at, page: PAGE }; },
    patch: async () => ({}),
  };
  const hands = { snapshot: async () => ({ where: at, snapshot: "s1", yaml: YAML, kind: "web page" }), act: async (a) => { did.push(["act", a.act, a.ref, a.snapshot]); return { done: true }; } };
  const tools = withWebTools(base, { web: pageWeb, hands, granted: () => grantedHosts, mode: () => mode });
  const caller = (consent = []) => ({ allowed: "network", scope: "all", consent: new Set(consent) });
  return { tools, did, caller };
}
const call = async (t, name, input, caller) => (await t.tools.call([{ id: "x", name, input }], caller ?? t.caller()))[0];

test("the snapshot's links and buttons are read with their refs, and a page splits at its headings", () => {
  assert.deepEqual(pressablesOf(YAML).map((p) => [p.text, p.ref]), [["Sign in", "e3"], ["Search", "e7"], ["About us", "e9"], ["About the team", "e11"]]);
  assert.deepEqual(partsOf(PAGE).parts.map((p) => p.heading), ["Docs", "Install", "Use"]);
});

test("follow: one match is clicked as browser_click clicks it, on the current snapshot", async () => {
  const t = setup();
  const r = await call(t, "web.follow", { words: "sign in" });
  assert.equal(r.answer, "ok");
  assert.equal(r.result.followed, "Sign in");
  assert.deepEqual(t.did, [["act", "click", "e3", "s1"]]);
});

test("follow: several matches, or none, click nothing", async () => {
  const t = setup();
  const several = await call(t, "web.follow", { words: "about" });
  assert.equal(several.result.several.length, 2);
  const none = await call(t, "web.follow", { words: "checkout" });
  assert.equal(none.result.none, true);
  assert.deepEqual(t.did, []);
});

test("follow: a link to a host the person did not grant is refused before the click", async () => {
  const t = setup();
  const r = await call(t, "web.follow", { words: "about the team" });
  assert.equal(r.answer, "refuse");
  assert.deepEqual(t.did, []);
});

test("follow on a page the person did not grant is refused; after untrusted text, it asks", async () => {
  const off = setup({ at: "https://c.org/" });
  assert.equal((await call(off, "web.follow", { words: "sign in" })).answer, "refuse");
  const tainted = setup({ tainted: true });
  assert.equal((await call(tainted, "web.follow", { words: "sign in" })).answer, "ask");
  assert.deepEqual(tainted.did, []);
  assert.equal((await call(tainted, "web.follow", { words: "sign in" }, tainted.caller(["x"]))).answer, "ok");
});

test("parts: 0 is the outline, N the Nth part, next the one after the last read, past the end says how many", async () => {
  const t = setup();
  const outline = await call(t, "web.part", { part: 0 });
  assert.equal(outline.result.parts, 3);
  assert.match(outline.result.outline[1], /^2\. Install: Run the installer\./);
  assert.equal((await call(t, "web.part", { part: 2 })).result.text, "Run the installer.");
  assert.equal((await call(t, "web.part", { next: true })).result.heading, "Use");
  assert.equal((await call(t, "web.part", { part: 9 })).result.note, "the page has 3 parts");
});

test("at the person's highest run mode (public read), a page not granted is read; a click there is still refused", async () => {
  const own = setup({ at: "https://c.org/", mode: "everything" });
  assert.equal((await call(own, "web.part", { part: 1 })).answer, "ok");
  assert.equal((await call(own, "web.follow", { words: "sign in" })).answer, "refuse");
  assert.deepEqual(own.did, []);
});

test("parts of a page the person did not grant are refused", async () => {
  assert.equal((await call(setup({ at: "https://c.org/" }), "web.part", { part: 1 })).answer, "refuse");
});

test("back and forward walk the tab and read where they land; a landing not granted is refused", async () => {
  const t = setup();
  assert.equal((await call(t, "web.back", {})).answer, "ok");
  assert.equal((await call(t, "web.forward", {})).answer, "ok");
  assert.deepEqual(t.did, [["back"], ["forward"]]);
  assert.equal((await call(setup({ at: "https://c.org/" }), "web.back", {})).answer, "refuse");
});

test("Q's open passes the person's grant as the hop rule", async () => {
  const t = setup();
  await call(t, "web.open", { url: "https://a.org/docs" });
  assert.deepEqual(t.did, [["open", "https://a.org/docs", "function"]]);
});

test("the phrases reach those tools, exactly, and cannot be taught over", () => {
  const book = phraseBook();
  const said = (s) => book.match(s)?.call ?? null;
  assert.deepEqual(said("Go back."), { name: "web.back", input: {} });
  assert.deepEqual(said("forward"), { name: "web.forward", input: {} });
  assert.deepEqual(said("next part"), { name: "web.part", input: { next: true } });
  assert.deepEqual(said("part 3"), { name: "web.part", input: { part: 3 } });
  assert.deepEqual(said("outline"), { name: "web.part", input: { part: 0 } });
  assert.deepEqual(said("follow Sign in"), { name: "web.follow", input: { words: "sign in" } });
  assert.deepEqual(said("click about us"), { name: "web.follow", input: { words: "about us" } });
  assert.equal(said("go back please"), null);
  assert.equal(said("part three"), null);
  assert.equal(said("follow"), null);
  for (const words of ["part 2", "follow x", "next part", "go back"]) assert.throws(() => phraseRecord(words, { verb: "read" }), (e) => e.code === "phrase.fixed");
});
