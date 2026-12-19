// node:zlib for the in-tab runtime: DEFLATE (RFC 1951) written here, with its zlib (RFC 1950) and gzip (RFC 1952)
// wrappers, synchronous as Node's *Sync functions are, in callback and stream forms too, and crc32. Inflate reads any
// valid stream (stored, fixed and dynamic Huffman blocks). Deflate writes valid streams with LZ77 matching and fixed
// Huffman codes: its bytes are not zlib's own, but every inflater reads them (test/node.test.mjs holds both
// directions to Node's zlib). Brotli is not provided.

// ---- checksums ----
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n += 1) { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(bytes, value = 0) { let c = ~value >>> 0; for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8); return (~c) >>> 0; }
function adler32(bytes) { let a = 1, b = 0; for (let i = 0; i < bytes.length; i += 1) { a = (a + bytes[i]) % 65521; b = (b + a) % 65521; } return ((b << 16) | a) >>> 0; }

// ---- inflate ----
const LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CLEN_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
const zerror = (message, code = "Z_DATA_ERROR") => Object.assign(new Error(message), { code, errno: -3 });

/** A canonical Huffman decoder from code lengths: { counts, symbols }. */
function huffman(lengths) {
  const counts = new Uint16Array(16), offsets = new Uint16Array(16), symbols = new Uint16Array(lengths.length);
  for (const l of lengths) counts[l] += 1;
  counts[0] = 0;
  for (let i = 1; i < 16; i += 1) offsets[i] = offsets[i - 1] + counts[i - 1];
  lengths.forEach((l, s) => { if (l) symbols[offsets[l]++] = s; });
  return { counts, symbols };
}
let FIXED = null;
const fixedTables = () => FIXED ??= (() => {
  const lit = new Uint8Array(288); lit.fill(8, 0, 144); lit.fill(9, 144, 256); lit.fill(7, 256, 280); lit.fill(8, 280, 288);
  return [huffman(lit), huffman(new Uint8Array(30).fill(5))];
})();

export function inflateRaw(input) {
  const data = input instanceof Uint8Array ? input : new Uint8Array(input);
  let pos = 0, bit = 0, bitCount = 0;
  let out = new Uint8Array(Math.max(1024, data.length * 4)), len = 0;
  const need = (n) => { if (len + n > out.length) { const bigger = new Uint8Array(Math.max(out.length * 2, len + n)); bigger.set(out.subarray(0, len)); out = bigger; } };
  const bits = (n) => {
    while (bitCount < n) { if (pos >= data.length) throw zerror("unexpected end of file", "Z_BUF_ERROR"); bit |= data[pos++] << bitCount; bitCount += 8; }
    const v = bit & ((1 << n) - 1); bit >>>= n; bitCount -= n; return v;
  };
  const decode = ({ counts, symbols }) => {
    let code = 0, first = 0, index = 0;
    for (let l = 1; l < 16; l += 1) {
      code |= bits(1);
      const count = counts[l];
      if (code - count < first) return symbols[index + (code - first)];
      index += count; first += count; first <<= 1; code <<= 1;
    }
    throw zerror("invalid code");
  };
  let last = 0;
  while (!last) {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      bit = 0; bitCount = 0;
      if (pos + 4 > data.length) throw zerror("unexpected end of file", "Z_BUF_ERROR");
      const n = data[pos] | (data[pos + 1] << 8), nn = data[pos + 2] | (data[pos + 3] << 8);
      if ((n ^ 0xffff) !== nn) throw zerror("invalid stored block lengths");
      pos += 4;
      if (pos + n > data.length) throw zerror("unexpected end of file", "Z_BUF_ERROR");
      need(n); out.set(data.subarray(pos, pos + n), len); len += n; pos += n;
      continue;
    }
    if (type === 3) throw zerror("invalid block type");
    let lit, dist;
    if (type === 1) [lit, dist] = fixedTables();
    else {
      const hlit = bits(5) + 257, hdist = bits(5) + 1, hclen = bits(4) + 4;
      const clens = new Uint8Array(19);
      for (let i = 0; i < hclen; i += 1) clens[CLEN_ORDER[i]] = bits(3);
      const clen = huffman(clens);
      const lengths = new Uint8Array(hlit + hdist);
      for (let i = 0; i < hlit + hdist;) {
        const sym = decode(clen);
        if (sym < 16) lengths[i++] = sym;
        else if (sym === 16) { if (i === 0) throw zerror("invalid bit length repeat"); const prev = lengths[i - 1]; for (let r = 3 + bits(2); r > 0; r -= 1) lengths[i++] = prev; }
        else if (sym === 17) for (let r = 3 + bits(3); r > 0; r -= 1) lengths[i++] = 0;
        else for (let r = 11 + bits(7); r > 0; r -= 1) lengths[i++] = 0;
      }
      lit = huffman(lengths.subarray(0, hlit)); dist = huffman(lengths.subarray(hlit));
    }
    for (;;) {
      const sym = decode(lit);
      if (sym < 256) { need(1); out[len++] = sym; continue; }
      if (sym === 256) break;
      const li = sym - 257;
      if (li >= 29) throw zerror("invalid literal/length code");
      const length = LENGTH_BASE[li] + bits(LENGTH_EXTRA[li]);
      const di = decode(dist);
      if (di >= 30) throw zerror("invalid distance code");
      const distance = DIST_BASE[di] + bits(DIST_EXTRA[di]);
      if (distance > len) throw zerror("invalid distance too far back");
      need(length);
      for (let i = 0; i < length; i += 1) { out[len] = out[len - distance]; len += 1; }
    }
  }
  return { bytes: out.slice(0, len), used: pos };
}

// ---- deflate (LZ77, fixed Huffman) ----
class BitWriter {
  constructor() { this.out = new Uint8Array(1024); this.len = 0; this.bit = 0; this.count = 0; }
  push(value, n) { this.bit |= value << this.count; this.count += n; while (this.count >= 8) { this.byte(this.bit & 0xff); this.bit >>>= 8; this.count -= 8; } }
  byte(b) { if (this.len >= this.out.length) { const bigger = new Uint8Array(this.out.length * 2); bigger.set(this.out); this.out = bigger; } this.out[this.len++] = b; }
  reversed(code, n) { let r = 0; for (let i = 0; i < n; i += 1) { r = (r << 1) | (code & 1); code >>= 1; } this.push(r, n); }
  finish() { if (this.count) this.byte(this.bit & 0xff); this.bit = 0; this.count = 0; return this.out.slice(0, this.len); }
}
const writeLiteral = (w, sym) => {
  if (sym < 144) w.reversed(0x30 + sym, 8);
  else if (sym < 256) w.reversed(0x190 + sym - 144, 9);
  else if (sym < 280) w.reversed(sym - 256, 7);
  else w.reversed(0xc0 + sym - 280, 8);
};
const indexIn = (bases, value) => { let i = bases.length - 1; while (bases[i] > value) i -= 1; return i; };

export function deflateRaw(input, level = 6) {
  const data = input instanceof Uint8Array ? input : new Uint8Array(input);
  const w = new BitWriter();
  if (data.length === 0) { w.push(1, 1); w.push(1, 2); writeLiteral(w, 256); return w.finish(); }
  if (level === 0) {
    // Stored blocks, at most 65535 bytes each. Each starts on a byte boundary, so its three header bits (BFINAL, then
    // BTYPE 00) are one byte, padded; then LEN and NLEN, little-endian, then the bytes.
    const parts = [];
    for (let at = 0; at < data.length; at += 65535) {
      const n = Math.min(65535, data.length - at);
      parts.push(Uint8Array.of(at + n >= data.length ? 1 : 0, n & 0xff, n >> 8, ~n & 0xff, (~n >> 8) & 0xff), data.subarray(at, at + n));
    }
    return join(...parts);
  }
  w.push(1, 1); w.push(1, 2); // one final block, fixed Huffman codes
  const WINDOW = 32768, MAX_CHAIN = level >= 8 ? 256 : level >= 5 ? 64 : 8;
  const head = new Int32Array(1 << 15).fill(-1), prev = new Int32Array(WINDOW);
  const hash = (i) => ((data[i] << 10) ^ (data[i + 1] << 5) ^ data[i + 2]) & 0x7fff;
  for (let i = 0; i < data.length;) {
    let bestLength = 0, bestDistance = 0;
    if (i + 2 < data.length) {
      const h = hash(i);
      for (let j = head[h], chain = 0; j >= 0 && i - j <= WINDOW && chain < MAX_CHAIN; j = prev[j & (WINDOW - 1)], chain += 1) {
        let l = 0;
        while (l < 258 && i + l < data.length && data[j + l] === data[i + l]) l += 1;
        if (l > bestLength) { bestLength = l; bestDistance = i - j; if (l === 258) break; }
      }
      prev[i & (WINDOW - 1)] = head[h]; head[h] = i;
    }
    if (bestLength >= 3) {
      const li = indexIn(LENGTH_BASE, bestLength);
      writeLiteral(w, 257 + li); w.push(bestLength - LENGTH_BASE[li], LENGTH_EXTRA[li]);
      const di = indexIn(DIST_BASE, bestDistance);
      w.reversed(di, 5); w.push(bestDistance - DIST_BASE[di], DIST_EXTRA[di]);
      for (let k = 1; k < bestLength && i + k + 2 < data.length; k += 1) { const h = hash(i + k); prev[(i + k) & (WINDOW - 1)] = head[h]; head[h] = i + k; }
      i += bestLength;
    } else { writeLiteral(w, data[i]); i += 1; }
  }
  writeLiteral(w, 256);
  return w.finish();
}

// ---- wrappers ----
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const be32 = (v) => Uint8Array.of(v >>> 24, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
const le32 = (v) => Uint8Array.of(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, v >>> 24);
export const deflate = (data, level) => join(Uint8Array.of(0x78, 0x9c), deflateRaw(data, level), be32(adler32(data)));
export function inflate(data) {
  if (data.length < 2 || (data[0] & 0x0f) !== 8 || ((data[0] << 8) | data[1]) % 31 !== 0) throw zerror("incorrect header check");
  if (data[1] & 0x20) throw zerror("a preset dictionary is not supported here", "Z_NEED_DICT");
  const { bytes, used } = inflateRaw(data.subarray(2));
  const at = 2 + used;
  const sum = (data[at] << 24 | data[at + 1] << 16 | data[at + 2] << 8 | data[at + 3]) >>> 0;
  if (at + 4 > data.length || sum !== adler32(bytes)) throw zerror("incorrect data check");
  return bytes;
}
export const gzip = (data, level) => join(Uint8Array.of(0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 3), deflateRaw(data, level), le32(crc32(data)), le32(data.length >>> 0));
export function gunzip(data) {
  const out = [];
  let at = 0;
  while (at < data.length) {
    if (data[at] !== 0x1f || data[at + 1] !== 0x8b || data[at + 2] !== 8) { if (out.length) break; throw zerror("incorrect header check"); }
    const flags = data[at + 3];
    let p = at + 10;
    if (flags & 4) p += 2 + (data[p] | (data[p + 1] << 8));
    if (flags & 8) { while (data[p] !== 0) p += 1; p += 1; }
    if (flags & 16) { while (data[p] !== 0) p += 1; p += 1; }
    if (flags & 2) p += 2;
    const { bytes, used } = inflateRaw(data.subarray(p));
    const end = p + used;
    const view = (i) => (data[i] | (data[i + 1] << 8) | (data[i + 2] << 16) | (data[i + 3] << 24)) >>> 0;
    if (end + 8 > data.length || view(end) !== crc32(bytes) || view(end + 4) !== (bytes.length >>> 0)) throw zerror("incorrect data check");
    out.push(bytes);
    at = end + 8;
  }
  return join(...out);
}
export const unzip = (data) => (data[0] === 0x1f && data[1] === 0x8b ? gunzip(data) : inflate(data));

/** node:zlib over the runtime's Buffer and stream. */
/**
 * Brotli (RFC 7932) as stored meta-blocks: a valid stream any decoder reads back to the input, whose size is the
 * input's plus a few bytes, since nothing is compressed. No browser compresses Brotli, and an encoder that does is
 * not here; a caller that measures a compressed size (Angular's build does) measures the input's.
 */
export function brotliStored(input) {
  const out = [];
  let acc = 0, bits = 0;
  const put = (value, count) => { for (let i = 0; i < count; i += 1) { acc |= ((value >>> i) & 1) << bits; bits += 1; if (bits === 8) { out.push(acc); acc = 0; bits = 0; } } };
  const align = () => { if (bits) { out.push(acc); acc = 0; bits = 0; } };
  put(0, 1); // WBITS 16
  for (let at = 0; at < input.length; at += 65536) {
    const chunk = input.subarray(at, Math.min(input.length, at + 65536));
    put(0, 1); // ISLAST no
    put(0, 2); // MNIBBLES 4
    put(chunk.length - 1, 16); // MLEN - 1
    put(1, 1); // ISUNCOMPRESSED
    align();
    for (const byte of chunk) out.push(byte);
  }
  put(1, 1); put(1, 1); // ISLAST, ISLASTEMPTY
  align();
  return Uint8Array.from(out);
}

export function zlibModule({ Buffer, Transform }) {
  const asBytes = (b) => (typeof b === "string" ? Buffer.from(b) : b instanceof Uint8Array ? b : new Uint8Array(b.buffer ?? b, b.byteOffset ?? 0, b.byteLength));
  const level = (options) => (options?.level === undefined || options.level === -1 ? 6 : options.level);
  const sync = { deflateSync: (b, o) => deflate(asBytes(b), level(o)), inflateSync: (b) => inflate(asBytes(b)), deflateRawSync: (b, o) => deflateRaw(asBytes(b), level(o)), inflateRawSync: (b) => inflateRaw(asBytes(b)).bytes, gzipSync: (b, o) => gzip(asBytes(b), level(o)), gunzipSync: (b) => gunzip(asBytes(b)), unzipSync: (b) => unzip(asBytes(b)) };
  const out = {};
  for (const [name, fn] of Object.entries(sync)) {
    out[name] = (b, o) => Buffer.adopt(fn(b, o));
    out[name.slice(0, -4)] = (b, o, cb) => { if (typeof o === "function") [cb, o] = [o, undefined]; let r, e = null; try { r = Buffer.adopt(fn(b, o)); } catch (error) { e = error; } queueMicrotask(() => (e ? cb(e) : cb(null, r))); };
  }
  // A stream form takes all its input, then gives the result at its end.
  const streamOf = (fn) => (options) => { const parts = []; return new Transform({ ...options, transform(chunk, _e, cb) { parts.push(asBytes(chunk)); cb(); }, flush(cb) { try { cb(null, Buffer.adopt(fn(join(...parts), options))); } catch (error) { cb(error); } } }); };
  const notProvided = (name, codec = "brotli") => () => { throw Object.assign(new Error(`zlib.${name} (${codec}) is not provided here`), { code: "ERR_NOT_PROVIDED" }); };
  return {
    ...out,
    createDeflate: streamOf(sync.deflateSync), createInflate: streamOf(sync.inflateSync), createDeflateRaw: streamOf(sync.deflateRawSync), createInflateRaw: streamOf(sync.inflateRawSync), createGzip: streamOf(sync.gzipSync), createGunzip: streamOf(sync.gunzipSync), createUnzip: streamOf(sync.unzipSync),
    crc32: (data, value = 0) => crc32(asBytes(data), value),
    brotliCompressSync: (b) => Buffer.adopt(brotliStored(asBytes(b))),
    brotliCompress: (b, o, cb) => { if (typeof o === "function") [cb, o] = [o, undefined]; let r, e = null; try { r = Buffer.adopt(brotliStored(asBytes(b))); } catch (error) { e = error; } queueMicrotask(() => (e ? cb(e) : cb(null, r))); }, brotliDecompressSync: notProvided("brotliDecompressSync"), createBrotliCompress: streamOf((b) => brotliStored(b)), createBrotliDecompress: notProvided("createBrotliDecompress"),
    // Zstandard (Node 22.15 and on): named, as undici binds createZstdDecompress when it loads; refused when used.
    ...Object.fromEntries(["zstdCompress", "zstdCompressSync", "zstdDecompress", "zstdDecompressSync", "createZstdCompress", "createZstdDecompress"].map((name) => [name, notProvided(name, "zstd")])),
    constants: { Z_NO_FLUSH: 0, Z_FINISH: 4, Z_OK: 0, Z_STREAM_END: 1, Z_DATA_ERROR: -3, Z_BUF_ERROR: -5, Z_NO_COMPRESSION: 0, Z_BEST_SPEED: 1, Z_BEST_COMPRESSION: 9, Z_DEFAULT_COMPRESSION: -1, ZSTD_DECOMPRESS: 11, ZSTD_COMPRESS: 10, ZSTD_e_continue: 0, ZSTD_e_flush: 1, ZSTD_e_end: 2, ZSTD_fast: 1, ZSTD_dfast: 2, ZSTD_greedy: 3, ZSTD_lazy: 4, ZSTD_lazy2: 5, ZSTD_btlazy2: 6, ZSTD_btopt: 7, ZSTD_btultra: 8, ZSTD_btultra2: 9, ZSTD_c_compressionLevel: 100, ZSTD_c_windowLog: 101, ZSTD_c_hashLog: 102, ZSTD_c_chainLog: 103, ZSTD_c_searchLog: 104, ZSTD_c_minMatch: 105, ZSTD_c_targetLength: 106, ZSTD_c_strategy: 107, ZSTD_c_enableLongDistanceMatching: 160, ZSTD_c_ldmHashLog: 161, ZSTD_c_ldmMinMatch: 162, ZSTD_c_ldmBucketSizeLog: 163, ZSTD_c_ldmHashRateLog: 164, ZSTD_c_contentSizeFlag: 200, ZSTD_c_checksumFlag: 201, ZSTD_c_dictIDFlag: 202, ZSTD_c_nbWorkers: 400, ZSTD_c_jobSize: 401, ZSTD_c_overlapLog: 402, ZSTD_d_windowLogMax: 100, ZSTD_CLEVEL_DEFAULT: 3, ZSTD_error_no_error: 0, ZSTD_error_GENERIC: 1, ZSTD_error_prefix_unknown: 10, ZSTD_error_version_unsupported: 12, ZSTD_error_frameParameter_unsupported: 14, ZSTD_error_frameParameter_windowTooLarge: 16, ZSTD_error_corruption_detected: 20, ZSTD_error_checksum_wrong: 22, ZSTD_error_literals_headerWrong: 24, ZSTD_error_dictionary_corrupted: 30, ZSTD_error_dictionary_wrong: 32, ZSTD_error_dictionaryCreation_failed: 34, ZSTD_error_parameter_unsupported: 40, ZSTD_error_parameter_combination_unsupported: 41, ZSTD_error_parameter_outOfBound: 42, ZSTD_error_tableLog_tooLarge: 44, ZSTD_error_maxSymbolValue_tooLarge: 46, ZSTD_error_maxSymbolValue_tooSmall: 48, ZSTD_error_stabilityCondition_notRespected: 50, ZSTD_error_stage_wrong: 60, ZSTD_error_init_missing: 62, ZSTD_error_memory_allocation: 64, ZSTD_error_workSpace_tooSmall: 66, ZSTD_error_dstSize_tooSmall: 70, ZSTD_error_srcSize_wrong: 72, ZSTD_error_dstBuffer_null: 74, ZSTD_error_noForwardProgress_destFull: 80, ZSTD_error_noForwardProgress_inputEmpty: 82 },
  };
}
