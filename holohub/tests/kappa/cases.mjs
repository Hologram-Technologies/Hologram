// The cases the reconcile vectors pin: the same inputs given to the shell's Kappa modules (canonical) and to holohub's
// copies in web/kappa. Shared by reconcile.test.mjs; each case is built here, so both copies see identical bytes.
import { cidOf } from "../../../shell/kappa-cid.mjs";

const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export const bytesOf = (n) => Uint8Array.from({ length: n }, (_, i) => i % 251);

export async function pointerCases(mod) {
  const { subtle } = globalThis.crypto, enc = new TextEncoder();
  const pair = await subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const other = await subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const key = hex(new Uint8Array(await subtle.exportKey("raw", pair.publicKey)));
  const cid = cidOf(`blake3:${"ab".repeat(32)}`, "dag-cbor");
  const sign = async (seq, value, k = pair) => hex(new Uint8Array(await subtle.sign({ name: "Ed25519" }, k.privateKey, mod.signedBytes(seq, enc.encode(value)))));
  const index = `${mod.POINTER_SCHEMA} blake3:${"cd".repeat(32)}`;
  return {
    "a skills-index pointer": { key, seq: 3, value: index, sig: await sign(3, index) },
    "a channel pointer": { key, seq: 4, value: `hologram.channel/1 ${cid}`, sig: await sign(4, `hologram.channel/1 ${cid}`) },
    "a vault-head pointer": { key, seq: 5, value: `hologram.vault-head/1 ${cid}`, sig: await sign(5, `hologram.vault-head/1 ${cid}`) },
    "a key of the wrong length": { key: key.slice(2), seq: 3, value: index, sig: await sign(3, index) },
    "a signature of the wrong length": { key, seq: 3, value: index, sig: (await sign(3, index)).slice(2) },
    "a value over 1000 bytes": { key, seq: 3, value: "x".repeat(1001), sig: await sign(3, "x".repeat(1001)) },
    "a value of no known form": { key, seq: 3, value: "hologram.other/1 nothing", sig: await sign(3, "hologram.other/1 nothing") },
    "a signature by another key": { key, seq: 3, value: index, sig: await sign(3, index, other) },
    "a sequence number other than the one signed": { key, seq: 6, value: index, sig: await sign(5, index) },
  };
}

export function headCases() {
  const ns = "1f".repeat(32), prism = `sha256:${ns}`, v = (c) => cidOf(`blake3:${c.repeat(32)}`, "dag-cbor");
  const first = { bucket: `${ns}/settings`, version: v("a1"), prev: null, seq: 0, count: 2, size: 10 };
  const next = { bucket: `${ns}/settings`, version: v("a2"), prev: v("a1"), seq: 1, count: 3, size: 12 };
  const env = (head, more = {}) => ({ body: { action: "hologram/bucket-head/1", payload: { ...head }, prism, ...more } });
  const ok = async () => ({ allowed: true }), no = async () => ({ allowed: false, reason: "replayed" });
  const measured = (h) => async () => ({ count: h.count, size: h.size });
  return {
    "a first head": [{ head: first, envelope: env(first) }, { verify: ok, prior: null, measure: measured(first) }],
    "a head following the current one": [{ head: next, envelope: env(next) }, { verify: ok, prior: first, measure: measured(next) }],
    "a head carrying its signer's log": [{ head: { ...first, log: `blake3:${"9e".repeat(32)}` }, envelope: env({ ...first, log: `blake3:${"9e".repeat(32)}` }) }, { verify: ok, prior: null, measure: measured(first) }],
    "a bucket not named namespace/name": [{ head: { ...first, bucket: "settings" }, envelope: env({ ...first, bucket: "settings" }) }, { verify: ok, prior: null, measure: measured(first) }],
    "a signed action that is not a bucket head": [{ head: first, envelope: { body: { action: "hologram/other/1", payload: { ...first }, prism } } }, { verify: ok, prior: null, measure: measured(first) }],
    "a payload other than the head": [{ head: first, envelope: env({ ...first, count: 9 }) }, { verify: ok, prior: null, measure: measured(first) }],
    "a bucket in someone else's namespace": [{ head: { ...first, bucket: `${"2e".repeat(32)}/settings` }, envelope: env({ ...first, bucket: `${"2e".repeat(32)}/settings` }) }, { verify: ok, prior: null, measure: measured(first) }],
    "a signer Prism ID refuses": [{ head: first, envelope: env(first) }, { verify: no, prior: null, measure: measured(first) }],
    "a head that skips the current one": [{ head: { ...next, seq: 2 }, envelope: env({ ...next, seq: 2 }) }, { verify: ok, prior: first, measure: measured(next) }],
    "a version no holder can read": [{ head: first, envelope: env(first) }, { verify: ok, prior: null, measure: async () => null }],
    "a count that is not the version's own": [{ head: first, envelope: env(first) }, { verify: ok, prior: null, measure: async () => ({ count: 3, size: 10 }) }],
  };
}
