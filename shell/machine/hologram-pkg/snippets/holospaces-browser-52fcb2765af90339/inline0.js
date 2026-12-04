
let env = null;
// A module of many blocks (b0, b1, …), compiled by the page: instantiated, and
// its blocks put in the table one after another. The place of b0, or 0.
export function hx64_install_module(module, memory, table, rd, wr, count) {
  try {
    if (!env) env = { memory, rd: table.get(rd), wr: table.get(wr) };
    const exports = new WebAssembly.Instance(module, { env }).exports;
    const first = table.grow(count);
    for (let i = 0; i < count; i++) table.set(first + i, exports["b" + i]);
    return first;
  } catch (e) {
    console.warn("x86-64 compiled code could not be installed:", e);
    return 0;
  }
}
// A block, put in the table at `at` (a place an earlier block left) or, when
// `at` is 0, at a new place. The place, or 0.
export function hx64_install_block(bytes, memory, table, rd, wr, at) {
  try {
    if (!env) env = { memory, rd: table.get(rd), wr: table.get(wr) };
    const block = new WebAssembly.Instance(new WebAssembly.Module(bytes), { env }).exports.block;
    if (at === 0) at = table.grow(1);
    table.set(at, block);
    return at;
  } catch (e) {
    console.warn("x86-64 compiled blocks are off: a block could not be installed:", e);
    return 0;
  }
}
// The blocks at these places are let go, so their modules can be collected.
export function hx64_clear_blocks(table, places) {
  for (const at of places) table.set(at, null);
}
