// The TLS server the page runs for its machine's guest: rustls, server side, with RustCrypto, as a WebAssembly
// module that takes bytes and gives bytes (machine-tls.wasm, built from Hologram's spaces/holospaces-guest-tls).
// machine-net.mjs gives it the bytes of each guest connection to port 443 (or one tunnelled through the proxy);
// it gives back what goes to the guest and the plaintext the guest sent.
//
// Its certificates come from the holospace's authority (machine-ca.mjs), one per name, made when a ClientHello
// asks for that name. The authority's key never enters the module: the module holds only a site certificate's key,
// which signs handshakes no one but the guest sees.

import { issuer } from "./machine-ca.mjs";

const HANDSHAKING = 0, HELLO = 1, OPEN = 2, CLOSED = 3, FAILED = -1;
export const TLS_STATE = { HANDSHAKING, HELLO, OPEN, CLOSED, FAILED };
const dec = new TextDecoder();

/**
 * `wasm`: the module's bytes (or a compiled WebAssembly.Module). `authority`: what makeAuthority gave.
 * Gives { session(), leaf(name) }; a session is one guest connection.
 */
export async function guestTls(wasm, authority, { hours } = {}) {
  let memory = null;
  const bytes = () => new Uint8Array(memory.buffer);
  const random = (ptr, len) => { for (let at = 0; at < len; at += 65536) globalThis.crypto.getRandomValues(bytes().subarray(ptr + at, ptr + Math.min(len, at + 65536))); };
  // Built for wasm32-wasip1 (for its std), it imports a few WASI calls it never needs; each is answered plainly.
  const wasi = {
    random_get: (ptr, len) => (random(ptr, len), 0),
    environ_sizes_get: (count, size) => { const v = new DataView(memory.buffer); v.setUint32(count, 0, true); v.setUint32(size, 0, true); return 0; },
    environ_get: () => 0,
    fd_write: () => 52,
    proc_exit: (code) => { throw new Error(`the TLS module exited (${code})`); },
  };
  const imports = { env: { host_random: random, host_now_ms: () => Date.now() }, wasi_snapshot_preview1: wasi };
  const instance = wasm instanceof WebAssembly.Module ? await WebAssembly.instantiate(wasm, imports) : (await WebAssembly.instantiate(wasm, imports)).instance;
  const x = instance.exports;
  memory = x.memory;
  const withBytes = (data, f) => {
    const ptr = x.tls_alloc(data.length);
    bytes().set(data, ptr);
    try { return f(ptr, data.length); } finally { x.tls_free(ptr, data.length); }
  };
  const taken = (n) => { const at = x.tls_out_ptr(); return bytes().slice(at, at + n); };

  const certificates = issuer(authority, { hours });
  // One rustls configuration per name, made again with its certificate.
  const configs = new Map();
  async function configFor(name) {
    const leaf = await certificates.leaf(name);
    const have = configs.get(name);
    if (have?.leaf === leaf) return have.id;
    const id = withBytes(leaf.cert, (cp, cl) => withBytes(leaf.key, (kp, kl) => x.tls_config(cp, cl, kp, kl)));
    if (!id) throw new Error(`the TLS module refused the certificate for ${name}`);
    if (have) x.tls_config_drop(have.id);
    configs.set(name, { leaf, id });
    return id;
  }

  return {
    leaf: (name) => certificates.leaf(name),
    session() {
      const id = x.tls_new();
      let dropped = false;
      const live = (f, otherwise) => (dropped ? otherwise : f());
      return {
        /** Bytes from the guest; gives the state. */
        input: (data) => live(() => withBytes(data, (p, n) => x.tls_input(id, p, n)), FAILED),
        /** The name the ClientHello asked for, or "". */
        name: () => live(() => dec.decode(taken(x.tls_name(id))), ""),
        /** Answers the ClientHello as `name`; resolves to the state. */
        accept: async (name) => { const cfg = await configFor(name); return live(() => x.tls_accept(id, cfg), FAILED); },
        /** Plaintext to the guest. */
        write: (data) => live(() => withBytes(data, (p, n) => x.tls_write(id, p, n)), FAILED),
        close: () => live(() => x.tls_close(id)),
        /** What is to go to the guest now. */
        output: () => live(() => taken(x.tls_output(id)), new Uint8Array(0)),
        /** What the guest said, decrypted. */
        plaintext: () => live(() => taken(x.tls_plaintext(id)), new Uint8Array(0)),
        /** "TLSv1_3 TLS13_AES_128_GCM_SHA256", once agreed. */
        info: () => live(() => dec.decode(taken(x.tls_info(id))), ""),
        drop: () => { if (!dropped) { dropped = true; x.tls_drop(id); } },
      };
    },
  };
}
