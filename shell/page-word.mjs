// What every app page that is a host for its model shares (run-page.mjs, voice-demo.mjs, project.mjs): reading the
// word's answer, filling a say, and sending events one after another, each with the state of the answer before.
// Nothing here decides anything; it carries the request and the answer.

/** A word's answer: the next state's numbers (sent back with the next event) and its view, by the model's sizes. */
export function readAnswer(word, codes, text) {
  if (!/^\d+( \d+)*$/.test(text)) throw Object.assign(new Error(`the ${word} word answered ${text}`), { code: `${word}.answer` });
  const nums = text.split(" ").map(Number);
  // A model with rows (codes.rowNumbers) ends its state with a count and that many numbers, and its view with the
  // count and that many rows of rowNumbers each.
  const rows = codes.rowNumbers ? nums[codes.stateNumbers] ?? 0 : 0;
  const stateLength = codes.rowNumbers ? codes.stateNumbers + 1 + rows : codes.stateNumbers;
  if (nums.length !== stateLength + codes.viewNumbers + rows * (codes.rowNumbers ?? 0)) throw Object.assign(new Error(`the ${word} word answered ${nums.length} numbers`), { code: `${word}.answer` });
  return { state: nums.slice(0, stateLength).join(" "), view: nums.slice(stateLength) };
}

/** Say `n` of a model's words (1-based; 0 is nothing), its {fills} filled in. */
export const sayFrom = (says) => (n, fill = {}) => (says[n - 1] ?? "").replace(/\{(\w+)\}/g, (_, key) => String(fill[key] ?? ""));

/**
 * Events sent to `ask` one after another, each with the state of the answer before; `draw(view)` after each answer.
 * `send(...numbers)` answers the view; `once(...)` does not send an event while the same one waits; `last()` is the
 * last answer; `settled()` holds until every event sent is answered.
 */
export function sender({ word, codes, ask, view, draw }) {
  let last = { state: "", view: null };
  let chain = Promise.resolve();
  const send = (...given) => {
    // An event's numbers past those given are 0.
    const event = Array.from({ length: codes.eventNumbers }, (_, i) => given[i] ?? 0);
    const answered = chain.then(async () => {
      const line = last.state ? `${event.join(" ")} ${last.state}` : event.join(" ");
      const read = readAnswer(word, codes, await ask(line));
      last = { state: read.state, view: view(read.view) };
      draw(last.view);
      return last.view;
    });
    chain = answered.catch(() => {});
    return answered;
  };
  const waiting = new Set();
  const once = (...event) => {
    const key = event.join(" ");
    if (waiting.has(key)) return;
    waiting.add(key);
    send(...event).catch(() => {}).finally(() => waiting.delete(key));
  };
  return { send, once, last: () => last, settled: () => chain };
}
