// The certificate authority of one holospace's machine, and the certificates it signs for the names its guest visits.
//
// The page ends its guest's HTTPS itself (machine-net.mjs): to the guest it is every site, with a certificate for
// that site's name signed by this authority, which only that guest trusts. The authority's key is made here, by
// WebCrypto, as a key that cannot be exported: it signs in the page and goes nowhere, not to the guest, not to the
// TLS server (machine-tls.mjs), not to any store but the page's own (a CryptoKey kept as itself in IndexedDB).
// Its certificate is public: the guest is given it at resume, and nothing else is.
//
// Certificates are ECDSA P-256 with SHA-256. A site's certificate lives HOURS and is made again when half of that
// has passed; its key is one per issuer (per page), exportable, since the TLS server must hold it.

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
const EC = { name: "ECDSA", namedCurve: "P-256" };
const SIGN = { name: "ECDSA", hash: "SHA-256" };
const HOURS = 48;
const AUTHORITY_DAYS = 365;

// DER, as much of it as a certificate needs.
const concat = (parts) => {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
};
const length = (n) => n < 0x80 ? [n] : n < 0x100 ? [0x81, n] : n < 0x10000 ? [0x82, n >> 8, n & 255] : [0x83, n >> 16, (n >> 8) & 255, n & 255];
const tlv = (tag, ...parts) => { const body = concat(parts); return concat([Uint8Array.of(tag, ...length(body.length)), body]); };
const seq = (...p) => tlv(0x30, ...p);
const set = (...p) => tlv(0x31, ...p);
const explicit = (n, ...p) => tlv(0xa0 + n, ...p);
const octets = (b) => tlv(0x04, b);
const bits = (b, unused = 0) => tlv(0x03, Uint8Array.of(unused), b);
const bool = (v) => tlv(0x01, Uint8Array.of(v ? 0xff : 0));
const integer = (b) => {
  let i = 0;
  while (i < b.length - 1 && b[i] === 0) i++;
  b = b.subarray(i);
  return tlv(0x02, b[0] & 0x80 ? concat([Uint8Array.of(0), b]) : b);
};
const oid = (dotted) => {
  const [a, b, ...rest] = dotted.split(".").map(Number);
  const out = [40 * a + b];
  for (let n of rest) {
    const stack = [n & 0x7f];
    while ((n >>= 7)) stack.unshift(0x80 | (n & 0x7f));
    out.push(...stack);
  }
  return tlv(0x06, Uint8Array.from(out));
};
const utf8 = (s) => tlv(0x0c, enc.encode(s));
const time = (date) => {
  const iso = date.toISOString().replace(/[-:T]/g, "").slice(0, 14) + "Z";
  return date.getUTCFullYear() < 2050 ? tlv(0x17, enc.encode(iso.slice(2))) : tlv(0x18, enc.encode(iso));
};

const ECDSA_SHA256 = seq(oid("1.2.840.10045.4.3.2"));
const extension = (id, critical, value) => seq(oid(id), ...(critical ? [bool(true)] : []), octets(value));
const nameOf = (common) => seq(set(seq(oid("2.5.4.10"), utf8("Holospace"))), set(seq(oid("2.5.4.3"), utf8(common))));
const serial = () => {
  const s = globalThis.crypto.getRandomValues(new Uint8Array(16));
  s[0] = (s[0] & 0x7f) | 0x01;
  return integer(s);
};
const keyId = async (publicKey) => new Uint8Array(await subtle.digest("SHA-1", await subtle.exportKey("raw", publicKey)));
// WebCrypto's ECDSA signature is r ‖ s; a certificate's is SEQUENCE { INTEGER r, INTEGER s }.
const signed = async (privateKey, tbs) => {
  const rs = new Uint8Array(await subtle.sign(SIGN, privateKey, tbs));
  return seq(tbs, ECDSA_SHA256, bits(seq(integer(rs.subarray(0, 32)), integer(rs.subarray(32)))));
};
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
/** Whether `name` is something a certificate may be made for: a DNS name or an IPv4 address. */
export const certifiable = (name) => typeof name === "string" && name.length <= 253 && (IPV4.test(name) || /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))*\.?$/i.test(name));

export const pemOf = (der, label = "CERTIFICATE") => {
  let b64 = "";
  for (let i = 0; i < der.length; i += 0x8000) b64 += String.fromCharCode(...der.subarray(i, i + 0x8000));
  return `-----BEGIN ${label}-----\n${btoa(b64).replace(/.{64}/g, "$&\n").replace(/\n?$/, "\n")}-----END ${label}-----\n`;
};

/**
 * A new authority: { privateKey (a CryptoKey that cannot be exported), cert (DER), subject (DER), keyId, notAfter }.
 * Every field is structured-clonable, so the whole is kept as it is (IndexedDB) and given back to `issuer`.
 */
export async function makeAuthority({ label = "", days = AUTHORITY_DAYS, now = Date.now() } = {}) {
  const { privateKey, publicKey } = await subtle.generateKey(EC, false, ["sign", "verify"]);
  const id = await keyId(publicKey);
  const hex = Array.from(id.subarray(0, 4), (b) => b.toString(16).padStart(2, "0")).join("");
  const subject = nameOf(`Holospace machine ${label || hex}`);
  const notAfter = now + days * 86400_000;
  const tbs = seq(
    explicit(0, integer(Uint8Array.of(2))),
    serial(),
    ECDSA_SHA256,
    subject,
    seq(time(new Date(now - 3600_000)), time(new Date(notAfter))),
    subject,
    new Uint8Array(await subtle.exportKey("spki", publicKey)),
    explicit(3, seq(
      extension("2.5.29.19", true, seq(bool(true), integer(Uint8Array.of(0)))),
      extension("2.5.29.15", true, bits(Uint8Array.of(0x06), 1)),
      extension("2.5.29.14", false, octets(id)),
    )),
  );
  return { privateKey, cert: await signed(privateKey, tbs), subject, keyId: id, notAfter };
}

/**
 * Certificates for names, signed by `authority`: `leaf(name)` resolves to { cert (DER), key (PKCS#8 DER), notAfter },
 * the same one while it has more than half its life left.
 */
export function issuer(authority, { hours = HOURS } = {}) {
  let keys = null;
  const made = new Map();
  const keyPair = () => (keys ??= (async () => {
    const pair = await subtle.generateKey(EC, true, ["sign", "verify"]);
    return { pair, spki: new Uint8Array(await subtle.exportKey("spki", pair.publicKey)), pkcs8: new Uint8Array(await subtle.exportKey("pkcs8", pair.privateKey)), id: await keyId(pair.publicKey) };
  })());
  async function mint(name, now) {
    const { spki, pkcs8, id } = await keyPair();
    const ip = IPV4.exec(name);
    const san = ip ? tlv(0x87, Uint8Array.from(ip.slice(1), Number)) : tlv(0x82, enc.encode(name.replace(/\.$/, "")));
    const notAfter = Math.min(now + hours * 3600_000, authority.notAfter);
    const tbs = seq(
      explicit(0, integer(Uint8Array.of(2))),
      serial(),
      ECDSA_SHA256,
      authority.subject,
      seq(time(new Date(now - 3600_000)), time(new Date(notAfter))),
      seq(set(seq(oid("2.5.4.3"), utf8(name.slice(0, 64))))),
      spki,
      explicit(3, seq(
        extension("2.5.29.19", true, seq()),
        extension("2.5.29.15", true, bits(Uint8Array.of(0x80), 7)),
        extension("2.5.29.37", false, seq(oid("1.3.6.1.5.5.7.3.1"))),
        extension("2.5.29.17", false, seq(san)),
        extension("2.5.29.14", false, octets(id)),
        extension("2.5.29.35", false, seq(tlv(0x80, authority.keyId))),
      )),
    );
    return { cert: await signed(authority.privateKey, tbs), key: pkcs8, notAfter, renewAt: now + (notAfter - now) / 2 };
  }
  return {
    leaf(name) {
      name = name.toLowerCase();
      if (!certifiable(name)) return Promise.reject(new Error(`no certificate for ${JSON.stringify(name)}`));
      const now = Date.now();
      const have = made.get(name);
      if (have && !(have.settled && have.renewAt <= now)) return have.promise;
      const entry = { settled: false, renewAt: Infinity };
      entry.promise = mint(name, now).then((leaf) => { entry.settled = true; entry.renewAt = leaf.renewAt; return leaf; });
      entry.promise.catch(() => made.delete(name));
      made.set(name, entry);
      return entry.promise;
    },
  };
}

const RENEW_DAYS = 30;
/**
 * The authority of the holospace named `name`, kept in IndexedDB (database holospace-machine-ca, store authorities,
 * key `name`) as it is: its key stays a CryptoKey that cannot be exported. Made the first time it is asked for, and
 * made again when fewer than RENEW_DAYS of it are left; the guest is given whichever is current at each resume.
 * Two tabs that make one at once keep the first one written. Without IndexedDB, one is made for this page alone.
 */
export async function storedAuthority(name, { indexedDB = globalThis.indexedDB, now = Date.now(), renewDays = RENEW_DAYS } = {}) {
  if (!indexedDB) return makeAuthority({ now });
  const request = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  const opening = indexedDB.open("holospace-machine-ca", 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore("authorities");
  const db = await request(opening);
  try {
    const store = (mode) => db.transaction("authorities", mode).objectStore("authorities");
    const usable = (a) => a?.privateKey instanceof CryptoKey && a.privateKey.extractable === false && a.cert instanceof Uint8Array && a.notAfter - now > renewDays * 86400_000;
    const held = await request(store("readonly").get(name));
    if (usable(held)) return held;
    const made = await makeAuthority({ now });
    // A stale one is replaced; a usable one another tab wrote meanwhile is kept, and this one dropped for it.
    const tx = db.transaction("authorities", "readwrite");
    const latest = await request(tx.objectStore("authorities").get(name));
    if (usable(latest)) return latest;
    await request(tx.objectStore("authorities").put(made, name));
    return made;
  } finally {
    db.close();
  }
}
