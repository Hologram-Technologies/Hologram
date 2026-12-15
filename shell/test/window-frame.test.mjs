// Hologram's window frame (shell/window-frame.mjs) as a projection of its model, ui/app/src/FrameShell.lex.tex (UI-12,
// UI-13): the words and codes the frame carries are the model's (ui-surfaces.mjs, written by ui-sync.mjs), and every
// answer comes from the ui kernel's window word (the model's step and view, run by the pinned holo). What the page
// draws from a view is held in a browser, not here: this file has no screen.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { FRAME_CODES, FRAME_SAYS, SURFACES } from "../ui-surfaces.mjs";
import { readFrameShell } from "../window-frame-read.mjs";
import { openWindowFrame } from "../desk-kernel.mjs";
import { readFrameAnswer } from "../window-frame.mjs";

const shell = new URL("../", import.meta.url);
const model = await readFile(new URL("../ui/app/src/FrameShell.lex.tex", shell), "utf8");
const ask = openWindowFrame({ bytes: async (path) => new Uint8Array(await readFile(new URL(path, shell))) });
const { on: ON, over: OVER, mode: MODE, do: DO, host: HOST, px: PX, kind: KIND, theme: THEMES } = FRAME_CODES;
const say = (n) => FRAME_SAYS[n - 1];
const run = async (events, state = "") => {
  let last = null;
  for (const [kind, a = 0, b = 0] of events) { last = readFrameAnswer(await ask(`${kind} ${a} ${b}${state ? ` ${state}` : ""}`)); state = last.state; }
  return last;
};
const wide = [[ON.sized, 1440, HOST.browser], [ON.started], [ON.pictured]];

test("the words and codes frame.mjs carries are the model's", () => {
  const read = readFrameShell(model);
  assert.deepEqual([...FRAME_SAYS], read.says);
  assert.deepEqual(JSON.parse(JSON.stringify(FRAME_CODES)), read.codes);
});

test("the view waits for the start to end", async () => {
  assert.equal((await run([[ON.sized, 1440, HOST.browser]])).view.splash, true);
  // The boot ends only once its time is up and the backdrop has its first frame, in either order (FrameShell bootAfter).
  assert.equal((await run([[ON.sized, 1440, HOST.browser], [ON.started]])).view.splash, true);
  assert.equal((await run([[ON.sized, 1440, HOST.browser], [ON.pictured]])).view.splash, true);
  assert.equal((await run([[ON.sized, 1440, HOST.browser], [ON.pictured], [ON.started]])).view.splash, false);
  assert.equal((await run(wide)).view.splash, false);
});

test("an app opens dark until a look is chosen in it; the desktop keeps its own, the welcome's, through entering", async () => {
  const desk = await run(wide);
  assert.equal(desk.view.theme, THEMES.immersive);
  const app = await run([[ON.addTab, KIND.browser]], desk.state);
  assert.equal(app.view.theme, THEMES.dark);
  const light = await run([[ON.theme, THEMES.light]], app.state);
  assert.equal(light.view.theme, THEMES.light);
  const back = await run([[ON.closeTab, 1]], light.state);
  assert.equal(back.view.theme, THEMES.immersive);
  const darkDesk = await run([[ON.theme, THEMES.dark]], back.state);
  assert.equal(darkDesk.view.theme, THEMES.dark);
  assert.equal((await run([[ON.enter]], darkDesk.state)).view.theme, THEMES.dark);
});

test("Home shows the desktop with no tab or chat before it, and a new chat leaves it", async () => {
  const start = await run(wide);
  assert.equal(start.view.desk, true, "a person lands on the desktop");
  const chat = await run([[ON.newChat]], start.state);
  assert.equal(chat.view.desk, false);
  const tab = await run([[ON.addTab, KIND.browser]], chat.state);
  assert.equal(tab.view.tab, 1);
  const home = await run([[ON.home]], tab.state);
  assert.deepEqual([home.view.desk, home.view.tab, home.view.panelMode, home.view.welcome], [true, 0, MODE.hidden, true]);
  // While settings is open nothing behind it acts, Home included.
  const held = await run([[ON.newChat], [ON.settings], [ON.home]], start.state);
  assert.equal(held.view.desk, false);
});

test("the column's rows and the desktop's icons are the model's, each asking for something the frame carries out", () => {
  const rows = SURFACES.FrameColumnSurface.filter((e) => e.action);
  assert.deepEqual(rows.map((e) => e.text), ["New chat", "New agent", "Home", "Projects", "Models", "Storage", "Compute", "Network", "Apps", "Old desktop"]);
  const icons = SURFACES.HomeDeskSurface.filter((e) => e.action);
  assert.ok(icons.length >= 5);
  // Three desktops, each its own: the first holds no icon (the greeting and Q's box), the others a group each, and no icon is on two.
  const views = SURFACES.HomeDeskSurface.filter((e) => e.parent === "desk" && e.slot === "group").map((g) => g.id);
  assert.deepEqual(views, ["desk-view-2", "desk-view-3"]);
  for (const v of views) assert.ok(icons.filter((e) => e.parent === v).length >= 3, v);
  assert.ok(icons.every((e) => views.includes(e.parent)) && new Set(icons.map((e) => e.text)).size === icons.length);
  // The lines the frame answers (window-frame.mjs ASKED and VERB); a line of any other shape would do nothing.
  const carried = /^(new-chat|new-agent|home|soon|old-desktop|list (Projects|Apps)|open https:\/\/holohub\.io\/[a-z]+\/|kind (\w+))$/;
  for (const e of [...rows, ...icons]) { const m = carried.exec(e.action); assert.ok(m, `${e.id}: ${e.action}`); if (m[3]) assert.ok(KIND[m[3]], `${e.id} names a kind the model has`); }
});

test("closing settings returns what was behind it and asks focus back", async () => {
  const behind = await run([...wide, [ON.addTab, KIND.browser], [ON.addTab, KIND.linux], [ON.chat, 3], [ON.tab, 1]]);
  const open = await run([[ON.settings]], behind.state);
  assert.deepEqual([open.view.overlay, open.view.modal], [OVER.settings, true]);
  const closed = await run([[ON.close]], open.state);
  assert.equal(closed.view.effect, DO.focusBack);
  assert.deepEqual({ ...closed.view, effect: 0 }, { ...behind.view, effect: 0 });
});

test("while settings is open nothing behind it acts, and a section is picked only then", async () => {
  const open = await run([...wide, [ON.settings]]);
  for (const event of [[ON.column], [ON.panel], [ON.account], [ON.more], [ON.palette], [ON.newChat], [ON.chat, 5], [ON.tab, 1], [ON.addTab, KIND.files], [ON.closeTab, 1], [ON.add]]) assert.equal((await run([event], open.state)).state, open.state, `event ${event[0]} acted behind the overlay`);
  assert.equal((await run([[ON.section, 3]], open.state)).view.section, 3);
  assert.equal((await run([[ON.section, 11]], open.state)).view.section, 11, "the eleventh section is the last");
  assert.equal((await run([[ON.section, 12]], open.state)).view.section, 1, "no twelfth section");
  assert.equal((await run([...wide, [ON.section, 3]])).view.section, 1, "no section is picked with settings closed");
});

test("one menu gives way to the next, and a second press closes it", async () => {
  assert.equal((await run([...wide, [ON.account], [ON.more]])).view.overlay, OVER.more);
  assert.equal((await run([...wide, [ON.account], [ON.account]])).view.overlay, OVER.none);
  assert.equal((await run([...wide, [ON.account], [ON.settings]])).view.overlay, OVER.settings);
  assert.equal((await run([...wide, [ON.account], [ON.column]])).view.overlay, OVER.none);
});

test("the regions fill the window, a narrow window floats the column, and the panel takes the conversation's place", async () => {
  for (const width of [375, 700, 759, 760, 800, 1099, 1100, 1440, 2000, 2560]) for (const events of [[], [[ON.panel]], [[ON.column]], [[ON.column], [ON.column]], [[ON.column], [ON.panel]]]) {
    const { view } = await run([[ON.sized, width, HOST.browser], [ON.started], [ON.pictured], ...events]);
    assert.equal(view.columnWide + view.talkWide + view.panelWide, width, `the regions do not fill ${width}`);
    assert.equal(view.columnWide, view.columnMode === MODE.docked ? PX.column : view.columnMode === MODE.rail ? PX.rail : 0);
    if (view.panelMode === MODE.instead) assert.equal(view.talkWide, 0);
  }
  const narrow = await run([[ON.sized, 1440, HOST.browser], [ON.started], [ON.pictured], [ON.sized, 700, HOST.browser]]);
  assert.equal(narrow.view.columnMode, MODE.hidden, "a window made narrow hides the column");
  assert.equal((await run([[ON.column]], narrow.state)).view.columnMode, MODE.floating);
  assert.equal((await run([[ON.sized, 1440, HOST.browser]], narrow.state)).view.columnMode, MODE.docked, "and made wide again shows it");
  assert.equal((await run([[ON.sized, 900, HOST.browser], [ON.started], [ON.pictured], [ON.panel]])).view.panelMode, MODE.instead);
});

test("the panel's tabs are the model's: added, picked, closed, never more than it allows", async () => {
  const two = await run([...wide, [ON.addTab, KIND.browser], [ON.addTab, KIND.linux]]);
  // Linux in front is a whole page, as the Browser is: alone, the chat hidden until asked for.
  assert.deepEqual([two.view.tabs, two.view.tab, two.view.panelMode], [[KIND.browser, KIND.linux], 2, MODE.instead]);
  assert.deepEqual(two.view.kinds.map(say), ["Changes", "Browser", "Files", "Terminal", "Linux", "Side chat", "Session", "Preview", "Editor", "App"]);
  assert.deepEqual([(await run([[ON.closeTab, 2]], two.state)).view.tabs, (await run([[ON.closeTab, 2]], two.state)).view.tab], [[KIND.browser], 1]);
  assert.deepEqual([(await run([[ON.closeTab, 1]], two.state)).view.tabs, (await run([[ON.closeTab, 1]], two.state)).view.tab], [[KIND.linux], 1]);
  assert.equal((await run([[ON.tab, 1]], two.state)).view.tab, 1);
  assert.equal((await run([[ON.tab, 3]], two.state)).view.tab, 2, "no third tab to pick");
  assert.equal((await run([[ON.addTab, 11]], two.state)).view.tabs.length, 2, "no eleventh kind");
  assert.equal((await run([...wide, ...Array(12).fill([ON.addTab, KIND.files])])).view.tabs.length, FRAME_CODES.mostTabs);
  assert.equal((await run([...wide, [ON.add]])).view.overlay, OVER.add);
  assert.equal((await run([...wide, [ON.add], [ON.addTab, KIND.files]])).view.overlay, OVER.none);
});

test("a menu of the top line opens, gives way to the next, closes on a second press, and never over settings", async () => {
  assert.equal((await run([...wide, [ON.menu, 1]])).view.overlay, OVER.file);
  assert.equal((await run([...wide, [ON.menu, 1], [ON.menu, 3]])).view.overlay, OVER.view);
  assert.equal((await run([...wide, [ON.menu, 4], [ON.menu, 4]])).view.overlay, OVER.none);
  assert.equal((await run([...wide, [ON.menu, 2]])).view.modal, false);
  assert.equal((await run([...wide, [ON.menu, 6]])).view.overlay, OVER.none, "no sixth menu");
  assert.equal((await run([...wide, [ON.settings], [ON.menu, 1]])).view.overlay, OVER.settings);
  assert.equal((await run([...wide, [ON.menu, 1], [ON.newChat]])).view.overlay, OVER.none, "an entry taken closes its menu");
});

test("the panel's width is the person's within the model's bounds, and the regions still fill", async () => {
  const docked = [[ON.sized, 1280, HOST.browser], [ON.started], [ON.pictured], [ON.column, 1], [ON.panel]];
  const dragged = await run([...docked, [ON.panelWide, 600]]);
  assert.deepEqual([dragged.view.columnWide, dragged.view.talkWide, dragged.view.panelWide], [184, 505, 591]);
  const least = await run([...docked, [ON.panelWide, 5]]), most = await run([...docked, [ON.panelWide, 5000]]);
  assert.ok(least.view.panelWide < dragged.view.panelWide && most.view.panelWide > dragged.view.panelWide && most.view.talkWide > 250);
  for (const v of [least.view, most.view]) assert.equal(v.columnWide + v.talkWide + v.panelWide, 1280);
  assert.equal((await run([[ON.panelWide, 0]], dragged.state)).view.panelWide, (await run(docked)).view.panelWide, "asking for none gives the model's own width");
  assert.equal((await run([[ON.settings], [ON.panelWide, 300]], dragged.state)).view.panelWide, 591, "nothing is dragged behind settings");
  assert.equal((await run([[ON.sized, 1600, HOST.browser]], dragged.state)).view.panelWide, Math.floor((1600 - 184) * 54 / 100), "the share is kept as the window is sized");
});

test("a new person starts with the column folded to its rail", async () => {
  const first = await run(wide);
  assert.deepEqual([first.view.columnMode, first.view.columnWide], [MODE.rail, PX.rail]);
});

test("the column steps full, condensed, closed; a narrow window has no rail", async () => {
  const one = await run([...wide, [ON.column, 1], [ON.column]]);
  assert.deepEqual([one.view.columnMode, one.view.columnWide], [MODE.rail, PX.rail]);
  assert.equal(one.view.columnWide + one.view.talkWide + one.view.panelWide, 1440);
  assert.equal((await run([[ON.column]], one.state)).view.columnMode, MODE.hidden);
  assert.equal((await run([[ON.column], [ON.column]], one.state)).view.columnMode, MODE.docked);
  assert.equal((await run([[ON.column, 1]], one.state)).view.columnMode, MODE.docked);
  assert.equal((await run([[ON.column, 3], [ON.column, 2]], one.state)).view.columnMode, MODE.rail);
  assert.equal((await run([[ON.sized, 700, HOST.browser], [ON.started], [ON.pictured], [ON.column, 2]])).view.columnMode, MODE.floating);
  assert.equal((await run([[ON.settings], [ON.column]], one.state)).view.columnMode, MODE.rail, "nothing behind settings acts");
});

test("a theme chosen is the one shown, its menu stays open, and an unknown theme is not taken", async () => {
  const THEME = FRAME_CODES.theme;
  assert.equal((await run(wide)).view.theme, THEME.immersive, "a new person starts on the moving backdrop");
  const light = await run([...wide, [ON.menu, 5], [ON.theme, THEME.light]]);
  assert.deepEqual([light.view.theme, light.view.overlay], [THEME.light, OVER.theme]);
  assert.equal((await run([[ON.theme, THEME.immersive], [ON.theme, 7]], light.state)).view.theme, THEME.immersive);
  assert.equal((await run([[ON.close], [ON.settings], [ON.theme, THEME.dark]], light.state)).view.theme, THEME.light, "nothing behind settings acts");
});

test("sign in answers the way in, and the frame goes on from there", async () => {
  const DO = FRAME_CODES.do;
  for (const [knows, way] of [[0, DO.askName], [1, DO.unlock], [2, DO.enter]]) {
    const answered = await run([...wide, [ON.signIn, knows]]);
    assert.equal(answered.view.effect, way);
    assert.equal((await run([[ON.column, 1]], answered.state)).view.effect, 0, "the next step is taken, and the way in is not asked again");
  }
});

test("a state the model did not make is refused: the page cannot hand back a share, tab or look out of range", async () => {
  const { state } = await run([...wide, [ON.addTab, 5]]);
  const n = state.split(" ").map(Number);
  assert.notEqual(await ask(`${ON.look} 0 0 ${state}`), "refused: ask window with its numbers", "its own state is taken");
  for (const [at, value] of [[1, 3], [3, 11], [8, 2], [10, 150], [10, 0], [11, 9], [13, 7]]) {
    const bad = [...n]; bad[at] = value;
    assert.equal(await ask(`${ON.look} 0 0 ${bad.join(" ")}`), "refused: ask window with its numbers", `field ${at} as ${value}`);
  }
});

test("Get Hologram is offered in the browser and not in the app", async () => {
  const offered = async (host) => (await run([[ON.sized, 1440, host], [ON.started], [ON.pictured], [ON.account]])).view.items.map((i) => say(i.say));
  assert.deepEqual(await offered(HOST.browser), ["Settings", "Usage", "Language", "Help", "Get Hologram", "Devices", "Keys and models", "Sign out"]);
  assert.deepEqual(await offered(HOST.app), ["Settings", "Usage", "Language", "Help", "Devices", "Keys and models", "Sign out"]);
});

test("a new chat shows the welcome and asks the prompt's focus; a chat shows its number", async () => {
  const chat = await run([...wide, [ON.chat, 4]]);
  assert.deepEqual([chat.view.welcome, chat.view.chat], [false, 4]);
  const fresh = await run([[ON.newChat]], chat.state);
  assert.deepEqual([fresh.view.welcome, fresh.view.effect, say(fresh.view.titleSay)], [true, DO.focusPrompt, "Home"]);
});

test("a frame ask whose numbers do not decode is refused", async () => {
  assert.equal(await ask("1 2"), "refused: ask window with its numbers");
  await assert.rejects(run([[ON.look]], "1 2 3"), { code: "frame.refused" });
});

test("everything the right side shows has a row saying what vouches for it, and none reads verified before its κ path exists", () => {
  const checks = new Map(SURFACES.FrameChecksSurface.filter((e) => e.slot === "badge").map((e) => [e.id, e]));
  const key = (name) => `check-${name.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
  // Every tab kind, the chat, Messenger, and every row or icon that opens something.
  const shown = [...Object.keys(KIND), "chat", "messenger",
    ...[...SURFACES.FrameColumnSurface, ...SURFACES.HomeDeskSurface].filter((e) => /^(open|kind) /.test(e.action)).map((e) => e.text)];
  for (const name of shown) assert.ok(checks.has(key(name)), `${name} has no check row`);
  // Two states only: outline is not verified, success is verified. Nothing is served by κ yet, so nothing may claim it.
  for (const e of checks.values()) { assert.equal(e.variant, "outline", e.id); assert.match(e.text, /^Not verified: /, e.id); }
});

test("the toolbar's presses are lines of its model: a model event by name, or a word the frame answers", async () => {
  const { on } = FRAME_CODES;
  const lines = SURFACES.FrameBarSurface.filter((e) => e.action);
  assert.deepEqual(lines.map((e) => e.id), ["bar-fold", "bar-back", "bar-forward", "bar-reload", "bar-voice", "bar-ask", "bar-assist"]);
  // window-frame.mjs ASKED and VERB carry these; `send` names an event the model has, so the model decides what it does.
  const carried = /^(search|reload|voice|assistant|history -?1|send (\w+)( \d+)?)$/;
  for (const e of lines) { const m = carried.exec(e.action); assert.ok(m, `${e.id}: ${e.action}`); if (m[2]) assert.ok(m[2] in on, `${e.id} sends an event the model has`); }
  // The toolbar host presses nothing of the frame's: it holds no wiring, only the toolbar's dress.
  const host = await readFile(new URL("../window-frame-bar.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(host, /renderSurface\(|\.click\(\)|dispatchEvent/);
});

test("every command of the app's native side has a row saying what a browser tab offers in its place", async () => {
  const rows = new Map(SURFACES.FrameCapabilitiesSurface.filter((e) => e.slot === "badge").map((e) => [e.id, e]));
  const lib = await readFile(new URL("../../desktop-tauri/src-tauri/src/lib.rs", import.meta.url), "utf8");
  const handler = lib.slice(lib.indexOf("generate_handler!["), lib.indexOf("]", lib.indexOf("generate_handler![")));
  const commands = [...handler.matchAll(/::([a-z_]+)/g)].map((m) => m[1]);
  assert.ok(commands.length >= 30, "the handler's list was read");
  // Which row answers for which commands. A command the app gains with no row here fails this test until it has one.
  const ROW = [[/^browser_(snapshot|capture|act)$/, "cap-browser-agent"], [/^browser_/, "cap-browser"],
    [/^machine_(look|pointer|screen|input|watch|watched|unwatch)$/, "cap-machine-screen"], [/^machine_(run|type|console)$/, "cap-machine-run"],
    [/^machine_(files|read|write|remove)$/, "cap-machine-files"], [/^machine_(forward|unforward)$/, "cap-machine-ports"],
    [/^machine_(list|state|wake|sleep|stop|prepare)$/, "cap-machine"], [/^settings_/, "cap-settings"]];
  for (const c of commands) { const row = ROW.find(([re]) => re.test(c))?.[1]; assert.ok(row, `${c} has no row`); assert.ok(rows.has(row), `${row} is in the model`); }
  // Three states only, and a row that is not the same in a browser says so in words.
  for (const e of rows.values()) assert.ok(["success", "secondary", "outline"].includes(e.variant) && e.text.length > 10, e.id);
});

test("the Linux tab in a browser: each state's sentence and presses are its model's, and the stream host signs nothing itself", async () => {
  const rows = SURFACES.FrameLinuxSurface;
  const host = await readFile(new URL("../window-frame-linux.mjs", import.meta.url), "utf8");
  const frame = await readFile(new URL("../window-frame.mjs", import.meta.url), "utf8");
  // Every state the host can be in has a card with a sentence; every press is a line the frame carries out.
  for (const name of ["looking", "signin", "none", "off", "failed", "shown"]) {
    assert.ok(host.includes(`"${name}"`), `the host names ${name}`);
    assert.ok(rows.some((e) => e.parent === `linux-${name}` && e.slot === "card-description" && e.text.length > 10), `${name} has a sentence`);
  }
  for (const e of rows.filter((r) => r.slot === "button")) assert.match(e.action, /^(stream|get-app|send signIn)$/, e.id);
  for (const word of ["stream", '"get-app"']) assert.ok(frame.includes(`${word}: () =>`), `the frame answers ${word}`);
  // The device code is loaded by the frame, which may sign a device session; this file loads nothing and holds no sentence.
  assert.doesNotMatch(host, /\bimport\s*\(|\bfrom\s+["']/);
  assert.doesNotMatch(host, /textContent|text: "[A-Z]/);
  // Nothing of Linux runs in the page: no emulator, no machine bridge of the page's own.
  assert.doesNotMatch(host, /v86|wasm|hologramMachine/);
});

test("the desktop's foot is the desktop's alone: clear of its icons, and never over a chat or a card of the chat page", async () => {
  const css = await readFile(new URL("../window-frame-bar.css", import.meta.url), "utf8");
  // The icons end above the foot, where the three views' dots and the shortcuts hint sit.
  assert.match(css, /#conv\.desk:not\(\[data-view="1"\]\) #deskicons \{[^}]*inset: 21px 21px 55px/);
  // Off the desktop neither is drawn: a chat's page has its composer there.
  assert.match(css, /#conv:not\(\.desk\) #home \.views, #conv:not\(\.desk\) \.keyshint \{ display: none !important; \}/);
  // The chat page tells the frame while its New agent card is shown, as it does for its settings, so the clock is not over it.
  const roster = await readFile(new URL("../agents-roster.mjs", import.meta.url), "utf8");
  assert.match(roster, /type: "keys", open: !card\.hidden/);
});

test("Settings' added sections are a model: plain short rows, and one with nothing built offers no control", async () => {
  const all = SURFACES.FrameSettingsSurface;
  const sections = all.filter((e) => e.parent === "set" && e.slot === "card");
  const name = (id) => all.find((e) => e.parent === id && e.slot === "card-title")?.text;
  // Two cards add rows to the frame's own first sections; the rest are sections of their own.
  assert.deepEqual(sections.map((s) => name(s.id)), ["General", "Q and models", "Storage", "Compute", "Network", "Usage", "Wallet"]);
  // The frame model admits as many sections as are drawn: its first five and these.
  const shell = await readFile(new URL("../../ui/app/src/FrameShell.lex.tex", import.meta.url), "utf8");
  assert.match(shell, new RegExp(`name: mostSections, parameters: \\[\\], result: Nat, body: ${5 + sections.length - 2 + 1},`));
  for (const s of sections) for (const row of all.filter((e) => e.parent === s.id && e.slot === "card")) {
    const kids = all.filter((e) => e.parent === row.id);
    const state = kids.find((e) => e.slot === "badge"), press = kids.find((e) => e.slot === "button");
    const says = kids.find((e) => e.slot === "card-description")?.text ?? "";
    assert.ok(name(row.id) && says.length > 10 && (state || press), `${row.id} has a name, a sentence, and a state or a press`);
    // Plain and short: one or two sentences, and none of the words only an engineer would know.
    assert.ok(says.length <= 110 && says.endsWith("."), `${row.id} is short`);
    assert.doesNotMatch(`${name(row.id)} ${says}`, /S3|endpoint|backend|replica|κ|kappa|holo\b|admission|rule is proved/i, row.id);
    if (state) assert.ok(["Ready", "Not yet"].includes(state.text), row.id);
    // Nothing is promised: a row that is not built has no press, and a press is a line the frame carries out.
    if (state?.text === "Not yet") assert.equal(press, undefined, `${row.id} is not built and offers no control`);
    if (press) assert.match(press.action, /^(open https:\/\/holohub\.io\/[a-z]+\/|kind \w+|send (signIn|column|panel|menu 5)|shortcuts|models|listen|new-agent)$/, row.id);
    // No credential, balance or figure is a row here: those are their own screens' (HCI note, section 4).
    assert.doesNotMatch(`${name(row.id)} ${kids.map((e) => e.text).join(" ")}`, /secret|password|access key|\$\d|USDC/i, row.id);
  }
});

test("the feature register is a model: every feature has a name, what a person can do, and one of six states", () => {
  const all = SURFACES.HologramFeaturesSurface;
  const areas = all.filter((e) => e.parent === "feat" && e.slot === "card");
  const rows = all.filter((e) => e.slot === "card" && areas.some((a) => a.id === e.parent));
  assert.ok(areas.length >= 12 && rows.length >= 100, `${areas.length} areas, ${rows.length} features`);
  const states = new Set(["Tested", "Partly", "App only", "Built, untested", "Not built", "Unknown"]);
  const names = new Set();
  for (const row of rows) {
    const kids = all.filter((e) => e.parent === row.id);
    const name = kids.find((e) => e.slot === "card-title")?.text, state = kids.find((e) => e.slot === "badge");
    assert.ok(name && !names.has(name), `${row.id} has a name of its own`); names.add(name);
    assert.ok(states.has(state?.text), `${row.id}: ${state?.text}`);
    // A state and its tone go together, so a row that is not built can never be drawn as done.
    assert.equal(state.variant, state.text === "Tested" ? "success" : ["Not built", "Unknown"].includes(state.text) ? "outline" : "secondary", row.id);
    const says = kids.filter((e) => e.slot === "card-description");
    assert.ok(says.length >= 1 && says.every((s) => s.text.length <= 110 && s.text.endsWith(".")), `${row.id} is short`);
  }
  // The register does not claim what the frame cannot do yet.
  for (const open of ["App tab in the frame", "Pages booted from an address", "Hub screens in the frame"]) {
    const t = all.find((e) => e.slot === "card-title" && e.text === open);
    assert.equal(all.find((e) => e.parent === t.parent && e.slot === "badge").text, "Not built", open);
  }
});

test("there is one address bar, the frame's: the chat page draws none when framed, takes what was typed, and says where it is", async () => {
  const read = (name) => readFile(new URL(`../${name}`, import.meta.url), "utf8");
  const [page, chat, aside, host] = await Promise.all([read("agents.html"), read("agents.mjs"), read("agents-aside.mjs"), read("window-frame.mjs")]);
  assert.match(page, /body\.framed #aside \.aside-chrome \{ display: none; \}/);
  // Typed in the frame's bar, it goes to the Browser tab: an address is gone to, words show Hologram's page for them.
  assert.match(host, /type: "go", text \}/);
  assert.match(chat, /event\.data\.type === "go" && typeof event\.data\.text === "string"\) \{ frameKind = "web"; panel\.go\(/);
  assert.match(aside, /go: \(typed\) => \{ openKind\("web"[^\n]*addressOf\(typed, null\)[^\n]*navigate\(tab, to\); else showWords\(tab, typed\)/);
  // Where the tab in view is comes back to the frame's bar, from the chat page only and from this origin only.
  assert.match(chat, /type: "address", text: String\(text\)\.slice\(0, 2000\)/);
  assert.match(host, /event\.source !== q\.contentWindow \|\| event\.origin !== location\.origin[^\n]*event\.data\.type !== "address"/);
});

test("an app in a tab is shown only once it is judged: holo verified is not verified, and a refusal stays", async () => {
  const { app: APP } = FRAME_CODES;
  const added = await run([...wide, [ON.addTab, KIND.app]]);
  assert.deepEqual(added.view.tabs, [KIND.app]);
  assert.deepEqual(added.view.apps, [{ state: 1, reason: 0 }], "a new app tab is not verified");
  assert.equal(FRAME_SAYS[added.view.kinds[KIND.app - 1] - 1], "App");
  // The verified path's answer for a holo is the interim state, with its own words.
  const holo = await run([[ON.verdict, 1, APP.holo]], added.state);
  assert.deepEqual(holo.view.apps, [{ state: 2, reason: 0 }]);
  assert.ok(FRAME_SAYS.includes("Holo verified, not yet admitted"));
  assert.deepEqual((await run([[ON.verdict, 1, APP.admitted]], holo.state)).view.apps, [{ state: 3, reason: 0 }]);
  // A refusal names why, and no later verdict changes it.
  const refused = await run([[ON.verdict, 1, APP.refused + 4]], added.state);
  assert.deepEqual(refused.view.apps, [{ state: 4, reason: 5 }]);
  assert.equal(FRAME_SAYS[FRAME_SAYS.indexOf("malformed") + 4], "holo-kappa");
  for (const later of [APP.holo, APP.admitted]) assert.equal((await run([[ON.verdict, 1, later]], refused.state)).state, refused.state);
  // No tab is added already judged, a verdict is for an app tab only, and the size class still ends the view.
  assert.deepEqual((await run([...wide, [ON.addTab, APP.holo]])).view.tabs, []);
  const files = await run([...wide, [ON.addTab, KIND.files]]);
  assert.equal((await run([[ON.verdict, 1, APP.admitted]], files.state)).state, files.state);
  assert.equal(holo.view.size, added.view.size);
  assert.deepEqual((await run([[ON.addTab, KIND.files]], holo.state)).view.apps, [{ state: 2, reason: 0 }, { state: 0, reason: 0 }]);
  // The host draws an app only in the two shown states, by the label of its packaged file, and never falls back.
  const host = await readFile(new URL("../window-frame.mjs", import.meta.url), "utf8");
  assert.match(host, /if \(!address \|\| \(a\.state !== 2 && a\.state !== 3\)\) return null;/);
  assert.match(host, /if \(labelOf\(bytes\) !== address\) return refusal\("holo-kappa"\);/);
  assert.match(host, /return opened\.verdict === "verified" \? APP\.holo : refusal\("holo-unverified"\);/);
});
