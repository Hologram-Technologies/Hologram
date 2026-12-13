// TEST ONLY: a machine driver in the shape agent-machines.mjs describes, kept in memory, so the Dashboard's Compute
// screen can be walked in a browser tab. The Hologram app gives the real one; serve.mjs adds this only on ?driver=1.
const IMAGE = "cd".repeat(32);
const TOKEN = crypto.randomUUID().replaceAll("-", "");
const state = { machines: new Map(), record: null, n: 0 };
globalThis.hologramMachines = {
  list: async () => [...state.machines.values()].map(({ id, state: s, kind }) => ({ id, state: s, kind })),
  create: async ({ kind, seat }) => { const id = `m${++state.n}`; state.machines.set(id, { id, state: "running", kind, seat }); return { id, owner: "you", image: IMAGE }; },
  run: async (id, command) => ({ status: 0, out: `ran ${command.replaceAll(TOKEN, "<token>")}\n` }),
  remove: async (id) => state.machines.delete(id),
  node: async () => ({ owner: "you", image: IMAGE }),
  record: async () => state.record,
  keep: async (r) => { state.record = r; },
  token: async () => TOKEN,
};
