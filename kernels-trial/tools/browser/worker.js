// A small WASI preview1 host for a browser worker: one directory, /data, holding files fetched into memory; standard
// output and error become messages to the page. A file given as { stream } is not held: its bytes arrive block by
// block through shared memory from the page's block loader (blocks.js), and a read waits for the blocks it needs. Only what the engine's test program calls is done; anything else
// answers ENOSYS (52) and is reported once.
const ENOSYS = 52, EBADF = 8, ENOENT = 44;
class Exit { constructor(code) { this.code = code; } }
onmessage = async ({ data }) => {
  const say = (s) => postMessage(s);
  try {
    const files = {};
    let fetched = 0;
    for (const [name, url] of Object.entries(data.files)) {
      if (url.stream) { files[name] = url.stream; continue; }
      files[name] = new Uint8Array(await (await fetch(url)).arrayBuffer()); fetched += files[name].length;
    }
    say(`wasm: page fetched ${fetched} bytes of whole files`);
    const module = await WebAssembly.compile(await (await fetch(data.program)).arrayBuffer());
    const args = ["bench", ...data.args].map((a) => new TextEncoder().encode(a + "\0"));
    let memory;
    const view = () => new DataView(memory.buffer);
    const bytes = () => new Uint8Array(memory.buffer);
    const open = new Map([[3, { dir: "/data" }]]);
    let next = 4;
    const pending = { 1: "", 2: "" };
    const unknown = new Set();
    const wasi = {
      args_sizes_get(c, s) { view().setUint32(c, args.length, true); view().setUint32(s, args.reduce((a, x) => a + x.length, 0), true); return 0; },
      args_get(argv, buf) { for (const a of args) { view().setUint32(argv, buf, true); bytes().set(a, buf); argv += 4; buf += a.length; } return 0; },
      environ_sizes_get(c, s) { view().setUint32(c, 0, true); view().setUint32(s, 0, true); return 0; },
      environ_get() { return 0; },
      clock_time_get(id, precision, at) { view().setBigUint64(at, BigInt(Math.round((id === 0 ? Date.now() : performance.now()) * 1e6)), true); return 0; },
      random_get(at, n) { crypto.getRandomValues(bytes().subarray(at, at + n)); return 0; },
      sched_yield() { return 0; },
      proc_exit(code) { throw new Exit(code); },
      fd_prestat_get(fd, at) { const f = open.get(fd); if (!f || !f.dir) return EBADF; view().setUint8(at, 0); view().setUint32(at + 4, f.dir.length, true); return 0; },
      fd_prestat_dir_name(fd, at, n) { const f = open.get(fd); if (!f || !f.dir) return EBADF; bytes().set(new TextEncoder().encode(f.dir).subarray(0, n), at); return 0; },
      fd_fdstat_get(fd, at) { const f = open.get(fd); const v = view(); v.setUint8(at, fd <= 2 ? 2 : f && f.dir ? 3 : 4); v.setUint16(at + 2, 0, true); v.setBigUint64(at + 8, 0xffffffffn, true); v.setBigUint64(at + 16, 0xffffffffn, true); return fd <= 2 || f ? 0 : EBADF; },
      fd_filestat_get(fd, at) { const f = open.get(fd); if (!f || !f.data) return EBADF; const v = view(); for (let i = 0; i < 64; i += 8) v.setBigUint64(at + i, 0n, true); v.setUint8(at + 16, 4); v.setBigUint64(at + 24, 1n, true); v.setBigUint64(at + 32, BigInt(sizeOf(f)), true); return 0; },
      path_open(dirfd, dirflags, p, n, oflags, base, inheriting, fdflags, at) {
        const name = new TextDecoder().decode(bytes().subarray(p, p + n)).replace(/^\.?\//, "");
        if (!open.get(dirfd) || !(name in files)) return ENOENT;
        open.set(next, files[name] instanceof Uint8Array ? { data: files[name], at: 0 } : { data: files[name], at: 0, stream: true, read: 0 }); view().setUint32(at, next, true); next += 1; return 0;
      },
      fd_read(fd, iovs, count, at) {
        const f = open.get(fd); if (!f || !f.data) return EBADF;
        let total = 0;
        for (let i = 0; i < count; i++) {
          const ptr = view().getUint32(iovs + 8 * i, true), len = view().getUint32(iovs + 8 * i + 4, true);
          if (f.stream) { const n = streamRead(f, ptr, len); f.at += n; total += n; if (n < len) break; continue; }
          const part = f.data.subarray(f.at, Math.min(f.at + len, f.data.length));
          bytes().set(part, ptr); f.at += part.length; total += part.length;
          if (part.length < len) break;
        }
        view().setUint32(at, total, true); return 0;
      },
      fd_seek(fd, offset, whence, at) { const f = open.get(fd); if (!f || !f.data) return EBADF; const base = [0, f.at, sizeOf(f)][whence]; f.at = Number(BigInt(base) + offset); view().setBigUint64(at, BigInt(f.at), true); return 0; },
      fd_close(fd) { const f = open.get(fd); if (f && f.stream) say(`wasm: the program waited for blocks ${f.waited || 0} times`); open.delete(fd); return 0; },
      fd_write(fd, iovs, count, at) {
        let total = 0;
        for (let i = 0; i < count; i++) {
          const ptr = view().getUint32(iovs + 8 * i, true), len = view().getUint32(iovs + 8 * i + 4, true);
          if (fd === 1 || fd === 2) pending[fd] += new TextDecoder().decode(bytes().subarray(ptr, ptr + len));
          total += len;
        }
        for (const k of [1, 2]) { const lines = pending[k].split("\n"); pending[k] = lines.pop(); lines.forEach(say); }
        view().setUint32(at, total, true); return 0;
      },
    };
    const sizeOf = (f) => (f.stream ? f.data.size : f.data.length);
    // A streamed file: block k holds bytes from offset(k); the first block alone may be short. The program reads from
    // the front; a read before the blocks still held is refused.
    function streamRead(f, ptr, len) {
      const { shared, size, first, ring } = f.data, ctrl = new Int32Array(shared, 0, 3), slots = new Uint8Array(shared, 64);
      const blockAt = (p) => (p < first ? 0 : 1 + Math.floor((p - first) / 262144)), offset = (k) => (k === 0 ? 0 : first + 262144 * (k - 1));
      let n = 0;
      while (n < len && f.at + n < size) {
        const p = f.at + n, k = blockAt(p), from = offset(k), end = k === 0 ? first : from + 262144;
        if (k < Atomics.load(ctrl, 1)) throw new Error("the program read back before the blocks still held");
        for (let c = Atomics.load(ctrl, 0); c <= k; c = Atomics.load(ctrl, 0)) { if (Atomics.load(ctrl, 2)) throw new Error("the block loader failed"); f.waited = (f.waited || 0) + 1; Atomics.wait(ctrl, 0, c, 1000); }
        const take = Math.min(len - n, end - p);
        bytes().set(slots.subarray((k % ring) * 262144 + (p - from), (k % ring) * 262144 + (p - from) + take), ptr + n);
        n += take;
        if (p + take === end) { Atomics.store(ctrl, 1, k + 1); Atomics.notify(ctrl, 1); }
      }
      return n;
    }
    const imports = {};
    for (const imp of WebAssembly.Module.imports(module)) {
      imports[imp.module] ??= {};
      imports[imp.module][imp.name] = wasi[imp.name] ?? ((...a) => { if (!unknown.has(imp.name)) { unknown.add(imp.name); say(`wasm: host has no ${imp.module}.${imp.name}`); } return ENOSYS; });
    }
    const instance = await WebAssembly.instantiate(module, imports);
    memory = instance.exports.memory;
    say(`wasm: instantiated in the tab; memory ${memory.buffer.byteLength} bytes`);
    try { instance.exports._start(); } catch (e) { if (!(e instanceof Exit)) throw e; }
    for (const k of [1, 2]) if (pending[k]) say(pending[k]);
    say("wasm: done in the tab");
  } catch (e) {
    say("wasm: stopped: " + (e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e)));
  }
};
