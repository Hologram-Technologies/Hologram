// kappa-paid-holder.mjs: a stand-in paid storage holder, for local demos and tests. Not a production store.
//
// It speaks a kappa-registry's block routes (GET | PUT /v2/<namespace>/blobs/blake3:<hex>), so registrySource
// (kappa-providers.mjs) reads and writes it unchanged. Reads are free. A put without a paid request is answered
// 402 with the κ of the holder's offer (header x-hologram-offer, and { offer, request } as JSON). A put that names a
// request (x-hologram-request, the bucket version κ) and a receipt (x-hologram-receipt) is taken once accept(...)
// says that receipt pays this offer for this request; the answer is kept per request and receipt. The holder checks
// each block's bytes against its κ before keeping it.
//
// Open, and out of scope for a stand-in: the holder does not check that the blocks put under a request belong to that
// version, nor charge by size.

import { blake3, toHex } from "./hash.mjs";

const REQUEST = /^bafyr4[a-z2-7]{53}$/, ROUTE = /^\/v2\/([a-z0-9._/-]+)\/blobs\/blake3:([0-9a-f]{64})$/;

/**
 * offer: the κ of the holder's signed offer (Payments makes it: <prism>/offers, payTo the holder's wallet).
 * accept({ receipt, request, offer }) -> boolean: whether the receipt pays; for a demo, the accounts holo's check
 * (CRD-07 refuses a receipt whose request names another call). Gives a Node request handler and the blocks it holds.
 */
export function paidHolder({ offer, accept }) {
  if (typeof offer !== "string" || !offer) throw Object.assign(new Error("a paid holder needs its offer's κ"), { code: "holder.offer" });
  if (typeof accept !== "function") throw Object.assign(new Error("a paid holder needs a receipt check"), { code: "holder.accept" });
  const held = new Map(), paid = new Map();
  const send = (res, status, body, headers = {}) => { res.writeHead(status, { "content-type": "application/json", ...headers }); res.end(body === undefined ? "" : JSON.stringify(body)); };
  const handle = async (req, res) => {
    const m = ROUTE.exec(new URL(req.url, "http://holder").pathname);
    if (!m) return send(res, 404, { error: "not a block route" });
    const hex = m[2];
    if (req.method === "GET" || req.method === "HEAD") {
      const b = held.get(hex);
      if (!b) return send(res, 404, { error: "not held" });
      res.writeHead(200, { "content-type": "application/octet-stream", "content-length": b.length }); return res.end(req.method === "GET" ? b : undefined);
    }
    if (req.method !== "PUT") return send(res, 405, { error: "GET, HEAD or PUT" });
    const request = req.headers["x-hologram-request"] ?? null, receipt = req.headers["x-hologram-receipt"] ?? null;
    const ask = () => send(res, 402, { offer, request }, { "x-hologram-offer": offer });
    if (!request || !REQUEST.test(request) || !receipt) return ask();
    const key = `${request} ${receipt}`;
    if (!paid.has(key)) paid.set(key, Promise.resolve().then(() => accept({ receipt, request, offer })).then((ok) => ok === true, () => false));
    if (!(await paid.get(key))) { paid.delete(key); return ask(); }
    const parts = []; for await (const c of req) parts.push(c);
    const bytes = new Uint8Array(Buffer.concat(parts));
    if (toHex(blake3(bytes)) !== hex) return send(res, 400, { error: "these bytes are not this κ" });
    held.set(hex, bytes);
    return send(res, 201, { held: `blake3:${hex}` });
  };
  return { handle: (req, res) => handle(req, res).catch((e) => send(res, 500, { error: String(e?.message ?? e) })), held, offer };
}

// node shell/kappa-paid-holder.mjs <port> <offer κ> [check URL]: one holder on 127.0.0.1 for a local demo. With a check
// URL, each new receipt is POSTed there as { receipt, request, offer } and paid only on 200 { ok: true }; without one,
// every well-formed receipt is taken (a demo of the flow, not of the check).
if (process.argv[1] && import.meta.url === (await import("node:url")).pathToFileURL(process.argv[1]).href) {
  const [port, offer, check] = process.argv.slice(2);
  const { ready } = await import("./hash.mjs"); await ready;
  const RECEIPT = /^bafyr4[a-z2-7]{53}$/;
  const accept = check
    ? async (q) => { const r = await fetch(check, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(q) }); return r.status === 200 && (await r.json()).ok === true; }
    : async ({ receipt }) => RECEIPT.test(receipt);
  const h = paidHolder({ offer, accept });
  (await import("node:http")).createServer(h.handle).listen(Number(port), "127.0.0.1", () => console.log(`paid holder on http://127.0.0.1:${port}/ offer ${offer}${check ? ` check ${check}` : " (any well-formed receipt)"}`));
}
