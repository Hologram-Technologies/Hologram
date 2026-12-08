// The AI settings panel's words and codes, read from Hologram's model, ui/app/src/AgentPanel.lex.tex, for ui-sync.mjs
// to write into ui-surfaces.mjs. The model decides everything the panel says, offers, picks, shows and does (its
// `step` and `view`, asked through the ui kernel's panel word); what is read here is only the vocabulary the host
// carries: the text of each thing the panel may say ({name} and the like are filled in by the page), and the number
// the model gives each event, form, effect, outcome and row. Each is read in its one form and nothing else, as the
// desk's are (window-desk-read.mjs).

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const STRING = String.raw`"(?:[^"\\]|\\.)*"`;
const unliteral = (s) => s.slice(1, -1).replace(/\\(["\\])/g, "$1");

/** True when `text` is the panel's model (by its definitions). */
export const isAgentPanel = (text) => /\n  name: says,\n  parameters: \[\],\n  result: \(List String\),\n/.test(String(text ?? "").replace(/\r\n/g, "\n"));

// The groups of numbered constants the host carries, by the prefix the model names them with.
const GROUPS = ["on", "form", "request", "item", "do", "outcome", "bridge", "pick", "paint", "row"];

/**
 * { says: [text] (say n is says[n - 1]), codes }: `codes` holds each group of the model's numbers by name (codes.on
 * the events, codes.do the effects, ...) and how many numbers an event, a state, a view and a row take.
 */
export function readAgentPanel(text) {
  const src = String(text ?? "").replace(/\r\n/g, "\n");
  const body = /\n  name: says,\n  parameters: \[\],\n  result: \(List String\),\n  body: ([^\n]*)\n/.exec(src)?.[1] ?? refuse("panel-model.form", "no says in the module");
  const found = [...body.matchAll(new RegExp(String.raw`\(cons (${STRING}) `, "g"))].map((m) => m[1]);
  if (found.reduceRight((rest, s) => `(cons ${s} ${rest})`, "(nil String)") !== body) refuse("panel-model.form", "the says are not in the writer's form");
  const says = found.map(unliteral);
  const constant = (name) => new RegExp(String.raw`\ndefinition\{name: ${name}, parameters: \[\], result: Nat, body: (\d+), executable: true\}\n`);
  const last = Number(constant("sayLast").exec(src)?.[1] ?? refuse("panel-model.form", "no sayLast in the module"));
  if (last !== says.length) refuse("panel-model.form", "sayLast is not the number of says");
  const named = (prefix) => Object.fromEntries([...src.matchAll(new RegExp(String.raw`\ndefinition\{name: ${prefix}([A-Z]\w*), parameters: \[\], result: Nat, body: (\d+), executable: true\}(?=\n)`, "g"))]
    .map(([, name, n]) => [name[0].toLowerCase() + name.slice(1), Number(n)]));
  const codes = Object.fromEntries(GROUPS.map((g) => [g, named(g)]));
  for (const g of GROUPS) if (!Object.keys(codes[g]).length) refuse("panel-model.form", `no ${g} codes in the module`);
  const size = (name) => Number(constant(name).exec(src)?.[1] ?? refuse("panel-model.form", `no ${name} in the module`));
  Object.assign(codes, { eventNumbers: size("panelEventNumbers"), stateNumbers: size("panelStateNumbers"), viewNumbers: size("panelViewNumbers"), rowNumbers: size("panelRowNumbers") });
  return { says, codes };
}
