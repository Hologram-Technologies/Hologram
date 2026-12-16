// The kept word (HK-119), as the shell runs it (the pinned agent kernel), held to a reference written again here by
// hand and sharing no code with the kernel, on every request it takes; then walked as the chat page walks it: what
// becomes of a person's messages while no model may answer them. The page (agents.mjs, kept) carries the answer out
// and decides nothing, so these walks are the page's behaviour; self-edit.browser.test.mjs sees the card itself.
import assert from "node:assert/strict";
import test from "node:test";
import { json, kernels } from "./helpers.mjs";

const spec = await json("./specs/kept.json");
const EVENT = ["message", "grant", "sent", "failed"], ANSWER = ["nomodel", "skill", "caller", "granted", "ask", "wait"];
const CARD = ["none", "up"], PHASE = ["idle", "sending", "failed"], MOST = 8;

/** The kept word, written again: the act, and the card, phase and count that follow. */
function reference(event, answer, card, phase, count) {
  const same = (act) => [act, card, phase, count];
  if (event === "message" && ["nomodel", "skill", "caller"].includes(answer)) return same("pass");
  if (card === "none" && (count > 0 || phase !== "idle")) return same("report"); // a state no run of events gives: said, nothing changes
  if (event === "message") {
    if (card === "none") return answer === "granted" ? same("pass") : answer === "ask" ? ["show", "up", "idle", 1] : same("report");
    if (count === MOST) return same("full");
    if (phase === "failed") return ["report", card, phase, count + 1];
    return answer === "granted" && phase === "idle" ? ["send", card, "sending", count + 1] : ["keep", card, phase, count + 1];
  }
  if (event === "grant") {
    if (card === "none") return same("pass");
    return answer === "granted" && phase !== "sending" && count > 0 ? ["send", card, "sending", count] : same("keep");
  }
  if (event === "sent") {
    if (phase !== "sending" || count === 0) return same("report");
    return count === 1 ? ["clear", "none", "idle", 0] : ["send", card, "sending", count - 1];
  }
  return ["report", card, phase === "sending" ? "failed" : phase, count];
}

const ask = async (event, answer, s) => {
  const [act, card, phase, count] = String(await kernels.kept.decide(`${event} ${answer} ${s.card} ${s.phase} ${s.count}`)).split(" ");
  return { act, card, phase, count: Number(count) };
};
const START = { card: "none", phase: "idle", count: 0 };

test("kept: the pinned kernel answers every request as the reference does", async () => {
  let asked = 0;
  for (const event of EVENT) for (const answer of ANSWER) for (const card of CARD) for (const phase of PHASE) for (let count = 0; count <= MOST; count++) {
    const line = `${event} ${answer} ${card} ${phase} ${count}`;
    assert.equal(await kernels.kept.decide(line), reference(event, answer, card, phase, count).join(" "), line);
    asked++;
  }
  assert.equal(asked, 1296);
});

test("kept: the examples the model states are the kernel's answers, and a request that is not five fields is invalid", async () => {
  for (const v of spec.vectors) assert.equal(await kernels.kept.decide(v.request), v.response, JSON.stringify(v.request));
  for (const bad of ["", "message ask none idle", "message ask none idle 9", "message ask none idle 0 0", "press ask none idle 0", "message  ask none idle 0", "message ask none idle 00"]) {
    assert.equal(await kernels.kept.decide(bad), "invalid", JSON.stringify(bad));
  }
});

test("kept: three messages with no model are kept behind one card and go in the order they came once it is granted", async () => {
  const kept = [], sent = [];
  let s = START, shows = 0;
  for (const m of ["first", "second", "third"]) {
    const a = await ask("message", s.card === "up" ? "wait" : "ask", s);
    if (a.act === "show") shows++;
    assert.ok(["show", "keep"].includes(a.act), `${m}: ${a.act}`);
    kept.push(m);
    s = a;
  }
  assert.deepEqual([shows, s.card, s.phase, s.count], [1, "up", "idle", 3], "one card, three kept");
  let a = await ask("grant", "granted", s);
  while (a.act === "send") { sent.push(kept[0]); s = a; a = await ask("sent", "granted", s); kept.shift(); }
  assert.equal(a.act, "clear");
  assert.deepEqual(sent, ["first", "second", "third"], "each sent once, in order");
  assert.deepEqual([a.card, a.phase, a.count, kept.length], ["none", "idle", 0, 0], "the card comes down only when nothing is kept");
});

test("kept: a send that fails keeps every message, says so, and the next press sends the first again", async () => {
  let s = await ask("message", "ask", START);
  s = await ask("message", "wait", s);
  s = await ask("grant", "granted", s);
  assert.deepEqual([s.act, s.phase, s.count], ["send", "sending", 2]);
  const failed = await ask("failed", "granted", s);
  assert.deepEqual([failed.act, failed.card, failed.phase, failed.count], ["report", "up", "failed", 2], "nothing dropped");
  const more = await ask("message", "granted", failed);
  assert.deepEqual([more.act, more.count], ["report", 3], "a message arriving meanwhile is kept and counted");
  const again = await ask("grant", "granted", more);
  assert.deepEqual([again.act, again.phase, again.count], ["send", "sending", 3], "the way out of failed");
});

test("kept: a grant with no card sends nothing and changes nothing", async () => {
  for (const answer of ANSWER) {
    const a = await ask("grant", answer, START);
    assert.deepEqual([a.act, a.card, a.phase, a.count], ["pass", "none", "idle", 0], answer);
  }
});

test("kept: a caller that thinks for itself, a kept skill's request and a tool call are never shown the card", async () => {
  for (const answer of ["nomodel", "skill", "caller"]) for (const card of CARD) for (const phase of PHASE) for (const count of [0, 1, MOST]) {
    const s = { card, phase, count }, a = await ask("message", answer, s);
    assert.deepEqual([a.act, a.card, a.phase, a.count], ["pass", card, phase, count], `${answer} ${card} ${phase} ${count}`);
  }
});

test("kept: the ninth message is refused by name and nothing kept is lost", async () => {
  let s = await ask("message", "ask", START);
  for (let n = 2; n <= MOST; n++) s = await ask("message", "wait", s);
  assert.equal(s.count, MOST);
  const ninth = await ask("message", "wait", s);
  assert.deepEqual([ninth.act, ninth.card, ninth.phase, ninth.count], ["full", "up", "idle", MOST]);
});

test("kept: an event the state cannot take is reported and changes nothing", async () => {
  for (const [event, s] of [["sent", START], ["failed", START], ["sent", { card: "up", phase: "idle", count: 2 }], ["failed", { card: "up", phase: "idle", count: 2 }], ["sent", { card: "up", phase: "failed", count: 1 }]]) {
    const a = await ask(event, "granted", s);
    assert.deepEqual([a.act, a.card, a.phase, a.count], ["report", s.card, s.phase, s.count], `${event} ${JSON.stringify(s)}`);
  }
});

test("kept: each way the card says no has a name, a sentence and an example answered with exactly its text", async () => {
  assert.deepEqual(spec.failures.map((f) => f.id), ["HK-1191", "HK-1192", "HK-1193"]);
  for (const f of spec.failures) {
    assert.ok(f.statement.length > 40, `${f.id} has no sentence`);
    const example = spec.vectors.find((v) => v.response === f.answer);
    assert.ok(example, `${f.id} answers no example`);
    assert.equal(await kernels.kept.decide(example.request), f.answer, f.id);
  }
});
