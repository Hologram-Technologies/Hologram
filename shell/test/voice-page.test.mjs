// The voice test page (shell/voice-demo.mjs voicePage) as a projection of its model, ui/app/src/VoicePage.lex.tex
// (UI-16, UI-17): the words and codes the page carries are the model's (ui-surfaces.mjs, written by ui-sync.mjs), every
// answer comes from the ui kernel's talk word, and the screen voice-demo.mjs draws is the model's view of the state it
// holds, which a host keeping its own Talk button is caught failing.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { TALK_CODES, TALK_SAYS } from "../ui-surfaces.mjs";
import { readVoicePage } from "../voice-page-read.mjs";
import { openTalk } from "../desk-kernel.mjs";
import { readAnswer } from "../page-word.mjs";
import { talkSay, talkView, voicePage } from "../voice-demo.mjs";

const shell = new URL("../", import.meta.url);
const model = await readFile(new URL("../ui/app/src/VoicePage.lex.tex", shell), "utf8");
const ask = openTalk({ bytes: async (path) => new Uint8Array(await readFile(new URL(path, shell))) });
const { on: ON, phase: PHASE, do: DO } = TALK_CODES;
const read = async (line) => { const { state, view } = readAnswer("talk", TALK_CODES, await ask(line)); return { state, view: talkView(view) }; };
const answer = async (events) => {
  let state = "", last = null;
  for (const [kind, a = 0] of events) { last = await read(state ? `${kind} ${a} ${state}` : `${kind} ${a}`); state = last.state; }
  return last;
};
const READY = [[ON.status], [ON.sized, 1], [ON.ready]];

test("the words and codes voice-demo.mjs carries are the model's", () => {
  const words = readVoicePage(model);
  assert.deepEqual([...TALK_SAYS], words.says);
  assert.deepEqual(JSON.parse(JSON.stringify(TALK_CODES)), words.codes);
});

test("the talk word answers what the model's theorems state", async () => {
  // a_language_model_still_downloading_fails_the_page_and_says_so
  const half = await answer([[ON.sized, 0]]);
  assert.equal(talkSay(half.view.status, { error: talkSay(half.view.why, { have: 100, size: 429 }) }), "Failed: the language model is still downloading (100 of 429 MB); reload when it is done");
  // talk_is_offered_only_when_the_voice_is_ready
  assert.deepEqual([(await answer([[ON.status], [ON.sized, 1]])).view.talkEnabled, (await answer(READY)).view.talkEnabled, (await answer([[ON.press]])).view.effect], [0, 1, 0]);
  // the_microphone_opens_only_when_the_voice_kernel_allows; a_press_while_talking_stops_and_the_button_says_so
  assert.equal((await answer([...READY, [ON.press]])).view.effect, DO.press);
  const denied = await answer([...READY, [ON.press], [ON.pressed, 0]]);
  assert.deepEqual([talkSay(denied.view.talk), talkSay(denied.view.line)], ["Talk", "the voice kernel did not open the microphone"]);
  const allowed = await answer([...READY, [ON.press], [ON.pressed, 1]]);
  assert.deepEqual([allowed.view.effect, talkSay(allowed.view.talk)], [DO.openMic, "Stop"]);
  assert.equal((await answer([...READY, [ON.press], [ON.pressed, 1], [ON.press]])).view.effect, DO.stop);
  // the_save_button_counts_its_recordings; an_empty_transcript_is_said_as_nothing_heard
  const two = await answer([...READY, [ON.kept], [ON.kept]]);
  assert.deepEqual([talkSay(two.view.save, { n: two.view.kept }), two.view.saveEnabled], ["Save 2 recordings", 1]);
  assert.equal(talkSay((await answer([...READY, [ON.heard, 1]])).view.line), "(nothing heard)");
  assert.match(await ask("1 2 3"), /^refused: ask talk with its numbers$/);
});

test("an ask is fast enough for a click", async () => {
  const times = [];
  for (let i = 0; i < 200; i++) {
    const t = performance.now();
    await ask(`${ON.kept} 0 ${PHASE.ready} 0 1 0 ${i + 1} 0 0`);
    times.push(performance.now() - t);
  }
  times.sort((a, b) => a - b);
  const at = (q) => times[Math.floor(q * (times.length - 1))];
  console.log(`talk ask, uncached: median ${at(0.5).toFixed(2)} ms, p95 ${at(0.95).toFixed(2)} ms, max ${at(1).toFixed(2)} ms`);
  assert.ok(at(0.5) < 50);
});

// A page with nothing but what voice-demo.mjs touches, and a voice loop whose answers the test gives.
function fakePage({ allow = "deny", whole = true } = {}) {
  const nodes = Object.fromEntries(["status", "talk", "save", "keep", "engines", "t-token", "t-stt", "t-audio", "state"].map((id) => [id, { id, textContent: "", disabled: true, checked: true }]));
  const log = [];
  const loop = { events: null, keep: null, pressed: 0, released: 0, mics: 0 };
  const parts = {
    $: (id) => nodes[id],
    body: { dataset: {} },
    line: (cls, text) => { const p = { cls, textContent: text }; log.push(p); return p; },
    openKernels: async () => ({}),
    sized: async () => ({ whole, have: whole ? 429 : 100, size: 429 }),
    openEngines: async (kernels, status) => { status("Loading the voice's models"); return { plan: { hears: "parakeet", stt: "gpu", threads: 1, voice: "pocket", tts: "gpu", ttsIn: "wasm", turn: "smart", llm: "qwen", loadMs: 1000, notes: [] } }; },
    openAudio: async () => ({ ctx: {}, audio: {} }),
    openVoice: async ({ keep, onEvent }) => { loop.events = onEvent; loop.keep = keep; return { press: async () => { loop.pressed++; return { answer: allow }; }, release: async () => { loop.released++; }, feed: () => {} }; },
    openMicrophone: async () => { loop.mics++; return { close: () => {} }; },
    ask,
  };
  return { parts, nodes, log, loop };
}

/** The screen equals view(state): the status line, the Talk and save buttons are what the model's view says. */
async function screenIsTheView(start) {
  const { parts, nodes, loop } = fakePage();
  const host = start(parts);
  await host.settled();
  // A press the voice kernel refuses, then a recording kept and a transcript heard empty.
  await nodes.talk.onclick();
  loop.keep.save({ label: "blake3:x", heard: "" });
  loop.events({ type: "transcript", text: "", ms: 12 });
  await host.settled();
  const { view } = await read(`${ON.look} 0 ${host.state().state}`);
  const screen = { status: nodes.status.textContent, talk: nodes.talk.textContent, talkEnabled: !nodes.talk.disabled, save: nodes.save.textContent, saveEnabled: !nodes.save.disabled };
  const wanted = { status: talkSay(view.status), talk: talkSay(view.talk), talkEnabled: view.talkEnabled === 1, save: talkSay(view.save, { n: view.kept }), saveEnabled: view.saveEnabled === 1 };
  assert.deepEqual(screen, wanted, "the screen is not the model's view of the state the host holds");
  assert.deepEqual([loop.pressed, loop.mics], [1, 0], "a refused press opens no microphone");
  return { host, nodes, loop };
}

test("the screen voice-demo.mjs draws is view(state)", () => screenIsTheView(voicePage));

test("the microphone opens on the voice kernel's yes, a second press stops it, and an empty transcript is said", async () => {
  const { parts, nodes, log, loop } = fakePage({ allow: "allow" });
  const host = voicePage(parts);
  await host.settled();
  await nodes.talk.onclick();
  assert.deepEqual([loop.mics, nodes.talk.textContent], [1, "Stop"]);
  await nodes.talk.onclick();
  assert.deepEqual([loop.released, nodes.talk.textContent], [1, "Talk"]);
  loop.events({ type: "transcript", text: "", ms: 12 });
  loop.events({ type: "state", state: "thinking" });
  loop.events({ type: "sentence", text: "Hello." });
  await host.settled();
  await new Promise((done) => setTimeout(done, 0));
  assert.deepEqual(log.map((l) => [l.cls, l.textContent]), [["you", "(nothing heard)"], ["answer", "Hello."]]);
});

test("a language model still downloading fails the page, and it says so", async () => {
  const { parts, nodes } = fakePage({ whole: false });
  await voicePage(parts).settled();
  assert.deepEqual([nodes.status.textContent, nodes.talk.disabled], ["Failed: the language model is still downloading (100 of 429 MB); reload when it is done", true]);
});

test("a host that keeps its own Talk button is caught: its screen is not view(state)", async () => {
  // The planted defect: voice-demo.mjs with the Talk button's state outside the model, flipped by the host on each
  // press, so a press the voice kernel refuses still says Stop.
  const source = await readFile(new URL("voice-demo.mjs", shell), "utf8");
  const drawn = "$(\"talk\").textContent = talkSay(view.talk);";
  const press = "const view = await words.send(ON.press);";
  assert.ok(source.includes(drawn) && source.includes(press), "voice-demo.mjs draws the model's Talk button");
  const planted = source.replace(drawn, "$(\"talk\").textContent = ownTalking ? \"Stop\" : \"Talk\";")
    .replace("const fill = {", "let ownTalking = false;\n  const fill = {")
    .replace(press, `ownTalking = !ownTalking;\n        ${press}`)
    .replace(/from "\.\/([^"]+)"/g, (_, file) => `from ${JSON.stringify(new URL(file, shell).href)}`);
  const dir = await mkdtemp(join(tmpdir(), "planted-voice-"));
  try {
    await writeFile(join(dir, "voice-demo.mjs"), planted);
    const { voicePage: plantedPage } = await import(pathToFileURL(join(dir, "voice-demo.mjs")).href);
    const caught = await screenIsTheView(plantedPage).then(() => null, (error) => error);
    assert.match(String(caught?.message), /the screen is not the model.s view/);
    console.log(`planted: ${caught.message.split("\n").filter((l) => /talk:/.test(l)).map((l) => l.trim()).join(" ")}`);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
