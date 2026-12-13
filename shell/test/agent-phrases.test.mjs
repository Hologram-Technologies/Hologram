// Q's phrase book (agent-phrases.mjs): the person's words that are exactly one Browser action run it as one tool call,
// judged as the model's calls are, and no model is called. Anything else, or anything two entries share, is no match.
import assert from "node:assert/strict";
import test from "node:test";
import { exactOf, phraseBook, phraseRecord } from "../agent-phrases.mjs";
import { createVfs } from "../vfs.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { anthropic } from "../agent-providers.mjs";
import { createMemo } from "../agent-memo.mjs";
import { agentSession } from "../agent-session.mjs";
import { withWebTools } from "../agent-web-tools.mjs";
import { kernels } from "./helpers.mjs";

test("exact is lower case, spaces collapsed, ends trimmed, one end mark dropped, and nothing else", () => {
  assert.equal(exactOf("  Read   THIS page! "), "read this page");
  assert.equal(exactOf("read this page?!"), "read this page?");
  const book = phraseBook();
  for (const said of ["Read this page.", "read  this  page", "READ THIS PAGE"]) assert.equal(book.match(said)?.call.name, "web.read", said);
  for (const said of ["read this page please", "reading this page", "read his page", "please read this page", "don't read this page", "read", "what does read this page mean"]) assert.equal(book.match(said), null, said);
});

test("open takes one address as written, https or a host, and nothing after it", () => {
  const book = phraseBook();
  assert.deepEqual(book.match("Open https://example.org/Docs/A")?.call, { name: "web.open", input: { url: "https://example.org/Docs/A" } });
  assert.deepEqual(book.match("open news.ycombinator.com")?.call, { name: "web.open", input: { url: "https://news.ycombinator.com" } });
  for (const said of ["open http://example.org", "open example", "open example.org now", "open example.org and read it", "opening example.org"]) assert.equal(book.match(said), null, said);
});

test("taught phrases: exact words, kept as records; two that collide, or one that collides with a fixed phrase, match nothing", () => {
  const hn = phraseRecord("Open Hacker News", { verb: "open", url: "https://news.ycombinator.com/" });
  assert.deepEqual(hn, { kind: "phrase", words: "open hacker news", action: { verb: "open", url: "https://news.ycombinator.com/" } });
  assert.deepEqual(phraseBook([hn]).match("open hacker news.")?.call, { name: "web.open", input: { url: "https://news.ycombinator.com/" } });
  assert.equal(phraseBook([hn]).match("open hacker"), null);
  const other = phraseRecord("open hacker news", { verb: "open", url: "https://hackernews.example/" });
  assert.equal(phraseBook([hn, other]).match("open hacker news"), null, "two taught entries: none");
  assert.throws(() => phraseRecord("Read this page.", { verb: "snapshot" }), { code: "phrase.fixed" }, "a fixed phrase is not taught over");
});

test("never taught: typing, downloads, uploads, clicks, an address as the words, a page that is not https", () => {
  for (const verb of ["type", "download", "upload", "click", "scroll"]) assert.throws(() => phraseRecord("do it", { verb }), { code: "phrase.never" });
  assert.throws(() => phraseRecord("open example.org", { verb: "open", url: "https://example.org/" }), { code: "phrase.address" });
  assert.throws(() => phraseRecord("my bank", { verb: "open", url: "http://bank.example/" }), { code: "phrase.url" });
  assert.throws(() => phraseRecord("  ", { verb: "read" }), { code: "phrase.empty" });
});

// Through a real session: the model is never asked for a matched phrase, and the call goes through the Browser's judge.
async function session({ inView = true, taught = [], granted = ["example.org"], mode = "everything" } = {}) {
  const store = openStore(memoryBacking(new Map()), kernels);
  const live = createVfs();
  live.fs.mkdir("/workspace", { recursive: true });
  const branch = await openBranch({ kernels, store, live, session: "phrases" });
  let asked = 0;
  const vault = createVault({ kernels, storage: memoryStorage(), fetch: async () => { asked += 1; return new Response("event: message_stop\ndata: {}\n\n"); } });
  await vault.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test" });
  const opened = [];
  const web = { open: async (url) => { opened.push(url); return { url, title: "t", label: "blake3:aa", page: "w1 text" }; }, read: async () => ({ url: "https://example.org/", page: "w1 text" }) };
  const tools = withWebTools(agentTools({ kernels, branch, store }), { web, granted: () => granted, mode: () => mode });
  const book = phraseBook(taught);
  const ai = agentSession({ kernels, vault, store, live, branch, tools, memo: createMemo({ kernels }), session: "phrases", model: { provider: anthropic, grant: { model: "m", secret: "anthropic", providerClass: "standard" } }, settings: { allowed: "network", browserInView: () => inView, phrases: () => book } });
  return { ai, opened, models: () => asked };
}

test("a matched phrase runs as one tool call, marked as the person's words, and the model is not called", async () => {
  const k = await session({ taught: [phraseRecord("open the docs", { verb: "open", url: "https://example.org/docs" })] });
  const cards = [];
  const done = await k.ai.run("Open the docs", { onCalls: (r) => cards.push(...r) });
  assert.deepEqual(k.opened, ["https://example.org/docs"]);
  assert.equal(done.calls.length, 1);
  assert.deepEqual(cards[0].matched, { phrase: "open the docs" });
  assert.equal(cards[0].answer, "ok");
  assert.match(done.answer, /^Done from your words "open the docs": web\.open/);
  assert.equal(k.models(), 0, "no model call");
});

test("below Own a site not granted is refused and said; nothing more is tried, no model", async () => {
  const k = await session({ mode: "auto" });
  const done = await k.ai.run("open elsewhere.example.net");
  assert.equal(done.calls[0].answer, "refuse");
  assert.match(done.answer, /^Not done from your words "open elsewhere\.example\.net": elsewhere\.example\.net is not a host the person granted/);
  assert.deepEqual(k.opened, []);
  assert.equal(k.models(), 0);
});

test("at Own a site not granted is opened from words as a public read, no model", async () => {
  const k = await session();
  const done = await k.ai.run("open elsewhere.example.net");
  assert.equal(done.calls[0].answer, "ok");
  assert.equal(k.opened.length, 1);
  assert.equal(k.models(), 0);
});

test("with the Browser not in view, or words that match nothing, the session goes to the model as before", async () => {
  const off = await session({ inView: false });
  await off.ai.run("read this page").catch(() => {});
  assert.equal(off.models(), 1, "not in view: the model is asked");
  const on = await session();
  await on.ai.run("read this page and tell me what it says").catch(() => {});
  assert.equal(on.models(), 1, "no match: the model is asked");
});

test("the person's own limit still comes first: a session that may not reach the network does not open a page from words", async () => {
  const k = await session();
  const done = await k.ai.run("open example.org", { mode: "plan" });
  assert.equal(done.calls[0].answer, "refuse");
  assert.deepEqual(k.opened, []);
  assert.equal(k.models(), 0);
});

test("a site that does not let the page read it is said as not done, never as done", async () => {
  const k = await session();
  // The page's own fetch refuses, as a browser does for a site without CORS.
  const store = openStore(memoryBacking(new Map()), kernels);
  const live = createVfs(); live.fs.mkdir("/workspace", { recursive: true });
  const branch = await openBranch({ kernels, store, live, session: "phrases" });
  const vault = createVault({ kernels, storage: memoryStorage(), fetch: async () => new Response("") });
  const web = { open: async () => { throw Object.assign(new Error("news.ycombinator.com does not let a page read it."), { code: "web.unreadable" }); }, read: async () => ({}) };
  const tools = withWebTools(agentTools({ kernels, branch, store }), { web, granted: () => ["news.ycombinator.com"], mode: () => "everything" });
  const ai = agentSession({ kernels, vault, store, live, branch, tools, memo: createMemo({ kernels }), session: "phrases", model: { provider: anthropic, grant: { model: "m", secret: "anthropic", providerClass: "standard" } }, settings: { allowed: "network", browserInView: () => true, phrases: () => phraseBook() } });
  const done = await ai.run("open news.ycombinator.com");
  assert.equal(done.answer, 'Not done from your words "open news.ycombinator.com": news.ycombinator.com does not let a page read it.');
  assert.ok(k);
});

test("two phrase runs in one chat have different call ids; a host-like word (readme.md) not granted is refused with no fetch", async () => {
  const k = await session();
  const a = await k.ai.run("read this page", { chat: "c-1" });
  const b = await k.ai.run("read this page", { chat: "c-1" });
  assert.notEqual(a.calls[0].id, b.calls[0].id);
  const r = await k.ai.run("open readme.md");
  assert.equal(r.calls[0].answer, "refuse");
  assert.deepEqual(k.opened, []);
});

test("stored records are checked as teaching checks them: a bad one is left out and counted, and the book never throws", () => {
  const book = phraseBook([
    { kind: "phrase", words: "my site", action: { verb: "open", url: "http://example.org/" } },
    { kind: "phrase", words: "", action: { verb: "read" } },
    { kind: "phrase", words: "boom", action: null },
    { kind: "phrase", words: "fill it", action: { verb: "type" } },
    { kind: "phrase", words: "read this page", action: { verb: "snapshot" } },
    { kind: "phrase", words: "the news", action: { verb: "open", url: "https://news.ycombinator.com/" } },
    null,
  ]);
  assert.equal(book.refused(), 6);
  assert.equal(book.taught().length, 1);
  assert.equal(book.match("my site"), null);
  assert.equal(book.match(""), null);
  assert.equal(book.match("read this page")?.call.name, "web.read", "the fixed phrase still works");
  assert.equal(book.match("the news")?.call.input.url, "https://news.ycombinator.com/");
  assert.doesNotThrow(() => book.match("anything at all"));
  assert.equal(phraseBook("not a list").refused(), 0);
});

test("a helper's or another device's settings carry no phrase book and no pairing hooks", async () => {
  const { withoutPhrases } = await import("../agent-phrases.mjs");
  const s = withoutPhrases({ allowed: "network", browserInView: () => true, phrases: () => null, missed() {}, acted() {}, used() {} });
  assert.deepEqual(Object.keys(s), ["allowed"]);
});
