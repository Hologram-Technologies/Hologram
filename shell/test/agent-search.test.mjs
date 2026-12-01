// Web search for @Web (docs/CURSOR-PARITY.md 1.4; HK-23, HK-24, HK-26, HK-31): Tavily and Exa through the vault, the
// key sealed and sent only to the search host; results enter the prompt as untrusted content and taint the session; a
// local holospace searches nothing; with no provider granted, nothing is sent.
import assert from "node:assert/strict";
import test from "node:test";
import { createVfs } from "../vfs.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { anthropic } from "../agent-providers.mjs";
import { createMemo } from "../agent-memo.mjs";
import { agentSession } from "../agent-session.mjs";
import { SEARCH, searchItem } from "../agent-search.mjs";
import { kernels } from "./helpers.mjs";

const dec = new TextDecoder();
const sse = (events) => events.map((d) => `event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`).join("");
const text = (t) => sse([{ type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 0 } } }, { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: t } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 2 } }]);
const ANSWERS = {
  "api.tavily.com": { results: [{ title: "useState – React", url: "https://react.dev/reference/react/useState", content: "useState returns an array with exactly two values." }] },
  "api.exa.ai": { results: [{ title: "useState", url: "https://react.dev/reference/react/useState", text: "Returns the current state and a set function." }] },
};

async function vaultWith(seen) {
  const vault = createVault({ kernels, storage: memoryStorage(), fetch: async (url, init) => {
    const u = new URL(url);
    seen.push({ host: u.host, auth: new Headers(init.headers).get("authorization") ?? new Headers(init.headers).get("x-api-key"), body: init.body ? JSON.parse(dec.decode(init.body)) : null });
    if (ANSWERS[u.host]) return new Response(JSON.stringify(ANSWERS[u.host]), { headers: { "content-type": "application/json" } });
    return new Response(text("useState returns a pair."));
  } });
  await vault.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-model" });
  await vault.grant({ name: "tavily", host: SEARCH.tavily.host, route: SEARCH.tavily.route, header: SEARCH.tavily.header, prefix: SEARCH.tavily.prefix, value: "tvly-key" });
  await vault.grant({ name: "exa", host: SEARCH.exa.host, route: SEARCH.exa.route, header: SEARCH.exa.header, prefix: SEARCH.exa.prefix, value: "exa-key" });
  return vault;
}

test("Tavily and Exa: the key only to its search host; results as text; local and ungranted search nothing", async () => {
  const seen = [];
  const vault = await vaultWith(seen);
  const t = await searchItem("react useState", { vault, web: { search: { provider: "tavily", secret: "tavily" } } });
  const e = await searchItem("react useState", { vault, web: { search: { provider: "exa", secret: "exa" } } });
  assert.deepEqual([t.fetch, e.fetch], ["allowed", "allowed"]);
  assert.match(t.text, /exactly two values/);
  assert.match(e.text, /current state/);
  assert.deepEqual(seen.map((x) => [x.host, x.auth]), [["api.tavily.com", "Bearer tvly-key"], ["api.exa.ai", "exa-key"]]);
  assert.equal(seen[0].body.query, "react useState");
  const before = seen.length;
  assert.equal((await searchItem("x", { vault, web: { search: { provider: "tavily", secret: "tavily" } }, privacy: "local" })).fetch, "refused");
  assert.equal((await searchItem("x", { vault, web: {} })).fetch, "refused");
  // The key granted for Tavily is not sent to Exa's host: the vault refuses the send.
  assert.equal((await searchItem("x", { vault, web: { search: { provider: "exa", secret: "tavily" } } })).fetch, "refused");
  assert.equal(seen.length, before, "nothing was sent for the refused ones");
});

test("a search in a chat enters as untrusted content and taints the session", async () => {
  const seen = [];
  const vault = await vaultWith(seen);
  const live = createVfs(); live.fs.mkdir("/workspace", { recursive: true }); live.fs.writeFile("/workspace/a.js", "x\n");
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "search" });
  const session = { tainted: false, offline: false };
  const s = agentSession({ kernels, vault, store, live, branch, tools: agentTools({ kernels, branch, store, session }), memo: createMemo({ kernels }), session: "search", model: { provider: anthropic, grant: { model: "m", secret: "anthropic", providerClass: "standard" } }, settings: { web: { search: { provider: "tavily", secret: "tavily" } } } });
  const out = await s.chat("What does useState return?", { context: [{ search: "react useState" }] });
  assert.equal(out.answer, "useState returns a pair.");
  const prompt = JSON.stringify(seen.find((x) => x.host === "api.anthropic.com").body);
  assert.match(prompt, /trust=\\"untrusted\\"/);
  assert.match(prompt, /exactly two values/);
  assert.equal(session.tainted, true);
});
