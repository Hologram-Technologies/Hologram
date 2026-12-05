// Every piece of every machine this browser has met, kept once by its BLAKE3 label (docs/Q-BOT-PHASE2.md).
//
// A machine resumed by name asks for 4 KiB pieces, RAM pages and disk blocks, each by the BLAKE3 digest of its bytes,
// synchronously (machine-pieces.mjs). A piece is the same bytes whichever machine, pack or visit it came from: Debian
// and Debian's desktop share 73,727 of them, and a machine put to sleep shares nearly all of its own with the one it
// woke from. So the store is keyed by the label alone. A piece fetched once, or made once by a sleep, is never fetched
// again, here or by another machine.
//
// It lives in the origin's private file system (OPFS), in this worker, opened with synchronous access handles, because
// the emulator's ask cannot wait: two files, `pieces` (4096 bytes each, appended) and `labels` (the 32-byte digest of
// piece i at 32 i). The index is read into memory when the store opens. Nothing here trusts what it reads: the emulator
// takes a piece only if its bytes are the digest it asked for (resumeLazy, providePage), and a piece it refuses is
// fetched again from the machine's places.
//
// A browser that gives a worker no synchronous access handle (WebKit has no OPFS here), or a second tab that finds the
// files held by the first, gets no store: `openPieceStore` gives null and the machine fetches as it did before.

const SIZE = 4096;
const DIGEST = 32;
// Pieces are written a batch at a time: two small synchronous writes per piece, on the thread that runs the machine,
// stalled it (Debian woke in 58 s, not 9). 1,024 pieces are 4 MiB, written as one.
const BATCH = 1024;
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (text) => Uint8Array.from(text.match(/../g), (h) => parseInt(h, 16));

/**
 * Gives { has(label), get(label), put(label, bytes), count, bytes, stats } over the store, or null when this browser
 * gives no synchronous access to its private file system.
 */
export async function openPieceStore({ folder = "holospace-pieces" } = {}) {
  let pieces, labels;
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(folder, { create: true });
    const file = async (name) => (await dir.getFileHandle(name, { create: true })).createSyncAccessHandle();
    pieces = await file("pieces");
    labels = await file("labels").catch((error) => { pieces.close(); throw error; });
  } catch {
    return null;
  }
  const at = new Map(); // 64 hex → index
  // A write cut short (the tab closed mid-append) leaves a label without its whole piece, or the reverse: only whole
  // pairs count, and the files are cut back to them.
  const whole = Math.min(Math.floor(labels.getSize() / DIGEST), Math.floor(pieces.getSize() / SIZE));
  if (whole > 0) {
    const all = new Uint8Array(whole * DIGEST);
    labels.read(all, { at: 0 });
    for (let i = 0; i < whole; i++) at.set(hex(all.subarray(i * DIGEST, (i + 1) * DIGEST)), i);
  }
  labels.truncate(whole * DIGEST);
  pieces.truncate(whole * SIZE);
  let count = whole;
  // Time spent here, on the machine's thread: what the store costs a machine that waits on it.
  const stats = { reads: 0, writes: 0, refused: 0, batches: 0, readMs: 0, writeMs: 0 };
  const key = (label) => (label.startsWith("blake3:") ? label.slice(7) : label);
  // Pieces kept but not written yet: index → bytes, from `written` on.
  let written = whole;
  let pending = [];
  let pendingLabels = [];
  function flush() {
    if (pending.length === 0) return;
    const t0 = performance.now();
    const body = new Uint8Array(pending.length * SIZE);
    const names = new Uint8Array(pending.length * DIGEST);
    pending.forEach((bytes, i) => { body.set(bytes, i * SIZE); names.set(unhex(pendingLabels[i]), i * DIGEST); });
    pieces.write(body, { at: written * SIZE });
    labels.write(names, { at: written * DIGEST });
    written += pending.length;
    pending = [];
    pendingLabels = [];
    stats.batches++;
    stats.writeMs += performance.now() - t0;
  }
  return {
    has: (label) => at.has(key(label)),
    /** The piece's bytes, or undefined. */
    get(label) {
      const i = at.get(key(label));
      if (i === undefined) return undefined;
      if (i >= written) return pending[i - written];
      const t0 = performance.now();
      const bytes = new Uint8Array(SIZE);
      const read = pieces.read(bytes, { at: i * SIZE });
      stats.readMs += performance.now() - t0;
      if (read !== SIZE) return undefined;
      stats.reads++;
      return bytes;
    },
    /** Keep a piece under its label, once. A piece of another size is not a piece. */
    put(label, bytes) {
      const k = key(label);
      if (at.has(k) || bytes?.length !== SIZE || !/^[0-9a-f]{64}$/.test(k)) return false;
      pending.push(bytes.slice());
      pendingLabels.push(k);
      at.set(k, count);
      count++;
      stats.writes++;
      if (pending.length >= BATCH) flush();
      return true;
    },
    /** A piece the emulator refused (its bytes are not its label): forgotten, so it is fetched again. */
    forget(label) { if (at.delete(key(label))) stats.refused++; },
    flush() { flush(); pieces.flush(); labels.flush(); },
    close() { try { flush(); pieces.flush(); labels.flush(); } finally { pieces.close(); labels.close(); } },
    get count() { return count; },
    get bytes() { return count * SIZE; },
    stats,
  };
}
