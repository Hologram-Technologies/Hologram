// The Messenger heading in the column (window-frame.mjs): one row for each conversation the Messenger page says it
// has. The page sends its whole list; which order the rows are in, the count on the heading and which row is open
// are the answer of their model (ui/app/src/QRooms.lex.tex), asked through the ui kernel's rooms word. This file is
// the glue: it reads the page's list, numbers the conversations for the model, and tells the page which to open.
// A conversation's name is another person's words: it is kept as text and never as markup.

/** The most conversations a list may hold: the model's roomsMost. */
export const ROOMS_MOST = 50;
const ID = /^[a-z0-9.-]{1,64}$/;

/**
 * A page's list, as the frame takes it: { hologramFrame: 1, type: "rooms", rooms: [{ id, name, section, unread,
 * muted }] }. section is 1 to 4 (the page's own fixed order). A list with anything that does not fit is dropped whole.
 */
export function readRooms(data) {
  if (!data || data.hologramFrame !== 1 || data.type !== "rooms" || !Array.isArray(data.rooms) || data.rooms.length > ROOMS_MOST) return null;
  const seen = new Set(), rooms = [];
  for (const r of data.rooms) {
    if (!r || typeof r.id !== "string" || !ID.test(r.id) || seen.has(r.id)) return null;
    if (typeof r.name !== "string" || !r.name.trim() || r.name.length > 80) return null;
    if (![1, 2, 3, 4].includes(r.section) || !Number.isSafeInteger(r.unread) || r.unread < 0 || typeof r.muted !== "boolean") return null;
    seen.add(r.id);
    rooms.push({ id: r.id, name: r.name, section: r.section, unread: Math.min(r.unread, 9999), muted: r.muted });
  }
  return rooms;
}

/**
 * The heading. `ask` is the model's rooms word; `onChange` is called when what it shows changes.
 * Ask: `<op> <room> <open> <count> <section unread muted>…`; answer: `<count on the heading> <open> <n> <order…>`.
 */
export function qRooms({ ask, onChange = () => {} }) {
  let rooms = [], open = "", to = null, chain = Promise.resolve();
  let shown = { total: 0, open: "", rows: [] };
  const counts = { asked: 0, refused: 0 };
  const run = (op, room) => {
    chain = chain.then(async () => {
      counts.asked += 1;
      const at = rooms.findIndex((r) => r.id === open) + 1;
      const answer = String(await ask([op, room, at, rooms.length, ...rooms.flatMap((r) => [r.section, r.unread, r.muted ? 1 : 0])].join(" ")));
      const n = answer.split(" ").map(Number);
      if (answer.startsWith("refused") || n.some((x) => !Number.isSafeInteger(x) || x < 0) || n.length !== 3 + n[2]) { counts.refused += 1; return false; }
      open = rooms[n[1] - 1]?.id ?? "";
      shown = { total: n[0], open, rows: n.slice(3).flatMap((i) => (rooms[i - 1] ? [rooms[i - 1]] : [])) };
      onChange();
      return true;
    }).catch(() => false);
    return chain;
  };
  return {
    /** A page's list, already read (readRooms); `to` posts back to that page. */
    notice(list, { to: post = null } = {}) { rooms = list; to = post; return run(0, 0); },
    /** A row pressed: the model makes it the open one, and the page is told to open it. */
    async open(id) {
      const room = rooms.findIndex((r) => r.id === id) + 1;
      if (!room || !(await run(1, room))) return false;
      to?.({ hologramFrame: 1, type: "open", id });
      return true;
    },
    /** The page is gone: no rows. */
    gone() { rooms = []; to = null; return run(0, 0); },
    view: () => shown,
    settled: () => chain,
    counts,
  };
}
