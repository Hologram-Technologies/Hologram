// Queue, send now and stop (docs/HOLO-BUILD-PLAN.md, step 1.11): what a message does to an agent's run.
//
// The decision is not made here. `decide({ sender, run, kind })` gives one of start, hold, interrupt, stop, refuse:
// the `steer` word's answer (HK-76, provisional; its rule table is written and waits to be placed in the agent
// kernel). This file is the body that does what the answer says:
//   start      nothing is running: the message begins a run
//   hold       a run is under way: the message waits, and is sent after it, in the order shown
//   interrupt  the message is handed to the run at its next tool-call boundary (agent-session.mjs run, `boundary`);
//              a run that ends before reaching one sends it next, ahead of what is held
//   stop       the run ends at its next boundary and what is held stays held, unsent, until the person sends again
//              (a message sent while the run is still winding down counts: the line moves on when it has stopped)
//   refuse     nothing changes: only the person starts, steers or stops a run
// One message is decided at a time, so two sent together cannot both be told nothing is running.
const KINDS = ["queue", "now", "stop"];
const SENDERS = ["person", "agent", "model", "tool"];
/** At most this many messages wait at once, each at most this long: more is refused, not kept. */
export const HELD_MOST = 50;
export const MESSAGE_MOST = 200000;

/**
 * `decide` as above. `run(text, { boundary, data })` runs one message to its end and gives its result; it calls
 * `boundary()` between turns and obeys { stop, inject }. `onDone({ id, text, data, result, error })` is told as each
 * ends. `data` is the sender's own (send's `data`), carried with the message; `onTaken({ id, text, data })` is told
 * when a message sent now has been handed to the run.
 * Gives { send({ text, kind, sender }) -> { outcome, id }, held() -> [{ id, text }], drop(id), running(), idle() }.
 */
export function steering({ decide, run, onDone = () => {}, onTaken = () => {} }) {
  const held = [];
  let running = false;
  let stopping = false;
  let again = false; // the person sent a message after their stop, before the run had ended
  let handed = []; // messages sent now, waiting for the run's next boundary
  let seq = 0;
  let turn = Promise.resolve();
  let rest = Promise.resolve();

  const boundary = () => {
    // A stop takes nothing: what was sent now stays the person's, and is held with the rest.
    if (stopping) return { stop: true, inject: [] };
    const taken = handed;
    handed = [];
    for (const m of taken) { try { onTaken({ id: m.id, text: m.text, data: m.data }); } catch { /* a listener's fault is not the run's */ } }
    return { stop: false, inject: taken.map((m) => m.text) };
  };
  async function loop(first) {
    let item = first;
    while (item) {
      let result = null, error = null;
      try { result = await run(item.text, { boundary, data: item.data }); } catch (e) { error = e; }
      try { await onDone({ id: item.id, text: item.text, data: item.data, result, error }); } catch { /* a listener's fault is not the run's */ }
      // The end of a run is one turn, so a message decided meanwhile is never left behind. Sent now, but the run ended
      // before a boundary took it: it goes next, ahead of what is held.
      item = await inTurn(() => {
        held.unshift(...handed);
        handed = [];
        const next = stopping && !again ? null : held.shift() ?? null;
        stopping = again = false;
        running = next !== null;
        return next;
      });
    }
  }
  const inTurn = (work) => { const next = turn.then(work, work); turn = next.catch(() => {}); return next; };

  function send({ text = "", kind = "queue", sender = "person", data = null } = {}) {
    return inTurn(async () => {
      if (!KINDS.includes(kind) || !SENDERS.includes(sender)) throw Object.assign(new Error("not a message a run can be sent"), { code: "agent.steer" });
      if (String(text).length > MESSAGE_MOST) throw Object.assign(new Error("the message is too long to send"), { code: "agent.steer" });
      if (kind !== "stop" && running && held.length + handed.length >= HELD_MOST) throw Object.assign(new Error(`at most ${HELD_MOST} messages wait at once`), { code: "agent.steer" });
      const outcome = await decide({ sender, run: running ? "running" : "idle", kind });
      if (outcome === "refuse") return { outcome, id: null };
      // A stop is the last word: a message sent after an earlier stop no longer moves the line on.
      if (outcome === "stop") { if (running) { stopping = true; again = false; } return { outcome, id: null }; }
      const message = { id: `m${seq += 1}`, text: String(text), data };
      if (outcome === "start") {
        // What was held when the person stopped is still ahead of this message, in the order shown.
        held.push(message);
        running = true;
        rest = loop(held.shift());
      } else if (outcome === "hold") { held.push(message); if (stopping) again = true; }
      else if (outcome === "interrupt") { handed.push(message); if (stopping) again = true; }
      else throw Object.assign(new Error(`the steer word answered ${outcome}`), { code: "agent.steer", answer: outcome });
      return { outcome, id: message.id };
    });
  }
  return Object.freeze({
    send,
    held: () => held.map((m) => ({ id: m.id, text: m.text })),
    drop: (id) => { const at = held.findIndex((m) => m.id === id); if (at >= 0) held.splice(at, 1); return at >= 0; },
    running: () => running,
    idle: async () => { await turn; await rest; },
  });
}
