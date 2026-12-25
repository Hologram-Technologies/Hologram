// The durable store: serverless, in the browser, and laid out as a kappa-registry lays out its own
// (https://github.com/UOR-Foundation/kappa-registry), so content can move between the two unchanged.
//
//   blobs     bytes under their κ-label, `blake3:` and 64 lowercase hex digits: the plain BLAKE3 of the
//             bytes. A blob lives at blobs/blake3/<hex[0..2]>/<hex[2..4]>/<hex>, the registry's own path.
//   objects   anything large is cut into fixed chunks, each a blob, listed in an OCI image manifest
//             whose digests are κ-labels. The manifest is itself a blob, so its label names the whole
//             object. Chunks that repeat, empty pages above all, are stored once; a second snapshot of
//             the same machine stores only the chunks that changed.
//   tags      the one mutable thing: a name that points at a manifest, as a registry tag does.
//
// The browser's storage is durable but not trusted: it can be cleared, evicted or edited. Every blob
// read is hashed again and the admission kernel is asked what to do with it; bytes that no longer
// match their label are discarded, never returned. A missing item is an ordinary answer.
//
// A saved thing that cannot be read (KN-53) is one of three, and the storage rules say which by the refusal's code:
// failed now (the refusal stands and nothing is written), damaged (the old one is kept aside under its own name and read
// back, and only then may a new start be made), or not supported here. A code the rules do not know is failed now.
import { blake3Hex } from "./hash.mjs";

const refuse = (code, message, more) => { throw Object.assign(new Error(message), { code }, more); };
const enc = new TextEncoder();
const dec = new TextDecoder();
const LABEL = /^blake3:[0-9a-f]{64}$/;
export const CHUNK = 262144;
export const MANIFEST_TYPE = "application/vnd.oci.image.manifest.v1+json";
export const CHUNK_TYPE = "application/vnd.holospace.chunk.v1";
export const CONFIG_TYPE = "application/vnd.holospace.config.v1+json";

/** The κ-label of bytes on the BLAKE3 axis. */
export const labelOf = (bytes) => `blake3:${blake3Hex(bytes)}`;
/** Where a blob lives, exactly as kappa-registry's blob_path_for places it under its store root. */
export function blobPath(label) {
  if (!LABEL.test(label)) refuse("store.label", `${label} is not a BLAKE3 κ-label`);
  const hex = label.slice(7);
  return `blobs/blake3/${hex.slice(0, 2)}/${hex.slice(2, 4)}/${hex}`;
}
const tagPath = (repository, tag) => {
  if (!/^[a-z0-9]+(?:[._/-][a-z0-9]+)*$/.test(repository) || !/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(tag)) refuse("store.tag", `${repository}:${tag} is not a repository and tag`);
  return `tags/${repository}/${tag}`;
};
function isEmpty(bytes) {
  if (bytes.byteOffset % 8 === 0 && bytes.length % 8 === 0) {
    const words = new BigUint64Array(bytes.buffer, bytes.byteOffset, bytes.length / 8);
    for (let i = 0; i < words.length; i++) if (words[i] !== 0n) return false;
    return true;
  }
  for (let i = 0; i < bytes.length; i++) if (bytes[i] !== 0) return false;
  return true;
}

// The backings live in backing.mjs, and are the store's to name too.
export { bestBacking, cacheBacking, idbBacking, memoryBacking, opfsBacking, serveBacking, workerBacking } from "./backing.mjs";

/** The store over a backing. `kernels.admission` decides what a read may return. */
/**
 * `discards` says whether this store may write on finding damage: the tab that writes the store keeps bytes that fail
 * their label under their own κ and keeps names aside; one that only reads writes nothing. Nothing is deleted for damage.
 */
export function openStore(backing, kernels, { discards = () => true } = {}) {
  const emptyLabels = new Map(); // chunk size -> the label of that many zero bytes
  const present = new Set(); // labels this session has seen in the store, so they are not looked up again
  // Labels this session found damaged in the store, their bad bytes kept under their own κ: the next put of the right
  // bytes writes over the damaged place. Nothing is ever deleted for damage, so two reads at once cannot take away
  // bytes put between them. Still open in this form: a later visit that puts without reading first does not know the
  // place is damaged, and skips it until something reads it (KN-53).
  const damaged = new Set();
  const emptyLabel = (size) => { if (!emptyLabels.has(size)) emptyLabels.set(size, labelOf(new Uint8Array(size))); return emptyLabels.get(size); };

  /** Keep bytes under their label; return the label and whether they were new to the store. */
  async function putBlob(bytes) {
    const label = labelOf(bytes);
    if (present.has(label)) return { label, stored: false };
    const path = blobPath(label);
    const had = !damaged.has(label) && (await backing.has(path));
    if (!had) await backing.put(path, bytes);
    // The damage is forgotten only once the right bytes are written: a put that fails leaves it remembered.
    damaged.delete(label);
    present.add(label);
    return { label, stored: !had };
  }
  /**
   * The bytes a label stands for, or null when the store does not hold them. Bytes that no longer hash
   * to the label are refused by the admission kernel and reported as store.corrupt, with the bytes found. They are
   * left where they are: what a damaged thing held is kept aside under its own κ (keepAside) before its name goes.
   */
  async function getBlob(label) {
    const path = blobPath(label);
    const bytes = await backing.get(path);
    if (bytes === null) return null;
    const found = labelOf(bytes);
    const answer = await kernels.admission.decide(`${found === label ? "matches" : "differs"} blake3 runtime none`);
    if (answer === "accept") return bytes;
    present.delete(label);
    // In the tab that writes, the damaged bytes are kept under their own κ and read back whole; only then is the
    // place remembered as damaged, so the right bytes put later are written there and read good (KN-53).
    if (discards() && (await keptWhole(bytes))) damaged.add(label);
    refuse("store.corrupt", `what the store held under ${label} was not that content; it was refused (${bytes.length} bytes hashing to ${found}; the admission kernel answered ${JSON.stringify(answer)})`, { held: label, found: [found], bytes });
  }

  /**
   * Keep an object as chunks and a manifest. `config` is a small JSON record carried beside the bytes.
   * Returns the manifest's label, which names the object, and how much was new.
   * `align: "end"` cuts the chunks so that they line up with the end of the object, not its start:
   * for an object whose large, fixed part comes last, such as a machine's memory after a header that
   * varies in length, the same memory then falls in the same chunks from one snapshot to the next.
   */
  async function putObject(bytes, { artifactType, config = {}, chunk = CHUNK, align = "start" } = {}) {
    if (!artifactType) refuse("store.type", "an object needs an artifact type");
    const layers = [];
    let stored = 0;
    let storedBytes = 0;
    const first = align === "end" && bytes.length % chunk !== 0 ? bytes.length % chunk : chunk;
    for (let at = 0, size = first; at < bytes.length; at += size, size = chunk) {
      const part = bytes.subarray(at, Math.min(at + size, bytes.length));
      // An empty chunk is never hashed or written again: its label is known, and one copy stands for all.
      let label;
      if (isEmpty(part)) {
        label = emptyLabel(part.length);
        if (!present.has(label)) {
          if (!(await backing.has(blobPath(label)))) { await backing.put(blobPath(label), part); stored++; storedBytes += part.length; }
          present.add(label);
        }
      } else {
        const put = await putBlob(part);
        label = put.label;
        if (put.stored) { stored++; storedBytes += part.length; }
      }
      layers.push({ mediaType: CHUNK_TYPE, digest: label, size: part.length });
    }
    const configBytes = enc.encode(JSON.stringify(config));
    const configPut = await putBlob(configBytes);
    const manifest = enc.encode(JSON.stringify({
      schemaVersion: 2,
      mediaType: MANIFEST_TYPE,
      artifactType,
      config: { mediaType: CONFIG_TYPE, digest: configPut.label, size: configBytes.length },
      layers,
    }));
    const { label } = await putBlob(manifest);
    return { manifest: label, bytes: bytes.length, chunks: layers.length, stored, storedBytes };
  }

  /**
   * An object by its manifest's label, or null. Every blob it is made of is verified on the way.
   * With `lazy`, the chunks are verified and held but the object is not put together: `bytes` is then
   * a function that assembles it when called. A large object can so be checked first and built only
   * once it is certain to be used, holding its real data in between and not its empty pages.
   */
  async function getObject(label, { lazy = false } = {}) {
    // A label that is asked for is named somewhere: one the store does not hold is refused, never taken for none (KN-53).
    const manifestBytes = await getNamed(label);
    let manifest;
    try { manifest = JSON.parse(dec.decode(manifestBytes)); } catch { refuse("store.manifest", `${label} is not a manifest`); }
    if (manifest?.schemaVersion !== 2 || manifest.mediaType !== MANIFEST_TYPE || !Array.isArray(manifest.layers) || !LABEL.test(manifest.config?.digest ?? "")) refuse("store.manifest", `${label} is not a manifest this store wrote`);
    const configBytes = await getBlob(manifest.config.digest);
    if (configBytes === null) refuse("store.missing", `the config of ${label} is not in the store`);
    const total = manifest.layers.reduce((sum, layer) => sum + layer.size, 0);
    const seen = new Map(); // a label is fetched and verified once, however often it appears
    const placed = []; // [offset, verified chunk] for every chunk that is not empty
    let at = 0;
    for (const layer of manifest.layers) {
      if (!Number.isSafeInteger(layer.size) || layer.size < 0 || at + layer.size > total) refuse("store.manifest", `${label} lists a chunk of a bad size`);
      if (layer.digest !== emptyLabel(layer.size)) {
        if (!seen.has(layer.digest)) {
          const part = await getBlob(layer.digest);
          if (part === null) refuse("store.missing", `a chunk of ${label} is not in the store`);
          if (part.length !== layer.size) refuse("store.manifest", `a chunk of ${label} is not the size its manifest states`);
          seen.set(layer.digest, part);
        }
        placed.push([at, seen.get(layer.digest)]);
      }
      at += layer.size;
    }
    const assemble = () => {
      const bytes = new Uint8Array(total); // starts empty, so an empty chunk needs nothing done
      for (const [offset, part] of placed) bytes.set(part, offset);
      return bytes;
    };
    return { manifest: label, artifactType: manifest.artifactType, config: JSON.parse(dec.decode(configBytes)), size: total, bytes: lazy ? assemble : assemble() };
  }

  /** Point a tag at a manifest. `expect` makes it conditional, as a registry's compare-and-set does: null means "only if absent". */
  async function setTag(repository, tag, label, { expect } = {}) {
    if (!LABEL.test(label)) refuse("store.label", `${label} is not a BLAKE3 κ-label`);
    const path = tagPath(repository, tag);
    if (expect !== undefined) {
      const current = await backing.get(path);
      const now = current === null ? null : dec.decode(current);
      if (now !== expect) refuse("store.conflict", `${repository}:${tag} is ${now}, not ${expect}`);
    }
    await backing.put(path, enc.encode(label));
  }
  /** The label a tag points at, or null. A tag whose bytes are not a label is damage (KN-53), refused with what it held. */
  async function getTag(repository, tag) {
    const bytes = await backing.get(tagPath(repository, tag));
    if (bytes === null) return null;
    const label = dec.decode(bytes);
    return LABEL.test(label) ? label : refuse("store.unlabelled", `${repository}:${tag} does not hold a BLAKE3 κ-label`, { held: label, found: [labelOf(bytes)], bytes });
  }
  /** The bytes a name holds: as getBlob, but bytes that are named and not in the store are refused (store.missing), never taken for none. */
  async function getNamed(label) {
    const bytes = await getBlob(label);
    if (bytes === null) refuse("store.missing", `${label} is named but not in the store`, { held: label });
    return bytes;
  }
  /** Writes bytes under their own κ, even when this session believes it has them, and says whether they read back whole. */
  async function keptWhole(bytes) {
    const own = blobPath(labelOf(bytes));
    await backing.put(own, bytes);
    const copy = await backing.get(own);
    return copy !== null && labelOf(copy) === labelOf(bytes);
  }
  /**
   * Keep what `repository:tag` held aside (KN-53), and the damaged bytes' own κ beside it: each under its own name in
   * aside/<repository>, so a second damage never takes the first one's place, and each read back. The rules then say
   * whether a new start may be made: the sentence the person is shown, or "failed now". A tab that only reads keeps
   * nothing aside.
   */
  async function keepAside(repository, tag, { held, found = [], bytes = new Uint8Array(), code }) {
    if (!discards()) refuse("store.reading", `only the tab that writes this store keeps ${repository}:${tag} aside`);
    const aside = `aside/${repository}`;
    const kept = [held, ...found].filter((label) => LABEL.test(String(label)));
    for (const label of kept) await setTag(aside, label.slice(7), label);
    const back = await Promise.all(kept.map((label) => getTag(aside, label.slice(7))));
    const whole = (await keptWhole(bytes)) && String(back) === String(kept);
    // With nothing to keep, nothing was written: the rules answer failed now.
    const { ask } = await import("./kappa-decide.mjs");
    return ask(Uint8Array.of(0x65, Math.min(kept.length, 1), Number(whole), ...enc.encode(code)));
  }
  /**
   * After a new start (KN-53), the old name is taken away, here and nowhere else, and only while it still holds what was
   * read, so the next visit does not meet the same damage again. It follows keepAside only, which a tab that only
   * reads is refused.
   */
  async function dropAside(repository, tag, held) {
    const now = await backing.get(tagPath(repository, tag));
    if (now !== null && dec.decode(now) === String(held)) await backing.delete(tagPath(repository, tag));
  }
  return Object.freeze({
    kind: backing.kind, durable: backing.durable,
    putBlob, getBlob, putObject, getObject,
    getNamed,
    hasBlob: (label) => backing.has(blobPath(label)),
    /** The label of every blob held, in order. A backing that cannot list what it holds refuses (store.list). */
    async labels() {
      if (typeof backing.keys !== "function") refuse("store.list", "this backing cannot list what it holds");
      return (await backing.keys("blobs/blake3/")).map((path) => `blake3:${path.slice(path.lastIndexOf("/") + 1)}`).filter((label) => LABEL.test(label));
    },
    /** The tags of a repository, in order. */
    async tagsOf(repository) {
      if (typeof backing.keys !== "function") refuse("store.list", "this backing cannot list what it holds");
      const prefix = `${tagPath(repository, "x").slice(0, -1)}`;
      return (await backing.keys(prefix)).map((path) => path.slice(prefix.length)).filter((tag) => !tag.includes("/"));
    },
    setTag, getTag, keepAside, dropAside,
    deleteTag: (repository, tag) => backing.delete(tagPath(repository, tag)),
  });
}

/**
 * What a saved thing that could not be read is, by the storage rules (KN-53). `held` is what `repository:tag` named. When
 * the rules say damaged, it is kept aside and read back, the old name is taken away, and the sentence for the person is
 * given: a new start may be made. Any other answer gives the refusal back unchanged, so nothing is written over it.
 */
export async function afresh(store, repository, tag, error, held = error?.held) {
  const { ask } = await import("./kappa-decide.mjs");
  const code = String(error?.code);
  if (!(await ask(Uint8Array.of(0x75, 0, ...enc.encode(code)))).startsWith("damaged")) throw error;
  const said = await store.keepAside(repository, tag, { held, found: error.found, bytes: error.bytes, code });
  if (said === "failed now") throw error;
  await store.dropAside(repository, tag, held);
  return said;
}
