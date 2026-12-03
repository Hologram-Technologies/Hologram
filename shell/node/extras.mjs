// More of Node's API, each as Node's, held to Node by test/node.test.mjs: util.parseArgs, fs.cp (copying a tree), and
// crypto's HMAC, timingSafeEqual and key objects (keys and signatures need a synchronous Ed25519 and RSA, which a tab
// does not have: a key or a signature is refused at the call, ERR_NOT_PROVIDED; KeyObject is there to be named).
const fail = (code, message, Kind = TypeError) => Object.assign(new Kind(message), { code });

/** util.parseArgs, as Node 22's: options, short names, multiple, defaults, positionals, strict, tokens. */
export function parseArgs({ args = globalThis.process?.argv.slice(2) ?? [], options = {}, strict = true, allowPositionals = !strict, allowNegative = false, tokens: wantTokens = false } = {}) {
  const values = Object.create(null), positionals = [], tokens = [];
  const byShort = new Map(Object.entries(options).filter(([, o]) => o.short).map(([name, o]) => [o.short, name]));
  const store = (name, value, token) => {
    const option = options[name];
    if (!option) {
      if (strict) throw fail("ERR_PARSE_ARGS_UNKNOWN_OPTION", `Unknown option '${token.rawName}'${allowPositionals ? `. To specify a positional argument starting with a '-', place it at the end of the command after '--', as in '-- "${token.rawName}"` : ""}`);
      values[name] = value ?? true;
      return;
    }
    if (option.type === "boolean" && value !== undefined && strict && !token.negative) throw fail("ERR_PARSE_ARGS_INVALID_OPTION_VALUE", `Option '${token.rawName}' does not take an argument`);
    if (option.type === "string" && value === undefined && strict) throw fail("ERR_PARSE_ARGS_INVALID_OPTION_VALUE", `Option '${token.rawName} <value>' argument missing`);
    const v = option.type === "boolean" ? (token.negative ? false : true) : value;
    if (option.multiple) (values[name] ??= []).push(v); else values[name] = v;
  };
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--") { tokens.push({ kind: "option-terminator", index: i }); for (const rest of args.slice(i + 1)) { if (!allowPositionals && strict) throw fail("ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL", `Unexpected argument '${rest}'. This command does not take positional arguments`); positionals.push(rest); tokens.push({ kind: "positional", index: i + 1 + positionals.length - 1, value: rest }); } break; }
    if (arg.startsWith("--") && arg.length > 2) {
      const eq = arg.indexOf("=");
      let name = eq < 0 ? arg.slice(2) : arg.slice(2, eq);
      let value = eq < 0 ? undefined : arg.slice(eq + 1);
      let negative = false;
      if (allowNegative && name.startsWith("no-") && options[name.slice(3)]?.type === "boolean") { name = name.slice(3); negative = true; }
      const option = options[name];
      if (option?.type === "string" && value === undefined && i + 1 < args.length && !(args[i + 1].startsWith("-") && args[i + 1] !== "-")) value = args[++i];
      const token = { kind: "option", name, rawName: `--${negative ? "no-" : ""}${name}`, index: i, value, inlineValue: eq < 0 ? (value === undefined ? undefined : false) : true, negative };
      tokens.push(token);
      store(name, value, token);
      continue;
    }
    if (arg.startsWith("-") && arg.length > 1 && arg !== "-") {
      const letters = arg.slice(1);
      for (let k = 0; k < letters.length; k += 1) {
        const short = letters[k];
        const name = byShort.get(short) ?? short;
        const option = options[name];
        let value;
        if (option?.type === "string") { value = k + 1 < letters.length ? letters.slice(k + 1) : i + 1 < args.length ? args[++i] : undefined; k = letters.length; }
        const token = { kind: "option", name, rawName: `-${short}`, index: i, value, inlineValue: value === undefined ? undefined : false };
        tokens.push(token);
        store(name, value, token);
      }
      continue;
    }
    if (!allowPositionals && strict) throw fail("ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL", `Unexpected argument '${arg}'. This command does not take positional arguments`);
    positionals.push(arg);
    tokens.push({ kind: "positional", index: i, value: arg });
  }
  for (const [name, option] of Object.entries(options)) if (option.default !== undefined && values[name] === undefined) values[name] = option.default;
  return wantTokens ? { values, positionals, tokens } : { values, positionals };
}

/** fs.cpSync, as Node's: a file, or a tree with recursive; force (default true) and errorOnExist, filter. */
export function cpSync(vfs, at, src, dest, options = {}) {
  const { recursive = false, force = true, errorOnExist = false, filter = null, dereference = false } = options;
  const from = at(src), to = at(dest);
  if (from === to) throw fail("ERR_FS_CP_EINVAL", `cp returned EINVAL (src and dest cannot be the same) ${to}`, Error);
  const copy = (a, b) => {
    if (filter && !filter(a, b)) return;
    const st = dereference ? vfs.fs.stat(a) : vfs.fs.lstat(a);
    if (st.isDirectory()) {
      if (!recursive) throw fail("ERR_FS_EISDIR", `Recursive option is required to copy a directory: ${a}`, Error);
      if (b === a || b.startsWith(`${a}/`)) throw fail("ERR_FS_CP_EINVAL", `cp returned EINVAL (cannot copy ${a} to a subdirectory of self ${b})`, Error);
      vfs.fs.mkdir(b, { recursive: true });
      for (const name of vfs.fs.readdir(a)) copy(`${a}/${name}`, `${b}/${name}`);
      return;
    }
    if (vfs.fs.exists(b) || (() => { try { vfs.fs.lstat(b); return true; } catch { return false; } })()) {
      if (errorOnExist && !force) throw fail("ERR_FS_CP_EEXIST", `Target already exists: cp returned EEXIST (${b} already exists)`, Error);
      if (!force) return;
      vfs.fs.rm(b, { force: true });
    }
    const parent = b.slice(0, b.lastIndexOf("/")) || "/";
    if (!vfs.fs.exists(parent)) vfs.fs.mkdir(parent, { recursive: true });
    if (st.isSymbolicLink()) vfs.fs.symlink(vfs.fs.readlink(a), b);
    else vfs.fs.writeFile(b, vfs.fs.readFile(a), { mode: st.mode & 0o7777 });
  };
  copy(from, to);
}

/** crypto's createHmac and timingSafeEqual, and its key objects as names, over the runtime's hashes. */
export function cryptoExtras({ Buffer, createHash, blockSizes }) {
  function createHmac(algorithm, key) {
    const name = String(algorithm).toLowerCase();
    const block = blockSizes[name];
    if (!block) throw fail("ERR_CRYPTO_INVALID_DIGEST", `Invalid digest: ${algorithm}`);
    let k = typeof key === "string" ? Buffer.from(key) : Buffer.from(key);
    if (k.length > block) k = createHash(name).update(k).digest();
    const padded = Buffer.alloc(block); padded.set(k);
    const inner = createHash(name).update(Buffer.from(padded.map((b) => b ^ 0x36)));
    const outerKey = Buffer.from(padded.map((b) => b ^ 0x5c));
    const hmac = {
      update(data, encoding) { inner.update(data, encoding); return hmac; },
      digest(encoding) { const out = createHash(name).update(outerKey).update(inner.digest()).digest(); return encoding ? out.toString(encoding) : out; },
    };
    return hmac;
  }
  function timingSafeEqual(a, b) {
    if (a.byteLength !== b.byteLength) throw fail("ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH", "Input buffers must have the same byte length", RangeError);
    const x = new Uint8Array(a.buffer ?? a, a.byteOffset ?? 0, a.byteLength), y = new Uint8Array(b.buffer ?? b, b.byteOffset ?? 0, b.byteLength);
    let diff = 0; for (let i = 0; i < x.length; i += 1) diff |= x[i] ^ y[i];
    return diff === 0;
  }
  const refused = (name) => () => { throw fail("ERR_NOT_PROVIDED", `crypto.${name} is not provided here (a key or a signature needs a synchronous Ed25519 or RSA, which a tab does not have; crypto.subtle has them, asynchronously)`, Error); };
  class KeyObject { constructor() { throw fail("ERR_NOT_PROVIDED", "crypto.KeyObject is not provided here", Error); } static from() { return refused("KeyObject.from")(); } }
  return {
    createHmac, timingSafeEqual, KeyObject,
    createPrivateKey: refused("createPrivateKey"), createPublicKey: refused("createPublicKey"), createSecretKey: refused("createSecretKey"),
    sign: refused("sign"), verify: refused("verify"), createSign: refused("createSign"), createVerify: refused("createVerify"),
    generateKeyPair: refused("generateKeyPair"), generateKeyPairSync: refused("generateKeyPairSync"),
    pbkdf2Sync: refused("pbkdf2Sync"), pbkdf2: refused("pbkdf2"), scryptSync: refused("scryptSync"), scrypt: refused("scrypt"),
    publicEncrypt: refused("publicEncrypt"), privateDecrypt: refused("privateDecrypt"), createCipheriv: refused("createCipheriv"), createDecipheriv: refused("createDecipheriv"),
  };
}
