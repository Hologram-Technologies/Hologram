// SPDX-License-Identifier: Apache-2.0
// Linux, off the page's own thread: checks the release by its one name, wakes the saved Linux and passes bytes both ways.
import { blake3, toHex, ready } from "../hash.mjs";
// THE ONE NAME: the BLAKE3 of the release root (hologram.hub.release/1). It names every other file by its own BLAKE3.
const RELEASE = "beac9da2f841c775955f35b6b9252710675da9573159c72a80a285dccf631e58";
// A stretch is one call of the engine, a whole number of its blocks of 4,096 steps. The shell waits when its prompt
// ended in "# " and the question where the cursor is (ESC [6n), and QUIET stretches then passed with nothing printed and
// nothing typed. The question alone is not enough: vi asks it too, and then works on.
const STRETCH = 16384, QUIET = 16;
const utf8 = new TextEncoder(), text = new TextDecoder(), hex = (n, digits) => n.toString(16).padStart(digits, "0");
let engine, pieces = [], rung = () => {}, phase = "refused";
const hop = new MessageChannel(), turn = () => new Promise((ok) => { hop.port1.onmessage = ok; hop.port2.postMessage(0); }); // one channel for the whole run
const file = async (path, name) => { const b = new Uint8Array(await (await fetch(`files/${path}`, { cache: "no-cache" })).arrayBuffer()); if (toHex(blake3(b)) !== name) throw new Error(path); return b; };
function ask(...parts) { // the ask in, the answer out; the engine says no with anything but "."
  let at = engine.request_room(parts.reduce((k, b) => k + b.length, 0)); const m = new Uint8Array(engine.memory.buffer);
  for (const b of parts) { m.set(b, at); at += b.length; }
  engine.call(); const t = text.decode(new Uint8Array(engine.memory.buffer, engine.answer_at(), engine.answer_size()));
  if (t[0] !== ".") throw new Error("no answer"); return t;
}
const bytes = (t) => Uint8Array.from({ length: t.length / 2 }, (_, i) => parseInt(t.slice(2 * i, 2 * i + 2), 16));
function stretch(keys) { // "." taken left (4 digits each), the bytes left, the stop (4 digits), the bytes printed
  const t = ask(utf8.encode(`R${hex(STRETCH, 8)}${hex(keys.length, 4)}${toHex(keys)}`)), at = 9 + 2 * parseInt(t.slice(5, 9), 16);
  return { left: bytes(t.slice(9, at)), stop: parseInt(t.slice(at, at + 4), 16), said: bytes(t.slice(at + 4)) };
}
onmessage = ({ data }) => { for (let i = 0; i < data.length; i += 256) pieces.push(data.slice(i, i + 256)); rung(); };
try {
  await ready; const { files } = JSON.parse(text.decode(await file("release.json", RELEASE))), names = Object.fromEntries(files.map((f) => [f.path, f.blake3]));
  const [program, packed] = await Promise.all(["linux-engine.wasm", "linux-saved.gz"].map((path) => file(path, names[path])));
  phase = "stopped"; postMessage({ state: "waking", release: RELEASE });
  const saved = new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  engine = (await WebAssembly.instantiate(program, {})).instance.exports; ask(utf8.encode("L"), saved);
  pieces = [Uint8Array.of(13)]; // the saved Linux keeps no printed text: Enter once, and it prints its prompt
  for (let quiet = 0, asked = false, last = ""; ;) {
    await turn(); const keys = pieces.shift() ?? new Uint8Array(), { left, stop, said } = stretch(keys);
    if (left.length) pieces.unshift(left);
    if (said.length) { last = (last + text.decode(said)).slice(-6); asked = last === "# \x1b[6n"; postMessage({ said, state: "running" }); }
    if (stop) throw new Error(`stop ${stop}`);
    quiet = said.length + keys.length ? 0 : quiet + 1;
    if (asked && quiet >= QUIET && !pieces.length) { postMessage({ state: "ready" }); await new Promise((ok) => { rung = ok; }); quiet = 0; }
  }
} catch (e) { postMessage({ state: engine?.memory_refused() || /out of memory|allocat/i.test(e.message) ? "memory" : phase, error: e.message }); }
