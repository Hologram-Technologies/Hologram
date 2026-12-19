// A shared space carried by the device sync on main (device-sync.mjs), between a person's own devices or with a guest
// a share link let in (share-link.mjs). Nothing new is sent but addresses: each end says which entries are its newest
// (`heads`), and the other asks for every entry it lacks by its label with the sync's own `want`, chasing parents the
// same way. So an entry always arrives as the answer to this end's own request, which is the only way the sync takes
// an object from anyone who is not one of the person's own devices; the net kernel's serve word judges each request,
// and the admission kernel keeps only bytes that are their label.
//
// What an entry may do is not decided here either: every entry goes to the replica, whose fold judges it by the rules
// projected from the space's model (rules.mjs). A head that names a label not shaped as one, a space other than this
// one, or more than the limits below is ignored.
//
//   sync    { want(label) -> { bytes } }    device-sync.mjs's want, or anything with the same shape
//   say     (value) -> void                 sends a small notice on the same sealed channel (the sync's `heard` side)
//   said    (label) -> facts                what the caller knows of how that entry was signed (fold.mjs actorFrom)
import { decodeEntry, entryLabel } from "./fold.mjs";

export const SPACE = "holospace/space/1";
export const LINK_LIMITS = Object.freeze({ heads: 64, inFlight: 16, queued: 4096 });
const LABEL = /^blake3:[0-9a-f]{64}$/;

export function spaceLink({ space, replica, sync, say, said = () => ({}), changed = () => {} }) {
  if (!LABEL.test(space)) throw new TypeError("space: not a BLAKE3 label");
  const queue = [];
  const asked = new Set();
  const lost = new Set(); // asked and not given: asked again at the next notice, which says the other end is there
  let running = 0;
  const counts = { asked: 0, kept: 0, refused: 0, failed: 0, ignored: 0 };

  const heads = () => {
    const have = replica.have();
    const cited = new Set();
    for (const id of have) for (const p of decodeEntry(replica.give(id))?.parents ?? []) cited.add(p);
    return have.filter((id) => !cited.has(id)).slice(0, LINK_LIMITS.heads);
  };
  const lacks = (label) => !replica.have().includes(label) && !asked.has(label);
  const enqueue = (label) => {
    if (!lacks(label) || queue.length >= LINK_LIMITS.queued) return;
    asked.add(label); queue.push(label); pump();
  };
  const pump = () => {
    while (running < LINK_LIMITS.inFlight && queue.length) {
      const label = queue.shift();
      running += 1; counts.asked += 1;
      Promise.resolve().then(() => sync.want(label)).then(({ bytes }) => {
        const answer = replica.receive(bytes, label, said(label));
        if (answer === "kept") {
          counts.kept += 1;
          for (const p of decodeEntry(bytes).parents) enqueue(p);
          changed(label);
        } else if (answer === "full") { counts.full = (counts.full ?? 0) + 1; asked.delete(label); lost.add(label); } // too many waiting: asked again later
        else if (answer !== "known") counts.refused += 1;
      }, () => { counts.failed += 1; asked.delete(label); lost.add(label); }).finally(() => { running -= 1; pump(); });
    }
  };

  return {
    counts: () => ({ ...counts, queued: queue.length, running }),
    /** Say this end's newest entries: on start, and after each of its own writes. */
    announce() { say({ kind: SPACE, space, heads: heads() }); },
    /** A notice heard on the channel. Answers true when it was this space's, so the sync's `heard` can pass it on. */
    heard(value) {
      if (value?.kind !== SPACE || value.space !== space) return false;
      const list = Array.isArray(value.heads) ? value.heads : null;
      if (!list || list.length > LINK_LIMITS.heads || !list.every((l) => typeof l === "string" && LABEL.test(l))) { counts.ignored += 1; return true; }
      for (const label of [...lost, ...list]) { lost.delete(label); enqueue(label); }
      return true;
    },
    /** After a write on this device: the entry is already in the replica; tell the others. */
    wrote(label) { if (entryLabel(replica.give(label)) === label) this.announce(); },
    idle: () => running === 0 && queue.length === 0,
  };
}
