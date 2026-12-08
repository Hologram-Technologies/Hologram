// The run page (shell/electron/run-page.mjs runPage) as a projection of its model, ui/app/src/RunPage.lex.tex (UI-14,
// UI-15): the words and codes the page carries are the model's (ui-surfaces.mjs, written by ui-sync.mjs), every
// answer comes from the ui kernel's run word, and the screen run-page.mjs draws is the model's view of the state it
// holds, which a host keeping its own note of the grant is caught failing.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { RUN_CODES, RUN_SAYS } from "../ui-surfaces.mjs";
import { readRunPage } from "../run-page-read.mjs";
import { openRun } from "../desk-kernel.mjs";
import { readAnswer } from "../page-word.mjs";
import { runPage, runSay, runView } from "../electron/run-page.mjs";

const shell = new URL("../", import.meta.url);
const model = await readFile(new URL("../ui/app/src/RunPage.lex.tex", shell), "utf8");
const ask = openRun({ bytes: async (path) => new Uint8Array(await readFile(new URL(path, shell))) });
const { on: ON, phase: PHASE, do: DO } = RUN_CODES;
const read = async (line) => { const { state, view } = readAnswer("run", RUN_CODES, await ask(line)); return { state, view: runView(view) }; };
const answer = async (events) => {
  let state = "", last = null;
  for (const [kind, a = 0, b = 0] of events) { last = await read(state ? `${kind} ${a} ${b} ${state}` : `${kind} ${a} ${b}`); state = last.state; }
  return last;
};
const LABEL = `#blake3:${"b".repeat(64)}`;

test("the words and codes run-page.mjs carries are the model's", () => {
  const words = readRunPage(model);
  assert.deepEqual([...RUN_SAYS], words.says);
  assert.deepEqual(JSON.parse(JSON.stringify(RUN_CODES)), words.codes);
});

test("the run word answers what the model's theorems state", async () => {
  // a_link_that_names_no_app_opens_nothing_and_says_so; a_named_app_is_opened
  const none = await answer([[ON.asked, 0]]);
  assert.deepEqual([none.view.phase, none.view.effect, runSay(none.view.say)], [PHASE.refused, 0, "This link names no app: run.html#blake3:<64 hex digits>"]);
  assert.equal((await answer([[ON.asked, 1]])).view.effect, DO.open);
  // an_app_pulled_from_the_registry_says_so_and_one_kept_says_so; the_minimal_grant_is_said_only_for_an_open_app
  const pulled = await answer([[ON.asked, 1], [ON.opened, 1, 1]]);
  assert.deepEqual([runSay(pulled.view.say, { ms: 9 }), runSay(pulled.view.noteSay)], ["Pulled from the registry and opened in 9 ms", " · minimal grant"]);
  assert.match(runSay((await answer([[ON.asked, 1], [ON.opened, 0, 0]])).view.say, { ms: 9 }), /^Opened from this browser's store/);
  assert.equal((await answer([[ON.asked, 1], [ON.opened, 0, 1], [ON.ended]])).view.noteSay, 0);
  // an_app_ends_only_once_it_is_open; a_refusal_keeps_its_reason
  assert.equal((await answer([[ON.asked, 1], [ON.ended]])).view.phase, PHASE.wait);
  assert.equal(runSay((await answer([[ON.asked, 0], [ON.failed]])).view.say), runSay(none.view.say));
  assert.match(await ask("1 2"), /^refused: ask run with its numbers$/);
});

test("an ask is fast enough for a click", async () => {
  const times = [];
  for (let i = 0; i < 200; i++) {
    const t = performance.now();
    await ask(`${ON.opened} ${i + 1} 1 ${PHASE.wait} 0 0 0 ${DO.open}`);
    times.push(performance.now() - t);
  }
  times.sort((a, b) => a - b);
  const at = (q) => times[Math.floor(q * (times.length - 1))];
  console.log(`run ask, uncached: median ${at(0.5).toFixed(2)} ms, p95 ${at(0.95).toFixed(2)} ms, max ${at(1).toFixed(2)} ms`);
  assert.ok(at(0.5) < 50);
});

// An app that opens with a minimal grant, pulled from the registry, and ends with the exit code the test gives.
function fakeApp() {
  let end;
  const run = { minimal: true, exit: new Promise((done) => { end = done; }) };
  return { openApp: async () => ({ run, pulled: true, ms: 41.6 }), end };
}

/** The screen equals view(state): the status line and its state are what the model's view says. */
async function screenIsTheView(start) {
  const status = { textContent: "", dataset: {} };
  const app = fakeApp();
  const host = start({ status, link: LABEL, openApp: app.openApp, ask });
  await new Promise((done) => setTimeout(done, 50));
  app.end(0);
  await host.settled();
  const { view } = await read(`${ON.look} 0 0 ${host.state().state}`);
  const screen = { text: status.textContent, state: status.dataset.state };
  const wanted = { text: runSay(view.say, { code: 0 }) + runSay(view.noteSay), state: Object.keys(PHASE).find((k) => PHASE[k] === view.phase) };
  assert.deepEqual(screen, wanted, "the screen is not the model's view of the state the host holds");
  assert.equal(view.phase, PHASE.ended);
}

test("the screen run-page.mjs draws is view(state)", () => screenIsTheView(runPage));

test("a link that names no app is refused by the model, and nothing is opened", async () => {
  const status = { textContent: "", dataset: {} };
  let opened = 0;
  const host = runPage({ status, link: "#nothing", openApp: async () => { opened++; }, ask });
  await host.settled();
  assert.deepEqual([status.dataset.state, status.textContent, opened], ["refused", RUN_SAYS[6], 0]);
});

test("a host that keeps its own note of the grant is caught: its screen is not view(state)", async () => {
  // The planted defect: run-page.mjs with the minimal grant's note outside the model, set when the app opens and
  // drawn after it ended, as a page that remembers it would.
  const source = await readFile(new URL("electron/run-page.mjs", shell), "utf8");
  const drawn = "status.textContent = runSay(view.say, fill) + runSay(view.noteSay);";
  const opened = "await words.send(ON.opened, pulled ? 1 : 0, run.minimal ? 1 : 0);";
  assert.ok(source.includes(drawn) && source.includes(opened), "run-page.mjs draws the model's note");
  const planted = source.replace(drawn, "status.textContent = runSay(view.say, fill) + (ownMinimal ? \" · minimal grant\" : \"\");")
    .replace("const fill = {", "let ownMinimal = false;\n  const fill = {").replace(opened, `ownMinimal = Boolean(run.minimal);\n      ${opened}`)
    .replace(/from "(\.\.?\/[^"]+)"/g, (_, file) => `from ${JSON.stringify(new URL(file, new URL("electron/", shell)).href)}`);
  const dir = await mkdtemp(join(tmpdir(), "planted-run-"));
  try {
    await writeFile(join(dir, "run-page.mjs"), planted);
    const { runPage: plantedPage } = await import(pathToFileURL(join(dir, "run-page.mjs")).href);
    const caught = await screenIsTheView(plantedPage).then(() => null, (error) => error);
    assert.match(String(caught?.message), /the screen is not the model.s view/);
    console.log(`planted: ${caught.message.split("\n").filter((l) => /text/.test(l)).map((l) => l.trim()).join(" ")}`);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
