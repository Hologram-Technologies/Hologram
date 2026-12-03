// Open on another device: a project offered by one of the person's devices and opened on another by its label.
//
// What is sent ahead is one small signed object (holospace/open/1): the project's name and the label of its tree, a
// list of each file's path and label. Nothing else is pushed. The device that opens it asks for the list and then for
// each file when it is first read (device-sync.mjs `want`): over the direct path each arrives as a self-verifying
// stream, and whichever way it came it is kept only as its label. So a project of a thousand files shows its first
// file after two objects, not a thousand.
//
// Nothing here decides. Who may be asked and what is given are the net kernel's (`peer`, `serve`); what is kept is
// the admission kernel's. An offer is listed only when one of the person's own devices signed it.
import { canonical } from "./agent-context.mjs";
import { filesOf, treeLabelOf } from "./agent-branch.mjs";
import { SIGNED, signObject, signerOf } from "./agent-capsule.mjs";

export const OPEN_SCHEMA = "holospace/open/1";
const LABEL = /^blake3:[0-9a-f]{64}$/;
const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };

/**
 * Projects between the person's devices, over `sync` (device-sync.mjs). `identity`, `verify` and `origin` are as
 * agent-capsule.mjs takes them. Gives:
 *   offer({ live, root, name })  keep the project's files and list in the store and tell the other devices of it
 *   take(label)                  look at an object that arrived; list it when it is an offer from one of my devices
 *   list()                       the offers heard, newest last: { label, name, tree, files, bytes, from, at }
 *   open(label)                  { name, tree, paths, read(path), into(vfs, root), fetched() }: files on first touch
 */
export function projectLinks({ identity, verify, origin, store, sync }) {
  const offers = new Map();

  async function take(label) {
    let envelope;
    try { envelope = JSON.parse(dec.decode(await store.getBlob(label))); } catch { return null; }
    if (envelope?.kind !== SIGNED) return null;
    let signer;
    try { signer = await signerOf(envelope, { verify, origin }); } catch { return null; }
    const value = signer.value;
    if (value?.schema !== OPEN_SCHEMA) return null;
    // Only an offer one of the person's own devices signed is listed; anyone else's is not an offer here.
    if (signer.signature !== "valid" || signer.who.account !== identity.account()?.id || signer.who.key !== value.from) return null;
    if (typeof value.name !== "string" || value.name.length > 200 || !LABEL.test(value.tree) || !Number.isSafeInteger(value.files) || !Number.isSafeInteger(value.bytes) || !Number.isSafeInteger(value.at)) return null;
    if (value.from === identity.account()?.key) return null;
    offers.set(label, Object.freeze({ label, name: value.name, tree: value.tree, files: value.files, bytes: value.bytes, from: value.from, at: value.at }));
    return offers.get(label);
  }
  sync?.on?.("received", (event) => { take(event.label).catch(() => null); });

  return Object.freeze({
    take,
    list: () => [...offers.values()].sort((a, b) => a.at - b.at),
    async offer({ live, root = "/workspace", name, now = Date.now() }) {
      const me = identity.account();
      if (!me?.key) refuse("open.identity", "there is no Prism ID on this device yet");
      const files = filesOf(live, root);
      const { label: tree, listing } = treeLabelOf(files);
      let bytes = 0;
      for (const content of files.values()) { await store.putBlob(content); bytes += content.length; }
      const kept = await store.putBlob(enc.encode(canonical(listing)));
      if (kept.label !== tree) refuse("open.store", "the store kept the project's list under another label");
      const signed = await signObject(identity, { schema: OPEN_SCHEMA, name: String(name ?? "").slice(0, 200), tree, files: files.size, bytes, from: me.key, at: now });
      const { label } = await store.putBlob(enc.encode(JSON.stringify(signed)));
      const shared = await sync.share(label);
      return { label, tree, files: files.size, bytes, shared };
    },
    async open(label) {
      const offer = offers.get(label) ?? await take(label) ?? refuse("open.missing", `${label} is not a project one of your devices offered`);
      const listed = await sync.want(offer.tree);
      let listing;
      try { listing = JSON.parse(dec.decode(listed.bytes)); } catch { refuse("open.tree", "the project's list is not a list"); }
      const paths = Object.keys(listing);
      if (canonical(listing) !== dec.decode(listed.bytes) || paths.length !== offer.files || paths.some((path) => !LABEL.test(listing[path]))) refuse("open.tree", "the project's list is not the one offered");
      let fetched = 0;
      const read = async (path) => {
        const at = listing[path] ?? refuse("open.path", `${path} is not a file of this project`);
        const got = await sync.want(at);
        if (got.via !== "held") fetched += 1;
        return got.bytes;
      };
      return Object.freeze({
        name: offer.name, tree: offer.tree, paths, read,
        fetched: () => fetched,
        /** Write every file under `root` of a vfs: the whole project, for a device that will work offline. */
        async into(vfs, root = "/workspace") {
          for (const path of paths) {
            const full = `${root.replace(/\/$/, "")}/${path}`;
            vfs.fs.mkdir(full.slice(0, full.lastIndexOf("/")) || "/", { recursive: true });
            vfs.fs.writeFile(full, await read(path));
          }
          return paths.length;
        },
      });
    },
  });
}
