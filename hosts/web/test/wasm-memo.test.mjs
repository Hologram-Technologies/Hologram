// node/wasm-memo.mjs: an instantiation refused for want of Wasm memory is asked again, a little later, before it is the
// process's failure (another worker's spent instances hold the renderer's address space until its own collector runs);
// any other error is not retried.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoizeWasm } from "../node/wasm-memo.mjs";

// The smallest module there is: the magic number and version 1.
const EMPTY = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]);

function scopeFailing(times, error) {
  let calls = 0;
  const W = Object.create(WebAssembly);
  W.Module = WebAssembly.Module;
  W.compile = WebAssembly.compile.bind(WebAssembly);
  W.instantiate = async (source, imports) => {
    calls += 1;
    if (calls <= times) throw error();
    return WebAssembly.instantiate(source, imports);
  };
  return { scope: { WebAssembly: W }, calls: () => calls };
}

test("an instantiation refused for want of Wasm memory is asked again until it is given", async () => {
  const { scope, calls } = scopeFailing(2, () => new RangeError("WebAssembly.instantiate(): Out of memory: Cannot allocate Wasm memory for new instance"));
  memoizeWasm({ scope, label: () => "x" });
  const { instance } = await scope.WebAssembly.instantiate(EMPTY, {});
  assert.ok(instance instanceof WebAssembly.Instance);
  assert.equal(calls(), 3);
});

test("an instantiation still refused after the last wait is the caller's failure", async () => {
  const { scope, calls } = scopeFailing(Infinity, () => new RangeError("Out of memory: Cannot allocate Wasm memory for new instance"));
  memoizeWasm({ scope, label: () => "x" });
  await assert.rejects(scope.WebAssembly.instantiate(EMPTY, {}), /Out of memory/);
  assert.equal(calls(), 9, "asked at once and after waits of 25 ms doubling to 3.2 s");
});

test("any other error is not asked again", async () => {
  const { scope, calls } = scopeFailing(1, () => new WebAssembly.LinkError("import missing"));
  memoizeWasm({ scope, label: () => "x" });
  await assert.rejects(scope.WebAssembly.instantiate(EMPTY, {}), WebAssembly.LinkError);
  assert.equal(calls(), 1);
});
