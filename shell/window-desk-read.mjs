// The desk's apps, snap names and layouts, read from Hologram's model, ui/app/src/WindowDesk.lex.tex, for ui-sync.mjs
// to write into ui-surfaces.mjs. The model decides every window (its `step` and `view`, asked through the ui kernel's
// desk word); what is read here is only what the host draws before it asks anything: the dock's apps, the names of
// the snaps in the model's numbering, and the rows of tiles the maximise button offers. Each is read in its one form
// and nothing else, as the helpers' roles are (helper-roles.mjs).

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const STRING = String.raw`"(?:[^"\\]|\\.)*"`;
const APP = new RegExp(String.raw`\(record App \{id := (${STRING}), title := (${STRING}), url := (${STRING}), icon := (${STRING})\}\)`, "g");
const unliteral = (s) => s.slice(1, -1).replace(/\\(["\\])/g, "$1");
const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/^-/, "");
const bodyOf = (src, name, result) => {
  const at = new RegExp(String.raw`\n  name: ${name},\n  parameters: \[\],\n  result: ${result.replace(/[()]/g, "\\$&")},\n  body: ([^\n]*)\n`).exec(src);
  return at?.[1] ?? refuse("desk-model.form", `no ${name} in the module`);
};

/** True when `text` is the desk's window model (by its definitions). */
export const isWindowDesk = (text) => /\n  name: apps,\n  parameters: \[\],\n  result: \(List App\),\n/.test(String(text ?? "").replace(/\r\n/g, "\n"));

/**
 * { apps: [{ id, title, url, icon }], snaps: [name] (snap n is snaps[n - 1]), layouts: [[name]], codes }: `codes` is
 * the desk word's vocabulary, each number the model gives it: its events, its grips, and how many numbers an event, a
 * desk's head and a window take.
 */
export function readWindowDesk(text) {
  const src = String(text ?? "").replace(/\r\n/g, "\n");
  const appsBody = bodyOf(src, "apps", "(List App)");
  const found = [...appsBody.matchAll(APP)];
  if (found.reduceRight((rest, m) => `(cons ${m[0]} ${rest})`, "(nil App)") !== appsBody) refuse("desk-model.form", "the apps are not in the writer's form");
  const apps = found.map((m) => ({ id: unliteral(m[1]), title: unliteral(m[2]), url: unliteral(m[3]), icon: unliteral(m[4]) }));
  // The snaps: each constant snapName numbered 1 up, in order; snapNone (0) and snapLast (the last one's number) are not snaps.
  const constants = [...src.matchAll(/\ndefinition\{name: snap([A-Z]\w*), parameters: \[\], result: Nat, body: (\d+), executable: true\}\n/g)].map(([, name, n]) => [name, Number(n)]);
  const numbered = constants.filter(([name]) => name !== "None" && name !== "Last");
  if (numbered.some(([, n], i) => n !== i + 1)) refuse("desk-model.form", "the snaps are not numbered 1 up in order");
  const last = constants.find(([name]) => name === "Last")?.[1];
  if (last !== numbered.length) refuse("desk-model.form", "snapLast is not the last snap's number");
  const byName = new Map(numbered.map(([name]) => [name, kebab(name)]));
  // The layouts: a list of rows, each a list of snap constants.
  const layoutsBody = bodyOf(src, "layouts", "(List (List Nat))");
  const rows = [...layoutsBody.matchAll(/((?:\(cons \(snap[A-Z]\w*\) )+)\(nil Nat\)/g)].map((m) => [...m[1].matchAll(/\(snap([A-Z]\w*)\)/g)].map(([, name]) => byName.get(name) ?? refuse("desk-model.form", `snap${name} is not a snap`)));
  const again = rows.reduceRight((rest, row) => `(cons ${row.reduceRight((tail, name) => `(cons (snap${[...byName].find(([, k]) => k === name)[0]}) ${tail})`, "(nil Nat)")} ${rest})`, "(nil (List Nat))");
  if (again !== layoutsBody) refuse("desk-model.form", "the layouts are not in the writer's form");
  const named = (prefix) => Object.fromEntries([...src.matchAll(new RegExp(String.raw`
definition\{name: ${prefix}([A-Z]\w*), parameters: \[\], result: Nat, body: (\d+), executable: true\}
`, "g"))].map(([, name, n]) => [name[0].toLowerCase() + name.slice(1), Number(n)]));
  const size = (name) => Number(new RegExp(String.raw`
definition\{name: ${name}, parameters: \[\], result: Nat, body: (\d+), executable: true\}
`).exec(src)?.[1] ?? refuse("desk-model.form", `no ${name} in the module`));
  const { numbers: _eventNumbers, ...events } = named("event");
  const codes = { events, grips: named("grip"), eventNumbers: size("eventNumbers"), deskNumbers: size("deskNumbers"), windowNumbers: size("windowNumbers") };
  if (!Object.keys(codes.events).length || !Object.keys(codes.grips).length) refuse("desk-model.form", "no events or grips in the module");
  return { apps, snaps: numbered.map(([name]) => byName.get(name)), layouts: rows, codes };
}
