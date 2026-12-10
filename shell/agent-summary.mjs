// One call an agent asks for, as the plain sentence the person's card shows: what it would do, in their words, never
// the call's JSON. Text from the call (a command, a path, typed words) is quoted as it is, cut short.

const cut = (s, n = 160) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const on = (a) => (typeof a?.id === "string" && a.id ? ` in ${cut(a.id, 40)}` : "");
const at = (p) => (p && Number.isFinite(p.x) && Number.isFinite(p.y) ? ` at ${Math.round(p.x)}, ${Math.round(p.y)}` : "");
const POINT = { click: "Click", double: "Double-click", drag: "Drag", move: "Move the pointer" };

const SENTENCES = {
  run_command: (a) => `Run: ${cut(a.command)}`,
  "machine.run": (a) => `Run${on(a)}: ${cut(a.command)}`,
  "machine.type": (a) => `Type${on(a)}: "${cut(a.text, 120)}"`,
  "machine.key": (a) => `Press${on(a)}: ${cut(a.keys, 60)}`,
  "machine.point": (a) => (a.action === "drag" ? `Drag${on(a)} from${at(a.from).slice(3)} to${at(a.to).slice(3)}` : `${POINT[a.action ?? "click"] ?? "Point"}${on(a)}${at(a.to)}`),
  write_file: (a) => `Write: ${cut(a.path, 120)}`,
  delete_file: (a) => `Delete: ${cut(a.path, 120)}`,
  read_file: (a) => `Read: ${cut(a.path, 120)}`,
  "web.open": (a) => `Open: ${cut(a.url, 200)}`,
  "browser.open": (a) => `Open: ${cut(a.url, 200)}`,
  "prism.share": () => "Share the app to a store you chose",
  "plugins.install": () => "Install an app as one of your plugins",
  "tab.open": (a) => `Open a ${cut(a.kind, 20)} tab`,
  "tab.close": (a) => `Close the tab ${cut(a.id, 40)}`,
};

/** The sentence for `{ tool, args }`; a tool with none of its own is named with its plain arguments. */
export function callSentence(call) {
  const tool = String(call?.tool ?? "");
  const args = call?.args && typeof call.args === "object" && !Array.isArray(call.args) ? call.args : {};
  const own = SENTENCES[tool];
  if (own) return cut(own(args), 300);
  const plain = Object.entries(args).filter(([, v]) => ["string", "number", "boolean"].includes(typeof v)).slice(0, 3).map(([k, v]) => `${k} ${cut(v, 60)}`);
  return cut(`Use ${tool || "a tool"}${plain.length ? `: ${plain.join(", ")}` : ""}`, 300);
}
