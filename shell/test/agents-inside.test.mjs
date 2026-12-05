// Agents inside Hologram (docs/AGENTS-INSIDE.md): Q, the page's own agent, driven by an open model on Featherless or by
// Claude, each reached from the tab through the secret worker's vault, with no relay and no key in the page. Recorded
// providers: no network and no key of anyone's, unless FEATHERLESS_API_KEY is set in the person's own terminal, when
// the last test makes one real call. Each test names the defect that would make it fail.
import assert from "node:assert/strict";
import test from "node:test";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { anthropic, featherless } from "../agent-providers.mjs";
import { SETTINGS_SCHEMA, checkSettings, grantFor } from "../agent-grants.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { createMemo } from "../agent-memo.mjs";
import { agentSession } from "../agent-session.mjs";
import { kernels } from "./helpers.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder();
const KEY = "fl-test-0123456789-not-a-real-key";
const MODEL = "zai-org/GLM-5.3";

// Featherless's stream is chat completions' (checked against api.featherless.ai on 2026-12-04): data lines, [DONE].
const chunks = (...events) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("") + "data: [DONE]\n\n";
const toolReply = (id, name, input) => chunks(
  { choices: [{ index: 0, delta: { role: "assistant", tool_calls: [{ index: 0, id, type: "function", function: { name, arguments: "" } }] } }] },
  { choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: JSON.stringify(input) } }] }, finish_reason: "tool_calls" }] },
  { choices: [], usage: { prompt_tokens: 40, completion_tokens: 12 } });
const textReply = (text) => chunks({ choices: [{ index: 0, delta: { content: text } }] }, { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }, { choices: [], usage: { prompt_tokens: 50, completion_tokens: 6 } });

/** A recorded host: answers each request with the next reply and keeps what it was sent, headers included. */
function recorded(replies) {
  const seen = [];
  const fetch = async (url, init) => {
    seen.push({ url, headers: Object.fromEntries(new Headers(init.headers)), body: dec.decode(init.body) });
    return new Response(replies.shift() ?? textReply("(no more replies)"), { status: 200, headers: { "content-type": "text/event-stream" } });
  };
  return { fetch, seen };
}

const settings = (provider, model, secret) => checkSettings({ schema: SETTINGS_SCHEMA, models: [{ model, provider, secret, providerClass: "standard" }], privacy: "open", allowed: "write", budget: { perDay: 200000 } });

async function q(host, provider, model, secret) {
  const vault = createVault({ kernels, storage: memoryStorage(), fetch: host.fetch });
  await vault.grant({ name: secret, host: new URL(provider.request({ model, messages: [] }).url).host, route: "/v1/", header: provider.header, prefix: provider.prefix, value: KEY });
  const live = createVfs();
  live.fs.mkdir("/workspace/app/src", { recursive: true });
  live.fs.writeFile("/workspace/app/src/Home.lex.tex", "the home screen greets the person\n");
  // A Prism app: where the workspace holds one, an agent writes its LexLean modules (the source word, HK-71).
  live.fs.writeFile("/workspace/prism.toml", '[application]\nname = "home"\n');
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "q1" });
  const granted = grantFor(settings(provider.name, model, secret), model);
  const s = agentSession({ kernels, vault, store, live, branch, tools: agentTools({ kernels, branch, store }), memo: createMemo({ kernels }),
    model: { provider: granted.provider, grant: granted.grant }, session: "q1", settings: { allowed: "write" } });
  return { s, live, branch, store };
}

test("settings may grant a Featherless model, and Q is then given the Featherless adapter", () => {
  const granted = grantFor(settings("featherless", MODEL, "featherless"), MODEL);
  assert.equal(granted.provider, featherless, "a featherless grant reaches Featherless, not OpenAI");
  assert.deepEqual(granted.grant, { model: MODEL, secret: "featherless", providerClass: "standard" });
  const r = featherless.request({ model: MODEL, messages: [{ role: "user", content: "hi" }], tools: [{ name: "prism.check", description: "d", schema: { type: "object" } }] });
  assert.equal(r.url, "https://api.featherless.ai/v1/chat/completions");
  assert.deepEqual(Object.keys(r.headers), ["content-type"], "the adapter sets no key header: the vault does");
  assert.equal(r.body.stream, true);
  assert.equal(r.body.tools[0].function.name, "prism__check", "a dot travels as __");
  assert.equal(featherless.header, "authorization");
  assert.equal(featherless.prefix, "Bearer ");
});

test("Q on Featherless: one tool loop edits the LexLean model on its branch; the key is attached by the vault alone", async () => {
  const host = recorded([
    toolReply("c1", "write_file", { path: "app/src/Home.lex.tex", content: "the home screen greets the person by name\n" }),
    textReply("The home screen now greets the person by name."),
  ]);
  const { s, live, branch, store } = await q(host, featherless, MODEL, "featherless");
  const out = await s.run("Greet the person by name on the home screen.");
  assert.equal(out.answer, "The home screen now greets the person by name.");
  assert.deepEqual(out.calls.map((c) => [c.name, c.answer]), [["write_file", "ok"]]);
  assert.equal(dec.decode(branch.vfs.fs.readFile("/workspace/app/src/Home.lex.tex")), "the home screen greets the person by name\n");
  assert.equal(dec.decode(live.fs.readFile("/workspace/app/src/Home.lex.tex")), "the home screen greets the person\n", "the live tree waits for the person");
  assert.equal(host.seen.length, 2);
  for (const sent of host.seen) {
    assert.equal(sent.url, "https://api.featherless.ai/v1/chat/completions");
    assert.equal(sent.headers.authorization, `Bearer ${KEY}`, "the vault attached the key");
    assert.ok(!sent.body.includes(KEY), "the key is in no request body");
    assert.equal(JSON.parse(sent.body).model, MODEL);
  }
  const second = JSON.parse(host.seen[1].body);
  assert.ok(second.messages.some((m) => m.role === "tool" && m.tool_call_id === "c1"), "the tool's result went back as chat completions' tool message");
  // What the store keeps for the prompt is the bytes sent, and those never carry the key.
  const turns = await s.transcript.read();
  for (const t of turns.filter((x) => x.prompt)) assert.ok(!dec.decode(await store.getBlob(t.prompt)).includes(KEY));
});

test("a Featherless key goes to api.featherless.ai only, and a request that sets its own authorization is refused", async () => {
  const host = recorded([]);
  const vault = createVault({ kernels, storage: memoryStorage(), fetch: host.fetch });
  await vault.grant({ name: "featherless", host: "api.featherless.ai", route: "/v1/", header: "authorization", prefix: "Bearer ", value: KEY });
  for (const url of ["https://api.anthropic.com/v1/messages", "https://api.featherless.ai.evil.example/v1/chat/completions", "http://api.featherless.ai/v1/chat/completions", "https://api.featherless.ai/account"]) {
    await assert.rejects(vault.send("featherless", url, { method: "POST", body: enc.encode("{}") }), (e) => e.code === "vault.egress" || e.code === "vault.refused", url);
  }
  await assert.rejects(vault.send("featherless", "https://api.featherless.ai/v1/chat/completions", { headers: { authorization: "Bearer mine" } }), (e) => e.code === "vault.header");
  await assert.rejects(vault.send("featherless", "https://api.featherless.ai/v1/chat/completions", {}, { principal: "page" }), (e) => e.code === "vault.refused");
  assert.equal(host.seen.length, 0, "nothing was sent");
});

test("Q on Claude, straight from the tab: the browser header, the current API version, nothing Opus 5.5 refuses", async () => {
  const sse = (events) => events.map((d) => `event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`).join("");
  const host = recorded([sse([
    { type: "message_start", message: { usage: { input_tokens: 10, output_tokens: 0 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Done." } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 2 } },
  ])]);
  const { s } = await q(host, anthropic, "claude-opus-5-5", "anthropic");
  const out = await s.run("Say done.");
  assert.equal(out.answer, "Done.");
  const [sent] = host.seen;
  assert.equal(sent.url, "https://api.anthropic.com/v1/messages");
  // api.anthropic.com answers a browser only when this header is sent (checked from https://gethologram.ai, 2026-12-04).
  assert.equal(sent.headers["anthropic-dangerous-direct-browser-access"], "true");
  assert.equal(sent.headers["anthropic-version"], "2026-10-21");
  assert.equal(sent.headers["x-api-key"], KEY, "the vault attached the key");
  const body = JSON.parse(sent.body);
  assert.equal(body.model, "claude-opus-5-5");
  assert.equal(body.stream, true);
  // Claude Opus 5.5 answers 400 to sampling parameters, to thinking disabled or given a budget, and to forced tool choice.
  for (const field of ["temperature", "top_p", "top_k", "tool_choice"]) assert.ok(!(field in body), field);
  assert.ok(body.thinking === undefined || body.thinking.type === "adaptive");
  assert.ok(!sent.body.includes(KEY));
});

// One real call, only when the person has set FEATHERLESS_API_KEY in their own terminal (never in a file): the key
// goes into this process's vault and is attached by it, as in the tab. FEATHERLESS_MODEL picks the model.
test("live: Featherless answers Q's request shape", { skip: process.env.FEATHERLESS_API_KEY ? false : "FEATHERLESS_API_KEY is not set" }, async () => {
  const model = process.env.FEATHERLESS_MODEL ?? "zai-org/GLM-5.3-Flash";
  const vault = createVault({ kernels, storage: memoryStorage(), fetch: (...a) => fetch(...a) });
  await vault.grant({ name: "featherless", host: "api.featherless.ai", route: "/v1/", header: "authorization", prefix: "Bearer ", value: process.env.FEATHERLESS_API_KEY });
  const r = featherless.request({ model, messages: [{ role: "user", content: "Reply with the single word: ready" }], maxTokens: 64 });
  const { response } = await vault.send("featherless", r.url, { method: "POST", headers: r.headers, body: enc.encode(JSON.stringify(r.body)) });
  assert.equal(response.status, 200, await response.clone().text().catch(() => ""));
  const events = [];
  for await (const e of featherless.events(response.body)) events.push(e);
  assert.ok(events.some((e) => e.type === "text"), "streamed text came back");
  assert.ok(events.some((e) => e.type === "stop"));
});

// Cursor's model picker in Prism IDE, through the IDE's channel (ide-bridge.mjs): the panel is offered the granted
// models (ai.models); the one picked is the one called, with its own key, each from the tab; Auto is the session's
// own; a name with no grant is refused before anything is sent; a model granted a moment ago is offered and called.
test("the IDE's model picker: granted Claude and Featherless models are offered, and the one picked is the one called", async () => {
  const { answer } = await import("../ide-bridge.mjs");
  const sent = [];
  const replyFor = (url) => (url.includes("featherless") ? textReply("from GLM") : ["message_start", "content_block_start", "content_block_delta", "content_block_stop", "message_delta"].map((type) => `event: ${type}\ndata: ${JSON.stringify(
    type === "message_start" ? { type, message: { usage: { input_tokens: 1, output_tokens: 0 } } } : type === "content_block_start" ? { type, index: 0, content_block: { type: "text", text: "" } } : type === "content_block_delta" ? { type, index: 0, delta: { type: "text_delta", text: "from Claude" } } : type === "content_block_stop" ? { type, index: 0 } : { type, delta: { stop_reason: "end_turn" }, usage: { output_tokens: 2 } })}\n\n`).join(""));
  const fetch = async (url, init) => { sent.push({ url, headers: Object.fromEntries(new Headers(init.headers)), body: JSON.parse(dec.decode(init.body)) }); return new Response(replyFor(url), { status: 200 }); };
  const vault = createVault({ kernels, storage: memoryStorage(), fetch });
  await vault.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", prefix: "", value: "sk-claude-test" });
  await vault.grant({ name: "featherless", host: "api.featherless.ai", route: "/v1/", header: "authorization", prefix: "Bearer ", value: KEY });
  let grants = [{ model: "claude-opus-5-5", provider: "anthropic", secret: "anthropic", providerClass: "standard" }];
  const live = createVfs(); live.fs.mkdir("/workspace", { recursive: true });
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "pick" });
  const first = grantFor({ models: grants }, "claude-opus-5-5");
  const s = agentSession({ kernels, vault, store, live, branch, tools: agentTools({ kernels, branch, store }), memo: createMemo({ kernels }), session: "pick",
    model: { provider: first.provider, grant: first.grant }, settings: { allowed: "write", modelsNow: async () => grants } });
  const ide = (call, args) => answer({ kernels, walled: true, space: {}, build: {}, ai: s, notify: () => {} }, call, [args]);
  // Granted a moment ago: offered at once.
  grants = [...grants, { model: MODEL, provider: "featherless", secret: "featherless", providerClass: "standard" }];
  assert.deepEqual(await ide("ai.models", {}), [{ model: "claude-opus-5-5", provider: "anthropic" }, { model: MODEL, provider: "featherless" }]);
  assert.ok(!JSON.stringify(await ide("ai.models", {})).includes("featherless\",\"secret"), "no secret's name is offered");
  assert.equal((await ide("ai.chat", { question: "hi", model: MODEL })).answer, "from GLM");
  assert.equal(sent.at(-1).url, "https://api.featherless.ai/v1/chat/completions");
  assert.equal(sent.at(-1).body.model, MODEL);
  assert.equal(sent.at(-1).headers.authorization, `Bearer ${KEY}`);
  assert.equal((await ide("ai.chat", { question: "hi", model: "Auto" })).answer, "from Claude");
  assert.equal(sent.at(-1).url, "https://api.anthropic.com/v1/messages");
  assert.equal(sent.at(-1).body.model, "claude-opus-5-5");
  assert.equal((await ide("ai.run", { goal: "say hi", model: MODEL })).answer, "from GLM", "agent mode calls the model picked too");
  const before = sent.length;
  await assert.rejects(ide("ai.chat", { question: "hi", model: "gpt-9-not-granted" }), (e) => e.code === "agent.model");
  assert.equal(sent.length, before, "nothing was sent for a model with no grant");
});
