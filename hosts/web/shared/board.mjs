// A board for one shared space, drawn into an element the frame gives. The board holds no network and no store: the
// frame hands it each entry that arrives (`heard`) and is handed each entry this device writes (`send`), and moves
// them however it moves objects (device sync: store the bytes under their label, then share the label).
//
// Everything drawn is other people's text, so it is set as text and never parsed as markup: no innerHTML anywhere.
//
//   mountBoard(element, { space, author, actor, send, facts }) -> { heard(bytes, label, said), wants(), label(), stop() }
//
//   space    a replica (replica.mjs), already holding the space's first entry or a checkpoint
//   author   the id this device writes as
//   actor    "person" or "agent"; only what the frame knows of the signing key may say "person"
//   send     (label, bytes) => void: called once for each entry this device writes
//
// `heard` answers what the replica answered ("kept", "known", "drop", "full"). `wants` lists the entries cited by
// entries held here that are not themselves held: the frame asks other devices for them.
import { board, forks } from "./ops.mjs";
import { decodeEntry } from "./fold.mjs";

import { drawBoard } from "./board-view.mjs";
export { drawBoard };

/** What the board draws, as plain data: made where the replica is (a worker), drawn where the page is. */
export function snapshot(space) {
  const view = space.view();
  const state = view.state;
  return {
    label: space.label(), entries: space.have().length, waiting: view.held.length, refused: view.skipped.size,
    tasks: board(state).map((task) => { const t = task.fields.title; return { id: task.id, title: t ? { value: t.value ?? "", party: t.party ?? null, also: t.also?.length ?? 0, by: t.by ?? null } : null }; }),
    pins: Object.entries(state.pins).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, pin]) => ({ id, address: pin.address, by: pin.by })),
    forks: forks(state).map((fork) => ({ record: fork.record, versions: fork.versions.length })),
  };
}

/** Entries cited by waiting entries and not held: what to ask the frame for. */
export function wanted(space) {
  const held = new Set(space.have());
  const missing = new Set();
  for (const id of space.view().held) for (const parent of decodeEntry(space.give(id))?.parents ?? []) if (!held.has(parent)) missing.add(parent);
  return [...missing];
}

/** The board on one thread: the replica and the drawing together (tests, and pages without workers). */
export function mountBoard(element, { space, author, actor = "person", send = () => {} }) {
  let stopped = false;
  const write = (op) => {
    if (stopped) return null;
    const id = space.write({ author, actor, op });
    send(id, space.give(id));
    view.show(snapshot(space));
    return id;
  };
  const view = drawBoard(element, { write });
  view.show(snapshot(space));
  return {
    heard(bytes, label, said) {
      if (stopped) return "drop";
      const answer = space.receive(bytes, label, said);
      if (answer === "kept") view.show(snapshot(space));
      return answer;
    },
    wants: () => wanted(space),
    label: () => space.label(),
    count: () => space.have().length,
    write,
    stop() { stopped = true; view.stop(); },
  };
}
