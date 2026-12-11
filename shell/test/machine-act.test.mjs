// machine-act.mjs holds MachineAct's proved rules for every input in range (and a margin past it).
import assert from "node:assert/strict";
import test from "node:test";
import { judgeAct, machineAct, roleOf } from "../machine-act.mjs";

const R = Array.from({ length: 12 }, (_, i) => i), P = [0, 1, 2, 3, 9], F = [0, 1, 2, 9];
const every = (fn) => { for (const r of R) for (const p of P) for (const f of F) fn(r, p, f); };

test("the person's acts go; an unknown verb is refused for anyone; an agent may always look", () => every((r, p, f) => {
  for (const v of [0, 1, 2, 3, 4]) assert.equal(machineAct(0, v, r, p, f), 0);
  for (const v of [5, 9, 200]) { assert.equal(machineAct(0, v, r, p, f), 2); assert.equal(machineAct(1, v, r, p, f), 2); }
  assert.equal(machineAct(1, 0, r, p, f), 0);
}));

test("an agent never points, types or keys into a password field, whatever else holds", () => every((r, p, f) => {
  for (const v of [1, 2, 3]) assert.equal(machineAct(1, v, 3, p, f), 2);
}));

test("an agent's run goes only when it writes in the home folder; anything else asks", () => every((r, p, f) => {
  assert.equal(machineAct(1, 4, r, p, f), p === 1 ? 0 : 1);
}));

test("an agent aims only by the current screen; asks on what it cannot name and before typing into a terminal", () => every((r, p, f) => {
  for (const v of [1, 2, 3]) {
    const got = machineAct(1, v, r, p, f);
    if (r === 3) continue;
    if (f !== 1) assert.equal(got, 3, "a look that is not current must be taken again");
    else if (r === 0 || r >= 6) assert.equal(got, 1);
    else if (r === 4) assert.equal(got, v === 1 ? 0 : 1, "pointing at a terminal goes; typing or keying asks");
    else assert.equal(got, 0, "a named ordinary widget goes");
  }
}));

test("in words, with AT-SPI's role names", () => {
  assert.equal(roleOf("password text"), 3);
  assert.equal(roleOf("Push Button"), 2);
  assert.equal(roleOf("frame"), 0);
  assert.equal(judgeAct({ verb: "type", role: "password text", fresh: true }), "refuse");
  assert.equal(judgeAct({ verb: "point", role: "push button", fresh: true }), "go");
  assert.equal(judgeAct({ verb: "point", role: "push button", fresh: false }), "look again");
  assert.equal(judgeAct({ verb: "type", role: "terminal", fresh: true }), "ask");
  assert.equal(judgeAct({ verb: "run", path: 2 }), "ask");
  assert.equal(judgeAct({ verb: "run", path: 1 }), "go");
  assert.equal(judgeAct({ verb: "launch" }), "refuse");
  assert.equal(judgeAct({ who: "person", verb: "type", role: "password text" }), "go");
});
