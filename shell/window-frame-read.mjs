// The window frame's words and codes, read from Hologram's model, ui/app/src/FrameShell.lex.tex, for ui-sync.mjs to
// write into ui-surfaces.mjs. The model decides the frame: which regions show and how wide each is, which menu or
// overlay is open, what is inert behind it, what the account menu offers (its `step` and `view`, asked through the
// ui kernel's window word). What is read here is only the vocabulary the host carries, in its one form.

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const STRING = String.raw`"(?:[^"\\]|\\.)*"`;
const unliteral = (s) => s.slice(1, -1).replace(/\\(["\\])/g, "$1");

/**
 * A model's vocabulary, read in its one form: the words its list `list` holds (say n is says[n - 1]), each of
 * `groups` of numbered constants by its prefix (codes.on, codes.do, ...), and each of `sizes` (the name the codes
 * hold it by, to the model's constant). `tag` is the refusal's code.
 */
export function readModelWords(text, { list = "says", groups, sizes, tag }) {
  const src = String(text ?? "").replace(/\r\n/g, "\n");
  const body = new RegExp(String.raw`\n  name: ${list},\n  parameters: \[\],\n  result: \(List String\),\n  body: ([^\n]*)\n`).exec(src)?.[1] ?? refuse(tag, `no ${list} in the module`);
  const found = [...body.matchAll(new RegExp(String.raw`\(cons (${STRING}) `, "g"))].map((m) => m[1]);
  if (found.reduceRight((rest, s) => `(cons ${s} ${rest})`, "(nil String)") !== body) refuse(tag, `the ${list} are not in the writer's form`);
  const says = found.map(unliteral);
  const constant = (name) => new RegExp(String.raw`\ndefinition\{name: ${name}, parameters: \[\], result: Nat, body: (\d+), executable: true\}\n`);
  const last = Number(constant("sayLast").exec(src)?.[1] ?? refuse(tag, "no sayLast in the module"));
  if (last !== says.length) refuse(tag, `sayLast is not the number of ${list}`);
  const named = (prefix) => Object.fromEntries([...src.matchAll(new RegExp(String.raw`\ndefinition\{name: ${prefix}([A-Z]\w*), parameters: \[\], result: Nat, body: (\d+), executable: true\}(?=\n)`, "g"))]
    .map(([, name, n]) => [name[0].toLowerCase() + name.slice(1), Number(n)]));
  // A size (cardEventNumbers) is not a code of a group that shares its prefix (card).
  const sized = new Set(Object.values(sizes));
  const codes = Object.fromEntries(groups.map((g) => [g, Object.fromEntries(Object.entries(named(g)).filter(([k]) => !sized.has(g + k[0].toUpperCase() + k.slice(1))))]));
  for (const g of groups) if (!Object.keys(codes[g]).length) refuse(tag, `no ${g} codes in the module`);
  const size = (name) => Number(constant(name).exec(src)?.[1] ?? refuse(tag, `no ${name} in the module`));
  for (const [key, name] of Object.entries(sizes)) codes[key] = size(name);
  return { says, codes };
}

/** True when `text` is the frame's model (by its definitions). */
export const isFrameShell = (text) => /\n  name: frameSays,\n  parameters: \[\],\n  result: \(List String\),\n/.test(String(text ?? "").replace(/\r\n/g, "\n"));

/** { says, codes }: the frame's words (say n is says[n - 1]) and its numbers by group and by size. */
export const readFrameShell = (text) => readModelWords(text, {
  list: "frameSays", tag: "frame-model.form",
  groups: ["on", "over", "mode", "do", "host", "px", "kind", "theme", "tone", "size", "app"],
  sizes: { eventNumbers: "frameEventNumbers", stateNumbers: "frameStateNumbers", viewNumbers: "frameViewNumbers", mostSections: "mostSections", mostTabs: "mostTabs", mostKinds: "mostKinds", mostThemes: "mostThemes" },
});
