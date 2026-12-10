// Push and pull by κ through a DHT of nodes bound to 127.0.0.1 only: a device serves and announces skill texts; another
// finds the holder by κ (label or CID), fetches, and keeps the bytes only when they hash to the κ.
import assert from "node:assert/strict";
import test from "node:test";
import { blake3, ready as hashReady, toHex } from "../hash.mjs";
import { cidOf } from "../kappa-cid.mjs";
const share = await import("../mcp-bridge/kappa-share.mjs").catch(() => null);

test("an object pushed on one device is pulled by its κ on another, checked; a lying holder is not believed", { skip: share ? false : "npm ci in shell/mcp-bridge first" }, async () => {
  await hashReady;
  const { openNode, ready } = await import("../mcp-bridge/pointer.mjs");
  const { serveObjects, announce, pull } = share;
  const first = await openNode({ bootstrap: false, host: "127.0.0.1" }); await ready(first, "127.0.0.1");
  const nodes = [first], servers = [];
  const join = async () => { const d = await openNode({ bootstrap: [`127.0.0.1:${first.address().port}`], host: "127.0.0.1" }); await ready(d, "127.0.0.1"); nodes.push(d); return d; };
  try {
    for (let i = 0; i < 3; i += 1) await join();
    const text = new TextEncoder().encode("\\begin{lexlean}{Skill}\n…a skill's canonical text…\n\\end{lexlean}\n");
    const hex = toHex(blake3(text)), label = `blake3:${hex}`;
    const a = await join();
    const served = await serveObjects(new Map([[hex, text]]), { host: "127.0.0.1" }); servers.push(served);
    await announce(a, [label], served.port);
    const b = await join();
    const t0 = Date.now();
    const got = await pull(b, cidOf(label, "raw"));
    assert.equal(Buffer.from(got.bytes).toString(), Buffer.from(text).toString());
    assert.equal(got.from, `127.0.0.1:${served.port}`);
    const ms = Date.now() - t0;
    // a holder serving other bytes under that κ is not believed
    const otherText = new TextEncoder().encode("something else");
    const liar = await serveObjects(new Map([[toHex(blake3(otherText)), otherText]]), { host: "127.0.0.1" }); servers.push(liar);
    const wrongHex = "00".repeat(32);
    const evil = await serveObjects(new Map([[wrongHex, otherText]]), { host: "127.0.0.1" }); servers.push(evil);
    await announce(a, [`blake3:${wrongHex}`], evil.port);
    await assert.rejects(pull(b, `blake3:${wrongHex}`, { wait: 2000 }), (e) => e.code === "kappa.unfound" && /not this κ/.test(e.message));
    await assert.rejects(pull(b, `blake3:${"11".repeat(32)}`, { wait: 500 }), (e) => e.code === "kappa.unfound");
    console.log(`# pulled by κ through the loopback DHT in ${ms} ms`);
  } finally { for (const s of servers) await s.close(); for (const d of nodes) d.destroy(); }
});
