// spot.mjs: the same side panel the contract venue has (order book, four facts, trades), for things traded spot:
// coins on the coin exchange and currency pairs on the currency venue. Read-only, pushed on one connection each, and
// both connections are named requests the model already holds ("crypto ticks", "currency ticks"). No ticket here: the
// dry ticket belongs to the contract venue, and a coin that has a contract there gets one press to open it.
import { table, where, hostOf } from "../table.mjs";
import { recordAddress } from "../kappa.mjs";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const num = (v, d = 2) => Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const size = (v) => { const n = Number(v); return n >= 1000 ? num(n, 0) : n >= 1 ? num(n, 2) : String(Number(n.toPrecision(4))); };
const DEPTH = 8;

export async function mount() {
  await table.ready;
  const lab = (window.lab ??= {}), stat = (lab.spot = { market: null });
  let ws = null, turn = 0, perps = null;
  const shut = () => { turn++; try { ws?.close(); } catch {} ws = null; };
  /** The contract venue's own markets, read once, to say whether a coin has a contract there. */
  const perpNames = () => (perps ??= fetch(where("share prices"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "meta" }), credentials: "omit", referrerPolicy: "no-referrer" }).then((r) => r.json()).then((m) => new Set((m.universe ?? []).filter((u) => !u.isDelisted).map((u) => u.name))).catch(() => { perps = null; return new Set(); }));

  /** spec.kind "crypto" (name "BTC") or "fx" (name "EUR/USD"). `other` opens another thing in the same chart. */
  function market(side, spec, other) {
    shut(); const mine = turn, t0 = performance.now(), coin = spec.kind === "crypto", ask = coin ? "crypto ticks" : "currency ticks", from = hostOf(ask);
    side.replaceChildren();
    const facts = el("div", "v-facts"), book = el("div", "v-book"), tape = el("div", "v-tape"), more = el("div", "v-more");
    side.append(el("h3", "", "Order book"), book, facts, el("h3", "", "Trades"), tape, more, el("p", "v-foot", `Book and trades pushed by ${from}. Spot: no funding, no open interest.`));
    const s = (stat.market = { name: spec.name, from, bookMs: null, books: 0, trades: 0, facts: 0, address: null, drawMs: 0 });
    const rows = { asks: [], bids: [] };
    for (const key of ["asks", "bids"]) for (let i = 0; i < DEPTH; i++) { const r = el("div", `v-row ${key === "asks" ? "ask" : "bid"}`); r.hidden = true; r.append(el("i"), el("span", "v-px"), el("span", "v-sz")); rows[key].push(r); }
    const mid = el("div", "v-mid"); book.append(...rows.asks.slice().reverse(), mid, ...rows.bids);
    // bids and asks: [price text, size number], best first
    const paintBook = (bids, asks) => {
      const t1 = performance.now(), most = Math.max(...bids.slice(0, DEPTH).map((l) => l[1]), ...asks.slice(0, DEPTH).map((l) => l[1]), 1e-12);
      for (const [key, list] of [["bids", bids], ["asks", asks]]) rows[key].forEach((r, i) => { const l = list[i]; r.hidden = !l; if (!l) return; const k = `${l[0]}|${l[1]}`; if (r.dataset.k !== k) { r.dataset.k = k; r.children[1].textContent = l[0]; r.children[2].textContent = size(l[1]); r.firstChild.style.width = `${Math.round((l[1] / most) * 100)}%`; } });
      if (bids[0] && asks[0]) { const m = (+bids[0][0] + +asks[0][0]) / 2, gap = +asks[0][0] - +bids[0][0]; mid.textContent = `${spec.show(m)}   spread ${((gap / m) * 10000).toFixed(1)} bp`; }
      s.books++; s.drawMs += performance.now() - t1;
      if (s.bookMs === null) { s.bookMs = Math.round(performance.now() - t0); s.address = recordAddress([bids, asks].map((sd) => sd.slice(0, DEPTH).map((l) => [String(l[0]), String(l[1])]))); }
    };
    const paintFacts = (list) => { s.facts++; facts.replaceChildren(...list.map(([k, v]) => { const d = el("div"); d.append(el("span", "", k), el("b", "", v)); return d; })); };
    // trades are gathered and drawn at most 5 times a second: a busy coin trades far more often than a row can be read
    let waiting = [], timer = 0;
    const flush = () => { timer = 0; if (mine !== turn) return; for (const t of waiting.slice(-12)) { const r = el("div", `v-row ${t.buy ? "bid" : "ask"}`); r.append(el("span", "v-px", t.px), el("span", "v-sz", size(t.sz)), el("span", "v-at", new Date(t.time).toLocaleTimeString("en-GB"))); tape.prepend(r); } waiting = []; while (tape.childElementCount > 12) tape.lastChild.remove(); };
    const took = (list) => { s.trades += list.length; waiting.push(...list); if (!timer) timer = setTimeout(flush, 200); };
    const text = (v) => String(Number(v));

    ws = new WebSocket(where(ask, {}, "wss"));
    if (coin) {
      const sym = `${spec.name.toLowerCase()}usdt`;
      ws.onopen = () => { ws.send(JSON.stringify({ method: "UNSUBSCRIBE", params: ["!miniTicker@arr"], id: 1 })); ws.send(JSON.stringify({ method: "SUBSCRIBE", params: [`${sym}@depth10@100ms`, `${sym}@trade`, `${sym}@ticker`], id: 2 })); };
      ws.onmessage = (e) => {
        if (mine !== turn) return; let m; try { m = JSON.parse(e.data); } catch { return; }
        if (Array.isArray(m) || !m) return;
        if (m.lastUpdateId && m.bids) paintBook(m.bids.map((l) => [text(l[0]), +l[1]]), m.asks.map((l) => [text(l[0]), +l[1]]));
        else if (m.e === "trade") took([{ buy: !m.m, px: text(m.p), sz: +m.q, time: m.T }]);
        else if (m.e === "24hrTicker") paintFacts([["High, 24 h", spec.show(+m.h)], ["Low, 24 h", spec.show(+m.l)], ["Volume, 24 h", `$${num(+m.q, 0)}`], ["Average, 24 h", spec.show(+m.w)]]);
      };
      perpNames().then((set) => { if (mine !== turn || !set.has(spec.name) || !other) return; const b = el("button", "v-link", `${spec.name} contract on ${hostOf("share prices")}: funding, open interest, dry ticket`); b.type = "button"; b.onclick = () => other({ kind: "perp", name: spec.name, label: spec.name, show: spec.show, note: "a perpetual contract" }); more.append(b); });
    } else {
      const sides = { bids: new Map(), asks: new Map() }, base = spec.name.split("/")[0];
      const sorted = () => { const out = {}; for (const key of ["bids", "asks"]) { const list = [...sides[key].entries()].sort((a, b) => (key === "bids" ? b[0] - a[0] : a[0] - b[0])); for (const [p] of list.slice(10)) sides[key].delete(p); out[key] = list.slice(0, 10).map(([p, q]) => [text(p), q]); } return out; };
      ws.onopen = () => { for (const params of [{ channel: "book", symbol: [spec.name], depth: 10 }, { channel: "trade", symbol: [spec.name] }, { channel: "ticker", symbol: [spec.name] }]) ws.send(JSON.stringify({ method: "subscribe", params })); };
      ws.onmessage = (e) => {
        if (mine !== turn) return; let m; try { m = JSON.parse(e.data); } catch { return; }
        if (!Array.isArray(m.data)) return;
        if (m.channel === "book") { for (const d of m.data) { if (d.symbol !== spec.name) continue; if (m.type === "snapshot") { sides.bids.clear(); sides.asks.clear(); } for (const key of ["bids", "asks"]) for (const l of d[key] ?? []) { if (l.qty > 0) sides[key].set(l.price, l.qty); else sides[key].delete(l.price); } } const b = sorted(); paintBook(b.bids, b.asks); }
        else if (m.channel === "trade") took(m.data.filter((t) => t.symbol === spec.name).map((t) => ({ buy: t.side === "buy", px: text(t.price), sz: +t.qty, time: Date.parse(t.timestamp) })));
        else if (m.channel === "ticker") { const d = m.data.find((x) => x.symbol === spec.name); if (d) paintFacts([["High, 24 h", spec.show(+d.high)], ["Low, 24 h", spec.show(+d.low)], ["Volume, 24 h", `${num(+d.volume, 0)} ${base}`], ["Average, 24 h", spec.show(+d.vwap)]]); }
      };
    }
  }
  return { market, shut };
}
