/* ---------- search: typed filters, worked out on this device; nothing is sent ---------- */
const SQF = [["from:", "Who sent it", "from:me, or a name"], ["in:", "Which chat", "in: and part of its name"], ["during:", "Lately", "during:today, during:7d"], ["before:", "Before a day", "before:2026-12-01"], ["after:", "After a day", "after:yesterday"], ["on:", "On one day", "on:today"], ['"', "Exact words", '"two words"'], ["-", "Leave a word out", "-draft"]];
const SQDAY = 864e5;
const sqDay = v => { const d = new Date(); d.setHours(0, 0, 0, 0); if (v === "today") return +d; if (v === "yesterday") return +d - SQDAY; const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v); return m ? +new Date(+m[1], +m[2] - 1, +m[3]) : NaN; };
function sqParse(raw) {   // the words, the words left out, and the filters; a filter not understood is reported, never guessed
  const f = { words: [], not: [], from: null, inr: null, lo: -Infinity, hi: Infinity, bad: [] };
  for (let t of raw.match(/-?"[^"]*"?|\S+/g) || []) {
    const neg = t[0] === "-" && t.length > 1; if (neg) t = t.slice(1);
    if (/^(from|in|during|before|after|on):$/i.test(t)) continue;   // a filter still being typed
    const m = /^(from|in|during|before|after|on):(.+)$/i.exec(t);
    if (m && !neg) { const k = m[1].toLowerCase(), v = m[2].toLowerCase();
      if (k === "from") f.from = v; else if (k === "in") f.inr = v;
      else if (k === "during") { const n = v === "today" ? 1 : /^\d+d$/.test(v) ? parseInt(v, 10) : 0; if (n > 0) f.lo = Math.max(f.lo, sqDay("today") - (n - 1) * SQDAY); else f.bad.push(t); }
      else { const d = sqDay(v); if (isNaN(d)) f.bad.push(t); else if (k === "before") f.hi = Math.min(f.hi, d); else if (k === "after") f.lo = Math.max(f.lo, d + SQDAY); else { f.lo = Math.max(f.lo, d); f.hi = Math.min(f.hi, d + SQDAY); } }
      continue; }
    const w = t.replace(/^"|"$/g, "").toLowerCase(); if (w) (neg ? f.not : f.words).push(w);
  }
  return f;
}
const sqReady = f => f.words.join("").length >= 2 || !!f.from || !!f.inr || f.lo > -Infinity || f.hi < Infinity;
const sqWho = id => (id === "me" ? "you me" : String((U[id] && U[id].n) || "")).toLowerCase();
// One decision per message, from five facts the page reads off it: in the time window, sent by the one asked for,
// in the chat asked for, every word present, no left-out word present. SQRULE is that decision; the proved rule
// replaces it when its archive is loaded (see the README, "Search").
let SQRULE = (inTime, byWho, inChat, allWords, noneOut) => inTime && byWho && inChat && allWords && !noneOut ? 1 : 0;
const sqFind = (f, rooms) => { const h = [];
  for (const r of rooms) { const inChat = !f.inr || String(r.name || "").toLowerCase().includes(f.inr);
    for (const e of r.ev) { if (e.t !== "m" || e.del) continue; const s = lc(e);
      const byWho = !f.from || (f.from === "me" ? e.from === "me" : e.from !== "me" && sqWho(e.from).includes(f.from));
      if (SQRULE(e.ts >= f.lo && e.ts < f.hi, byWho, inChat, f.words.every(w => s.includes(w)), f.not.some(w => s.includes(w))) === 1) h.push([r, e]); } }
  return h.sort((a, b) => b[1].ts - a[1].ts); };
const sqSnip = (e, f) => f.words.length ? snip(e, f.words[0], 12) : esc(e.body.slice(0, 90));
const sqBad = f => f.bad.length ? `<div class="note" role="status"><span>Not understood: ${esc(f.bad.join(" "))}. A day is today, yesterday or a date like 2026-12-10; during: takes today or a number of days, like 7d.</span></div>` : "";
const sqHints = () => `<div class="sect" style="padding-left:0">Filters</div>` + SQF.map(([k, t, x]) => `<button class="o" data-sqf="${esc(k)}"><span class="grow" style="min-width:0"><b>${esc(t)}</b><span class="snip">${esc(x)}</span></span><code>${esc(k)}</code></button>`).join("")
  + `<p class="fine">Searched on this device only. Combine them: from:me during:7d "two words" -draft</p>`;
function sqShow(sc, t) {   // the live preview: the message found, with the two before and after it in its chat
  const b = t && t.closest && t.closest("[data-hit]"), p = $("#sqp", sc); if (!b || !p) return;
  const [rid, eid] = b.dataset.hit.split("|"), r = R(rid); if (!r) return;
  const ms = r.ev.filter(x => x.t === "m" && !x.del), i = ms.findIndex(x => String(x.id) === eid); if (i < 0) return;
  p.innerHTML = `<div class="sect" style="padding-left:0">${esc(r.name)}</div>` + ms.slice(Math.max(0, i - 2), i + 3).map(x => `<div class="pv${x === ms[i] ? " on" : ""}"><b>${esc(x.from === "me" ? "You" : first(x.from))}</b> <span style="color:var(--ink3)">${listTime(x.ts)}</span><div>${esc(x.body)}</div></div>`).join("");
}
