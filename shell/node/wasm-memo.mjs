// WebAssembly compiled once per tab (Hologram's "compute once", by content address): a process's WebAssembly.Module,
// compile and instantiate look up the bytes' BLAKE3 label first, and a module compiled here for the first time is
// handed to the page, which gives it to every process it starts after. Compiling is a pure function of the bytes, so
// the same label is the same module, whichever process or container asked: esbuild's 11 MB compiler is compiled by
// the first process that loads it, and every later one starts from that. Modules under MIN bytes are compiled as they
// come (hashing them costs as much as compiling them). The engine's own objects are given back: an Instance from a
// cached Module is the engine's Instance.
const MIN = 64 * 1024;

/**
 * Puts the memo over `WebAssembly` on `scope`: `known` is [[label, Module]] the page gave, `label(bytes)` the BLAKE3
 * of bytes, `share(label, module)` hands a newly compiled one to the page. Gives { size() }.
 */
export function memoizeWasm({ scope = globalThis, known = [], label, share = () => {} }) {
  const W = scope.WebAssembly;
  if (!W || W.__holospaceMemo) return { size: () => 0 };
  const compiled = new Map(known);
  const stats = { hits: 0, compiled: 0 };
  const Native = W.Module, nativeCompile = W.compile.bind(W), nativeInstantiate = W.instantiate.bind(W);
  const bytesOf = (source) => (source instanceof ArrayBuffer ? new Uint8Array(source) : ArrayBuffer.isView(source) ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength) : null);
  const keep = (key, module) => { compiled.set(key, module); try { share(key, module); } catch { /* the page keeps none */ } return module; };

  function Module(source) {
    if (!new.target) throw new TypeError("WebAssembly.Module must be invoked with 'new'");
    const bytes = bytesOf(source);
    if (!bytes || bytes.length < MIN) return new Native(source);
    const key = label(bytes);
    if (compiled.has(key)) { stats.hits += 1; return compiled.get(key); }
    stats.compiled += 1;
    return keep(key, new Native(source));
  }
  Module.prototype = Native.prototype;
  for (const name of ["exports", "imports", "customSections"]) Module[name] = Native[name].bind(Native);
  Object.defineProperty(Module, Symbol.hasInstance, { value: (v) => v instanceof Native });

  async function compile(source) {
    const bytes = bytesOf(source);
    if (!bytes || bytes.length < MIN) return nativeCompile(source);
    const key = label(bytes);
    if (compiled.has(key)) { stats.hits += 1; return compiled.get(key); }
    stats.compiled += 1;
    return keep(key, await nativeCompile(source));
  }
  // An instance's memory is address space the whole renderer process shares, and another worker's spent instances
  // (the kernel worker's, one per request: kernel.mjs) give theirs back only when that worker's own collector runs,
  // which this worker cannot cause. So "Out of memory: Cannot allocate Wasm memory" is asked again, a little later
  // each time, before it is the process's failure; any other error is the process's at once.
  const outOfMemory = (error) => error instanceof RangeError && /out of memory/i.test(String(error.message));
  async function instantiateNow(module, imports) {
    for (let wait = 25; ; wait *= 2) {
      try { return await nativeInstantiate(module, imports); } catch (error) {
        if (!outOfMemory(error) || wait > 3200) throw error;
        await new Promise((done) => setTimeout(done, wait));
      }
    }
  }
  async function instantiate(source, imports) {
    if (source instanceof Native) return instantiateNow(source, imports);
    const module = await compile(source);
    return { module, instance: await instantiateNow(module, imports) };
  }
  W.Module = Module;
  W.compile = compile;
  W.instantiate = instantiate;
  // What the memo did, for a test or a measurement: { hits, compiled } (not enumerable).
  Object.defineProperty(W, "__holospaceMemo", { value: stats });
  return { size: () => compiled.size, stats };
}
