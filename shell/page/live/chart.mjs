// chart.mjs: a price chart for one thing, opened from the Markets card.
// Where the page may read the prices itself (coins, the contract venue, currency pairs), it reads the candles from a
// named request of the model, gives the list an address (BLAKE3 of its canonical text) and draws it here on a canvas.
// The last candle follows the live price. Anything else, and "Full chart", is TradingView's own chart in a frame: its
// data is TradingView's and nothing there is labelled. The frame's address is a row of the model's table.
import { setMarkup } from "../dom.mjs";
import { table, where, hostOf } from "../table.mjs";
import { recordAddress } from "../kappa.mjs";

// label, step as the venues write it, the same step in minutes, how many candles, one candle in ms, words for the change
const RANGES = [["1D", "5m", 5, 288, 300e3, "past day"], ["1W", "1h", 60, 168, 3600e3, "past week"], ["1M", "4h", 240, 180, 14400e3, "past month"], ["1Y", "1d", 1440, 365, 86400e3, "past year"]];
const TV_STEP = { "1D": "5", "1W": "60", "1M": "240", "1Y": "D" };
const TV_NAME = new Map([["SP500", "SPX"], ["XYZ100", "NDX"], ["JP225", "NI225"], ["GOLD", "XAUUSD"], ["SILVER", "XAGUSD"], ["BRENTOIL", "UKOIL"], ["CL", "USOIL"]]);
const KEEP_MS = 30000;
const money = (v) => (v >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 0 }) : v >= 1 ? v.toFixed(2) : v >= 0.01 ? v.toFixed(4) : v.toPrecision(3));
const read = (url, more = {}) => fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", ...more }).then((r) => { if (!r.ok) throw new Error(`status ${r.status}`); return r.json(); });

/** The candles of one thing over one range, oldest first: [time in ms, open, high, low, close]. */
export async function candles(spec, range) {
  const [, step, minutes, count, ms] = range, now = Date.now();
  if (spec.kind === "crypto") return (await read(where("coin candles", { ID: `${spec.name}USDT`, STEP: step, LIMIT: count }))).map((r) => [r[0], +r[1], +r[2], +r[3], +r[4]]);
  if (spec.kind === "fx") { const j = await read(where("currency candles", { ID: spec.name.replace("/", ""), STEP: minutes })), key = Object.keys(j.result ?? {}).find((k) => k !== "last"); return (j.result?.[key] ?? []).slice(-count).map((r) => [r[0] * 1000, +r[1], +r[2], +r[3], +r[4]]); }
  const j = await read(where("share prices"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "candleSnapshot", req: { coin: spec.coin ?? `xyz:${spec.name}`, interval: step, startTime: now - count * ms, endTime: now } }) });
  return (Array.isArray(j) ? j : []).map((x) => [x.t, +x.o, +x.h, +x.l, +x.c]);
}
const hostFor = (kind) => hostOf(kind === "crypto" ? "coin candles" : kind === "fx" ? "currency candles" : "share prices");
const tvName = (spec) => (spec.kind === "crypto" || spec.kind === "perp" ? `BINANCE:${spec.name}USDT` : spec.kind === "fx" ? spec.name.replace("/", "") : TV_NAME.get(spec.name) ?? spec.name);

export async function mount(card) {
  await table.ready;
  const lab = (window.lab ??= {}), kept = new Map();
  const box = document.createElement("section"); box.id = "chart"; box.hidden = true; box.tabIndex = -1; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Chart");
  setMarkup(box, `<header><div class="c-id"><b class="c-name"></b><span class="c-sub"></span></div><div class="c-fig"><span class="c-price"></span><span class="c-move"></span></div><button type="button" class="c-wide" aria-label="Fill the window" aria-pressed="false"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button><button type="button" class="c-close" aria-label="Close the chart"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><div class="c-tools"><div class="c-ranges" role="tablist" aria-label="How far back"></div><button type="button" class="c-full" aria-pressed="false">Full chart</button></div><div class="c-stage"><canvas></canvas><div class="c-tip" hidden></div><div class="c-own"></div><p class="c-msg"></p></div><footer class="c-foot"></footer><aside class="c-side" hidden></aside>`);
  document.body.append(box);
  const $ = (c) => box.querySelector(c), canvas = $("canvas"), ctx = canvas.getContext("2d"), stage = $(".c-stage"), tip = $(".c-tip"), own = $(".c-own"), msg = $(".c-msg"), foot = $(".c-foot");
  let cur = null, turn = 0, hover = -1, wide = false, queued = false, venue = null, spots = null;
  const side = $(".c-side");
  const venueOf = () => (venue ??= import("./venue.mjs").then((m) => m.mount()));
  const spotOf = () => (spots ??= import("./spot.mjs").then((m) => m.mount()));
  const stat = (lab.chart = { last: null });
  for (const r of RANGES) { const b = document.createElement("button"); b.type = "button"; b.textContent = r[0]; b.setAttribute("role", "tab"); b.onclick = () => { if (cur) { cur.range = r; load(); } }; $(".c-ranges").append(b); }

  // ---- where it sits: beside the card it was opened from, or in the middle where there is no room
  function seat() {
    if (box.hidden || wide) return;
    const r = card.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, left = r.left - w - 14;
    box.style.left = `${left >= 8 ? left : Math.max(8, (innerWidth - w) / 2)}px`; box.style.top = `${Math.max(8, Math.min(left >= 8 ? r.top : (innerHeight - h) / 2, innerHeight - h - 8))}px`;
  }
  addEventListener("resize", () => { seat(); drawSoon(); }); new ResizeObserver(() => drawSoon()).observe(stage);

  // ---- the drawing
  const drawSoon = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; draw(); }); } };
  const when = (t, range, full) => { const d = new Date(t), day = d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }), hm = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }); return range[0] === "1D" ? (full ? `${day}, ${hm}` : hm) : range[0] === "1Y" ? (full ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : d.toLocaleDateString("en-GB", { month: "short", year: "2-digit" })) : full ? `${day}, ${hm}` : day; };
  function draw() {
    const c = cur, list = c?.list; if (!c || box.hidden || c.full || c.watched || !list?.length) return;
    const dpr = devicePixelRatio || 1, W = stage.clientWidth, H = stage.clientHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const padR = 58, padB = 22, padT = 10, w = W - padR, h = H - padB - padT, n = list.length;
    let lo = Infinity, hi = -Infinity; for (const k of list) { if (k[3] < lo) lo = k[3]; if (k[2] > hi) hi = k[2]; }
    const gap = (hi - lo) * 0.08 || hi * 0.01; lo -= gap; hi += gap;
    const x = (i) => (n > 1 ? (i / (n - 1)) * w : w / 2), y = (v) => padT + (1 - (v - lo) / (hi - lo)) * h, up = list[n - 1][4] >= list[0][1], ink = up ? "#2fd08a" : "#ff5d62";
    ctx.font = "11px Inter, system-ui, sans-serif"; ctx.textBaseline = "middle";
    for (let i = 0; i < 4; i++) { const v = lo + ((hi - lo) * (i + 0.5)) / 4, yy = Math.round(y(v)) + 0.5; ctx.strokeStyle = "rgba(255,255,255,0.055)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(w, yy); ctx.stroke(); ctx.fillStyle = "rgba(255,255,255,0.45)"; ctx.textAlign = "left"; ctx.fillText(c.spec.show(v), w + 8, yy); }
    ctx.textAlign = "center"; ctx.fillStyle = "rgba(255,255,255,0.4)"; for (let i = 0; i < 4; i++) { const at = Math.round(((i + 0.5) / 4) * (n - 1)); ctx.fillText(when(list[at][0], c.range, false), x(at), H - 9); }
    const fill = ctx.createLinearGradient(0, padT, 0, padT + h); fill.addColorStop(0, up ? "rgba(47,208,138,0.28)" : "rgba(255,93,98,0.26)"); fill.addColorStop(1, "rgba(0,0,0,0)");
    ctx.beginPath(); ctx.moveTo(x(0), y(list[0][4])); for (let i = 1; i < n; i++) ctx.lineTo(x(i), y(list[i][4]));
    ctx.strokeStyle = ink; ctx.lineWidth = 1.8; ctx.lineJoin = "round"; ctx.stroke();
    ctx.lineTo(x(n - 1), padT + h); ctx.lineTo(x(0), padT + h); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    const at = hover >= 0 ? Math.min(n - 1, hover) : n - 1, px = x(at), py = y(list[at][4]);
    if (hover >= 0) { ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(Math.round(px) + 0.5, padT); ctx.lineTo(Math.round(px) + 0.5, padT + h); ctx.stroke(); }
    else { const yy = Math.round(py) + 0.5; ctx.setLineDash([3, 4]); ctx.strokeStyle = ink; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(w, yy); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; ctx.fillStyle = ink; ctx.fillRect(w + 4, py - 9, padR - 6, 18); ctx.fillStyle = "#0c0d10"; ctx.textAlign = "left"; ctx.font = "600 11px Inter, system-ui, sans-serif"; ctx.fillText(c.spec.show(list[at][4]), w + 8, py); }
    ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(px, py, 3.5, 0, 7); ctx.fill(); ctx.strokeStyle = "#111317"; ctx.lineWidth = 2; ctx.stroke();
    tip.hidden = hover < 0;
    if (hover >= 0) { tip.textContent = `${c.spec.show(list[at][4])} · ${when(list[at][0], c.range, true)}`; tip.style.left = `${Math.max(4, Math.min(w - tip.offsetWidth - 4, px - tip.offsetWidth / 2))}px`; }
  }
  stage.addEventListener("pointermove", (e) => { const c = cur; if (!c?.list?.length || c.full) return; const r = stage.getBoundingClientRect(), w = r.width - 58; hover = Math.max(0, Math.min(c.list.length - 1, Math.round(((e.clientX - r.left) / w) * (c.list.length - 1)))); drawSoon(); });
  stage.addEventListener("pointerleave", () => { hover = -1; drawSoon(); });

  function head() {
    const c = cur; if (!c) return;
    $(".c-name").textContent = c.spec.label ?? c.spec.name; $(".c-sub").textContent = c.spec.label && c.spec.label !== c.spec.name ? c.spec.name : "";
    const list = c.list, price = list?.length ? list[list.length - 1][4] : c.spec.live?.() ?? null;
    $(".c-price").textContent = price != null && !c.tvOnly ? c.spec.show(price) : "";
    if (list?.length && !c.tvOnly) { const first = list[0][1], pct = ((price - first) / first) * 100; $(".c-move").textContent = `${pct >= 0 ? "+" : "−"}${Math.abs(pct).toFixed(2)}% ${c.range[5]}`; $(".c-move").dataset.way = pct >= 0 ? "up" : "down"; } else $(".c-move").textContent = "";
    for (const b of $(".c-ranges").children) b.setAttribute("aria-selected", String(b.textContent === c.range[0]));
    $(".c-full").setAttribute("aria-pressed", String(!!c.full)); $(".c-full").hidden = !!c.tvOnly;
    box.classList.toggle("framed", !!c.full);
  }
  const fetched = (spec, range) => { const key = `${spec.kind}:${spec.name}:${range[0]}`, had = kept.get(key); if (had && performance.now() - had.at < KEEP_MS) return had.job; const job = candles(spec, range); kept.set(key, { at: performance.now(), job }); job.catch(() => kept.delete(key)); return job; };
  async function load() {
    const c = cur, mine = ++turn, t0 = performance.now(); if (!c) return;
    hover = -1; msg.textContent = ""; head();
    if (c.full) {
      const f = document.createElement("iframe"); f.src = where("full chart", { ID: tvName(c.spec), STEP: TV_STEP[c.range[0]] }); f.title = `Chart of ${c.spec.name}`; f.referrerPolicy = "strict-origin-when-cross-origin"; f.allow = "fullscreen";
      f.addEventListener("load", () => { if (mine === turn) stat.last = { name: c.spec.name, way: "frame", ms: Math.round(performance.now() - t0) }; });
      own.replaceChildren(f); foot.textContent = `Shown in TradingView's own chart (${hostOf("full chart")}). Its prices are TradingView's; nothing here is labelled.${c.tvOnly ? " No open order book was found for this ticker." : ""}`;
      return;
    }
    own.replaceChildren();
    try {
      const list = await fetched(c.spec, c.range);
      if (mine !== turn) return;
      if (!list.length) throw new Error("no prices came");
      c.list = list.map((k) => [...k]); const address = recordAddress(list.map((k) => k.map(String)));
      const ms = Math.round(performance.now() - t0); stat.last = { name: c.spec.name, way: "drawn here", range: c.range[0], candles: list.length, ms, address };
      foot.textContent = `${list.length} candles from ${hostFor(c.spec.kind)} · ${address.slice(0, 23)}… · ${ms} ms${c.spec.note ? ` · ${c.spec.note}` : ""}`;
      head(); draw();
    } catch (e) { if (mine !== turn) return; c.list = null; ctx.clearRect(0, 0, canvas.width, canvas.height); msg.textContent = `No chart could be read here (${String(e.message).slice(0, 50)}). "Full chart" shows TradingView's.`; foot.textContent = ""; head(); }
  }
  // The last candle follows the live price the card already holds.
  setInterval(() => { const c = cur; if (!c || box.hidden || c.full || !c.list?.length || document.hidden) return; const p = c.spec.live?.(); if (!(p > 0)) return; const k = c.list[c.list.length - 1]; if (k[4] === p) return; k[4] = p; if (p > k[2]) k[2] = p; if (p < k[3]) k[3] = p; head(); if (hover < 0) drawSoon(); }, 1000);

  const handle = {
    /** spec: { kind: "crypto" | "shares" | "indices" | "fx" | "tv", name, label?, show?, live?, note? }. "tv" is any ticker the page cannot read itself. */
    open(spec) {
      const tvOnly = spec.kind === "tv", watched = spec.kind === "account", coin = spec.kind === "perp" ? spec.name : spec.kind === "shares" || spec.kind === "indices" ? `xyz:${spec.name}` : null;
      cur = { spec: { show: money, ...spec, coin }, range: cur?.range ?? RANGES[0], list: null, full: tvOnly, tvOnly, watched };
      const spot = spec.kind === "crypto" || spec.kind === "fx", sided = !!coin || spot;
      box.classList.toggle("venue", sided); box.classList.toggle("account", watched); side.hidden = !sided; side.replaceChildren();
      if (coin || watched) { const c = cur; venueOf().then((v) => { if (cur !== c) return; if (watched) v.account(own, spec.name); else v.market(side, c.spec); }).catch((e) => { lab.venueError = String(e.message); }); }
      else venue?.then((v) => v.shut());
      if (spot) { const c = cur; spotOf().then((v) => { if (cur === c) v.market(side, c.spec, (next) => handle.open(next)); }).catch((e) => { lab.spotError = String(e.message); }); }
      else spots?.then((v) => v.shut());
      if (watched) { box.hidden = false; box.classList.remove("in"); void box.offsetWidth; box.classList.add("in"); seat(); turn++; own.replaceChildren(); ctx.clearRect(0, 0, canvas.width, canvas.height); msg.textContent = ""; foot.textContent = `What ${hostOf("share prices")} says this address holds.`; $(".c-name").textContent = `${spec.name.slice(0, 8)}…${spec.name.slice(-6)}`; $(".c-sub").textContent = "An address, watched"; $(".c-price").textContent = ""; $(".c-move").textContent = ""; box.focus({ preventScroll: true }); return; }
      box.hidden = false; box.classList.remove("in"); void box.offsetWidth; box.classList.add("in"); seat(); load(); box.focus({ preventScroll: true });
    },
    /** Reads the first range ahead of a press, so the chart is there when it opens. */
    warm(spec) { if (spec.kind !== "tv") fetched(spec, cur?.range ?? RANGES[0]).catch(() => {}); },
    close() { turn++; cur = null; box.hidden = true; own.replaceChildren(); side.replaceChildren(); venue?.then((v) => v.shut()); spots?.then((v) => v.shut()); widen(false); },
    showing: () => cur?.spec.name ?? null,
  };
  const widen = (on) => { wide = on; box.classList.toggle("wide", on); $(".c-wide").setAttribute("aria-pressed", String(on)); if (!on) seat(); drawSoon(); };
  $(".c-close").onclick = () => handle.close(); $(".c-wide").onclick = () => widen(!wide);
  $(".c-full").onclick = () => { if (cur && !cur.tvOnly) { cur.full = !cur.full; load(); } };
  box.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (wide) widen(false); else handle.close(); } });
  addEventListener("pointerdown", (e) => { if (!box.hidden && !wide && !box.contains(e.target) && !card.contains(e.target)) handle.close(); });
  stat.open = handle.open; stat.close = handle.close; stat.state = () => cur && { name: cur.spec.name, kind: cur.spec.kind, range: cur.range[0], candles: cur.list?.length ?? 0, full: !!cur.full, price: $(".c-price").textContent, move: $(".c-move").textContent, foot: foot.textContent, msg: msg.textContent };
  return handle;
}
