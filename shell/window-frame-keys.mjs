// The frame's keys. Which keys do which command is their model's (ui/app/src/QKeys.lex.tex, the keys word): asked once
// for this system, it answers the whole table, rows of four numbers: the keys held with it, the key, the command and
// its number. This file only reads a press into the model's two numbers and looks the row up, so a press is answered
// at once. Hand-written glue: it decides nothing.
//
// The keys held with it are a sum: Control 1, Command (or the Windows key) 2, Shift 4, Alt (Option) 8. The key is a
// number of the key's place on the board, not of the letter it types, so the table is the same on every layout.

export const COMMAND = { search: 1, settings: 2, column: 3, newChat: 4, addTab: 5, closeTab: 6, tab: 7, nextTab: 8, prevTab: 9, home: 10, back: 11, forward: 12, qBox: 13, panel: 14, keys: 15 };
const PLACE = { Slash: 47, Comma: 44, Tab: 9, ArrowLeft: 37, ArrowRight: 39, Home: 36, BracketLeft: 91, BracketRight: 93 };
const BY_KEY = { "/": "Slash", ",": "Comma", Tab: "Tab", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight", Home: "Home", "[": "BracketLeft", "]": "BracketRight" };
const NAME = { 47: "/", 44: ",", 9: "Tab", 37: "Left", 39: "Right", 36: "Home", 91: "[", 93: "]" };
const APPLE_NAME = { 9: "⇥", 37: "←", 39: "→" };

/** The key's number, or 0 for a key the table has no place for. */
export const keyNumber = (e) => {
  const c = String(e?.code ?? "");
  if (/^Key[A-Z]$/.test(c)) return c.charCodeAt(3);
  if (/^Digit[1-9]$/.test(c)) return 48 + Number(c[5]);
  if (PLACE[c]) return PLACE[c];
  // A press that names no place on the board (some remote and on-screen keyboards): what it types stands in.
  const k = c ? "" : String(e?.key ?? "");
  if (/^[a-z]$/i.test(k)) return k.toUpperCase().charCodeAt(0);
  if (/^[1-9]$/.test(k)) return 48 + Number(k);
  return PLACE[BY_KEY[k]] ?? 0;
};
export const modsOf = (e) => (e?.ctrlKey ? 1 : 0) + (e?.metaKey ? 2 : 0) + (e?.shiftKey ? 4 : 0) + (e?.altKey ? 8 : 0);
/** Whether this is one of Apple's systems, by what the browser says of itself. */
export const appleOf = ({ platform = globalThis.navigator?.userAgentData?.platform ?? globalThis.navigator?.platform ?? "", ua = globalThis.navigator?.userAgent ?? "" } = {}) => /mac|iphone|ipad/i.test(`${platform} ${ua}`);

/** A row's keys as this system writes them: "Ctrl+K" on Windows, "⌘K" on Apple. */
export const written = (mods, key, apple) => {
  const name = (apple ? APPLE_NAME[key] : null) ?? NAME[key] ?? String.fromCharCode(key);
  if (apple) return `${mods & 1 ? "⌃" : ""}${mods & 8 ? "⌥" : ""}${mods & 4 ? "⇧" : ""}${mods & 2 ? "⌘" : ""}${name}`;
  return [mods & 1 ? "Ctrl" : "", mods & 2 ? "Win" : "", mods & 8 ? "Alt" : "", mods & 4 ? "Shift" : "", name].filter(Boolean).join("+");
};

export function qKeys({ ask, apple = appleOf() }) {
  const table = new Map();
  let rows = [];
  const ready = Promise.resolve().then(() => ask(String(apple ? 1 : 0))).then((answer) => {
    const n = String(answer).trim().split(/\s+/).map(Number);
    if (!n.length || n.length % 4 || n.some((x) => !Number.isInteger(x) || x < 0)) return;
    for (let i = 0; i < n.length; i += 4) { rows.push({ mods: n[i], key: n[i + 1], command: n[i + 2], argument: n[i + 3] }); table.set(`${n[i]} ${n[i + 1]}`, rows[rows.length - 1]); }
  }).catch(() => { rows = []; });
  return {
    apple,
    /** The command a press is, or null: null before the model has answered, and for every key it does not list. */
    does: (e) => { const key = keyNumber(e); return key ? table.get(`${modsOf(e)} ${key}`) ?? null : null; },
    /** How a command's keys are written here, or "" when it has none. */
    label: (command, argument = 0) => { const r = rows.find((x) => x.command === command && x.argument === argument); return r ? written(r.mods, r.key, apple) : ""; },
    rows: () => rows.map((r) => ({ ...r })),
    settled: () => ready,
  };
}
