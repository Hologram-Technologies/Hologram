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
//   refuse     nothing changes: only the person starts, steers or stops a run
// One message is decided at a time, so two sent together cannot both be told nothing is running.
const KINDS = ["queue", "now", "stop"];
const SENDERS = ["person", "agent", "model", "tool"];

/**
 * `decide` as above. `run(text, { boundary })` runs one message to its end and gives its result; it calls
 * `boundary()` between turns and obeys { stop, inject }. `onDone({ id, text, result, error })` is told as each ends.
 * Gives { send({ text, kind, sender }) -> { outcome, id }, held() -> [{ id, text }], drop(id), running(), idle() }.
 */
export function steering({ decide, run, onDone = () => {} }) {
  const held = [];
  let running = false;
  let stopping = false;
  let handed = []; // messages sent now, waiting for the run's next boundary
  let seq = 0;
  let turn = Promise.resolve();
  let rest = Promise.resolve();

  const boundary = () => {
    const inject = handed.map((m) => m.text);
    handed = [];
    return { stop: stopping, inject };
  };
  async function loop(first) {
    let item = first;
    while (item) {
      stopping = false;
      let result = null, error = null;
      try { result = await run(item.text, { boundary }); } catch (e) { error = e; }
      // Sent now, but the run ended before a boundary took it: it goes next, ahead of what is held.
      held.unshift(...handed);
      handed = [];
      const stopped = stopping;
      try { await onDone({ id: item.id, text: item.text, result, error }); } catch { /* a listener's fault is not the run's */ }
      item = stopped ? null : held.shift() ?? null;
    }
    running = false;
    stopping = false;
  }
  const inTurn = (work) => { const next = turn.then(work, work); turn = next.catch(() => {}); return next; };

  function send({ text = "", kind = "queue", sender = "person" } = {}) {
    return inTurn(async () => {
      if (!KINDS.includes(kind) || !SENDERS.includes(sender)) throw Object.assign(new Error("not a message a run can be sent"), { code: "agent.steer" });
      const outcome = await decide({ sender, run: running ? "running" : "idle", kind });
      if (outcome === "refuse") return { outcome, id: null };
      if (outcome === "stop") { if (running) stopping = true; return { outcome, id: null }; }
      const message = { id: `m${seq += 1}`, text: String(text) };
      if (outcome === "start") {
        // What was held when the person stopped is still ahead of this message, in the order shown.
        held.push(message);
        running = true;
        rest = loop(held.shift());
      } else if (outcome === "hold") held.push(message);
      else if (outcome === "interrupt") handed.push(message);
      else throw Object.assign(new Error(`the steer word answered ${outcome}`), { code: "agent.steer", answer: outcome });
      return { outcome, id: message.id };
    });
  }
  return Object.freeze({
    send,
    held: () => held.map((m) => ({ ...m })),
    drop: (id) => { const at = held.findIndex((m) => m.id === id); if (at >= 0) held.splice(at, 1); return at >= 0; },
    running: () => running,
    idle: async () => { await turn; await rest; },
  });
}
