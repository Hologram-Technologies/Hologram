// No floating point in inference: every wasm module and WGSL shader under shell/models/ is float-free (tools/float-free.mjs).
// LexLean has no float type, so a model is float-free as written; this checks that what is projected from it is too.
// The checker's own cases first, on modules small enough to read byte by byte.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { floatFree, floatFreeWgsl } from "../../tools/float-free.mjs";

const head = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];
const fn = [0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7f, 0x03, 0x02, 0x01, 0x00]; // one function () -> i32
const mod = (...rest) => Uint8Array.from([...head, ...rest]);

test("an integer-only module is float-free", () => {
  assert.deepEqual(floatFree(mod(...fn, 0x0a, 0x06, 0x01, 0x04, 0x00, 0x41, 0x01, 0x0b)), []); // i32.const 1
});

test("a float hidden behind a reinterpret, a float local, a float import and an unread type are all caught", () => {
  assert.ok(floatFree(mod(...fn, 0x0a, 0x0a, 0x01, 0x08, 0x00, 0x43, 0, 0, 0, 0, 0xbc, 0x0b)).length > 0, "f32.const then i32.reinterpret_f32");
  assert.ok(floatFree(mod(...fn, 0x0a, 0x08, 0x01, 0x06, 0x01, 0x01, 0x7d, 0x41, 0x01, 0x0b)).length > 0, "an f32 local");
  assert.ok(floatFree(mod(0x02, 0x08, 0x01, 0x01, 0x6d, 0x01, 0x67, 0x03, 0x7d, 0x00)).length > 0, "an imported f32 global");
  assert.throws(() => floatFree(mod(0x01, 0x03, 0x01, 0x5f, 0x00)), /not read/, "a GC struct type is refused, not passed");
});

test("WGSL: float types and literals are found; comments and integers are not", () => {
  assert.deepEqual(floatFreeWgsl("// f32 in a comment\n/* 1.5 */ fn f(a: i32, b: vec4u) -> u32 { return u32(a) + 0x1f + 3u + b.x; }"), []);
  assert.deepEqual(floatFreeWgsl("fn f(a: f32) -> vec2h { let x = 1.0; let y = 2e3; let z = 4f; }"), ["f32", "vec2h", "1.0", "2e3", "4f"]);
});

test("every wasm module and WGSL shader under shell/models/ is float-free", async () => {
  const root = fileURLToPath(new URL("../models/", import.meta.url));
  const files = (await readdir(root, { recursive: true })).filter((f) => /\.(wasm|wgsl)$/i.test(f));
  for (const f of files) {
    const at = join(root, f);
    const found = /\.wgsl$/i.test(f) ? floatFreeWgsl(await readFile(at, "utf8")) : floatFree(await readFile(at));
    assert.deepEqual(found.slice(0, 5), [], `${f} uses floating point (${found.length} places)`);
  }
});
