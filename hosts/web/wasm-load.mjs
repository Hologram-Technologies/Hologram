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

function bind(instance) {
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

function hold(bytes, expected, href) {
  if (kappa(bytes) !== expected) refuse("wasm.altered", `${href} is not ${expected}`);
}

/** The same checks as loadModule, for a classic script that cannot await. */
export function loadModuleSync(address, expected) {
  const url = address instanceof URL ? address : new URL(address, import.meta.url);
  let bytes;
  try {
    if (url.protocol === "file:") {
      const { readFileSync } = process.getBuiltinModule("node:fs");
      const { fileURLToPath } = process.getBuiltinModule("node:url");
      bytes = new Uint8Array(readFileSync(fileURLToPath(url)));
    } else {
      const request = new XMLHttpRequest();
      request.open("GET", url.href, false);
      request.overrideMimeType("text/plain; charset=x-user-defined");
      request.send();
      if (request.status !== 200 && request.status !== 0) refuse("wasm.missing", `${url.href} is not here`);
      bytes = Uint8Array.from(request.responseText, (c) => c.charCodeAt(0) & 0xff);
    }
  } catch (error) {
    if (error && error.code) throw error;
    refuse("wasm.missing", `${url.href} is not here`);
  }
  hold(bytes, expected, url.href);
  try { return bind(new WebAssembly.Instance(new WebAssembly.Module(bytes), {})); }
  catch (error) { refuse("wasm.trap", error instanceof Error ? error.message : String(error)); }
}

export async function loadModule(address, expected) {
  const url = address instanceof URL ? address : new URL(address, import.meta.url);
  const bytes = await bytesOf(url);
  hold(bytes, expected, url.href);
  let instance;
  try { ({ instance } = await WebAssembly.instantiate(bytes, {})); }
  catch (error) { refuse("wasm.trap", error instanceof Error ? error.message : String(error)); }
  return bind(instance);
}
