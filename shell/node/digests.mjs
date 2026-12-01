// MD5 (RFC 1321) and SHA-512 (FIPS 180-4) for crypto.createHash, synchronous as Node's are: what packages ask for
// by name (a cache key, a file's tag, an integrity string). MD5 is not for anything that needs collision resistance.
// Held to Node's own digests by test/node.test.mjs.

const S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

export function md5Hex(bytes) {
  const length = bytes.length;
  const padded = new Uint8Array((((length + 8) >> 6) + 1) * 64);
  padded.set(bytes);
  padded[length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, (length * 8) >>> 0, true);
  view.setUint32(padded.length - 4, Math.floor((length * 8) / 2 ** 32), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const m = new Uint32Array(16);
  for (let block = 0; block < padded.length; block += 64) {
    for (let i = 0; i < 16; i += 1) m[i] = view.getUint32(block + i * 4, true);
    let a = a0, b = b0, c = c0, d = d0;
    for (let i = 0; i < 64; i += 1) {
      let f, g;
      if (i < 16) { f = (b & c) | (~b & d); g = i; }
      else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; }
      else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) % 16; }
      else { f = c ^ (b | ~d); g = (7 * i) % 16; }
      const t = d; d = c; c = b;
      const x = (a + f + K[i] + m[g]) >>> 0;
      b = (b + ((x << S[i]) | (x >>> (32 - S[i])))) >>> 0;
      a = t;
    }
    a0 = (a0 + a) >>> 0; b0 = (b0 + b) >>> 0; c0 = (c0 + c) >>> 0; d0 = (d0 + d) >>> 0;
  }
  const out = new DataView(new ArrayBuffer(16));
  [a0, b0, c0, d0].forEach((w, i) => out.setUint32(i * 4, w, true));
  return hex(new Uint8Array(out.buffer));
}

// SHA-512 over BigInt-free 32-bit halves: each 64-bit word is [high, low].
const K512 = [
  "428a2f98d728ae22", "7137449123ef65cd", "b5c0fbcfec4d3b2f", "e9b5dba58189dbbc", "3956c25bf348b538", "59f111f1b605d019", "923f82a4af194f9b", "ab1c5ed5da6d8118",
  "d807aa98a3030242", "12835b0145706fbe", "243185be4ee4b28c", "550c7dc3d5ffb4e2", "72be5d74f27b896f", "80deb1fe3b1696b1", "9bdc06a725c71235", "c19bf174cf692694",
  "e49b69c19ef14ad2", "efbe4786384f25e3", "0fc19dc68b8cd5b5", "240ca1cc77ac9c65", "2de92c6f592b0275", "4a7484aa6ea6e483", "5cb0a9dcbd41fbd4", "76f988da831153b5",
  "983e5152ee66dfab", "a831c66d2db43210", "b00327c898fb213f", "bf597fc7beef0ee4", "c6e00bf33da88fc2", "d5a79147930aa725", "06ca6351e003826f", "142929670a0e6e70",
  "27b70a8546d22ffc", "2e1b21385c26c926", "4d2c6dfc5ac42aed", "53380d139d95b3df", "650a73548baf63de", "766a0abb3c77b2a8", "81c2c92e47edaee6", "92722c851482353b",
  "a2bfe8a14cf10364", "a81a664bbc423001", "c24b8b70d0f89791", "c76c51a30654be30", "d192e819d6ef5218", "d69906245565a910", "f40e35855771202a", "106aa07032bbd1b8",
  "19a4c116b8d2d0c8", "1e376c085141ab53", "2748774cdf8eeb99", "34b0bcb5e19b48a8", "391c0cb3c5c95a63", "4ed8aa4ae3418acb", "5b9cca4f7763e373", "682e6ff3d6b2b8a3",
  "748f82ee5defb2fc", "78a5636f43172f60", "84c87814a1f0ab72", "8cc702081a6439ec", "90befffa23631e28", "a4506cebde82bde9", "bef9a3f7b2c67915", "c67178f2e372532b",
  "ca273eceea26619c", "d186b8c721c0c207", "eada7dd6cde0eb1e", "f57d4f7fee6ed178", "06f067aa72176fba", "0a637dc5a2c898a6", "113f9804bef90dae", "1b710b35131c471b",
  "28db77f523047d84", "32caab7b40c72493", "3c9ebe0a15c9bebc", "431d67c49c100d4c", "4cc5d4becb3e42b6", "597f299cfc657e2a", "5fcb6fab3ad6faec", "6c44198c4a475817",
].map((h) => [parseInt(h.slice(0, 8), 16), parseInt(h.slice(8), 16)]);
const H512 = ["6a09e667f3bcc908", "bb67ae8584caa73b", "3c6ef372fe94f82b", "a54ff53a5f1d36f1", "510e527fade682d1", "9b05688c2b3e6c1f", "1f83d9abfb41bd6b", "5be0cd19137e2179"].map((h) => [parseInt(h.slice(0, 8), 16), parseInt(h.slice(8), 16)]);

export function sha512Hex(bytes) {
  const length = bytes.length;
  const padded = new Uint8Array((((length + 16) >> 7) + 1) * 128);
  padded.set(bytes);
  padded[length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor((length * 8) / 2 ** 32), false);
  view.setUint32(padded.length - 4, (length * 8) >>> 0, false);
  const h = H512.map(([hi, lo]) => [hi, lo]);
  const wh = new Uint32Array(80), wl = new Uint32Array(80);
  // 64-bit helpers on [hi, lo] pairs.
  const add = (...xs) => { let lo = 0, hi = 0; for (const [h1, l1] of xs) { lo += l1; hi += h1; } hi += Math.floor(lo / 2 ** 32); return [hi >>> 0, lo >>> 0]; };
  const rotr = ([hi, lo], n) => (n < 32 ? [((hi >>> n) | (lo << (32 - n))) >>> 0, ((lo >>> n) | (hi << (32 - n))) >>> 0] : [((lo >>> (n - 32)) | (hi << (64 - n))) >>> 0, ((hi >>> (n - 32)) | (lo << (64 - n))) >>> 0]);
  const shr = ([hi, lo], n) => [hi >>> n, ((lo >>> n) | (hi << (32 - n))) >>> 0];
  const xor = (...xs) => xs.reduce(([a, b], [c, d]) => [(a ^ c) >>> 0, (b ^ d) >>> 0]);
  for (let block = 0; block < padded.length; block += 128) {
    for (let t = 0; t < 16; t += 1) { wh[t] = view.getUint32(block + t * 8, false); wl[t] = view.getUint32(block + t * 8 + 4, false); }
    for (let t = 16; t < 80; t += 1) {
      const w15 = [wh[t - 15], wl[t - 15]], w2 = [wh[t - 2], wl[t - 2]];
      const s0 = xor(rotr(w15, 1), rotr(w15, 8), shr(w15, 7));
      const s1 = xor(rotr(w2, 19), rotr(w2, 61), shr(w2, 6));
      const [hi, lo] = add([wh[t - 16], wl[t - 16]], s0, [wh[t - 7], wl[t - 7]], s1);
      wh[t] = hi; wl[t] = lo;
    }
    let [a, b, c, d, e, f, g, hh] = h.map(([hi, lo]) => [hi, lo]);
    for (let t = 0; t < 80; t += 1) {
      const S1 = xor(rotr(e, 14), rotr(e, 18), rotr(e, 41));
      const ch = [((e[0] & f[0]) ^ (~e[0] & g[0])) >>> 0, ((e[1] & f[1]) ^ (~e[1] & g[1])) >>> 0];
      const t1 = add(hh, S1, ch, K512[t], [wh[t], wl[t]]);
      const S0 = xor(rotr(a, 28), rotr(a, 34), rotr(a, 39));
      const maj = [((a[0] & b[0]) ^ (a[0] & c[0]) ^ (b[0] & c[0])) >>> 0, ((a[1] & b[1]) ^ (a[1] & c[1]) ^ (b[1] & c[1])) >>> 0];
      const t2 = add(S0, maj);
      hh = g; g = f; f = e; e = add(d, t1); d = c; c = b; b = a; a = add(t1, t2);
    }
    [a, b, c, d, e, f, g, hh].forEach((x, i) => { h[i] = add(h[i], x); });
  }
  return h.map(([hi, lo]) => hi.toString(16).padStart(8, "0") + lo.toString(16).padStart(8, "0")).join("");
}
