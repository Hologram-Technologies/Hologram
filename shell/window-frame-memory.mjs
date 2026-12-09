// What Q keeps of a person, on their own device and under one address.
//
// Q's memory is the tables its models answer: the rules (QKept.lex.tex) and the meanings (QMeans.lex.tex), as the
// numbers the models gave. It is one object in the shell's store (store.mjs, laid out as a kappa-registry lays out
// its own): its bytes are canonical JSON, its address is the κ (BLAKE3) of its manifest, and one tag, q/memory:current,
// names the state that stands. Every state names the one before it (`prev`), so the memory is a chain of addresses
// and any state of it can be named, compared or handed on by one label.
//
// It is private by where it is: nothing here sends it anywhere. Being laid out as a registry's object means it can
// be pushed to a kappa-registry later (kappa-remote.mjs) without being rewritten; that step is not taken here.
//
// Nothing read is followed as it stands. The store hashes every blob again before giving it, and the frame puts the
// tables to their models again before reading a rule or a meaning from them (window-frame-q.mjs).

export const MEMORY_SCHEMA = "hologram/q-memory/1";
export const MEMORY_TYPE = "application/vnd.hologram.q-memory.v1+json";
export const MEMORY_REPOSITORY = "q/memory";
export const MEMORY_TAG = "current";
/** The most numbers a table may hold here; the models' own bounds are far under it. */
export const MEMORY_MOST = 4096;

const enc = new TextEncoder(), dec = new TextDecoder();
const LABEL = /^blake3:[0-9a-f]{64}$/;
const table = (v) => Array.isArray(v) && v.length <= MEMORY_MOST && v.every((x) => Number.isSafeInteger(x) && x >= 0);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// One write of the tag at a time: in this page by a chain, across the windows of one browser by the Web Locks API
// where there is one. The store's own compare-and-set reads and then writes, which two writers could interleave.
let turn = Promise.resolve();
const alone = (work) => {
  const next = turn.then(() => (globalThis.navigator?.locks?.request ? globalThis.navigator.locks.request("hologram/q-memory", work) : work()));
  turn = next.catch(() => {});
  return next;
};

/**
 * A state's bytes: one spelling for one state, its keys in order, so the same memory has the same address anywhere.
 * `count` is how many states came before it, the longest way: one more than the state it was made on, and when two
 * are made one, one more than the higher. A state with a lower count than one already agreed on is an older one.
 */
export const memoryBytes = ({ prev = null, rules = [], means = [], count = 0 }) => enc.encode(JSON.stringify({ count, means, prev, rules, schema: MEMORY_SCHEMA }));
/** The state the bytes spell, or null when they are not one. */
export function readMemory(bytes) {
  let read;
  try { read = JSON.parse(dec.decode(bytes)); } catch { return null; }
  const count = read?.count ?? 0;
  if (read?.schema !== MEMORY_SCHEMA || !table(read.rules) || !table(read.means) || !(read.prev === null || LABEL.test(read.prev)) || !Number.isSafeInteger(count) || count < 0) return null;
  return { prev: read.prev, rules: read.rules, means: read.means, count };
}

/**
 * Q's memory over a store. `open` gives the store, once, when first needed. `ready` says whether a state was found.
 * `keep` takes the tables that changed; changes close together are written as one state, one write at a time.
 * A second tab that wrote first does not lose its state: this one is written after it and names it as `prev`,
 * and this tab's tables are the ones that stand.
 */
export function qMemory({ open, delay = 150 }) {
  const counts = { saved: 0, same: 0, conflicts: 0, failed: 0, renewed: 0 };
  let store = null, label = null, state = { prev: null, rules: [], means: [], count: 0 }, wanted = null, timer = null, writing = Promise.resolve();
  const read = async () => {
    const at = await store.getTag(MEMORY_REPOSITORY, MEMORY_TAG);
    const object = at ? await store.getObject(at) : null;
    const got = object && object.artifactType === MEMORY_TYPE ? readMemory(object.bytes) : null;
    return got ? { at, got } : null;
  };
  const ready = Promise.resolve().then(open).then(async (opened) => {
    store = opened;
    const found = await read().catch(() => null); // a state that does not read is none: the next save starts the chain again
    if (found) { label = found.at; state = found.got; }
    return found !== null;
  });
  ready.catch(() => {});
  const put = async (now) => (await store.putObject(memoryBytes(now), { artifactType: MEMORY_TYPE, config: { schema: MEMORY_SCHEMA, prev: now.prev } })).manifest;
  const write = async () => {
    const part = wanted;
    wanted = null;
    if (!part) return;
    await ready;
    const next = { rules: part.rules ?? state.rules, means: part.means ?? state.means };
    if (label && same(next.rules, state.rules) && same(next.means, state.means)) { counts.same += 1; return; }
    for (let turn = 0; turn < 3; turn += 1) {
      const now = { prev: label, ...next, count: state.count + 1 };
      const manifest = await put(now);
      try { await store.setTag(MEMORY_REPOSITORY, MEMORY_TAG, manifest, { expect: label }); label = manifest; state = now; counts.saved += 1; return; }
      catch (error) {
        if (error?.code !== "store.conflict") throw error;
        counts.conflicts += 1;
        label = await store.getTag(MEMORY_REPOSITORY, MEMORY_TAG);
      }
    }
    throw Object.assign(new Error("Q's memory was written elsewhere each time this was tried"), { code: "memory.conflict" });
  };
  const flush = () => { timer = null; writing = writing.then(write).catch(() => { counts.failed += 1; }); return writing; };
  return {
    ready,
    /** The tables that changed. Nothing is awaited by the caller; `settled` waits for the write. */
    keep(part) {
      wanted = { ...(wanted ?? {}), ...part };
      if (timer === null) timer = setTimeout(flush, delay);
    },
    /** Every change so far is written, or has failed and is counted. */
    async settled() { if (timer !== null) { clearTimeout(timer); flush(); } await writing; },
    /**
     * Write the tables that changed as the next state, now, on top of the state last read here. Answers false, and
     * writes nothing, when another window has written since: the caller reads again (`renewed`) and makes its
     * change on top of that, so no window's change is lost. A store that fails is counted, and answers true: the
     * change stands in this page.
     */
    commit(part) {
      const next = writing.then(async () => {
        await ready;
        return alone(async () => {
          const now = { prev: label, rules: [...(part.rules ?? state.rules)], means: [...(part.means ?? state.means)], count: state.count + 1 };
          if ((await store.getTag(MEMORY_REPOSITORY, MEMORY_TAG)) !== label) { counts.conflicts += 1; return false; }
          const manifest = await put(now);
          await store.setTag(MEMORY_REPOSITORY, MEMORY_TAG, manifest, { expect: label });
          label = manifest; state = now; counts.saved += 1;
          return true;
        });
      });
      writing = next.catch(() => { counts.failed += 1; });
      return next.catch((error) => (error?.code === "store.conflict" ? false : true));
    },
    /** The address a state has, here and on any device: the same state is the same object. */
    labelOf: async (given) => { await ready; return put({ prev: given.prev, rules: given.rules, means: given.means, count: given.count ?? 0 }); },
    /** Make `given` the state that stands, as it is, so it keeps the address it has elsewhere. */
    adopt(given) {
      const next = writing.then(async () => {
        await ready;
        const now = { prev: given.prev, rules: [...given.rules], means: [...given.means], count: given.count ?? state.count + 1 };
        const manifest = await put(now);
        await store.setTag(MEMORY_REPOSITORY, MEMORY_TAG, manifest, { expect: label });
        label = manifest; state = now; counts.saved += 1;
        return manifest;
      });
      writing = next.catch(() => { counts.failed += 1; });
      return next;
    },
    /**
     * The state that stands now, read again: another window may have written since. What this window still has to
     * write is written first. Answers the state.
     */
    async renewed() {
      await this.settled();
      const next = writing.then(async () => { await ready; const at = await store.getTag(MEMORY_REPOSITORY, MEMORY_TAG); if (at !== label) { const found = await read().catch(() => null); if (found) { label = found.at; state = found.got; counts.renewed += 1; } } });
      writing = next.catch(() => {});
      await writing;
      return { prev: state.prev, rules: [...state.rules], means: [...state.means], count: state.count };
    },
    /** The address of the state that stands, or null before the first. */
    label: () => label,
    state: () => ({ prev: state.prev, rules: [...state.rules], means: [...state.means], count: state.count }),
    counts: () => ({ ...counts }),
  };
}

/** The shell's own store in this page, opened as every page opens it: the pinned kernel admits what is read. */
export async function openMemoryStore() {
  const [{ openKernels, onDemandOf }, { openStore, bestBacking }, { ready: hashReady }] = await Promise.all([import("./kernel.mjs"), import("./store.mjs"), import("./hash.mjs")]);
  const base = new URL("./", import.meta.url);
  const bytes = async (path) => { const response = await fetch(new URL(path, base)); if (!response.ok) throw new Error(`${path} answered ${response.status}`); return new Uint8Array(await response.arrayBuffer()); };
  const pinned = JSON.parse(dec.decode(await bytes("kernels/kernel.json")));
  await hashReady;
  const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
  return openStore(await bestBacking(), kernels, { discards: () => false });
}
