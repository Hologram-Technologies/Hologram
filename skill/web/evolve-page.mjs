// The slice's page host: it draws nothing. The page is drawn by view/src/browser.js and view/src/index.js, generated
// with js-std from skill/view/src/Main.lex.tex; this file starts that generated app, tells it what the model answered
// over named channels, and carries the app's clicks (channel q-act) to evolve.mjs. It decides nothing, and has no
// conditional: the model's κ comes from the address (#<cid>), every block is read from the content-addressed store
// and checked against its κ, and after every step the page asks the model again what to show. Nothing reloads.
import * as E from "./evolve.mjs";
import { start } from "./view/src/browser.js";

// In-page channels the generated app's runner opens through its host: delivery is at once, so what a step shows is
// on the page when the step's promise settles.
const CHANNELS = ["q-model", "q-checker", "q-vectors", "q-view", "q-log", "q-act"];
const rooms = new Map(CHANNELS.map((name) => [name, []]));
class LocalChannel {
  constructor(name) { this.name = name; this.onmessage = () => {}; rooms.get(name).push(this); }
  postMessage(data) { for (const peer of rooms.get(this.name)) peer.onmessage({ data }); }
  close() {}
}
const hub = Object.fromEntries(CHANNELS.map((name) => [name, new LocalChannel(name)]));
const say = (name, text) => hub[name].postMessage(new TextEncoder().encode(String(text)));
const app = start(document.getElementById("app"), {
  console, BroadcastChannel: LocalChannel, parent: null,
  addEventListener: (...a) => window.addEventListener(...a), removeEventListener: (...a) => window.removeEventListener(...a),
});
const TABLE = [5, 1, 2, 3, 4, 5, 2, 1, 30, 2, 31, 32];
const OPEN21 = { words: [10, 21], calls: [1, 1, 21] }, OPEN22 = { words: [10, 22], calls: [1, 1, 22] };
const RULES = (rt, min) => `${rt.state.slice(0, 8).join(" ")} ${min} 0 0 0 0`;
const SKILL = (rt, skill) => `${rt.state.slice(0, 8).join(" ")} ${rt.state[8]} ${TABLE.join(" ")} ${skill}`;

const index = await (await fetch("store/index.json")).json();
const store = E.memoryStore(await Promise.all(index.blocks.map(async (cid) => [cid, new Uint8Array(await (await fetch(`store/${cid}`)).arrayBuffer())])));
const keys = await E.makeKeys();
const live = { rt: null, earlier: null, opened: 0, loadedAt: performance.timeOrigin };

const log = (text) => say("q-log", text);
async function show(cid) {
  const rt = await E.openModel(store, cid);
  live.earlier = live.rt; live.rt = rt; live.opened += 1;
  const view = await E.view(rt);
  say("q-checker", rt.checkerCid); say("q-vectors", `${rt.vectors} replayed`); say("q-view", view); say("q-model", cid);
  history.replaceState(null, "", `#${cid}`);
  return cid;
}
const stepped = async (result) => { log(result.message); await show(result.cid); return result.message; };
const q = (op, payload, prev = live.rt.cid) => E.sign(store, keys.q, E.ROLE.q, prev, op, payload);
const person = (op, payload) => E.sign(store, keys.person, E.ROLE.person, live.rt.cid, op, payload);

const TASKS = [OPEN21, OPEN22, { words: [10, 23], calls: [1, 1, 23] }];
const verifier = (op, payload) => E.sign(store, keys.verifier, E.ROLE.verifier, live.rt.cid, op, payload);

const acts = {
  auto: async () => {
    const said = [];
    for (const task of TASKS) {
      const turn = await E.cycle(store, keys, live.rt, task, TABLE);
      log(`task ${task.words.join(" ")}: verifier records: ${turn.recorded}; Q proposes: ${turn.proposed}; the model tightens: ${turn.tightened}`);
      said.push(turn.proposed);
      await show(turn.cid);
    }
    return said.join(" | ");
  },
  tightenByVerifier: async () => stepped(await E.tighten(store, keys, live.rt, await verifier(12, ""))),
  loosenByVerifier: async () => stepped(await E.apply(store, keys, live.rt, await verifier(7, RULES(live.rt, 1)))),
  tasks: async () => {
    await stepped(await E.recordTask(store, keys, live.rt, await person(10, E.taskRecord(OPEN21))));
    return stepped(await E.recordTask(store, keys, live.rt, await person(10, E.taskRecord(OPEN22))));
  },
  recordByQ: async () => stepped(await E.recordTask(store, keys, live.rt, await q(10, E.taskRecord({ words: [10, 21], calls: [1, 1, 99] })))),
  propose: async () => {
    const skill = await E.learn(live.rt, OPEN21, OPEN22, TABLE);
    log(`Q learned: ${skill}`);
    return stepped(await E.apply(store, keys, live.rt, await q(7, SKILL(live.rt, skill))));
  },
  run: async () => {
    const ran = await E.run(store, keys, live.rt, await verifier(8, E.runPayload(0, [10, 23])));
    log(`skill ran with no model: calls ${ran.outcome.slice(1).join(" ")}; the verifier recorded it`);
    await show(ran.cid);
    return ran.outcome.join(" ");
  },
  runByQ: async () => {
    const ran = await E.run(store, keys, live.rt, await q(8, E.runPayload(0, [10, 23])));
    log(`skill ran: calls ${ran.outcome.slice(1).join(" ")}; Q's own record did not enter the exam`);
    await show(ran.cid);
    return ran.outcome.join(" ");
  },
  undoQ: async () => stepped(await E.undo(store, keys, live.rt, await q(9, ""))),
  ruleByPerson: async () => stepped(await E.apply(store, keys, live.rt, await person(7, RULES(live.rt, 3)))),
  undoByPerson: async () => stepped(await E.undo(store, keys, live.rt, await person(9, ""))),
  ruleByQ: async () => stepped(await E.apply(store, keys, live.rt, await q(7, RULES(live.rt, live.rt.state[8] + 1)))),
  failExam: async () => stepped(await E.apply(store, keys, live.rt, await q(7, SKILL(live.rt, "2 0 10 1 0 1 1 1 0 21")))),
  forged: async () => stepped(await E.apply(store, keys, live.rt, await E.sign(store, keys.q, E.ROLE.person, live.rt.cid, 7, RULES(live.rt, 3)))),
  stale: async () => stepped(await E.apply(store, keys, live.rt, await q(7, RULES(live.rt, 2), live.earlier.cid))),
};
// Acts run one at a time, each against the model the one before it left: a burst of clicks never forks the model.
let queue = Promise.resolve();
const serial = (name) => { const run = queue.then(() => acts[name]()); queue = run.then(() => {}, () => {}); return run; };
const act = (name) => serial(name).then((answer) => answer, (error) => { log(`refused: ${error.message}`); return `refused: ${error.message}`; });
hub["q-act"].onmessage = (e) => act(new TextDecoder().decode(e.data));

window.evolve = { store, live, act, index, show, app };
await show(location.hash.slice(1)).then((cid) => log(`opened ${cid} by its κ`), (error) => log(`refused at open: ${error.message}`));
