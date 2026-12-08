// The System Console's verdict (shell/console-verdict.mjs, drawn by shell.mjs in console.html) as a projection of its
// model, ui/app/src/ConsolePage.lex.tex (UI-20, UI-21): the words and codes it carries are the model's (ui-surfaces.mjs,
// written by ui-sync.mjs), every answer comes from the ui kernel's console word, and the verdict drawn is the model's
// view of the state it holds, which a host deciding the verdict line itself is caught failing.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { CONSOLE_CODES, CONSOLE_SAYS } from "../ui-surfaces.mjs";
import { readConsolePage } from "../console-page-read.mjs";
import { openConsole } from "../desk-kernel.mjs";
import { readAnswer } from "../page-word.mjs";
import { consoleVerdict, consoleSay, consoleView, factsOf, SHOWN_AS } from "../console-verdict.mjs";

const shell = new URL("../", import.meta.url);
const model = await readFile(new URL("../ui/app/src/ConsolePage.lex.tex", shell), "utf8");
const ask = openConsole({ bytes: async (path) => new Uint8Array(await readFile(new URL(path, shell))) });
const { on: ON } = CONSOLE_CODES;
const N = CONSOLE_CODES.eventNumbers;
const read = async (line) => { const { state, view } = readAnswer("console", CONSOLE_CODES, await ask(line)); return { state, view: consoleView(view) }; };
const event = (kind, facts = {}) => {
  const names = ["seal", "members", "provenance", "vectors", "signature", "verified", "error", "stateful", "route", "named", "hasView", "single", "later", "linked"];
  return [kind, ...names.map((k) => Number(facts[k] ?? 0))].join(" ");
};
const answer = async (events) => {
  let state = "", last = null;
  for (const [kind, facts] of events) { last = await read(state ? `${event(kind, facts)} ${state}` : event(kind, facts)); state = last.state; }
  return last;
};

// What the shell's worker says of holos, as shell.mjs is given it.
const FACTS = { seal: "intact", members: "match", provenance: "consistent", vectors: "passed", signature: "absent" };
const VERIFIED = { name: "hello", verdict: "verified", facts: FACTS, replay: { passed: 3, total: 3 }, label: `blake3:${"a".repeat(64)}`, build: { route: "sdk" }, view: { html: "" }, example: "hi" };
const HOLOGRAM = { ...VERIFIED, error: "format.hologram" };
const UNJUDGED = { ...VERIFIED, error: "signature.unjudged", attestations: 1, facts: { ...FACTS, signature: "unjudged" } };
const SIGNED = { ...VERIFIED, stateful: true, facts: { ...FACTS, signature: "valid" }, signatures: [{ signer: { kind: "certificate", identity: "ci@example.test", issuer: "Example CA" } }],
  admitted: { checked: `sha256:${"c".repeat(64)}`, trail: [{ source: "https://example.test/hello.holo" }] }, build: { route: "evaluator", builder: "the evaluator" } };

test("the words and codes console-verdict.mjs carries are the model's", () => {
  const words = readConsolePage(model);
  assert.deepEqual([...CONSOLE_SAYS], words.says);
  assert.deepEqual(JSON.parse(JSON.stringify(CONSOLE_CODES)), words.codes);
});

test("the console word answers what the model's theorems state", async () => {
  const say = (view, n, fill = {}) => consoleSay(view[n], fill);
  // a_kernel_that_opens_says_so_and_offers_the_registry; a_kernel_that_fails_offers_nothing
  const open = await answer([[ON.kernels, { later: 1 }]]);
  assert.equal(say(open.view, "status", { count: 6, vectors: 40 }) + say(open.view, "statusTail", { later: 2 }), "Kernel open: 6 kernels in one proved holo, 40 of its own vectors replayed; 2 more opened when first asked");
  assert.deepEqual([open.view.registry, (await answer([[ON.kernelsFailed]])).view.registry], [1, 0]);
  // a_verified_app_runs_and_offers_its_link; an_unverified_app_is_blocked_with_no_link_and_no_view
  const ran = await answer([[ON.opening], [ON.opened, factsOf(VERIFIED).facts]]);
  assert.deepEqual([ran.view.ask, ran.view.link, ran.view.mount, say(ran.view, "verdict", { passed: 3, total: 3, signer: "It claims no signer." })], [1, 1, 1, "Verified: 3 of 3 vectors pass. It claims no signer. It may run."]);
  const blocked = await answer([[ON.opened, factsOf({ ...VERIFIED, verdict: "unverified" }).facts]]);
  assert.deepEqual([blocked.view.ask, blocked.view.link, blocked.view.mount, say(blocked.view, "verdict")], [0, 0, 0, "Unverified. It does not run."]);
  // a_hologram_archive_does_not_run; statements_that_cannot_be_judged_block_and_are_counted
  assert.match(say((await answer([[ON.opened, factsOf(HOLOGRAM).facts]])).view, "verdict"), /^This is a Hologram archive/);
  assert.match(say((await answer([[ON.opened, factsOf(UNJUDGED).facts]])).view, "verdict", { attestations: 1 }), /^Blocked: it carries 1 signed statement about/);
  // an_app_that_could_not_be_opened_says_where_it_came_from
  assert.equal(say((await answer([[ON.failed, { linked: 1 }]])).view, "status", { error: "fetch.failed" }), "Could not open the linked app: fetch.failed");
  assert.equal((await answer([[ON.opening]])).view.verdictShown, 0);
  assert.match(await ask("1 2"), /^refused: ask console with its numbers$/);
});

test("an ask is fast enough for a click", async () => {
  const times = [];
  for (let i = 0; i < 200; i++) {
    const t = performance.now();
    await ask(`${event(ON.opened, { seal: 1, members: 1, provenance: 1, vectors: (i % 3), signature: (i % 4), verified: i % 2, error: i % 5, route: i % 4, later: i + 1 })} ${Array.from({ length: CONSOLE_CODES.stateNumbers }, (_, j) => (j === 1 ? 1 : 0)).join(" ")}`);
    times.push(performance.now() - t);
  }
  times.sort((a, b) => a - b);
  const at = (q) => times[Math.floor(q * (times.length - 1))];
  console.log(`console ask, uncached: median ${at(0.5).toFixed(2)} ms, p95 ${at(0.95).toFixed(2)} ms, max ${at(1).toFixed(2)} ms`);
  assert.ok(at(0.5) < 50 && N === 15);
});

// ---- a page in memory ----
function fakePage() {
  const nodes = new Map();
  const node = () => ({ textContent: "", hidden: false, disabled: false, href: "", dataset: {}, children: [], replaceChildren(...kids) { this.children = kids; } });
  const $ = Object.assign((id) => { if (!nodes.has(id)) nodes.set(id, node()); return nodes.get(id); }, { create: () => node() });
  const say = (id, text, state) => { $(id).textContent = text; if (state) $(id).dataset.state = state; };
  return { $, say, page: {} };
}

/** The verdict drawn equals view(state): status, facts, verdict line, build line, link, ask and mount. */
async function screenIsTheView(start, opened) {
  const { $, say, page } = fakePage();
  const host = start({ $, say, page, ask });
  await host.kernels({ count: 6, vectors: 40, later: 0 });
  await host.opening();
  await host.opened(opened);
  await host.settled();
  const { view } = await read(`${event(ON.look)} ${host.last().state}`);
  const { fill } = factsOf(opened);
  const screen = {
    status: [$("status").textContent, $("status").dataset.state], verdict: [$("verdict-line").textContent, $("verdict-line").dataset.state],
    facts: $("facts").children.map((li) => [li.textContent, li.dataset.state]), built: $("built").textContent,
    link: $("app-link").hidden ? null : [$("app-link-a").href, $("app-link-note").textContent], ask: !$("ask").hidden, mount: !$("mount").hidden, registry: !$("registry-load").disabled,
  };
  const wanted = {
    status: [consoleSay(view.status), SHOWN_AS[view.statusShown]], verdict: [consoleSay(view.verdict, { ...fill, signer: consoleSay(view.signer, fill) }), SHOWN_AS[view.verdictShownAs]],
    facts: view.facts.map((n, i) => [consoleSay(n, fill), SHOWN_AS[view.factsShown[i]]]), built: consoleSay(view.built, { how: consoleSay(view.how, fill) }),
    link: view.link ? [`#${fill.link}`, consoleSay(view.linkNote)] : null, ask: Boolean(view.ask), mount: Boolean(view.mount), registry: Boolean(view.registry),
  };
  assert.deepEqual(screen, wanted, "the screen is not the model's view of the state the host holds");
  return { view, screen };
}

test("the verdict console-verdict.mjs draws is view(state)", async () => {
  const ran = await screenIsTheView(consoleVerdict, SIGNED);
  assert.deepEqual([ran.screen.status, ran.screen.ask, ran.screen.mount, ran.screen.link[0]], [["Open", "good"], true, true, `#sha256:${"c".repeat(64)}@https://example.test/hello.holo`]);
  assert.match(ran.screen.verdict[0], /^Verified: 3 of 3 session steps pass\. Signed by ci@example\.test \(Example CA\); nothing here/);
  assert.match(ran.screen.built, /^Its record says the evaluator built it/);
  const held = await screenIsTheView(consoleVerdict, HOLOGRAM);
  assert.deepEqual([held.screen.status, held.screen.ask, held.screen.link], [["Blocked", "bad"], false, null]);
});

test("a host that decides the verdict line itself is caught: its screen is not view(state)", async () => {
  // The planted defect: console-verdict.mjs saying "Verified" for every holo the launch verdict kernel verified, as
  // the console before it did when it forgot the archive's error; a Hologram archive is then said to run.
  const source = await readFile(new URL("console-verdict.mjs", shell), "utf8");
  const drawn = "say(\"verdict-line\", consoleSay(view.verdict, { ...fill, signer: consoleSay(view.signer, fill) }), SHOWN_AS[view.verdictShownAs]);";
  assert.ok(source.includes(drawn), "console-verdict.mjs draws the model's verdict line");
  const planted = source.replace(drawn, "say(\"verdict-line\", ownVerified ? `Verified: ${fill.passed} of ${fill.total} vectors pass. It claims no signer. It may run.` : consoleSay(view.verdict, fill), ownVerified ? \"good\" : \"bad\");")
    .replace("const fill = {};", "const fill = {};\n  let ownVerified = false;").replace("opened: (opened) => {", "opened: (opened) => { ownVerified = opened.verdict === \"verified\";")
    .replace(/from "(\.\.?\/[^"]+)"/g, (_, file) => `from ${JSON.stringify(new URL(file, shell).href)}`);
  const dir = await mkdtemp(join(tmpdir(), "planted-console-"));
  try {
    await writeFile(join(dir, "console-verdict.mjs"), planted);
    const { consoleVerdict: plantedVerdict } = await import(pathToFileURL(join(dir, "console-verdict.mjs")).href);
    await screenIsTheView(plantedVerdict, VERIFIED);
    const caught = await screenIsTheView(plantedVerdict, HOLOGRAM).then(() => null, (error) => error);
    assert.match(String(caught?.message), /the screen is not the model.s view/);
    console.log(`planted: ${caught.message.split("\n").filter((l) => /Verified|Hologram|'good'|'bad'/.test(l)).map((l) => l.trim()).join(" ")}`);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
