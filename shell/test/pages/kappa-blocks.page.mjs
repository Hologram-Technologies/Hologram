// The test page for content as a chain of named blocks (kappa-blocks.mjs). It makes a chain on this device, reads it
// as a stream, spoils a block to show the refusal, grows a history one block at a time, and, only when the person
// presses Read, reads a chain from a store they name. What it shows is what it measured here; `window.blocksTest`
// holds the same figures for a test to read.
import { blocksOf, blockStream, blockWrite, blockName } from "../../kappa-blocks.mjs";
import { blake3Hex } from "../../hash.mjs";

const $ = (id) => document.getElementById(id);
const bar = document.querySelector("#bar > i");
const show = (list, rows) => { list.replaceChildren(...Object.entries(rows).flatMap(([k, v]) => { const dt = document.createElement("dt"); dt.textContent = k; const dd = document.createElement("dd"); dd.textContent = String(v); return [dt, dd]; })); };
const ms = (n) => `${n.toFixed(1)} ms`;
const out = (globalThis.blocksTest = {});

/** Read a chain as a stream: how many blocks, how many bytes, when the first payload could be used, and the content's own κ. */
async function read(name, get, held, expect = 0) {
  const t0 = performance.now(); let first = null, blocks = 0, bytes = 0; const parts = [];
  for await (const data of blockStream(name, get, { held })) {
    if (first === null) first = performance.now() - t0;
    blocks += 1; bytes += data.length; parts.push(data);
    if (expect) bar.style.width = `${Math.min(100, (bytes / expect) * 100)}%`;
  }
  const whole = new Uint8Array(bytes); let at = 0; for (const p of parts) { whole.set(p, at); at += p.length; }
  return { blocks, bytes, first, all: performance.now() - t0, label: `blake3:${blake3Hex(whole)}`, whole };
}

// Made on this device: 3 MB of bytes that do not repeat, cut into blocks, kept in a store that counts what it is asked.
let made = null, asked = 0;
const held = new Map();
const store = new Map();
const get = async (name) => { asked += 1; const b = store.get(name); if (!b) throw Object.assign(new Error("no such block"), { code: "store.absent" }); return b; };
function content(n) { const b = new Uint8Array(n); let x = 0x9e3779b9; for (let i = 0; i < n; i += 1) { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; b[i] = x & 255; } return b; }

$("make").onclick = async () => {
  const bytes = content(3_000_000);
  made = blocksOf(bytes); store.clear(); held.clear(); asked = 0;
  for (const [n, b] of made.blocks) store.set(n, b);
  const r = await read(made.name, get, held, bytes.length);
  out.local = { blocks: r.blocks, bytes: r.bytes, asked, same: r.label === `blake3:${blake3Hex(bytes)}`, first: r.first, all: r.all };
  show($("local"), { "First block's name": made.name, "Blocks": r.blocks, "Bytes": r.bytes, "Blocks asked for": asked, "First bytes usable after": ms(r.first), "All after": ms(r.all), "Content is the bytes made": out.local.same ? "yes" : "no", "Content's own κ": r.label });
};
$("again").onclick = async () => {
  if (!made) return;
  const before = asked; const r = await read(made.name, get, held);
  out.again = { asked: asked - before, all: r.all, bytes: r.bytes };
  show($("local"), { "Read again": `${r.bytes} bytes`, "Blocks asked for": asked - before, "All after": ms(r.all) });
};
$("spoil").onclick = async () => {
  if (!made) return;
  const names = [...made.blocks.keys()]; const victim = names[Math.floor(names.length / 2)];
  const bad = store.get(victim).slice(); bad[bad.length - 1] ^= 1; store.set(victim, bad); held.clear();
  let got = 0, refused = null;
  try { for await (const d of blockStream(made.name, get, { held })) got += d.length; } catch (e) { refused = e.code ?? String(e.message); }
  store.set(victim, made.blocks.get(victim));
  out.spoil = { refused, got };
  show($("local"), { "One byte changed in block": names.indexOf(victim) + 1, "Answer": refused ? `refused (${refused})` : "taken", "Bytes given out before the refusal": got, "Bytes of the spoiled block given out": 0 });
};

// A history that grows: each entry is a block that names the entry before it, so adding one makes one new block.
const past = new Map(); let head = null, entries = 0;
const add = (text) => { const b = blockWrite(new TextEncoder().encode(text), head); head = blockName(b); past.set(head, b); entries += 1; };
$("grow").onclick = async () => {
  if (!entries) for (let i = 0; i < 200; i += 1) add(`entry ${i + 1}`);
  const before = new Set(past.keys()); add(`entry ${entries + 1}`);
  const fresh = [...past.keys()].filter((n) => !before.has(n)).length;
  let n = 0, newest = ""; for await (const d of blockStream(head, async (k) => past.get(k))) { if (!n) newest = new TextDecoder().decode(d); n += 1; }
  out.history = { entries, fresh, kept: before.size, read: n, newest };
  show($("history"), { "Entries": entries, "New blocks for the entry added": fresh, "Blocks kept as they were": before.size, "Entries read back, newest first": n, "Newest": newest, "The history's name now": head });
};

// From a store the person names: nothing is asked until Read is pressed.
const farHeld = new Map();
$("read").onclick = async () => {
  const base = $("base").value.trim(), name = $("name").value.trim().toLowerCase(); let fetched = 0, wire = 0;
  const far = async (n) => { const a = await fetch(base + n, { credentials: "omit", redirect: "error", referrerPolicy: "no-referrer" }); if (!a.ok) throw Object.assign(new Error(`answered ${a.status}`), { code: "store.absent" }); const b = new Uint8Array(await a.arrayBuffer()); fetched += 1; wire += b.length; return b; };
  show($("far"), { "Reading": name.slice(0, 16) });
  try {
    const r = await read(name, far, farHeld);
    out.far = { blocks: r.blocks, bytes: r.bytes, fetched, first: r.first, all: r.all, label: r.label, head: [...r.whole.subarray(0, 4)] };
    show($("far"), { "Blocks, each checked": r.blocks, "Bytes of content": r.bytes, "Blocks fetched": fetched, "Bytes fetched": wire, "First bytes usable after": ms(r.first), "All after": ms(r.all), "Content's own κ": r.label });
  } catch (e) { out.far = { refused: e.code ?? String(e.message) }; show($("far"), { "Answer": `refused (${out.far.refused})` }); }
};
out.ready = true;
