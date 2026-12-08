// The structural address of JSON: one identifier for the data, whatever bytes it was written in.
//
// A κ names bytes. Two hosts that publish the same record with other key order, spacing, number spelling or Unicode
// form publish other bytes, so other κ, and nothing says they are the same data. This gives the second address that
// does: the method of "Same Data, Different Bytes: Serialization-Invariant Integrity Checks for Agent-Published
// Datasets" (arXiv 2610.24916, Algorithm 1), which is the Object Internet's "structural address":
//
//   read the JSON exactly  ->  NFC every string and member name  ->  RFC 8785 (JCS)  ->  SHA-256 of that text
//
// The address is kept beside the κ of the bytes and the byte SHA-256, never in place of either, and it names its
// profile. It is itself a κ, of another kind (the owner, 2026-12-07: "Yes, one κ"): the κ of the data, where the
// store's label is the κ of the bytes. A κ names its kind and its hash; labels of different kinds or hashes are never
// treated as equal, and each is checked by computing it again.
//
// Made from what exists: the canonical writer the bindings use (canonical, agent-context.mjs: RFC 8785 for the values
// read here), String.prototype.normalize (Unicode's own NFC), JSON.parse for a string's escapes, WebCrypto's SHA-256.
// What is new is the exact reader, because JSON.parse cannot say two things the method needs: that a member name was
// written twice, and that a number is not the number its text wrote.
//
// @uor-foundation/uor-addr 0.4.0 (the standard this follows) was tried first and not taken as it is: on its SHA-256
// axis it gives this module's address wherever the two were compared ({"msg":"Thank you"}, NFC and NFD strings, key
// order), but it gives {"a":1} and {"a":1.0} two addresses, where the paper and the standard's own V1 case give one.
// The test holds this module to that package's published address so the two can be told apart from here on.
import { canonical } from "./agent-context.mjs";

/** The processing profile a structural address names: what was done to the JSON before it was hashed. */
export const PROFILE = "holospace/structure/1";
/** How deep a value may nest. */
export const DEPTH_MAXIMUM = 256;

const refuse = (code, reason, message) => { throw Object.assign(new Error(message), { code, reason }); };
const invalid = (reason, message) => refuse("structure.invalid", reason, message);
const unsupported = (reason, message) => refuse("structure.unsupported", reason, message);
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");

/** A JSON number's text as its exact decimal value: sign, digits with no zero at either end, and a power of ten. */
export function exactDecimal(token) {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(token);
  if (!m) return null;
  const all = (m[2] + (m[3] ?? "")).replace(/^0+/, "");
  if (all === "") return "0";
  const digits = all.replace(/0+$/, "");
  return `${m[1]}${digits}e${BigInt(m[4] ?? 0) - BigInt(m[3]?.length ?? 0) + BigInt(all.length - digits.length)}`;
}

/**
 * JSON text read exactly (RFC 8259), into the value RFC 8785 then writes. Refused as invalid: anything that is not
 * JSON, and a member name written twice in one object, as written or after NFC. Refused as unsupported: a number a
 * double does not hold exactly (so its canonical text would be another number), a string with half a surrogate pair,
 * and nesting deeper than DEPTH_MAXIMUM.
 */
export function readExact(text) {
  let i = 0;
  const space = () => { for (;;) { const c = text.charCodeAt(i); if (c === 0x20 || c === 0x0a || c === 0x0d || c === 0x09) i += 1; else return; } };
  const string = () => {
    let j = i + 1;
    while (j < text.length && text[j] !== "\"") j += text[j] === "\\" ? 2 : 1;
    if (j >= text.length) invalid("string", "a string does not end");
    let read;
    try { read = JSON.parse(text.slice(i, j + 1)); } catch { invalid("string", `a string at ${i} is not written as JSON writes one`); }
    i = j + 1;
    if (!(read.isWellFormed?.() ?? !/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(read))) unsupported("surrogate", "a string holds half a surrogate pair: it is no Unicode text");
    return read.normalize("NFC");
  };
  const value = (depth) => {
    if (depth > DEPTH_MAXIMUM) unsupported("depth", `the value nests deeper than ${DEPTH_MAXIMUM}`);
    space();
    const c = text[i];
    if (c === "{") {
      i += 1;
      // A null prototype: a member named __proto__ is a member like any other.
      const object = Object.create(null);
      space();
      if (text[i] === "}") { i += 1; return object; }
      for (;;) {
        space();
        if (text[i] !== "\"") invalid("member", `a member name is expected at ${i}`);
        const name = string();
        if (name in object) invalid("duplicate", `the member ${JSON.stringify(name)} is written twice`);
        space();
        if (text[i] !== ":") invalid("member", `a colon is expected at ${i}`);
        i += 1;
        object[name] = value(depth + 1);
        space();
        if (text[i] === ",") { i += 1; continue; }
        if (text[i] === "}") { i += 1; return object; }
        invalid("object", `a comma or the end of the object is expected at ${i}`);
      }
    }
    if (c === "[") {
      i += 1;
      const array = [];
      space();
      if (text[i] === "]") { i += 1; return array; }
      for (;;) {
        array.push(value(depth + 1));
        space();
        if (text[i] === ",") { i += 1; continue; }
        if (text[i] === "]") { i += 1; return array; }
        invalid("array", `a comma or the end of the array is expected at ${i}`);
      }
    }
    if (c === "\"") return string();
    for (const [word, is] of [["true", true], ["false", false], ["null", null]]) if (text.startsWith(word, i)) { i += word.length; return is; }
    NUMBER.lastIndex = i;
    const token = NUMBER.exec(text)?.[0];
    if (!token) invalid("value", `a value is expected at ${i}`);
    i += token.length;
    const number = Number(token);
    if (!Number.isFinite(number) || exactDecimal(String(number)) !== exactDecimal(token)) unsupported("number", `the number ${token.length > 40 ? `${token.slice(0, 40)}…` : token} is not held exactly: its canonical text would be another number`);
    // RFC 8785 writes minus zero as 0.
    return number === 0 ? 0 : number;
  };
  const read = value(0);
  space();
  if (i < text.length) invalid("trailing", `there is text after the value, at ${i}`);
  return read;
}

/** The canonical text of JSON bytes under the profile, as bytes. Throws structure.invalid or structure.unsupported. */
export function structureBytes(bytes) {
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); } catch { invalid("utf8", "the bytes are not UTF-8"); }
  const value = readExact(text);
  const plain = (v) => Array.isArray(v) ? v.map(plain) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).map((k) => [k, plain(v[k])])) : v;
  // Object.fromEntries defines each member as its own, __proto__ included, so the writer sees what was written.
  return new TextEncoder().encode(canonical(plain(value)));
}

/** The structural address of JSON bytes: { profile, sha256 }. Throws structure.invalid or structure.unsupported. */
export async function structureOf(bytes) {
  return { profile: PROFILE, sha256: hex(await crypto.subtle.digest("SHA-256", structureBytes(bytes))) };
}

/**
 * Hold bytes to the address their owner published for them. One of the paper's five answers: "match", "mismatch",
 * "invalid" (the bytes are not JSON this profile reads), "unsupported" (JSON this profile will not vouch for), and
 * "unverifiable" (there is no reference of this profile to hold them to). A reference that came with a copy rather
 * than from the owner settles nothing: that is the caller's to know, and the ready word's to judge.
 */
export async function checkStructure(bytes, reference) {
  if (reference?.profile !== PROFILE || !/^[0-9a-f]{64}$/.test(reference?.sha256 ?? "")) return "unverifiable";
  try { return (await structureOf(bytes)).sha256 === reference.sha256 ? "match" : "mismatch"; }
  catch (error) { if (error?.code === "structure.invalid") return "invalid"; if (error?.code === "structure.unsupported") return "unsupported"; throw error; }
}
