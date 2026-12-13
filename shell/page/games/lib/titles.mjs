// The title index: which file is which game. An index piece is text, one line per file: the first 16 hex of the
// file's SHA-1, a tab, the game's name (from the libretro database's No-Intro lists, CC-BY-SA-4.0; see index.mjs).
// SHA-1 is used only because that is what those lists carry; it names nothing here. Pieces stay named by BLAKE3.
const hex = (buffer) => { let s = ""; for (const b of new Uint8Array(buffer)) s += b.toString(16).padStart(2, "0"); return s; };

/** The index key of some bytes. */
export const keyOf = async (bytes) => hex(await crypto.subtle.digest("SHA-1", bytes)).slice(0, 16);

/** The keys a file may be listed under: as it is, and without the header some copies carry in front of the game. */
export async function keysOf(bytes) {
  const keys = [await keyOf(bytes)];
  // An NES file starts with a 16-byte header ("NES" and 0x1A) that the lists leave out.
  if (bytes.length > 16 && bytes[0] === 0x4e && bytes[1] === 0x45 && bytes[2] === 0x53 && bytes[3] === 0x1a) keys.push(await keyOf(bytes.subarray(16)));
  // Some Super NES copies carry a 512-byte header: the rest is then a whole number of 1,024-byte blocks.
  if (bytes.length % 1024 === 512) keys.push(await keyOf(bytes.subarray(512)));
  return keys;
}

/** An index piece's text as a map from key to name. */
export function read(bytes) {
  const map = new Map(), text = new TextDecoder().decode(bytes);
  for (let at = 0; at < text.length;) { const end = text.indexOf("\n", at), line = text.slice(at, end < 0 ? text.length : end); at = end < 0 ? text.length : end + 1; if (line.length > 17 && line[16] === "\t") map.set(line.slice(0, 16), line.slice(17)); }
  return map;
}

/** The packed index: one piece holding the index of every system a console here plays. A line "@" and a system's name
 * starts that system's lines. Returns a map from system name to that system's map from key to name. */
export function unpack(bytes) {
  const all = new Map(), text = new TextDecoder().decode(bytes); let map = null;
  for (let at = 0; at < text.length;) { const end = text.indexOf("\n", at), line = text.slice(at, end < 0 ? text.length : end); at = end < 0 ? text.length : end + 1; if (line[0] === "@") all.set(line.slice(1), map = new Map()); else if (map && line.length > 17 && line[16] === "\t") map.set(line.slice(0, 16), line.slice(17)); }
  return all;
}

/** The packed facts: one piece, a line "@" and a system's name, then that system's lines: name, tab, year, tab,
 * developer, tab, genre (see meta.mjs). Returns a map from system name to a map from title name to { year, developer, genre }. */
export function facts(bytes) {
  const all = new Map(), text = new TextDecoder().decode(bytes); let map = null;
  for (let at = 0; at < text.length;) { const end = text.indexOf("\n", at), line = text.slice(at, end < 0 ? text.length : end); at = end < 0 ? text.length : end + 1; if (line[0] === "@") { all.set(line.slice(1), map = new Map()); continue; } const f = line.split("\t"); if (map && f.length === 4) map.set(f[0], { year: f[1], developer: f[2], genre: f[3] }); }
  return all;
}

/** "Super Game (USA, Europe) (Rev 1)" as a title and the first bracket's words. */
export function plain(name) {
  const first = /\(([^)]*)\)/.exec(name);
  return { title: name.replace(/\s*\([^)]*\)/g, "").trim() || name, region: first ? first[1] : "" };
}
