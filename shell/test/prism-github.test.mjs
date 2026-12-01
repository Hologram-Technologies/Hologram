// Publish to GitHub from a page (docs/CURSOR-PARITY.md 3.11): the holo written to a public repository through the
// contents API, named by its label's hex, as prism-code push github: writes it; the token kept in the vault and attached
// by it to api.github.com only, never to the read back; the same bytes not written twice; a private repository and a
// read back of other bytes refused. A holo link naming an ipfs: store opens in the page, through the gateway prism-code's
// link uses. The settings name one place to publish.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { labelOf } from "../store.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { githubPublisher, githubTarget } from "../prism-github.mjs";
import { publisherOf } from "../prism-ipfs.mjs";
import { checkSettings, SETTINGS_SCHEMA } from "../agent-grants.mjs";
import { parseHoloLink, storeUrl } from "../stores.mjs";
import { kernels } from "./helpers.mjs";

const holo = new Uint8Array(readFileSync(new URL("../starter/app.holo", import.meta.url)));
const hex = labelOf(holo).slice(7);
const TOKEN = "ghp_test_token_never_leaves_the_vault";

/** GitHub, stood in: a public repository o/r on main; what is written is served raw. */
function github({ visibility = "public", rawBytes = null } = {}) {
  const files = new Map();
  const seen = [];
  const fetch = async (url, init = {}) => {
    const u = new URL(url);
    const auth = new Headers(init.headers ?? {}).get("authorization");
    seen.push({ host: u.host, path: u.pathname, method: init.method ?? "GET", auth });
    if (u.host === "raw.githubusercontent.com") { const name = u.pathname.split("/").pop(); const b = rawBytes ?? files.get(name); return b ? new Response(b) : new Response("", { status: 404 }); }
    if (u.pathname === "/repos/o/r") return Response.json({ private: visibility !== "public", visibility, default_branch: "main", permissions: { push: true } });
    const name = u.pathname.replace("/repos/o/r/contents/", "");
    if ((init.method ?? "GET") === "GET") return files.has(name) ? Response.json({ sha: "x" }) : new Response("{}", { status: 404 });
    const body = JSON.parse(init.body);
    files.set(name, Uint8Array.from(atob(body.content), (c) => c.charCodeAt(0)));
    return new Response("{}", { status: 201 });
  };
  return { fetch, files, seen };
}
async function vaultOver(net) {
  const vault = createVault({ kernels, storage: memoryStorage(), fetch: net.fetch });
  await vault.grant({ name: "github-publish", host: "api.github.com", route: "/repos/", header: "authorization", prefix: "Bearer ", value: TOKEN });
  return vault;
}

test("the holo is written by its label's hex to a public repository, the token attached by the vault to api.github.com alone", async () => {
  const net = github();
  const vault = await vaultOver(net);
  const settings = async () => ({ publish: { github: "o/r", secret: "github-publish" } });
  const publisher = await publisherOf({ kernels, settings, fetch: net.fetch, send: (name, url, init) => vault.send(name, url, init) })();
  const put = await publisher.put(holo);
  assert.deepEqual([put.label, put.store, put.url, put.written], [labelOf(holo), "github:o/r", `https://raw.githubusercontent.com/o/r/main/${hex}`, true]);
  assert.equal(labelOf(net.files.get(hex)), labelOf(holo), "the file is the holo's bytes");
  assert.ok(net.seen.filter((s) => s.host === "api.github.com").every((s) => s.auth === `Bearer ${TOKEN}`), "every API call carries the token");
  assert.ok(net.seen.filter((s) => s.host !== "api.github.com").every((s) => s.auth === null), "the read back carries none");
  assert.equal((await publisher.put(holo)).written, false, "the same bytes are not written again");
});

test("a private repository is refused; a read back of other bytes is not a published holo", async () => {
  const priv = github({ visibility: "private" });
  const v1 = await vaultOver(priv);
  await assert.rejects(githubPublisher({ target: "o/r", send: async (url, init) => (await v1.send("github-publish", url, init)).response, read: priv.fetch }).put(holo), (e) => e.code === "publish.github-private");
  const wrong = github({ rawBytes: new Uint8Array([1, 2, 3]) });
  const v2 = await vaultOver(wrong);
  await assert.rejects(githubPublisher({ target: "o/r", send: async (url, init) => (await v2.send("github-publish", url, init)).response, read: wrong.fetch, wait: 0 }).put(holo), (e) => e.code === "publish.unconfirmed");
});

test("an ipfs: store opens in the page through the gateway prism-code's link uses; holo links name it", () => {
  const cid = `b${"a".repeat(58)}`;
  assert.equal(storeUrl(`ipfs:${cid}`), `https://ipfs.filebase.io/ipfs/${cid}/`);
  assert.deepEqual(parseHoloLink(`holo://${labelOf(holo)}?from=ipfs:${cid}&from=github:o/r`), { label: labelOf(holo), stores: [`https://ipfs.filebase.io/ipfs/${cid}/`, "https://raw.githubusercontent.com/o/r/HEAD/"] });
  assert.equal(storeUrl("ipfs:not-a-cid"), null);
});

test("the settings name one place to publish: an IPFS node, or a repository and its token's name", () => {
  const base = { schema: SETTINGS_SCHEMA, models: [], privacy: "open", allowed: "read", budget: { perDay: 0 }, mcp: [] };
  assert.ok(checkSettings({ ...base, publish: { github: "o/r@pages", secret: "github-publish" } }));
  for (const publish of [{ github: "o/r" }, { github: "not a repo", secret: "s" }, { github: "o/r", secret: "s", ipfs: "http://127.0.0.1:5001" }]) assert.throws(() => checkSettings({ ...base, publish }), { code: "agent.settings" }, JSON.stringify(publish));
  assert.deepEqual(githubTarget("github:o/r@main"), { owner: "o", repo: "r", branch: "main" });
});
