// markets.mjs: a live map of prices beside the home page, in four kinds: coins, shares, indices, currencies.
// Every address is a named request of the model. How warm a tile is drawn, how wide it is and how much calmer a kind of
// price is are the model's `heat`, `span` and `calm` rules. Each tile is a small record with its own address (BLAKE3 of
// its canonical text): a tile whose address did not change is not touched.
// Shares and indices here are contract prices from a crypto venue, not exchange quotes, and the panel says so.
import { setMarkup } from "../dom.mjs";
import { table, where } from "../table.mjs";
import { recordAddress } from "../kappa.mjs";
import { holdAfter, ago } from "./freshness.mjs";

const SHOWN = 20, RERANK_MS = 30000, QUIET_MS = 6000, KEY = "hologram.markets.kind";
const NOT_A_COIN = /^(USDC|FDUSD|TUSD|DAI|USDP|USD1|BUSD|EUR|EURI|AEUR|GBP|TRY|BRL|XUSD|BFUSD|USDE|PYUSD|RLUSD)$|(UP|DOWN|BULL|BEAR)$/;
const SECOND = ["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "AVAX", "LINK", "LTC", "BCH", "DOT", "UNI", "SHIB", "NEAR", "ATOM", "XLM", "HBAR", "SUI", "AAVE", "ETC"];
const INDEX = new Map([["SP500", "S&P 500"], ["XYZ100", "US tech 100"], ["JP225", "Japan 225"], ["KR200", "Korea 200"], ["NIFTY", "Nifty 50"], ["GOLD", "Gold"], ["SILVER", "Silver"], ["BRENTOIL", "Brent oil"], ["CL", "WTI oil"], ["NATGAS", "Nat gas"], ["COPPER", "Copper"], ["PLATINUM", "Platinum"], ["PALLADIUM", "Palladium"], ["HO", "Heating oil"]]);
const MONEY = new Set(["EUR", "JPY", "GBP"]);
const PAIRS = ["EUR/USD", "USD/JPY", "GBP/USD", "USD/CHF", "AUD/USD", "USD/CAD", "EUR/GBP", "EUR/JPY", "EUR/CHF", "AUD/JPY", "EUR/AUD", "EUR/CAD"];
const KINDS = [["crypto", "Crypto", 0, ""], ["shares", "Shares", 1, "Contract prices, not exchange quotes. They can differ from the share price."], ["indices", "Indices", 2, "Contract prices that follow each index or commodity, not the official level."], ["fx", "FX", 3, "Spot prices on one venue."]];
const money = (v) => (v >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 0 }) : v >= 1 ? v.toFixed(2) : v >= 0.01 ? v.toFixed(4) : v.toPrecision(3));
const rate = (v) => (v >= 20 ? v.toFixed(2) : v.toFixed(4));

export async function mount(frame, anchorOf) {
  await table.ready;
  if (!table.heat || !table.span || !table.calm) throw new Error("the model has no heat, span or calm rule");
  const lab = (window.lab ??= {}), fresh = () => ({ kind: null, from: null, messages: 0, ticks: 0, draws: 0, changed: 0, kept: 0, drawMs: 0, firstTickMs: null, lastGap: null, rule: "model", shown: 0, reads: 0 });
  let stat = fresh(), t0 = performance.now(), book = new Map();
  const box = document.createElement("section"); box.id = "markets"; box.hidden = true; box.setAttribute("role", "region"); box.setAttribute("aria-label", "Prices, live");
  setMarkup(box, `<header><b>Markets</b><span class="k-live" aria-hidden="true"></span><span class="k-from"></span></header><div class="k-find"><input class="k-q" type="search" placeholder="Search any ticker, or paste an address" aria-label="Search any ticker, or paste an address to watch" autocomplete="off" spellcheck="false"><div class="k-hits" hidden></div></div><div class="k-tabs" role="tablist" aria-label="Kind of price"></div><div class="k-grid" role="tabpanel"></div><p class="k-note"></p>`);
  if (getComputedStyle(frame).position === "static") frame.style.position = "relative";
  frame.append(box);
  const strip = document.createElement("div"); strip.className = "k-strip"; box.querySelector(".k-grid").before(strip);
  const grid = box.querySelector(".k-grid"), from = box.querySelector(".k-from"), note = box.querySelector(".k-note"), tabs = box.querySelector(".k-tabs");
  let chart = null, pulse = null;
  // The strip above the tiles: the most traded thing of the tab, its candles held and drawn by the model (pulse.mjs).
  import("./chart.mjs").then(async (m) => { chart = await m.mount(box); const p = await import("./pulse.mjs"); pulse = p.mount(strip, m.candles); if (pulse) { lab.pulseHeld = pulse.held; pulse.box.onclick = () => { const s = pulse.spec(); if (s) chart?.open(s); }; if (!dirty) { dirty = true; setTimeout(draw, 0); } } }).catch((e) => { lab.chartError = String(e.message); });
  // What a chart is opened with: the thing's kind and name, how its price is written, and its live price while its kind is on.
  const specOf = (k, name, label) => ({ kind: k, name, label: label ?? name, show: k === "fx" ? rate : money, live: () => (k === kind ? book.get(name)?.price ?? null : null), note: k === "shares" || k === "indices" ? "contract prices, not exchange quotes" : "" });
  // ---- search: what the card holds answers at once; any other ticker opens TradingView's chart of it
  const q = box.querySelector(".k-q"), hits = box.querySelector(".k-hits"); let perps = null, listed = null;
  function find() {
    const text = q.value.trim().toUpperCase(), t1 = performance.now();
    if (!text) { hits.hidden = true; hits.replaceChildren(); return; }
    const found = [];
    for (const [name, v] of book) { const label = String(v.label ?? "").toUpperCase(); if (name.toUpperCase().includes(text) || label.includes(text)) found.push({ spec: specOf(kind, name, v.label), v, first: name.toUpperCase().startsWith(text) ? 0 : 1 }); }
    found.sort((a, b) => a.first - b.first || b.v.vol - a.v.vol);
    const list = found.slice(0, 5);
    if (kind !== "fx") for (const p of PAIRS) if (p.replace("/", "").includes(text.replace("/", "")) && list.length < 7) list.push({ spec: specOf("fx", p), tag: "FX" });
    if (kind !== "indices") for (const [name, label] of INDEX) if ((name.includes(text) || label.toUpperCase().includes(text)) && list.length < 7) list.push({ spec: specOf("indices", name, label), tag: "Index" });
    if (/^0X[0-9A-F]{40}$/.test(text)) { list.length = 0; list.push({ spec: { kind: "account", name: q.value.trim().toLowerCase(), label: "address" }, tag: "Watch" }); }
    else { if (!perps) { perps = []; fetch(where("share prices"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "meta" }), credentials: "omit", referrerPolicy: "no-referrer" }).then((r) => r.json()).then((m) => { perps = (m.universe ?? []).filter((u) => !u.isDelisted).map((u) => u.name); find(); }).catch(() => {}); }
      if (!listed) { listed = []; fetch(where("share prices"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "meta", dex: "xyz" }), credentials: "omit", referrerPolicy: "no-referrer" }).then((r) => r.json()).then((m) => { listed = (m.universe ?? []).filter((u) => !u.isDelisted).map((u) => String(u.name).replace(/^xyz:/, "")).filter((n) => !INDEX.has(n) && !MONEY.has(n)); find(); }).catch(() => {}); }
      if (kind !== "shares") { let k = 0; for (const name of listed) if (name.toUpperCase().startsWith(text) && k++ < 3) list.push({ spec: specOf("shares", name), tag: "Share contract, with book" }); }
      if (kind !== "crypto") { let k = 0; for (const name of perps) if (name.toUpperCase() === text && k++ < 1) list.push({ spec: specOf("crypto", name), tag: "Coin, with book" }); }
      let n = 0; for (const name of perps) if (name.toUpperCase().startsWith(text) && n++ < 3) list.push({ spec: { ...specOf("perp", name), note: "a perpetual contract" }, tag: "Perp, with book" }); }
    if (/^[A-Z0-9.:!_-]{1,24}$/.test(text)) list.push({ spec: { kind: "tv", name: text, label: text }, tag: "TradingView" });
    hits.replaceChildren(...list.map((h) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "k-hit";
      const moved = h.v?.open ? ((h.v.price - h.v.open) / h.v.open) * 100 : null;
      setMarkup(b, `<b></b><span class="k-hname"></span><span class="k-hfig"></span>`); b.children[0].textContent = h.spec.name; b.children[1].textContent = h.spec.kind === "tv" ? "Any ticker, charted by TradingView" : h.spec.kind === "account" ? "Positions, orders and fills of this address" : h.spec.label !== h.spec.name ? h.spec.label : h.tag ?? "";
      if (h.v) { b.children[2].textContent = `${h.spec.show(h.v.price)}  ${moved >= 0 ? "+" : "−"}${Math.abs(moved).toFixed(2)}%`; b.children[2].dataset.way = moved >= 0 ? "up" : "down"; } else b.children[2].textContent = h.tag ?? "";
      b.onpointerenter = () => chart?.warm(h.spec); b.onclick = () => { chart?.open(h.spec); hits.hidden = true; };
      return b;
    }));
    hits.hidden = !list.length; stat.findMs = +(performance.now() - t1).toFixed(2); stat.found = list.length;
  }
  q.addEventListener("input", find); q.addEventListener("focus", find);
  q.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") hits.firstChild?.click(); else if (e.key === "Escape") { q.value = ""; find(); q.blur(); } else if (e.key === "ArrowDown") { e.preventDefault(); hits.firstChild?.focus(); } });
  hits.addEventListener("keydown", (e) => { const at = document.activeElement; if (e.key === "ArrowDown") { e.preventDefault(); (at.nextSibling ?? hits.firstChild)?.focus(); } else if (e.key === "ArrowUp") { e.preventDefault(); (at.previousSibling ?? q).focus(); } else if (e.key === "Escape") q.focus(); });
  for (const name of ["click", "input", "change", "keyup"]) q.addEventListener(name, (e) => e.stopPropagation());
  addEventListener("pointerdown", (e) => { if (!hits.hidden && !box.querySelector(".k-find").contains(e.target)) hits.hidden = true; });
  // A source that has gone quiet is never shown as live: the mark greys, the card says how old its prices are, and the
  // source is asked again after a wait that doubles with each failure in a row (freshness.mjs).
  const QUIET = { crypto: 15000, shares: 30000, indices: 30000, fx: 120000 }, dot = box.querySelector(".k-live");
  let fails = 0, retry = 0, stale = false, seen = 0;
  setInterval(() => {
    if (document.hidden || box.hidden) return;
    const now = performance.now(), late = now - (last || t0) > QUIET[kind];
    if (last) seen = last;
    if (late !== stale) { stale = late; dot.dataset.stale = String(late); stat.stale = late; }
    if (late) { from.textContent = order.length ? `Not reached · prices from ${now - seen < 60000 ? `${Math.round((now - seen) / 1000)} s ago` : ago(now - seen)}` : "Not reached yet"; if (!retry) { fails++; stat.fails = fails; const wait = holdAfter(fails, 5000); stat.retryIn = wait; retry = setTimeout(() => { retry = 0; const keep = [book, order, tiles, seen]; open(kind); if (!book.size) { [book, order, tiles] = keep; grid.replaceChildren(...order.map((n) => tiles.get(n).el)); ranked = performance.now(); } }, wait); } }
    else if (stat.from && from.textContent !== stat.from) from.textContent = stat.from;
  }, 2000);
  let order = [], tiles = new Map(), dirty = false, last = 0, ranked = 0, turn = 0, kind = "crypto", calm = 1, show = money, shut = () => {};
  for (const [id, name] of KINDS) { const b = document.createElement("button"); b.type = "button"; b.className = "k-tab"; b.textContent = name; b.dataset.kind = id; b.setAttribute("role", "tab"); b.onclick = () => open(id); tabs.append(b); }

  // ---- where it sits: under the weather card, which the model draws. It follows that card when the page is redrawn.
  let placing = false;
  const place = () => { placing = false; const a = anchorOf(); if (!a) { box.hidden = true; return; } const r = a.getBoundingClientRect(), f = frame.getBoundingClientRect(); box.hidden = false; box.style.left = `${r.left - f.left}px`; box.style.top = `${r.bottom - f.top + 16}px`; box.style.width = `${r.width}px`; };
  const placeSoon = () => { if (!placing) { placing = true; requestAnimationFrame(place); } };
  new ResizeObserver(placeSoon).observe(frame); new MutationObserver(placeSoon).observe(frame, { childList: true, subtree: true }); addEventListener("resize", placeSoon); addEventListener("hologram:placed", placeSoon);

  function rank() {
    ranked = performance.now();
    order = [...book.entries()].sort((x, y) => y[1].vol - x[1].vol).slice(0, SHOWN).map(([name]) => name);
    tiles = new Map();
    grid.replaceChildren(...order.map((name, i) => {
      const w = Math.max(1, Math.min(3, table.span(i))), t = document.createElement("button"); t.type = "button"; t.onclick = () => chart?.open(specOf(kind, name, book.get(name)?.label)); t.onpointerenter = () => chart?.warm(specOf(kind, name));
      t.className = `k-tile w${w}`; setMarkup(t, `<span class="k-name"></span><span class="k-price"></span><span class="k-move"></span>`); t.firstChild.textContent = book.get(name).label ?? name;
      tiles.set(name, { el: t, price: t.children[1], move: t.children[2], address: "" });
      return t;
    }));
    stat.shown = order.length; placeSoon();
  }
  function draw() {
    dirty = false;
    if (!order.length || performance.now() - ranked > RERANK_MS) rank();
    const t1 = performance.now();
    for (const name of order) {
      const q = book.get(name), t = tiles.get(name);
      if (!q || !t || !q.open) continue;
      const moved = Math.round((Math.abs(q.price - q.open) / q.open) * 10000), up = q.price >= q.open, step = table.heat(moved * calm);
      const record = [name, show(q.price), up ? 1 : 0, step, `${up ? "+" : "−"}${(moved / 100).toFixed(2)}%`], address = recordAddress(record);
      if (address === t.address) { stat.kept++; continue; }
      t.address = address; t.price.textContent = record[1]; t.move.textContent = record[4]; t.el.dataset.heat = `${up ? "u" : "d"}${step}`; t.el.title = `${q.label ?? name} ${record[1]}, ${record[4]} since the day before. Press for its chart.`;
      stat.changed++;
    }
    const lead = order[0], q = lead ? book.get(lead) : null;
    if (pulse && q && q.price > 0) { pulse.show(specOf(kind, lead, q.label), q.price); pulse.tick(lead, q.price); }
    stat.draws++; stat.drawMs += performance.now() - t1;
  }
  const took = (n) => { const now = performance.now(); stat.messages++; stat.ticks += n; fails = 0; if (stat.firstTickMs === null) stat.firstTickMs = Math.round(now - t0); if (last) stat.lastGap = Math.round(now - last); last = now; if (!dirty) { dirty = true; setTimeout(draw, 0); } };   // not tied to the screen's refresh: a message a second is drawn when it comes
  const named = (ask) => { stat.from = table.asks.get(ask).host; from.textContent = stat.from; from.title = `Live from ${stat.from}`; };

  // ---- coins: every price of the exchange once a second on one connection; a second exchange when the first is silent
  function coins(mine, useSecond = false) {
    let ws, quiet = 0, again = 0;
    const second = () => { named("crypto ticks second"); ws = new WebSocket(where("crypto ticks second", {}, "wss")); ws.onopen = () => ws.send(JSON.stringify({ type: "subscribe", product_ids: SECOND.map((n) => `${n}-USD`), channels: ["ticker"] })); ws.onmessage = (e) => { if (mine !== turn) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type !== "ticker" || typeof m.product_id !== "string") return; const price = Number(m.price), open = Number(m.open_24h); if (!(price > 0) || !(open > 0)) return; book.set(m.product_id.split("-")[0], { price, open, vol: Number(m.volume_24h) * price }); took(1); }; };
    const first = () => {
      named("crypto ticks"); ws = new WebSocket(where("crypto ticks", {}, "wss"));
      quiet = setTimeout(() => { if (mine === turn && !stat.messages) { ws.close(); second(); } }, QUIET_MS);
      ws.onmessage = (e) => { if (mine !== turn) return; let list; try { list = JSON.parse(e.data); } catch { return; } if (!Array.isArray(list)) return; let n = 0; for (const x of list) { if (typeof x.s !== "string" || !x.s.endsWith("USDT")) continue; const name = x.s.slice(0, -4); if (NOT_A_COIN.test(name)) continue; const price = Number(x.c), open = Number(x.o), vol = Number(x.q); if (!(price > 0) || !(open > 0)) continue; book.set(name, { price, open, vol }); n++; } took(n); };
      ws.onerror = () => { if (mine === turn && !stat.messages) { clearTimeout(quiet); second(); } };
      ws.onclose = () => { if (mine === turn && stat.messages && !document.hidden && stat.from === table.asks.get("crypto ticks").host) again = setTimeout(first, 3000); };
    };
    if (useSecond) second(); else first();
    return () => { clearTimeout(quiet); clearTimeout(again); ws?.close(); };
  }
  // ---- shares and indices: contracts on one venue. The day's figures are read whole, then each new price is pushed.
  function contracts(mine, wanted) {
    let ws, timer = 0;
    named("share ticks");
    const read = async () => {
      const j = await (await fetch(where("share prices"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "metaAndAssetCtxs", dex: "xyz" }), credentials: "omit", referrerPolicy: "no-referrer" })).json();
      if (mine !== turn) return;
      let n = 0;
      (j[0]?.universe ?? []).forEach((u, i) => { const name = String(u.name ?? "").replace(/^xyz:/, ""), c = j[1]?.[i]; if (!c || u.isDelisted || !wanted(name)) return; const price = Number(c.midPx ?? c.markPx), open = Number(c.prevDayPx); if (!(price > 0) || !(open > 0)) return; book.set(name, { price, open, vol: Number(c.dayNtlVlm) || 0, label: INDEX.get(name) }); n++; });
      stat.reads++; took(n);
    };
    read().catch(() => {}); timer = setInterval(() => read().catch(() => {}), 5000);
    ws = new WebSocket(where("share ticks", {}, "wss"));
    ws.onopen = () => ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "allMids", dex: "xyz" } }));
    ws.onmessage = (e) => { if (mine !== turn) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m.channel !== "allMids") return; let n = 0; for (const [k, v] of Object.entries(m.data?.mids ?? {})) { const q = book.get(k.replace(/^xyz:/, "")), price = Number(v); if (q && price > 0 && price !== q.price) { q.price = price; n++; } } stat.pushes = (stat.pushes ?? 0) + 1; if (n) took(n); };
    return () => { clearInterval(timer); ws?.close(); };
  }
  // ---- currencies: spot pairs on one venue, pushed on every trade
  function pairs(mine) {
    named("currency ticks");
    const ws = new WebSocket(where("currency ticks", {}, "wss"));
    ws.onopen = () => ws.send(JSON.stringify({ method: "subscribe", params: { channel: "ticker", symbol: PAIRS } }));
    ws.onmessage = (e) => { if (mine !== turn) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m.channel !== "ticker" || !Array.isArray(m.data)) return; let n = 0; for (const d of m.data) { const price = Number(d.last), pct = Number(d.change_pct), at = PAIRS.indexOf(d.symbol); if (at < 0 || !(price > 0) || !Number.isFinite(pct)) continue; book.set(d.symbol, { price, open: price / (1 + pct / 100), vol: PAIRS.length - at }); n++; } if (n) took(n); };
    return () => ws.close();
  }
  function open(id, useSecond = false) {
    const k = KINDS.find((x) => x[0] === id) ?? KINDS[0];
    shut(); turn++; kind = k[0]; book = new Map(); order = []; tiles = new Map(); grid.replaceChildren(); last = 0; t0 = performance.now(); stat = fresh(); stat.kind = kind;
    calm = Math.max(1, table.calm(k[2])); show = kind === "fx" ? rate : money; note.textContent = k[3];
    for (const b of tabs.children) b.setAttribute("aria-selected", String(b.dataset.kind === kind));
    try { sessionStorage.setItem(KEY, kind); } catch {}
    shut = kind === "crypto" ? coins(turn, useSecond) : kind === "fx" ? pairs(turn) : contracts(turn, kind === "indices" ? (n) => INDEX.has(n) : (n) => !INDEX.has(n) && !MONEY.has(n));
    placeSoon();
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) { shut(); shut = () => {}; turn++; } else open(kind); });
  open(sessionStorage.getItem(KEY) ?? "crypto");
  lab.markets = { cut: () => { shut(); shut = () => {}; turn++; }, state: () => ({ ...stat, drawMs: +(stat.drawMs / Math.max(1, stat.draws)).toFixed(3) }), show: (id) => open(id), second: () => open("crypto", true), tiles: () => [...grid.children].slice(0, 5).map((t) => t.title) };
}
