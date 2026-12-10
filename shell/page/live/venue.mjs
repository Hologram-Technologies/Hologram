// venue.mjs: Hyperliquid beside the chart, read-only. Three things, all through the model's named requests:
//   a market view: the live order book, the latest trades, funding and open interest of one market;
//   an address watched: its account value, positions, open orders and fills, each answer kept under its BLAKE3 address;
//   a dry ticket: an order built as a value, checked by the model's `ticket` rule, shown with its BLAKE3 address and
//   the hash the venue has a wallet sign. It stops there: nothing is signed and nothing is sent.
// The byte form and hash follow the venue's published scheme; `lab/venue-vector.mjs` checks the hash against the
// venue's own published test value. No signature was made and no order was sent.
import { setMarkup } from "../dom.mjs";
import { table, where } from "../table.mjs";
import { recordAddress } from "../kappa.mjs";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const ask = (body) => fetch(where("share prices"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "omit", referrerPolicy: "no-referrer" }).then((r) => { if (!r.ok) throw new Error(`status ${r.status}`); return r.json(); });
const num = (v, d = 2) => Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const short = (k) => `${k.slice(0, 15)}…`;

// ---- the venue's byte form of an action (MessagePack), and Keccak-256
function pack(v, out = []) {
  if (v === true || v === false) out.push(v ? 0xc3 : 0xc2);
  else if (typeof v === "number") { if (v < 128) out.push(v); else if (v < 256) out.push(0xcc, v); else if (v < 65536) out.push(0xcd, v >> 8, v & 255); else out.push(0xce, (v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255); }
  else if (typeof v === "string") { const b = new TextEncoder().encode(v); if (b.length < 32) out.push(0xa0 | b.length); else out.push(0xd9, b.length); out.push(...b); }
  else if (Array.isArray(v)) { out.push(0x90 | v.length); for (const x of v) pack(x, out); }
  else { const keys = Object.keys(v); out.push(0x80 | keys.length); for (const k of keys) { pack(k, out); pack(v[k], out); } }
  return out;
}
const RC = [1n, 0x8082n, 0x800000000000808an, 0x8000000080008000n, 0x808bn, 0x80000001n, 0x8000000080008081n, 0x8000000000008009n, 0x8an, 0x88n, 0x80008009n, 0x8000000an, 0x8000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n, 0x800an, 0x800000008000000an, 0x8000000080008081n, 0x8000000000008080n, 0x80000001n, 0x8000000080008008n];
const ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14], M = (1n << 64n) - 1n;
const rot = (x, n) => (n ? ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M : x);
export function keccak(bytes) {
  const rate = 136, padded = new Uint8Array(Math.ceil((bytes.length + 1) / rate) * rate); padded.set(bytes); padded[bytes.length] ^= 0x01; padded[padded.length - 1] ^= 0x80;
  const A = new Array(25).fill(0n), view = new DataView(padded.buffer);
  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < rate / 8; i++) A[i] ^= view.getBigUint64(off + i * 8, true);
    for (let round = 0; round < 24; round++) {
      const C = [0, 1, 2, 3, 4].map((x) => A[x] ^ A[x + 5] ^ A[x + 10] ^ A[x + 15] ^ A[x + 20]);
      for (let x = 0; x < 5; x++) { const D = C[(x + 4) % 5] ^ rot(C[(x + 1) % 5], 1); for (let y = 0; y < 25; y += 5) A[x + y] ^= D; }
      const B = new Array(25);
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) B[y + 5 * ((2 * x + 3 * y) % 5)] = rot(A[x + 5 * y], ROT[x + 5 * y]);
      for (let x = 0; x < 5; x++) for (let y = 0; y < 25; y += 5) A[x + y] = B[x + y] ^ (~B[((x + 1) % 5) + y] & M & B[((x + 2) % 5) + y]);
      A[0] ^= RC[round];
    }
  }
  const out = new Uint8Array(32), o = new DataView(out.buffer); for (let i = 0; i < 4; i++) o.setBigUint64(i * 8, A[i], true);
  return [...out].map((b) => b.toString(16).padStart(2, "0")).join("");
}
/** The hash the venue has a key sign for one action: Keccak-256 of the packed action, then the nonce as 8 bytes, then
 *  one zero byte (no vault). This is the venue's published scheme; `lab/venue-vector.mjs` checks it against the venue's
 *  own published test value. */
export function actionHash(action, nonce) { const n = new Uint8Array(8); new DataView(n.buffer).setBigUint64(0, BigInt(nonce), false); return `0x${keccak(new Uint8Array([...pack(action), ...n, 0]))}`; }
/** What a wallet would be handed to sign, in the standard typed form (EIP-712). `main` false is the test network. */
export const signRequest = (hash, main) => ({ domain: { chainId: 1337, name: "Exchange", verifyingContract: "0x0000000000000000000000000000000000000000", version: "1" }, types: { Agent: [{ name: "source", type: "string" }, { name: "connectionId", type: "bytes32" }], EIP712Domain: [{ name: "name", type: "string" }, { name: "version", type: "string" }, { name: "chainId", type: "uint256" }, { name: "verifyingContract", type: "address" }] }, primaryType: "Agent", message: { source: main ? "a" : "b", connectionId: hash } });
/** A price as the venue takes it: at most 5 significant figures and at most (6 - size decimals) decimals. */
const priceText = (p, sizeDecimals) => { const whole = Math.floor(Math.abs(p)).toString().length, places = Math.max(0, Math.min(6 - sizeDecimals, p >= 1 ? 5 - whole : 6 - sizeDecimals)); return String(Number(p.toFixed(places))); };

export async function mount() {
  await table.ready;
  const lab = (window.lab ??= {}), stat = (lab.venue = { market: null, account: null, ticket: null }), metas = new Map();
  let ws = null, live = null, turn = 0;
  /** The venue's list of markets on one of its exchanges ("" is its own), read once: names, size decimals, highest leverage. */
  const meta = (dex) => { if (!metas.has(dex)) { const job = ask({ type: "meta", ...(dex ? { dex } : {}) }); metas.set(dex, job); job.catch(() => metas.delete(dex)); } return metas.get(dex); };
  const dexes = () => { if (!metas.has("*")) metas.set("*", ask({ type: "perpDexs" })); return metas.get("*"); };
  function shut() { turn++; try { ws?.close(); } catch {} ws = null; live = null; }

  // ---- a market: book, trades, funding, pushed on one connection
  async function market(side, spec) {
    shut(); const mine = turn, t0 = performance.now(), coin = spec.coin, dex = coin.includes(":") ? coin.split(":")[0] : "";
    side.replaceChildren();
    const facts = el("div", "v-facts"), book = el("div", "v-book"), tape = el("div", "v-tape"), slip = el("div", "v-slip");
    side.append(el("h3", "", "Order book"), book, facts, el("h3", "", "Trades"), tape, el("h3", "", "Ticket, dry"), slip);
    const s = stat.market = { coin, bookMs: null, books: 0, trades: 0, address: null, drawMs: 0 };
    live = { mid: null, mark: null, info: null, index: -1, dexAt: 0 };
    meta(dex).then(async (m) => { if (mine !== turn) return; const at = m.universe.findIndex((u) => u.name === coin); live.info = m.universe[at] ?? null; live.index = at; if (dex) { const list = await dexes(); live.dexAt = list.findIndex((d) => d && d.name === dex); } ticket(slip, spec, mine); }).catch(() => { slip.textContent = "The venue's market list could not be read."; });
    const rows = { asks: [], bids: [] };
    for (const key of ["asks", "bids"]) for (let i = 0; i < 8; i++) { const r = el("div", `v-row ${key === "asks" ? "ask" : "bid"}`); r.append(el("i"), el("span", "v-px"), el("span", "v-sz")); rows[key].push(r); }
    const mid = el("div", "v-mid"); book.append(...rows.asks.slice().reverse(), mid, ...rows.bids);
    const paintBook = (levels) => {
      const t1 = performance.now(), [bids, asks] = levels, most = Math.max(...bids.slice(0, 8).map((l) => +l.sz), ...asks.slice(0, 8).map((l) => +l.sz), 1e-12);
      for (const [key, list] of [["bids", bids], ["asks", asks]]) rows[key].forEach((r, i) => { const l = list[i]; r.hidden = !l; if (!l) return; if (r.dataset.k !== l.px + l.sz) { r.dataset.k = l.px + l.sz; r.children[1].textContent = l.px; r.children[2].textContent = l.sz; r.firstChild.style.width = `${Math.round((+l.sz / most) * 100)}%`; } });
      if (bids[0] && asks[0]) { live.mid = (+bids[0].px + +asks[0].px) / 2; const gap = +asks[0].px - +bids[0].px; mid.textContent = `${spec.show(live.mid)}   spread ${((gap / live.mid) * 10000).toFixed(1)} bp`; }
      s.books++; s.drawMs += performance.now() - t1; if (s.bookMs === null) { s.bookMs = Math.round(performance.now() - t0); s.address = recordAddress(levels.map((sd) => sd.slice(0, 8).map((l) => [l.px, l.sz]))); }
    };
    const paintFacts = (c) => { if (!c) return; live.mark = +c.markPx; const f = +c.funding * 100, oi = +c.openInterest * +c.markPx; facts.replaceChildren(...[["Mark", spec.show(+c.markPx)], ["Funding, 1 h", `${f >= 0 ? "+" : "−"}${Math.abs(f).toFixed(4)}%`], ["Open interest", `$${num(oi, 0)}`], ["Volume, 24 h", `$${num(+c.dayNtlVlm, 0)}`]].map(([k, v]) => { const d = el("div"); d.append(el("span", "", k), el("b", "", v)); return d; })); };
    const paintTape = (list) => { for (const t of list.slice(-12)) { const r = el("div", `v-row ${t.side === "B" ? "bid" : "ask"}`); r.append(el("span", "v-px", t.px), el("span", "v-sz", t.sz), el("span", "v-at", new Date(t.time).toLocaleTimeString("en-GB"))); tape.prepend(r); s.trades++; } while (tape.childElementCount > 12) tape.lastChild.remove(); };
    ask({ type: "l2Book", coin }).then((b) => { if (mine === turn && !s.books) paintBook(b.levels); }).catch(() => {});
    ws = new WebSocket(where("share ticks", {}, "wss"));
    ws.onopen = () => { for (const type of ["l2Book", "trades", "activeAssetCtx"]) ws.send(JSON.stringify({ method: "subscribe", subscription: { type, coin } })); };
    ws.onmessage = (e) => { if (mine !== turn) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m.channel === "l2Book" && m.data?.coin === coin) paintBook(m.data.levels); else if (m.channel === "trades" && Array.isArray(m.data)) paintTape(m.data.filter((t) => t.coin === coin)); else if (m.channel === "activeAssetCtx" && m.data?.coin === coin) paintFacts(m.data.ctx); };
  }

  // ---- the ticket, dry: a value, the model's verdict on it, its two addresses. Nothing is signed or sent.
  const WHY = ["", "Refused: above this market's highest leverage.", "Refused: smaller than the least the venue takes ($10).", "Refused: larger than the limit you set.", "Refused: a reduce-only order larger than what is held."];
  function ticket(slip, spec, mine) {
    const info = live.info; if (!info) { slip.textContent = "This market is not on the venue's list."; return; }
    const dec = info.szDecimals, unit = 10 ** dec;
    setMarkup(slip, `<div class="v-sides"><button type="button" aria-pressed="true">Buy</button><button type="button" aria-pressed="false">Sell</button></div><label>Size<input class="t-size" inputmode="decimal" value="${(1 / unit < 0.01 ? 0.01 : 1 / unit * 10).toFixed(Math.min(dec, 2))}"></label><label>Price<input class="t-price" inputmode="decimal" placeholder="mid"></label><label>Leverage<input class="t-lev" inputmode="numeric" value="${Math.min(3, info.maxLeverage)}"></label><label>Your largest size<input class="t-cap" inputmode="decimal" value="${(100 / unit < 1 ? 1 : 100).toFixed(0)}"></label><label>Held now<input class="t-held" inputmode="decimal" value="0"></label><label class="t-ro"><input type="checkbox" class="t-reduce"> Reduce only</label><p class="t-say" role="status"></p><dl class="t-ids"><dt>Order value</dt><dd class="t-kappa"></dd><dt>Hash a wallet would sign</dt><dd class="t-hash"></dd></dl><details class="t-more" hidden><summary>The exact request a wallet would get</summary><pre class="t-req"></pre></details><p class="t-stop">It stops here. Hologram signs nothing and sends nothing.</p>`);
    const $ = (c) => slip.querySelector(c), sides = [...slip.querySelectorAll(".v-sides button")]; let buy = true, nonce = 0;
    const check = () => {
      if (mine !== turn) return;
      const t1 = performance.now(), size = Math.round((parseFloat($(".t-size").value) || 0) * unit), px = parseFloat($(".t-price").value) || live.mid || live.mark || 0, lev = parseInt($(".t-lev").value, 10) || 0, cap = Math.round((parseFloat($(".t-cap").value) || 0) * unit), held = Math.round((parseFloat($(".t-held").value) || 0) * unit), reduce = $(".t-reduce").checked ? 1 : 0;
      const notional = Math.round((size / unit) * px * 100), verdict = table.ticket(lev, info.maxLeverage, notional, 1000, size, cap, reduce, held);
      const asset = live.dexAt > 0 ? 100000 + live.dexAt * 10000 + live.index : live.index;
      const order = { a: asset, b: buy, p: priceText(px, dec), s: String(Number((size / unit).toFixed(dec))), r: !!reduce, t: { limit: { tif: "Gtc" } } }, action = { type: "order", orders: [order], grouping: "na" };
      const say = $(".t-say"); say.dataset.ok = String(verdict === 0);
      say.textContent = verdict === 0 ? `Passes the model's 4 rules. ${buy ? "Buy" : "Sell"} ${order.s} ${spec.name} at ${order.p}, about $${num(notional / 100)}, at ${lev}× of ${info.maxLeverage}×.` : WHY[verdict] ?? "Refused.";
      let kappa = "", hash = "";
      let request = null;
      if (verdict === 0) { nonce = Date.now(); kappa = recordAddress(["hyperliquid order", order.a, order.b ? 1 : 0, order.p, order.s, order.r ? 1 : 0, "Gtc"]); hash = actionHash(action, nonce); request = signRequest(hash, false); }
      $(".t-kappa").textContent = kappa || "none: a refused order has no value to sign"; $(".t-hash").textContent = hash ? `${hash} · number used once ${nonce} · test network` : "none";
      $(".t-req").textContent = request ? JSON.stringify({ domain: request.domain, primaryType: request.primaryType, message: request.message }, null, 1) : ""; $(".t-more").hidden = !request;
      stat.ticket = { verdict, rule: "model", order, action, nonce, kappa, hash, request, ms: +(performance.now() - t1).toFixed(2) };
    };
    sides.forEach((b, i) => { b.onclick = () => { buy = i === 0; sides.forEach((x, j) => x.setAttribute("aria-pressed", String(j === i))); check(); }; });
    slip.addEventListener("input", check); slip.addEventListener("keydown", (e) => e.stopPropagation());
    check(); setTimeout(check, 1200);
  }

  // ---- an address, watched: what the venue says it holds. Each answer is kept under its address in this browser.
  async function account(host, address) {
    shut(); const mine = turn, t0 = performance.now();
    host.replaceChildren(el("p", "v-wait", "Reading…"));
    try {
      const [state, orders, fills] = await Promise.all([ask({ type: "clearinghouseState", user: address }), ask({ type: "openOrders", user: address }), ask({ type: "userFills", user: address })]);
      if (mine !== turn) return;
      const ms = Math.round(performance.now() - t0), m = state.marginSummary ?? {}, pos = (state.assetPositions ?? []).map((p) => p.position).filter(Boolean);
      const receipts = fills.slice(0, 50).map((f) => [f.coin, f.side, f.px, f.sz, String(f.time), f.hash ?? ""]), labels = receipts.map(recordAddress), stateAt = recordAddress([String(m.accountValue ?? ""), String(m.totalMarginUsed ?? ""), ...pos.map((p) => [p.coin, p.szi, p.entryPx ?? ""])]);
      try { const kept = JSON.parse(localStorage.getItem("hologram.venue.receipts") ?? "{}"); let fresh = 0; receipts.forEach((r, i) => { if (!kept[labels[i]]) { kept[labels[i]] = r; fresh++; } }); const keys = Object.keys(kept); for (const k of keys.slice(0, Math.max(0, keys.length - 500))) delete kept[k]; localStorage.setItem("hologram.venue.receipts", JSON.stringify(kept)); stat.account = { address, ms, positions: pos.length, orders: orders.length, fills: fills.length, receiptsNew: fresh, receiptsKept: Object.keys(kept).length, state: stateAt }; } catch { stat.account = { address, ms, positions: pos.length, orders: orders.length, fills: fills.length, state: stateAt }; }
      const top = el("div", "v-facts wide"); for (const [k, v] of [["Account value", `$${num(m.accountValue ?? 0)}`], ["Margin used", `$${num(m.totalMarginUsed ?? 0)}`], ["Can withdraw", `$${num(state.withdrawable ?? 0)}`], ["Open orders", String(orders.length)]]) { const d = el("div"); d.append(el("span", "", k), el("b", "", v)); top.append(d); }
      const table1 = el("div", "v-table"); table1.append(el("h3", "", `Positions · ${pos.length}`));
      for (const p of pos.slice(0, 12)) { const r = el("div", `v-row ${+p.szi >= 0 ? "bid" : "ask"}`), pnl = +p.unrealizedPnl; r.append(el("span", "v-px", p.coin), el("span", "v-sz", `${p.szi} at ${p.entryPx}`), el("span", "v-at", `${pnl >= 0 ? "+" : "−"}$${num(Math.abs(pnl))}`)); table1.append(r); }
      if (!pos.length) table1.append(el("p", "v-wait", "No open positions."));
      const table2 = el("div", "v-table"); table2.append(el("h3", "", `Fills · ${fills.length}`));
      fills.slice(0, 10).forEach((f, i) => { const r = el("div", `v-row ${f.side === "B" ? "bid" : "ask"}`); r.title = labels[i]; r.append(el("span", "v-px", f.coin), el("span", "v-sz", `${f.sz} at ${f.px}`), el("span", "v-at", short(labels[i]))); table2.append(r); });
      if (!fills.length) table2.append(el("p", "v-wait", "No fills."));
      host.replaceChildren(top, table1, table2, el("p", "v-foot", `Read in ${ms} ms · account ${short(stateAt)} · ${labels.length} fills kept as receipts under their addresses. Read-only: nothing here can move money.`));
    } catch (e) { if (mine === turn) host.replaceChildren(el("p", "v-wait", `This address could not be read (${String(e.message).slice(0, 40)}).`)); }
  }
  /** The venue's own perpetual markets, for the card's search. */
  const names = () => meta("").then((m) => m.universe.filter((u) => !u.isDelisted).map((u) => u.name));
  return { market, account, shut, names };
}
