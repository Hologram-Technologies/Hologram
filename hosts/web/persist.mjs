// The live tree kept: vfs.mjs's tree written to the store after every change, and read back on the next visit, so a
// holospace's files outlive the tab as WebContainers' do not.
//
// A kept tree is content like everything else in the store, laid out as a kappa-registry lays it out. Each file's
// bytes are a blob under their κ-label; the tree itself (every inode: type, mode, times, a folder's names, a link's
// target, a file's label) is the config of an OCI manifest whose layers list those blobs; a tag,
// `livetree/<name>:current`, names the manifest. So two holospaces that hold the same file hold one blob, any state of
// the tree is named by one label, and hard links stay hard links.
//
// Saving is cheap where it can be: a file whose bytes are the very array last saved (vfs.snapshot({ copy: false }))
// is not hashed again, so a save after one edit hashes one file. Changes are gathered for `delay` ms and written as
// one save; one save runs at a time. The tag is moved only if it still names the manifest this tree was loaded from
// or last saved as: a second tab that saved first is a refused save (store.conflict), never a lost one.
//
// Reading trusts nothing: every blob is verified by the store (admission kernel), a manifest or tree that is not one
// this module wrote is refused (persist.tree), every name, depth and link is the runtime kernel's to admit (HK-21,
// `tree`, given as the tree word), and nothing is restored until the whole tree has been read and admitted.
import { CONFIG_TYPE, MANIFEST_TYPE, afresh } from "./store.mjs";

export const LIVETREE_TYPE = "application/vnd.holospace.livetree.v1";
export const LIVETREE_CONFIG_TYPE = "application/vnd.holospace.livetree.config.v1+json";
export const FILE_TYPE = "application/vnd.holospace.file.v1";
const enc = new TextEncoder();
const dec = new TextDecoder();
const LABEL = /^blake3:[0-9a-f]{64}$/;
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const repositoryOf = (name) => {
  if (!/^[a-z0-9][a-z0-9._-]{0,62}$/.test(name)) refuse("persist.name", `${JSON.stringify(name)} is not a tree name`);
  return `livetree/${name}`;
};

/** Reads a kept tree's manifest into vfs.restore's form, every blob verified. Exported for tests and tools. */
export async function readTree(store, manifestLabel, { tree } = {}) {
  const manifestBytes = await store.getBlob(manifestLabel);
  if (manifestBytes === null) refuse("store.missing", `${manifestLabel} is not in the store`);
  let manifest;
  try { manifest = JSON.parse(dec.decode(manifestBytes)); } catch { refuse("persist.tree", `${manifestLabel} is not a manifest`); }
  if (manifest?.schemaVersion !== 2 || manifest.mediaType !== MANIFEST_TYPE || manifest.artifactType !== LIVETREE_TYPE || manifest.config?.mediaType !== LIVETREE_CONFIG_TYPE || !LABEL.test(manifest.config?.digest ?? "") || !Array.isArray(manifest.layers)) {
    refuse("persist.tree", `${manifestLabel} is not a tree this module kept`);
  }
  const configBytes = await store.getBlob(manifest.config.digest);
  if (configBytes === null) refuse("store.missing", `the tree of ${manifestLabel} is not in the store`);
  let table;
  try { table = JSON.parse(dec.decode(configBytes)); } catch { refuse("persist.tree", `the tree of ${manifestLabel} is not JSON`); }
  if (table?.version !== 1 || !Array.isArray(table.inodes) || table.inodes[0]?.type !== "dir") refuse("persist.tree", `the tree of ${manifestLabel} is not a tree`);
  const listed = new Set(manifest.layers.map((layer) => layer?.digest));
  const blobs = new Map();
  const inodes = [];
  for (const entry of table.inodes) {
    const out = { type: entry?.type, mode: entry?.mode, atime: entry?.atime, mtime: entry?.mtime, ctime: entry?.ctime, birthtime: entry?.birthtime };
    if (!["dir", "file", "link"].includes(out.type) || !Number.isSafeInteger(out.mode)) refuse("persist.tree", `the tree of ${manifestLabel} holds an inode that is not one`);
    if (out.type === "dir") {
      if (!Array.isArray(entry.children) || !entry.children.every(([name, id]) => typeof name === "string" && Number.isSafeInteger(id) && id > 0 && id < table.inodes.length)) {
        refuse("persist.tree", `the tree of ${manifestLabel} holds a folder that is not one`);
      }
      out.children = entry.children;
    } else if (out.type === "link") {
      if (typeof entry.target !== "string") refuse("persist.tree", `the tree of ${manifestLabel} holds a link with no target`);
      out.target = entry.target;
    } else {
      if (!LABEL.test(entry.label ?? "") || !listed.has(entry.label) || !Number.isSafeInteger(entry.size)) refuse("persist.tree", `the tree of ${manifestLabel} holds a file its manifest does not list`);
      if (!blobs.has(entry.label)) {
        const bytes = await store.getBlob(entry.label);
        if (bytes === null) refuse("store.missing", `a file of ${manifestLabel} is not in the store`);
        if (bytes.length !== entry.size) refuse("persist.tree", `a file of ${manifestLabel} is not the size its tree states`);
        blobs.set(entry.label, bytes);
      }
      out.data = blobs.get(entry.label);
      out.label = entry.label;
    }
    inodes.push(out);
  }
  // A folder reached twice would be a cycle or a hard-linked folder, which no file system holds.
  const reached = new Set([0]);
  for (const entry of inodes) if (entry.type === "dir") for (const [, id] of entry.children) {
    if (inodes[id].type === "dir") { if (reached.has(id)) refuse("persist.tree", `the tree of ${manifestLabel} reaches a folder twice`); reached.add(id); }
  }
  // Each name, its depth and where each link leads are the runtime kernel's to admit (HK-21, tree.mjs).
  const { admitEntries, inodeEntries } = await import("./tree.mjs");
  await admitEntries(inodeEntries({ inodes }), tree);
  return { version: 1, inodes };
}

/**
 * Keeps `vfs` in `store` as tree `name`; `tree` is the runtime kernel's tree word (kernels.tree.decide). `open()` restores the kept tree (if there is one) and starts keeping every
 * change; `flush()` resolves once every change made so far is written; `close()` flushes and stops.
 * `onError(error)` hears a save that failed; the next change tries again, from the tree as it then is.
 */
export function persistTree(vfs, store, name, { tree, delay = 50, onError = () => {}, onSaved = () => {} } = {}) {
  const repository = repositoryOf(name);
  let base = null; // the manifest the tag named when this tree was loaded, or last saved as
  let kept = ""; // the sentence for the person when the kept tree was found damaged, kept aside and begun again (KN-53)
  let watcher = null;
  let timer = null;
  let dirty = false;
  let closed = false;
  let running = Promise.resolve();
  const labels = new WeakMap(); // a file's bytes, as held -> their label, for bytes saved before

  async function save() {
    dirty = false;
    const snap = vfs.snapshot({ copy: false });
    const layers = new Map();
    let stored = 0, hashed = 0;
    const inodes = [];
    for (const entry of snap.inodes) {
      if (entry.type !== "file") { inodes.push(entry); continue; }
      let label = labels.get(entry.data);
      if (label === undefined) {
        const put = await store.putBlob(entry.data);
        label = put.label; hashed += 1; if (put.stored) stored += 1;
        labels.set(entry.data, label);
      }
      layers.set(label, entry.data.length);
      const { data, ...rest } = entry;
      inodes.push({ ...rest, label, size: data.length });
    }
    const config = enc.encode(JSON.stringify({ version: 1, inodes }));
    const configPut = await store.putBlob(config);
    const manifest = enc.encode(JSON.stringify({
      schemaVersion: 2, mediaType: MANIFEST_TYPE, artifactType: LIVETREE_TYPE,
      config: { mediaType: LIVETREE_CONFIG_TYPE, digest: configPut.label, size: config.length },
      layers: [...layers].sort(([a], [b]) => (a < b ? -1 : 1)).map(([digest, size]) => ({ mediaType: FILE_TYPE, digest, size })),
    }));
    const { label } = await store.putBlob(manifest);
    if (label !== base) await store.setTag(repository, "current", label, { expect: base });
    base = label;
    onSaved({ manifest: label, files: inodes.filter((e) => e.type === "file").length, hashed, stored });
    return label;
  }
  // A change is announced a microtask after it is made, so one made just before close() still marks the tree dirty.
  const schedule = () => {
    dirty = true;
    if (closed) return;
    clearTimeout(timer);
    timer = setTimeout(run, delay);
  };
  function run() {
    clearTimeout(timer); timer = null;
    const next = running.then(() => (dirty ? save() : base)).catch((error) => { dirty = true; onError(error); throw error; });
    running = next.catch(() => {});
    return next;
  }

  return Object.freeze({
    /** The sentence for the person when the kept tree was found damaged and begun again; else empty. */
    get kept() { return kept; },
    /** Restores the kept tree, if any, and starts keeping. Returns the manifest restored, or null. */
    async open() {
      if (watcher) refuse("persist.open", "this tree is already kept");
      // A tree that cannot be read now is refused, and nothing is saved over it. One found damaged or gone is kept
      // aside under its own name, its old name taken away, and the tree begins empty (KN-53).
      let named;
      try {
        named = await store.getTag(repository, "current");
        base = named;
        if (base !== null) {
          const read = await readTree(store, base, { tree });
          vfs.restore(read);
          // The restored bytes are the blobs just read, so they are not hashed again on the next save. A snapshot
          // lists inodes in the order restore() was given them, so the two lists are matched by position.
          const now = vfs.snapshot({ copy: false }).inodes;
          read.inodes.forEach((entry, i) => { if (entry.type === "file" && now[i]?.type === "file") labels.set(now[i].data, entry.label); });
        }
      } catch (error) {
        kept = await afresh(store, repository, "current", error, named);
        base = null;
      }
      // restore() announces itself; the watch starts after it, so a restore is not taken for a change.
      await Promise.resolve();
      watcher = vfs.fs.watch("/", { recursive: true }, schedule);
      return base;
    },
    /** Every change so far written; the manifest the tag now names. */
    flush: () => run(),
    async close() {
      closed = true;
      // Let the announcements of changes already made arrive before the watch is closed.
      await new Promise((done) => queueMicrotask(done));
      watcher?.close(); watcher = null;
      return run();
    },
    /** The store the tree is kept in. */
    store,
    /** The manifest the tag named at open or the last save. */
    label: () => base,
    /** Takes a change the watch cannot see (chmod, utimes) as one to keep. */
    touched: schedule,
  });
}

