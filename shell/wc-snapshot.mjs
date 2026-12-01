// The bytes @webcontainer/snapshot 0.1.0 writes, read into a FileSystemTree, so WebContainer.mount(snapshot) takes
// what a WebContainers server already serves.
//
// The format, read from that package's source (dist/index.js): MessagePack (@msgpack/msgpack) of one map,
// `{ d: folder }`, where a folder maps each name to `{ d: folder }` or `{ f: { c: bytes } }`. Only files and folders:
// the package refuses symbolic links and every other kind.
//
// The bytes come from elsewhere, so nothing is assumed of them: every length is checked against what is left, nesting
// is bounded, and anything that is not this shape is refused (api.snapshot), never half-mounted. Whether each name,
// depth and link may be taken into the tree is the runtime kernel's (HK-21), asked by mount before anything is written.

const refuse = (message) => { throw Object.assign(new Error(`not a @webcontainer/snapshot: ${message}`), { code: "api.snapshot" }); };
const MAX_DEPTH = 256;
const dec = new TextDecoder("utf-8", { fatal: true });

/** Whether `bytes` begin as a snapshot does: a one-entry map whose key is "d". */
export const isWebContainerSnapshot = (bytes) => bytes.length >= 3 && bytes[0] === 0x81 && bytes[1] === 0xa1 && bytes[2] === 0x64;

/** MessagePack, the subset any encoder may use for this shape, decoded with every bound checked. */
function decode(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  const need = (n) => { if (n < 0 || at + n > bytes.length) refuse(`it ends early at byte ${at}`); };
  const u8 = () => { need(1); return bytes[at++]; };
  const u16 = () => { need(2); const v = view.getUint16(at); at += 2; return v; };
  const u32 = () => { need(4); const v = view.getUint32(at); at += 4; return v; };
  const take = (n) => { need(n); const out = bytes.subarray(at, at + n); at += n; return out; };
  const str = (n) => { try { return dec.decode(take(n)); } catch (error) { if (error.code === "api.snapshot") throw error; return refuse(`a string at byte ${at} is not UTF-8`); } };
  const map = (n, depth) => {
    const out = new Map();
    for (let i = 0; i < n; i += 1) {
      const key = value(depth + 1);
      if (typeof key !== "string") refuse("a map key is not a string");
      if (out.has(key)) refuse(`the name ${JSON.stringify(key)} appears twice`);
      out.set(key, value(depth + 1));
    }
    return out;
  };
  const array = (n, depth) => { const out = []; for (let i = 0; i < n; i += 1) out.push(value(depth + 1)); return out; };
  function value(depth) {
    if (depth > MAX_DEPTH) refuse("it nests too deeply");
    const b = u8();
    if (b <= 0x7f) return b;
    if (b >= 0xe0) return b - 0x100;
    if ((b & 0xf0) === 0x80) return map(b & 0x0f, depth);
    if ((b & 0xf0) === 0x90) return array(b & 0x0f, depth);
    if ((b & 0xe0) === 0xa0) return str(b & 0x1f);
    switch (b) {
      case 0xc0: return null;
      case 0xc2: return false;
      case 0xc3: return true;
      case 0xc4: return take(u8());
      case 0xc5: return take(u16());
      case 0xc6: return take(u32());
      case 0xcc: return u8();
      case 0xcd: return u16();
      case 0xce: return u32();
      case 0xd9: return str(u8());
      case 0xda: return str(u16());
      case 0xdb: return str(u32());
      case 0xdc: return array(u16(), depth);
      case 0xdd: return array(u32(), depth);
      case 0xde: return map(u16(), depth);
      case 0xdf: return map(u32(), depth);
      default: return refuse(`byte ${at - 1} (0x${b.toString(16)}) is not a value this format holds`);
    }
  }
  const out = value(0);
  if (at !== bytes.length) refuse(`${bytes.length - at} bytes follow its end`);
  return out;
}

/** A snapshot's bytes as a FileSystemTree ({ name: { file: { contents } } | { directory } }). */
export function readWebContainerSnapshot(bytes) {
  const top = decode(bytes);
  if (!(top instanceof Map) || top.size !== 1 || !(top.get("d") instanceof Map)) refuse("its top is not { d: folder }");
  // A name is defined, not assigned, so "__proto__" is a file like any other and never the object's prototype.
  const put = (out, name, entry) => Object.defineProperty(out, name, { value: entry, enumerable: true, writable: true, configurable: true });
  const folder = (entries) => {
    const out = {};
    for (const [name, entry] of entries) {
      if (!(entry instanceof Map) || entry.size !== 1) refuse(`${JSON.stringify(name)} is neither a file nor a folder`);
      if (entry.get("d") instanceof Map) put(out, name, { directory: folder(entry.get("d")) });
      else if (entry.get("f") instanceof Map) {
        const file = entry.get("f");
        const contents = file.get("c");
        // A file read as empty may be written with no `c` by an encoder that leaves out empty bytes.
        if (contents !== undefined && !(contents instanceof Uint8Array)) refuse(`the contents of ${JSON.stringify(name)} are not bytes`);
        if ([...file.keys()].some((key) => key !== "c")) refuse(`${JSON.stringify(name)} carries something besides its contents`);
        put(out, name, { file: { contents: contents ? contents.slice() : new Uint8Array(0) } });
      } else refuse(`${JSON.stringify(name)} is neither a file nor a folder`);
    }
    return out;
  };
  return folder(top.get("d"));
}
