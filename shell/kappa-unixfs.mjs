// κ UnixFS view: the same bytes as an object's chain, laid out as a UnixFS file, so any IPFS gateway can put the file
// together and answer Range requests with no Hologram code. The leaves are raw blocks holding exactly the chain blocks'
// payloads, in order (the first may be short), so a holder serves them by cutting them out of the chain blocks it
// already keeps: no second copy. Above them, dag-pb nodes of at most 174 links (UnixFS File, with filesize and
// blocksizes) lead to one root. A one-block object's root is its raw leaf. Every CID is BLAKE3-256.
// Built from the public dag-pb and UnixFS specifications.
import { blake3, toHex } from "./hash.mjs";
import { cidOf } from "./kappa-cid.mjs";

export const LINKS = 174;
const RAW = 0x55, DAG_PB = 0x70;
const varint = (n) => { const out = []; while (n >= 0x80) { out.push((n % 128) | 0x80); n = Math.floor(n / 128); } out.push(n); return out; };
const key = (field, wire) => varint(field * 8 + wire);
const lengthDelimited = (field, bytes) => [...key(field, 2), ...varint(bytes.length), ...bytes];
const hexOf = (bytes) => toHex(blake3(bytes));
const cidBytes = (codec, hex) => [1, codec, 0x1e, 32, ...hex.match(/../g).map((h) => parseInt(h, 16))];

/** UnixFS Data of a File node: Type File (2), filesize, blocksizes. */
export function fileData(sizes) {
  const total = sizes.reduce((n, s) => n + s, 0);
  return Uint8Array.from([...key(1, 0), 2, ...key(3, 0), ...varint(total), ...sizes.flatMap((s) => [...key(4, 0), ...varint(s)])]);
}

/** A dag-pb node's bytes: its links (Hash, Name "", Tsize) in order, then its Data. */
export function pbNode(links, data) {
  const out = [];
  for (const l of links) out.push(...lengthDelimited(2, [...lengthDelimited(1, cidBytes(l.codec, l.hex)), ...lengthDelimited(2, []), ...key(3, 0), ...varint(l.tsize)]));
  out.push(...lengthDelimited(1, data));
  return Uint8Array.from(out);
}

/**
 * The UnixFS view of an object whose chain payloads, in order, are `payloads` (Uint8Arrays). Gives { root, nodes: Map
 * CID -> dag-pb bytes, leaves: [{ cid, hex, size }] } (leaves in file order; their bytes are the payloads).
 */
export function unixfsOf(payloads) {
  if (!payloads.length) payloads = [new Uint8Array()];
  const nodes = new Map();
  let level = payloads.map((p) => { const hex = hexOf(p); return { codec: RAW, hex, size: p.length, tsize: p.length }; });
  const leaves = level.map((l) => ({ cid: cidOf(`blake3:${l.hex}`, "raw"), hex: l.hex, size: l.size }));
  while (level.length > 1) {
    const up = [];
    for (let i = 0; i < level.length; i += LINKS) {
      const part = level.slice(i, i + LINKS), bytes = pbNode(part, fileData(part.map((p) => p.size))), hex = hexOf(bytes);
      const cid = cidOf(`blake3:${hex}`, "dag-pb");
      nodes.set(cid, bytes);
      up.push({ codec: DAG_PB, hex, size: part.reduce((n, p) => n + p.size, 0), tsize: bytes.length + part.reduce((n, p) => n + p.tsize, 0) });
    }
    level = up;
  }
  const top = level[0];
  return { root: cidOf(`blake3:${top.hex}`, top.codec === RAW ? "raw" : "dag-pb"), nodes, leaves };
}
