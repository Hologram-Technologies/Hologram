// What a component may hold, carry and look like is the model's (model/foundation/interface/app/src/SurfaceRules.lex.tex).
// surface.mjs carries each rule as its complete list of answers. Here its names and digits are held to the model's own
// text: the theorems of SurfaceHoldAnswers, SurfaceCarryAnswers and SurfaceLookAnswers state exactly these bytes, and
// `prism-code check` proves them. The step no theorem covers is the page's: a name to its number, and a question to its
// digit. So every question is asked here through checkSurface and checkFields, unknown names included.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ANSWERS, CATALOG, SLOTS, VARIANTS, checkFields, checkSurface } from "../surface.mjs";

const model = (name) => readFile(new URL(`../../../model/foundation/interface/app/src/${name}.lex.tex`, import.meta.url), "utf8");
const E = (id, parent, slot, text = "", variant = "", action = "") => ({ id, parent, slot, text, variant, action });
const said = (f) => { try { f(); return "ok"; } catch (error) { if (!error.code) throw error; return error.code; } };
/** The answer the list's digits give, found by counting through the questions in order, not by the page's arithmetic. */
function* questions(list) {
  const [head, digits] = list.split("\n"), last = head.split(" ").map(Number);
  assert.equal(digits.length, last.reduce((n, l) => n * (l + 1), 1), "one digit a question");
  const at = last.map(() => 0);
  for (const digit of digits) {
    yield [at.slice(), digit === "1"];
    for (let i = at.length - 1; i >= 0 && ++at[i] > last[i]; i -= 1) at[i] = 0;
  }
}
const slotOf = (n) => SLOTS[n] ?? "marquee", variantOf = (n) => VARIANTS[n] ?? "loud";

test("the names and the answers are the model's, byte for byte", async () => {
  const rules = await model("SurfaceRules");
  const names = (what) => [...rules.match(new RegExp(`name: ${what},[\\s\\S]*?\\n  body: (.*)`))[1].matchAll(/\(cons "([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(SLOTS, ["", ...names("slotNames")]);
  assert.deepEqual(VARIANTS, names("variantNames"));
  for (const [kind, module] of [["hold", "SurfaceHoldAnswers"], ["carry", "SurfaceCarryAnswers"], ["look", "SurfaceLookAnswers"]]) {
    const [, hex] = (await model(module)).match(new RegExp(`name: the_${kind}_list_is_every_answer,[\\s\\S]*?= 0x([0-9a-f]+)\\)`));
    assert.equal(ANSWERS[kind], Buffer.from(hex, "hex").toString("latin1"), `run the model's ${module} again`);
  }
  // Each name's number in the model is its place here, so a list is asked about the component the model means.
  // takesKids and variantKnown in SurfaceRules.lex.tex use ranges of numbers. If you insert, move or remove a
  // component or variant number, read both again.
  // takesKids says yes for: page to card-header (1 to 5), card-content to list-item (8 to 11), form and label (13, 14),
  // select (16), stat (19), alert (22), empty (25).
  // variantKnown says yes for no variant on every component, and for:
  // card: default, muted (1, 2);
  // button: default (1), destructive to brand (3 to 8);
  // input: text to search (9 to 13);
  // badge: default (1), destructive to brand (3 to 8), success, chip (14, 15);
  // stat: default (1), destructive (3), brand (8), success (14);
  // alert: default (1), destructive (3), success (14).
  // A wrong range changes an answer, and then the proof of the answer list fails. That guard is lost if someone
  // regenerates the list without reading what changed in it.
  const camel = (s) => s.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join("");
  const number = (name) => Number(rules.match(new RegExp(`name: ${name},\\n  parameters: \\[\\],\\n  result: Nat,\\n  body: (\\d+)`))[1]);
  for (const [i, slot] of SLOTS.entries()) if (i > 0) assert.equal(number(`slot${camel(slot)}`), i, slot);
  for (const [i, variant] of VARIANTS.entries()) assert.equal(number(`variant${variant ? camel(variant) : "None"}`), i, variant);
  assert.deepEqual(Object.keys(CATALOG), SLOTS.slice(1), "every component the model names is drawn, and no other");
});

test("every question of the three lists gets its own digit from the page", () => {
  for (const [[parent, child], yes] of questions(ANSWERS.hold)) {
    const root = parent === 0;
    // The parent is not itself judged where it stands: an option, say, is no root. So only a refusal of the child counts.
    const stands = root || said(() => checkSurface([E("p", "", slotOf(parent))])) === "ok";
    const under = stands ? [] : [E("s", "", "select")];
    const list = root ? [E("c", "", slotOf(child))] : [...under, E("p", under.length ? "s" : "", slotOf(parent)), E("c", "p", slotOf(child))];
    assert.equal(said(() => checkSurface(list)) === "ok", yes, `${slotOf(parent) || "the root"} > ${slotOf(child)}`);
  }
  for (const [[slot, text, action], yes] of questions(ANSWERS.carry)) assert.equal(said(() => checkFields(E("a", "", slotOf(slot), text ? "x" : "", "", action ? "go" : ""), 0)) === "ok", yes, `${slotOf(slot)} ${text} ${action}`);
  for (const [[slot, variant], yes] of questions(ANSWERS.look)) assert.equal(said(() => checkFields(E("a", "", slotOf(slot), "", variantOf(variant)), 0)) === "ok", yes, `${slotOf(slot)} ${variantOf(variant)}`);
});

test("a name the model does not have is refused as one, whatever JavaScript knows by that name", () => {
  for (const name of ["marquee", "constructor", "toString", "__proto__", "", "Page"]) {
    assert.equal(said(() => checkSurface([E("a", "", name)])), "surface.slot", name);
    assert.equal(said(() => checkSurface([E("r", "", "page"), E("a", "r", name)])), "surface.slot", name);
    assert.equal(said(() => checkFields(E("a", "", name), 0)), "surface.slot", name);
  }
  for (const name of ["loud", "constructor", "Default"]) assert.equal(said(() => checkFields(E("a", "", "button", "Go", name), 0)), "surface.variant", name);
});
