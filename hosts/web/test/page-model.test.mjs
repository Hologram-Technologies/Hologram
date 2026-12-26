// The home page carries the text of its model (page/model/*.lex.tex.txt); the one model proves it (model/network/hub/app/src/Home/Page).
// They are one model: the proved copy is the page's copy with the modules named under Home.Page, without the code-target
// clauses prism-code does not register, and without the one theorem whose proof kind it does not check (PAGE-15).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const OPEN = "the_live_list_has_one_row_for_each_item";

function proved(name, text) {
  let out = text.replace(`{lexlean}{${name}}`, `{lexlean}{Home.Page.${name}}`)
    .replace("\importmodule{Content}", "\importmodule{Home.Page.Content}")
    .replace(/\bContent::/g, "Home.Page.Content::")
    .replace(/,\n  production: \{effects: \[[a-z, ]*\], targets: \[ts-std\]\}/g, "");
  const from = out.indexOf(`theorem{\n  name: ${OPEN},`);
  if (from >= 0) out = out.slice(0, from) + out.slice(out.indexOf("\n}\n", from) + 3).replace(/^\n/, "");
  return out;
}

for (const name of ["Model", "Content"]) {
  test(`the page's ${name} is the model the home app proves`, async () => {
    assert.equal(proved(name, await read(`../page/model/${name}.lex.tex.txt`)), await read(`../../../model/network/hub/app/src/Home/Page/${name}.lex.tex`));
  });
}

test("the theorem left out of the proved copy is the one registered open", async () => {
  assert.ok((await read("../page/model/Model.lex.tex.txt")).includes(`name: ${OPEN},`));
  assert.ok(!(await read("../../../model/network/hub/app/src/Home/Page/Model.lex.tex")).includes(OPEN));
  assert.match(await read("../../../model/foundation/home/model/ids.toml"), /id = "PAGE-15"\nlevel = "open"/);
});

// The home page's wallet (page/wallet), run with stand-ins: no network, no secret, no transfer.
const { makeHost } = await import("../page/wallet/lib/host.mjs");
const sending = ({ hand, open, chain = "0x1", raws = ["0x01"], kind = "evm" }) => {
  const net = { id: "t", kind, chainId: 1, genesis: "g", rpc: "https://t.test", api: "https://t.test", assets: [] }, handed = [];
  const fetch = async (url, { body }) => {
    const ask = JSON.parse(body ?? "{}"), answer = (result) => new Response(JSON.stringify({ ok: true, result }));
    if (url.endsWith("/getMasterchainInfo")) return answer({ init: { file_hash: "g" } });
    if (ask.method === "eth_chainId") return answer(chain);
    handed.push(ask.boc ?? ask.params[0]); return hand(handed.length, answer);
  };
  const vault = { open: open ?? (async (digest, use) => use(null)) }, signer = { call: async () => ({ raws }) }, kappa = () => "k";
  return { handed, sent: makeHost({ networks: { networks: [net] }, vault, signer, kappa, rules: {}, fetch }).send({ record: "r", digest: "k", net }, "k") };
};

test("once a transfer is being handed over, no error says that nothing was sent", async () => {
  const lost = () => { throw new TypeError("connection lost"); };
  for (const kind of ["evm", "ton"])
    for (const hand of [lost, () => new Response("", { status: 502 }), () => new Response("not json"), () => new Response(JSON.stringify({ ok: false, error: { message: "already known" } }))])
      await assert.rejects(sending({ hand, kind }).sent, { code: "wallet.unknown" });
  const two = sending({ raws: ["0x01", "0x02"], hand: (n, answer) => (n === 1 ? answer("0xa") : lost()) });
  await assert.rejects(two.sent, { code: "wallet.unknown" });
  assert.deepEqual(two.handed, ["0x01", "0x02"]);
});

test("a transfer stopped before it is handed over keeps its own reason, and one the network takes keeps its name", async () => {
  const hand = (n, answer) => answer("0xa");
  const cancelled = sending({ hand, open: async () => { throw Object.assign(new Error("no"), { code: "wallet.cancelled" }); } });
  await assert.rejects(cancelled.sent, { code: "wallet.cancelled" });
  const other = sending({ hand, chain: "0x2" });
  await assert.rejects(other.sent, { code: "network.other" });
  assert.deepEqual([...cancelled.handed, ...other.handed], []);
  assert.equal(await sending({ hand }).sent, "0xa");
});

test("the wallet page says it can't tell, and says Sent only for the approval that was sent", async () => {
  const page = await read("../page/wallet/wallet.mjs");
  assert.ok(page.includes(`"wallet.unknown": "We can't tell whether this was sent. Wait a few minutes and check your balance before sending again."`));
  const approve = page.slice(page.indexOf("async function approve()"), page.indexOf("const day ="));
  assert.match(approve, /sheet\.said = sent \? "Sent\." : sayWhy\(s\.why\)/);
  assert.ok(!page.includes("s.done"));
});

test("the address book is never written over when it can't be read", async () => {
  let broken = false, saved = null, writes = 0;
  const store = { get: () => ({ result: saved }), put: (b) => { saved = structuredClone(b); writes++; return {}; } };
  const db = { close() {}, transaction() { const t = { objectStore: () => store, error: new Error("unreadable") }; setTimeout(() => (broken ? t.onerror() : t.oncomplete())); return t; } };
  Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: { open: () => { const r = { result: db }; setTimeout(() => r.onsuccess()); return r; } } });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => JSON.stringify({ prism: "p", credential: "c" }) } });
  const book = await import("../page/wallet/lib/book.mjs"), transfer = { asset: "a", units: "1", to: "x", network: "n", id: "0xa" };
  await book.keep("Ann", "n", "x"); await book.sent(transfer);
  const before = structuredClone(saved); broken = true; writes = 0;
  for (const change of [() => book.keep("Bob", "n", "y"), () => book.forget("Ann"), () => book.sent(transfer)]) await assert.rejects(change());
  assert.equal(writes, 0);
  assert.deepEqual(saved, before);
  assert.deepEqual(await book.read(), { people: [], sent: [] });
  broken = false; assert.equal((await book.read()).people[0].name, "Ann");
});
