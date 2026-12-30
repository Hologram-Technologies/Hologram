// kappa-cid.mjs: one digest, two spellings. A store label ("blake3:<64 hex>": the plain BLAKE3 of an object's bytes, as
// store.mjs labelOf and prism-registry write it) and a CIDv1 whose multihash is BLAKE3-256 name the same 32-byte digest;
// this converts between them, both ways, exactly. It is NOT for LexLean's own κ-labels, which are framed hashes over
// LexLean's canonical carriers and differ from a CID over a DAG-CBOR block: a block that carries a LexLean object keeps
// LexLean's label inside it as a field, to be checked against LexLean's output.
// Built from the public CID, multihash and multibase specifications only.
//   CIDv1 bytes = varint(1) varint(codec) varint(0x1e BLAKE3) varint(32) digest; text = "b" + base32 (RFC 4648, lower,
//   no padding).
// Codecs: raw (0x55) for bytes kept as they are (a skill's LexLean text), dag-cbor (0x71) for a canonical DAG-CBOR block.
// dag-pb (0x70) names the UnixFS nodes of an object.s gateway view (kappa-unixfs.mjs).
//
// The answers come from the LexLean model KappaCid, projected to certified rust-std and compiled into origin.wasm.
// This file maps strings, refusals and the codec name. The handwritten converter this replaces is in git at origin/main.
import { loadModuleSync } from "./wasm-load.mjs";

const module = loadModuleSync(new URL("./origin.wasm", import.meta.url), "blake3:2e20ad54ce1678e6dc1326f45a6e5ad9b695cf8db10fdafcf587798c27ab50cc");
const encode = new TextEncoder();
const decode = new TextDecoder();
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const tagged = (out) => ({ tag: out[0], rest: out.subarray(1) });
const messages = {
  "cid.label": "a κ label is blake3:<64 hex>",
  "cid.codec": "a codec is raw, dag-cbor or dag-pb",
  "cid.multibase": "a CID here is base32 (multibase b)",
  "cid.base32": "not base32 lower",
  "cid.version": "only CIDv1",
  "cid.hash": "the multihash is not BLAKE3-256",
  "cid.digest": "a BLAKE3-256 digest is 32 bytes",
  "cid.varint": "a varint is in its shortest form",
};

export const CODEC = Object.freeze({ raw: 0x55, "dag-cbor": 0x71, "dag-pb": 0x70 });

function answerOf(out) {
  const answer = tagged(out);
  if (answer.tag !== 0) {
    const code = decode.decode(answer.rest);
    refuse(code, messages[code] ?? code);
  }
  return answer.rest;
}

/** The CIDv1 (text, base32) naming the same digest as a κ label, for bytes of `codec` (raw by default). */
export function cidOf(label, codec = "raw") {
  return decode.decode(answerOf(module.call("cid_of", module.put(0, encode.encode(String(label))), module.put(1, encode.encode(String(codec))))));
}

/** The κ label and codec a CIDv1 names, when its multihash is BLAKE3-256; refused otherwise. */
export function labelOfCid(cid) {
  const text = decode.decode(answerOf(module.call("label_of_cid", module.put(0, encode.encode(String(cid))))));
  return { label: text.slice(0, 71), codec: text.slice(71) };
}

/** Either spelling, as a κ label. */
export const asLabel = (any) => (/^blake3:[0-9a-f]{64}$/.test(String(any)) ? String(any) : labelOfCid(any).label);

/** The binary form of a CIDv1 given as base32 text, after the same checks labelOfCid makes. */
export function bytesOfCid(cid) {
  return answerOf(module.call("bytes_of_cid", module.put(0, encode.encode(String(cid)))));
}
