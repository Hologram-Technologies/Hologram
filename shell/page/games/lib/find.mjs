// Finding games by words, for a page that is not the games page (the home page's find field).
// It needs only the shelf (shelf.json, already read) and the address of the folder of pieces.
//   const find = finder(shelf, new URL("./games/kappa/", location.href).href);
//   const { ready, titles, total } = await find("zelda", { limit: 8 });
// `ready`: games on the shelf, playable now: { title, about, console, address, picture }. Open one with #open=<address>.
// `titles`: titles from the index with no file here yet: { title, region, console, file }, and year, developer, genre where known. Show the games page at
//           them with #find=<words>; a press there asks the person for their own file.
// `total`: how many index titles matched in all. The index (one packed piece, shelf.index.packed) is read on the first call
// that has three letters or more, hashed against its address by lib/pieces.mjs, and kept.
import { piece } from "./pieces.mjs";
import { read, unpack, facts, plain } from "./titles.mjs";

export function finder(shelf, base) {
  const indexes = new Map();
  let packed = null, factsPiece = null;
  // year, developer, genre of a title, where the facts piece has them; added to a title row as those three fields.
  const known = () => shelf.index?.facts ? (factsPiece ??= piece(shelf.index.facts.address, base).then(facts).catch(() => null)) : null;
  const mapOf = (row) => shelf.index?.packed ? (packed ??= piece(shelf.index.packed.address, base).then(unpack)).then((all) => all.get(row.system) ?? new Map()) : piece(row.index, base).then(read);
  const indexOf = (row) => { if (!indexes.has(row.system)) indexes.set(row.system, mapOf(row).then((map) => [...new Set(map.values())])); return indexes.get(row.system); };
  return async function find(words, { limit = 8 } = {}) {
    const parts = String(words).toLowerCase().split(/\s+/).filter(Boolean), has = (text) => parts.every((p) => text.includes(p));
    if (!parts.length) return { ready: [], titles: [], total: 0 };
    const ready = (shelf.games ?? []).filter((g) => has(`${g.title} ${g.about} ${g.console?.name ?? ""}`.toLowerCase())).slice(0, limit).map((g) => ({ title: g.title, about: g.about, console: g.console?.name ?? "Hologram", address: g.address, picture: g.picture ?? null }));
    const titles = []; let total = 0;
    if (parts.join("").length >= 3) for (const row of (shelf.systems ?? []).filter((r) => r.console)) for (const name of await indexOf(row)) if (has(name.toLowerCase())) { total++; if (titles.length < limit) titles.push({ ...plain(name), console: row.console, file: name, ...((await known())?.get(row.system)?.get(name) ?? {}) }); }
    return { ready, titles, total };
  };
}
