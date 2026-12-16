/**
 * The switches of Settings, decided by their model (ui/app/src/QSet.lex.tex, the `set` word of the ui kernel).
 * This page keeps nothing of its own but the six answers: every press is put to the model, and what it answers
 * is what stands. Each switch has a name its owner reads it by; the label a person sees is the frame's.
 * A change is asked with a third number, 1 when the person's own hand made it (a real press, told by the caller); the
 * model takes no change without it. That the caller tells the truth is this page's to keep, not the model's.
 * Ask: `<op> <switch> <by the person> <six switches>`; answer: the six switches, each 0 or 1.
 */
export const SWITCHES = Object.freeze(["reduceMotion", "askBeforeQWrites", "askBeforeEveryCommand", "agentsReadLinuxScreen", "sizeFromDevice", "deviceBiometrics"]);
export const SET_KEPT = "holo.settings.1";
const FIRST = Object.freeze([0, 1, 1, 0, 1, 1]);
const OP = Object.freeze({ look: 0, flip: 1, reset: 2 });

/** The kept text, read back: six numbers, each 0 or 1, or how they first stood. */
export function readSet(text) {
  let list = null;
  try { list = JSON.parse(String(text ?? "")); } catch { /* not kept, or not this */ }
  return Array.isArray(list) && list.length === FIRST.length && list.every((b) => b === 0 || b === 1) ? list : [...FIRST];
}

/**
 * `native` is the app's own keeper where there is one (`{ get(), set(switches) }`, each answering the six kept): then
 * what the app holds is what is believed, and each change is handed to it. Without it the page's own `store` keeps them.
 */
export function qSet({ ask, store = null, native = null, onChange = () => {} }) {
  let bits = readSet((() => { try { return store?.getItem(SET_KEPT); } catch { return null; } })());
  let chain = Promise.resolve();
  const counts = { asked: 0, refused: 0 };
  const run = (op, at, byPerson = false) => {
    chain = chain.then(async () => {
      counts.asked += 1;
      const answer = String(await ask([op, at, byPerson ? 1 : 0, ...bits].join(" ")));
      const n = answer.split(" ").map(Number);
      if (answer.startsWith("refused") || n.length !== FIRST.length || n.some((b) => b !== 0 && b !== 1)) { counts.refused += 1; return false; }
      // In the app a change stands only once the app has kept it: it may put the change to the person itself, and a no
      // (or an app that cannot ask) leaves every switch as it was.
      if (native && op !== OP.look && !(await native.set(n).then(() => true, () => false))) { counts.refused += 1; return false; }
      bits = n;
      try { store?.setItem(SET_KEPT, JSON.stringify(bits)); } catch { /* not kept: it stands until the page goes */ }
      onChange();
      return true;
    }).catch(() => false);
    return chain;
  };
  // What the app holds comes first, where there is an app; what it gives is read as strictly as kept text.
  if (native) chain = chain.then(() => native.get()).then((held) => { bits = readSet(JSON.stringify(held)); }).catch(() => {});
  // What was kept is put to the model once before it is believed.
  run(OP.look, 0);
  return {
    /** A switch pressed, by its name; `byPerson` is true only for a press the browser says a person made. */
    flip(name, { byPerson = false } = {}) { const at = SWITCHES.indexOf(name) + 1; return at ? run(OP.flip, at, byPerson) : Promise.resolve(false); },
    /** All six as they first stood. */
    reset({ byPerson = false } = {}) { return run(OP.reset, 0, byPerson); },
    on: (name) => bits[SWITCHES.indexOf(name)] === 1,
    /** Every switch by name, for an owner to read. */
    view: () => Object.fromEntries(SWITCHES.map((name, i) => [name, bits[i] === 1])),
    settled: () => chain,
    counts,
  };
}

/**
 * The name something is kept under on this device for the person here: after it, their account's public id as the
 * account record (account.mjs) spells it; for a guest the plain name. Read as text, so no account code comes with it.
 */
export const mine = (key) => key + String(localStorage.getItem("holo.account")).match(/"prism":"[^"]*"|$/)[0];
