// The one hand-written WebAssembly loader. The owner approved this file on 30 December 2026.
// It loads a module, holds the bytes to the expected blake3 address, copies bytes in and the answer out.
import { kappa } from "./hash.mjs";

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };

async function bytesOf(url) {
  try {
    if (url.protocol === "file:") {
      const { readFile } = await import("node:fs/promises");
      const { fileURLToPath } = await import("node:url");
      return new Uint8Array(await readFile(fileURLToPath(url)));
    }
    const response = await fetch(url);
    if (!response.ok) refuse("wasm.missing", `${url.href} is not here`);
    return new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    if (error && error.code) throw error;
    refuse("wasm.missing", `${url.href} is not here`);
  }
}

export async function loadModule(address, expected) {
  const url = address instanceof URL ? address : new URL(address, import.meta.url);
  const bytes = await bytesOf(url);
  if (kappa(bytes) !== expected) refuse("wasm.altered", `${url.href} is not ${expected}`);
  let instance;
  try { ({ instance } = await WebAssembly.instantiate(bytes, {})); }
  catch (error) { refuse("wasm.trap", error instanceof Error ? error.message : String(error)); }
  const exported = instance.exports;
  const memory = () => new Uint8Array(exported.memory.buffer);
  const put = (which, input) => {
    const pointer = exported.origin_alloc(which, input.length) >>> 0;
    memory().set(input, pointer);
    return input.length;
  };
  const take = (packed) => {
    const held = BigInt.asUintN(64, packed);
    if (held === 0xffffffffffffffffn) refuse("wasm.overflow", "the module refused the answer");
    const offset = Number(held >> 32n);
    const length = Number(held & 0xffffffffn);
    return memory().slice(offset, offset + length);
  };
  const call = (name, ...args) => {
    try { return take(exported[name](...args)); }
    catch (error) {
      if (error && error.code) throw error;
      refuse("wasm.trap", error instanceof Error ? error.message : String(error));
    }
  };
  return { put, take, call };
}
