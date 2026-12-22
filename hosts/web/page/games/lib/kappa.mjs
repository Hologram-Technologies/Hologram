// The address of a record: the app's rule for JSON data, profile holospace/structure/1 (Hologram shell/structure.mjs
// and names.mjs on the names branch): every string and member name in NFC, written as RFC 8785 writes it, then BLAKE3
// of that text. No frame and no domain. A record here is a JavaScript value, so there is no JSON text to read exactly;
// values a double does not hold, and half surrogate pairs, are refused as that profile refuses them.
import { kappa } from "../../vendor/prism-code-0.11.14/src/blake3.mjs";

export const PROFILE = "holospace/structure/1";
const refuse = (why) => { throw new Error(`not a record this profile addresses: ${why}`); };
const text = (s) => { if (!(s.isWellFormed?.() ?? true)) refuse("half a surrogate pair"); return s.normalize("NFC"); };

/** The canonical text of a value under the profile. */
export function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    const seen = new Map();
    for (const k of Object.keys(v)) { if (v[k] === undefined) continue; const n = text(k); if (seen.has(n)) refuse("a member name twice after NFC"); seen.set(n, v[k]); }
    return `{${[...seen.keys()].sort().map((k) => `${JSON.stringify(k)}:${canonical(seen.get(k))}`).join(",")}}`;
  }
  if (typeof v === "string") return JSON.stringify(text(v));
  if (typeof v === "number") { if (!Number.isFinite(v)) refuse("a number that is not finite"); return JSON.stringify(v === 0 ? 0 : v); }
  if (v === true || v === false || v === null) return JSON.stringify(v);
  return refuse(`a ${typeof v}`);
}

/** The record's address with its profile named: { profile, kappa }. BLAKE3 only (owner, 2026-12-08). The app also
 *  keeps a SHA-256 of the same text and compares by it; this page makes none. */
export const structureOf = (record) => ({ profile: PROFILE, kappa: kappa(new TextEncoder().encode(canonical(record))) });

/** `blake3:` + 64 hex of the record's canonical text. */
export const recordAddress = (record) => kappa(new TextEncoder().encode(canonical(record)));
