// One κ, two spellings: a κ label and a CIDv1 with a BLAKE3-256 multihash, converted both ways exactly.
import assert from "node:assert/strict";
import test from "node:test";
import { cidOf, labelOfCid, asLabel } from "../kappa-cid.mjs";

const label = "blake3:" + "af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262";

test("a κ label becomes a CIDv1 and back, exactly, for raw and dag-cbor", () => {
  for (const codec of ["raw", "dag-cbor"]) {
    const cid = cidOf(label, codec);
    assert.match(cid, /^b[a-z2-7]+$/);
    assert.deepEqual(labelOfCid(cid), { label, codec });
    assert.equal(asLabel(cid), label);
  }
  assert.equal(asLabel(label), label);
  assert.notEqual(cidOf(label, "raw"), cidOf(label, "dag-cbor"));
  assert.ok(cidOf(label, "raw").startsWith("bafkr4i"), "the raw BLAKE3 CID prefix in public use");
});

test("the CID's bytes are version 1, the codec, BLAKE3 (0x1e), 32, then the digest", () => {
  const cid = cidOf(label, "raw");
  const B32 = "abcdefghijklmnopqrstuvwxyz234567";
  let bits = 0, value = 0; const bytes = [];
  for (const c of cid.slice(1)) { value = (value << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 0xff); bits -= 8; } }
  assert.deepEqual(bytes.slice(0, 4), [0x01, 0x55, 0x1e, 0x20]);
  assert.equal(Buffer.from(bytes.slice(4)).toString("hex"), label.slice(7));
});

test("anything else is refused: another hash, version, codec, base, a short digest, or a bad label", () => {
  const code = (f) => { try { f(); return "none"; } catch (e) { return e.code; } };
  assert.equal(code(() => cidOf("sha256:00")), "cid.label");
  assert.equal(code(() => cidOf(label, "json")), "cid.codec");
  assert.equal(code(() => labelOfCid("zQm")), "cid.multibase");
  assert.equal(code(() => labelOfCid("bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku")), "cid.hash", "a sha2-256 raw CID");
  assert.equal(code(() => labelOfCid(cidOf(label).slice(0, -4))), "cid.base32", "stray bits");
  assert.equal(code(() => labelOfCid(cidOf(label).slice(0, -16))), "cid.digest", "ten bytes short");
});
