// The boot page (shell/boot.mjs bootPage) as a projection of its model, ui/app/src/BootPage.lex.tex (UI-12, UI-13):
// the words and codes the page carries are the model's (ui-surfaces.mjs, written by ui-sync.mjs), every answer comes
// from the ui kernel's boot word, and the screen boot.mjs draws is the model's view of the state it holds, which a
// host keeping its own phase is caught failing.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { BOOT_CODES, BOOT_SAYS } from "../ui-surfaces.mjs";
import { readBootPage } from "../boot-page-read.mjs";
import { openBoot } from "../desk-kernel.mjs";
import { bootPage, bootSay, readBootAnswer } from "../boot.mjs";

const shell = new URL("../", import.meta.url);
const model = await readFile(new URL("../ui/app/src/BootPage.lex.tex", shell), "utf8");
const ask = openBoot({ bytes: async (path) => new Uint8Array(await readFile(new URL(path, shell))) });
const { on: ON, phase: PHASE, do: DO } = BOOT_CODES;
const answer = async (events) => {
  let state = "", last = null;
  for (const [kind, a = 0] of events) { last = readBootAnswer(await ask(state ? `${kind} ${a} ${state}` : `${kind} ${a}`)); state = last.state; }
  return last;
};

test("the words and codes boot.mjs carries are the model's", () => {
  const read = readBootPage(model);
  assert.deepEqual([...BOOT_SAYS], read.says);
  assert.deepEqual(JSON.parse(JSON.stringify(BOOT_CODES)), read.codes);
});

test("the boot word answers what the model's theorems state", async () => {
  // a_link_that_names_no_machine_fetches_nothing_and_says_why
  const unnamed = await answer([[ON.asked, 0]]);
  assert.deepEqual([unnamed.view.phase, unnamed.view.effect], [PHASE.failed, 0]);
  assert.match(bootSay(unnamed.view.why), /^machine\.name: no machine/);
  // a_named_machine_is_fetched_then_started; a_catalog_of_machines_is_never_started
  assert.equal((await answer([[ON.asked, 1]])).view.effect, DO.fetch);
  assert.equal((await answer([[ON.asked, 1], [ON.fetched, 0]])).view.effect, DO.start);
  const catalog = await answer([[ON.asked, 1], [ON.fetched, 1]]);
  assert.deepEqual([catalog.view.phase, catalog.view.effect], [PHASE.failed, 0]);
  assert.match(bootSay(catalog.view.why), /^machine\.record: /);
  // the_first_frame_shows_the_splash_and_the_prompt_ends_the_boot; a_prompt_before_the_splash_is_not_the_end_of_the_boot
  assert.equal((await answer([[ON.asked, 1], [ON.fetched, 0], [ON.frame]])).view.phase, PHASE.splash);
  assert.equal((await answer([[ON.asked, 1], [ON.fetched, 0], [ON.frame], [ON.prompt]])).view.phase, PHASE.booted);
  assert.equal((await answer([[ON.asked, 1], [ON.fetched, 0], [ON.prompt]])).view.phase, PHASE.fetching);
  // a_failed_boot_stays_failed_and_keeps_its_reason
  const failed = await answer([[ON.asked, 0], [ON.frame], [ON.prompt], [ON.failed]]);
  assert.deepEqual([failed.view.phase, failed.view.why], [PHASE.failed, unnamed.view.why]);
  assert.match(await ask("1 2 3"), /^refused: ask boot with its numbers$/);
});

test("an ask is fast enough for a frame", async () => {
  const times = [];
  for (let i = 0; i < 200; i++) {
    const t = performance.now();
    await ask(`${ON.frame} ${i + 1} ${PHASE.fetching} 0 ${DO.start}`);
    times.push(performance.now() - t);
  }
  times.sort((a, b) => a - b);
  const at = (q) => times[Math.floor(q * (times.length - 1))];
  console.log(`boot ask, uncached: median ${at(0.5).toFixed(2)} ms, p95 ${at(0.95).toFixed(2)} ms, max ${at(1).toFixed(2)} ms`);
  assert.ok(at(0.5) < 50);
});

// A page with nothing but what boot.mjs touches, and a machine whose frames and console the test drives.
function fakePage({ machine = "blake3:" + "a".repeat(64), catalog = false } = {}) {
  const nodes = { state: { textContent: "" }, screen: {} };
  const driven = { onFrame: null, output: null, stopped: 0 };
  const machines = {
    fetchAcross: () => async () => new Uint8Array(),
    fetchMachine: async () => (catalog ? { catalog: true } : { record: {} }),
    startMachine: async () => ({ output: (fn) => { driven.output = fn; }, display: {}, stop: () => { driven.stopped++; } }),
  };
  const display = (canvas, source, { onFrame }) => { driven.onFrame = onFrame; return { stop: () => { driven.stopped++; } }; };
  const page = { $: (id) => nodes[id], hash: new URLSearchParams(machine ? `machine=${machine}` : ""), base: "http://localhost/boot.html", fetchJSON: async () => null, machines, display, ask, shown: {} };
  return { page, nodes, driven };
}

/** The screen equals view(state): the status line and window.boot's phase and error are what the model's view says. */
async function screenIsTheView(start) {
  const { page, nodes, driven } = fakePage();
  const host = start(page);
  await host.settled();
  // The console reaches the login prompt before the machine has drawn a frame; then the first frames are drawn.
  driven.output("Debian GNU/Linux 13 hologram tty1\n\nhologram login: ");
  await host.settled();
  driven.onFrame(); driven.onFrame();
  await host.settled();
  const { view } = readBootAnswer(await ask(`${ON.look} 0 ${host.state().state}`));
  const screen = { phase: page.shown.phase, status: nodes.state.textContent, error: page.shown.error };
  const wanted = { phase: Object.keys(PHASE).find((k) => PHASE[k] === view.phase), status: bootSay(view.say, { name: page.shown.machine.slice(0, 19) }), error: null };
  assert.deepEqual(screen, wanted, "the screen is not the model's view of the state the host holds");
  // What those steps left: a prompt before the splash is not the end of the boot; the splash is shown.
  assert.deepEqual([view.phase, page.shown.frames], [PHASE.splash, 2]);
}

test("the screen boot.mjs draws is view(state)", () => screenIsTheView(bootPage));

test("a link that names no machine and a catalog are refused by the model, and said", async () => {
  for (const [options, code] of [[{ machine: "" }, /^machine\.name: /], [{ catalog: true }, /^machine\.record: /]]) {
    const { page, nodes, driven } = fakePage(options);
    const host = bootPage(page);
    await host.settled();
    assert.equal(page.shown.phase, "failed");
    assert.match(page.shown.error, code);
    assert.equal(nodes.state.textContent, bootSay(BOOT_SAYS.indexOf("The machine did not start. {error}") + 1, { error: page.shown.error }));
    assert.equal(driven.output, null, "the machine is not started");
  }
});

test("a host that keeps its own phase is caught: its screen is not view(state)", async () => {
  // The planted defect: boot.mjs with the page's phase outside the model, set by the host when the console ends in
  // the login prompt and when a frame is drawn, as the page did before it was a host: a prompt before the splash
  // ends its boot.
  const source = await readFile(new URL("boot.mjs", shell), "utf8");
  const drawn = "shown.phase = PHASES[view.phase];";
  const prompt = "if (/login: $/.test(shown.console)) once(ON.prompt);";
  assert.ok(source.includes(drawn) && source.includes(prompt), "boot.mjs draws the model's phase");
  const planted = source.replace(drawn, "shown.phase = ownPhase;").replace("let chain = Promise.resolve();", "let chain = Promise.resolve();\n  let ownPhase = \"fetching\";")
    .replace(prompt, "if (/login: $/.test(shown.console)) { ownPhase = \"booted\"; once(ON.prompt); }")
    .replace("{ onFrame: () => { shown.frames++; once(ON.frame); } }", "{ onFrame: () => { shown.frames++; if (ownPhase === \"fetching\") ownPhase = \"splash\"; once(ON.frame); } }")
    .replace(/from "\.\/([^"]+)"/g, (_, file) => `from ${JSON.stringify(new URL(file, shell).href)}`);
  const dir = await mkdtemp(join(tmpdir(), "planted-boot-"));
  try {
    await writeFile(join(dir, "boot.mjs"), planted);
    const { bootPage: plantedPage } = await import(pathToFileURL(join(dir, "boot.mjs")).href);
    const caught = await screenIsTheView(plantedPage).then(() => null, (error) => error);
    assert.match(String(caught?.message), /the screen is not the model.s view/);
    console.log(`planted: ${caught.message.split("\n").filter((l) => /phase/.test(l)).map((l) => l.trim()).join(" ")}`);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
