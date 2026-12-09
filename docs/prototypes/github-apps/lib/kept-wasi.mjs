// A WASI preview-1 host over files held in memory, for one kept instance of `lexlean serve`
// entered once for each request (SPEC §23.4): `_start` first, then the export `__main_void`.
// It imports nothing, so it runs in a browser worker and in Node. Adapted from prism-code's
// read-only `wasi-memory.mjs` (one run per instance): this one keeps the instance, gives each
// call its request on stdin followed by the end of input, and lets the host change files
// between calls. Every file and directory has its own inode (LexLean's §25.1 check).
const E = Object.freeze({ SUCCESS: 0, BADF: 8, INVAL: 28, ISDIR: 31, NOENT: 44, NOTDIR: 54, ROFS: 69, NOTCAPABLE: 76 });
const FILETYPE = Object.freeze({ CHARACTER_DEVICE: 2, DIRECTORY: 3, REGULAR_FILE: 4 });
const ALL_RIGHTS = 0x1fffffffn;
const enc = new TextEncoder();
const dec = new TextDecoder();

export class WasiExit extends Error {
  constructor(code) {
    super(`exit ${code}`);
    this.code = code;
  }
}

/** `files`: a Map of `/`-rooted path to Uint8Array. Returns `{ ask, setFile, removeFile, mib, exits }`. */
export async function keptServe(module, files, { args = ["serve"], program = "lexlean" } = {}) {
  let ino = 1n;
  const root = { ino: ino++, dir: true, children: new Map() };
  const place = (path, bytes) => {
    const parts = path.split("/").filter(Boolean);
    let at = root;
    for (const [i, part] of parts.entries()) {
      if (i === parts.length - 1) {
        const held = at.children.get(part);
        if (held && !held.dir) held.bytes = bytes;
        else at.children.set(part, { ino: ino++, dir: false, bytes });
      } else {
        if (!at.children.has(part)) at.children.set(part, { ino: ino++, dir: true, children: new Map() });
        at = at.children.get(part);
      }
    }
  };
  for (const [path, bytes] of files) place(path, bytes);
  const out = { 1: [], 2: [] };
  let stdin = new Uint8Array(0), stdinAt = 0;
  const fds = new Map([[3, { node: root, path: "/", cursor: 0 }]]);
  let next = 4, memory, exits = 0;
  const view = () => new DataView(memory.buffer);
  const bytesAt = (ptr, len) => new Uint8Array(memory.buffer, ptr, len);
  const argv = [program, ...args].map((a) => enc.encode(`${a}\0`));
  const resolve = (base, path) => {
    const parts = base.path.split("/").filter(Boolean);
    for (const part of path.split("/")) {
      if (part === "" || part === ".") continue;
      if (part === "..") {
        if (parts.length === 0) return null;
        parts.pop();
      } else parts.push(part);
    }
    let node = root;
    for (const part of parts) {
      if (!node.dir) return { error: E.NOTDIR };
      node = node.children.get(part);
      if (!node) return { error: E.NOENT };
    }
    return { node, path: `/${parts.join("/")}` };
  };
  const writeStat = (ptr, node) => {
    const v = view();
    v.setBigUint64(ptr, 1n, true);
    v.setBigUint64(ptr + 8, node.ino, true);
    v.setUint8(ptr + 16, node.dir ? FILETYPE.DIRECTORY : FILETYPE.REGULAR_FILE);
    v.setBigUint64(ptr + 24, 1n, true);
    v.setBigUint64(ptr + 32, BigInt(node.dir ? 0 : node.bytes.length), true);
    for (const at of [40, 48, 56]) v.setBigUint64(ptr + at, 0n, true);
  };
  const lists = (strings, ptrs, buf) => {
    const v = view();
    let at = buf;
    strings.forEach((s, i) => {
      v.setUint32(ptrs + i * 4, at, true);
      bytesAt(at, s.length).set(s);
      at += s.length;
    });
    return E.SUCCESS;
  };
  const sizes = (strings, countPtr, sizePtr) => {
    view().setUint32(countPtr, strings.length, true);
    view().setUint32(sizePtr, strings.reduce((n, s) => n + s.length, 0), true);
    return E.SUCCESS;
  };
  const readInto = (iovs, count, nread, source, cursor) => {
    let total = 0;
    for (let i = 0; i < count; i++) {
      const v = view();
      const buf = v.getUint32(iovs + i * 8, true);
      const want = v.getUint32(iovs + i * 8 + 4, true);
      const chunk = source.subarray(cursor + total, cursor + total + want);
      bytesAt(buf, chunk.length).set(chunk);
      total += chunk.length;
      if (chunk.length < want) break;
    }
    view().setUint32(nread, total, true);
    return total;
  };
  const wasi = {
    args_sizes_get: (c, s) => sizes(argv, c, s),
    args_get: (p, b) => lists(argv, p, b),
    environ_sizes_get: (c, s) => sizes([], c, s),
    environ_get: (p, b) => lists([], p, b),
    clock_time_get: (_id, _precision, ptr) => {
      view().setBigUint64(ptr, BigInt(Math.round(performance.timeOrigin + performance.now())) * 1000000n, true);
      return E.SUCCESS;
    },
    random_get: (ptr, len) => {
      globalThis.crypto.getRandomValues(bytesAt(ptr, len));
      return E.SUCCESS;
    },
    sched_yield: () => E.SUCCESS,
    proc_exit: (code) => {
      exits += 1;
      throw new WasiExit(code);
    },
    fd_prestat_get: (fd, ptr) => {
      if (fd !== 3) return E.BADF;
      view().setUint8(ptr, 0);
      view().setUint32(ptr + 4, 1, true);
      return E.SUCCESS;
    },
    fd_prestat_dir_name: (fd, ptr, len) => {
      if (fd !== 3 || len < 1) return E.BADF;
      bytesAt(ptr, 1).set(enc.encode("/"));
      return E.SUCCESS;
    },
    fd_fdstat_get: (fd, ptr) => {
      const v = view();
      const open = fds.get(fd);
      if (fd > 2 && !open) return E.BADF;
      v.setUint8(ptr, fd <= 2 ? FILETYPE.CHARACTER_DEVICE : open.node.dir ? FILETYPE.DIRECTORY : FILETYPE.REGULAR_FILE);
      v.setUint16(ptr + 2, 0, true);
      v.setBigUint64(ptr + 8, ALL_RIGHTS, true);
      v.setBigUint64(ptr + 16, ALL_RIGHTS, true);
      return E.SUCCESS;
    },
    fd_filestat_get: (fd, ptr) => {
      const open = fds.get(fd);
      if (!open) return fd <= 2 ? E.NOTCAPABLE : E.BADF;
      writeStat(ptr, open.node);
      return E.SUCCESS;
    },
    path_filestat_get: (fd, _flags, path, len, ptr) => {
      const base = fds.get(fd);
      if (!base) return E.BADF;
      const found = resolve(base, dec.decode(bytesAt(path, len)));
      if (!found) return E.NOTCAPABLE;
      if (found.error) return found.error;
      writeStat(ptr, found.node);
      return E.SUCCESS;
    },
    path_open: (fd, _dirflags, path, len, oflags, _rightsBase, _rightsInheriting, _fdflags, opened) => {
      const base = fds.get(fd);
      if (!base) return E.BADF;
      if (oflags & 0b1101) return E.ROFS;
      const found = resolve(base, dec.decode(bytesAt(path, len)));
      if (!found) return E.NOTCAPABLE;
      if (found.error) return found.error;
      if (oflags & 0b10 && !found.node.dir) return E.NOTDIR;
      const n = next++;
      fds.set(n, { node: found.node, path: found.path, cursor: 0 });
      view().setUint32(opened, n, true);
      return E.SUCCESS;
    },
    fd_read: (fd, iovs, count, nread) => {
      if (fd === 0) {
        stdinAt += readInto(iovs, count, nread, stdin, stdinAt);
        return E.SUCCESS;
      }
      const open = fds.get(fd);
      if (!open) return E.BADF;
      if (open.node.dir) return E.ISDIR;
      open.cursor += readInto(iovs, count, nread, open.node.bytes, open.cursor);
      return E.SUCCESS;
    },
    fd_write: (fd, iovs, count, nwritten) => {
      if (fd !== 1 && fd !== 2) return fds.has(fd) ? E.ROFS : E.BADF;
      let total = 0;
      for (let i = 0; i < count; i++) {
        const v = view();
        const buf = v.getUint32(iovs + i * 8, true);
        const len = v.getUint32(iovs + i * 8 + 4, true);
        out[fd].push(bytesAt(buf, len).slice());
        total += len;
      }
      view().setUint32(nwritten, total, true);
      return E.SUCCESS;
    },
    fd_readdir: (fd, buf, len, cookie, used) => {
      const open = fds.get(fd);
      if (!open) return E.BADF;
      if (!open.node.dir) return E.NOTDIR;
      const entries = [...open.node.children.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      let at = 0;
      for (let i = Number(cookie); i < entries.length && at < len; i++) {
        const [name, node] = entries[i];
        const nameBytes = enc.encode(name);
        const entry = new Uint8Array(24 + nameBytes.length);
        const h = new DataView(entry.buffer);
        h.setBigUint64(0, BigInt(i + 1), true);
        h.setBigUint64(8, node.ino, true);
        h.setUint32(16, nameBytes.length, true);
        h.setUint8(20, node.dir ? FILETYPE.DIRECTORY : FILETYPE.REGULAR_FILE);
        entry.set(nameBytes, 24);
        const take = Math.min(entry.length, len - at);
        bytesAt(buf + at, take).set(entry.subarray(0, take));
        at += take;
      }
      view().setUint32(used, at, true);
      return E.SUCCESS;
    },
    fd_seek: () => E.INVAL,
    fd_close: (fd) => (fds.delete(fd) || fd <= 2 ? E.SUCCESS : E.BADF),
    fd_sync: () => E.SUCCESS,
    poll_oneoff: () => E.INVAL,
    path_create_directory: () => E.ROFS,
    path_link: () => E.ROFS,
    path_readlink: () => E.INVAL,
    path_remove_directory: () => E.ROFS,
    path_rename: () => E.ROFS,
    path_unlink_file: () => E.ROFS,
  };
  // Whatever else the module imports from WASI answers "not supported", so an unexpected call shows as an error.
  const imports = { wasi_snapshot_preview1: new Proxy(wasi, { get: (held, name) => held[name] ?? (() => 52) }) };
  const instance = await WebAssembly.instantiate(module, imports);
  memory = instance.exports.memory;
  let calls = 0;
  const join = (chunks) => {
    const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const c of chunks) {
      all.set(c, at);
      at += c.length;
    }
    return all;
  };
  return {
    /** Give the instance one request line; returns `{ line, ms, returned }`. */
    ask(request) {
      stdin = enc.encode(`${typeof request === "string" ? request : JSON.stringify(request)}\n`);
      stdinAt = 0;
      out[1].length = 0;
      const started = performance.now();
      let returned = 0;
      try {
        const got = calls++ === 0 ? instance.exports._start() : instance.exports.__main_void();
        returned = got ?? 0;
      } catch (error) {
        if (!(error instanceof WasiExit)) throw error;
        returned = error.code;
      }
      const ms = performance.now() - started;
      return { line: dec.decode(join(out[1])).replace(/\n$/, ""), ms, returned };
    },
    setFile: (path, bytes) => place(path, bytes),
    mib: () => memory.buffer.byteLength / 1048576,
    exits: () => exits,
    stderr: () => dec.decode(join(out[2])),
  };
}
