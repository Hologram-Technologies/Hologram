// Prism IDE behind a wall (holospace-ide/1): each call the IDE makes is answered only when the kernel's IDE boundary
// (HK-09) allows it, and then only through the holospace's gated workspace and storage.
import assert from "node:assert/strict";
import test from "node:test";
import { PROTOCOL, RESOURCE, RUNNING, SETTINGS, answer, builds, serveIde, terminals } from "../ide-bridge.mjs";
import { pageAgent } from "../agent-host.mjs";
import { mirroredWorkspace } from "../dev.mjs";
import { filesOf, standingOf } from "../agent-branch.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { workspaceProvider } from "../workspace.mjs";
import { storeFolder } from "../workspace-store.mjs";
import { kernels } from "./helpers.mjs";

const enc = new TextEncoder();
// A holospace whose calls are recorded; `denied` paths are refused as the gated provider refuses them.
function holospace({ denied = [] } = {}) {
  const made = [];
  const gate = (path) => { if (denied.includes(path)) throw Object.assign(new Error(`write of ${path} is not allowed: the gate answered deny`), { code: "fs.denied" }); };
  const files = new Proxy({}, { get: (_, method) => async (path, ...rest) => { gate(path); made.push(["workspace", method, path]); return method === "readFile" ? enc.encode("file") : null; } });
  const storage = { readFile: async (path) => { made.push(["storage", "readFile", path]); return enc.encode("{}"); }, writeFile: async (path) => { made.push(["storage", "writeFile", path]); } };
  const build = { replace: async () => { made.push(["build", "replace"]); return { replaced: true }; }, open: async () => ({ handle: 1, verdict: "verified" }), dispatch: async () => enc.encode("answer"), close: async () => null };
  return { made, space: { workspace: files, storage }, build };
}

test("a walled IDE is answered for its own holospace's files, build and settings", async () => {
  const { made, space, build } = holospace();
  const ask = (call, ...args) => answer({ kernels, walled: true, space, build }, call, args);
  assert.equal(new TextDecoder().decode(await ask("workspace.readFile", "src/App.lex.tex")), "file");
  await ask("workspace.writeFile", "src/App.lex.tex", enc.encode("x"), {});
  await ask("storage.writeFile", `${SETTINGS}project.json`, enc.encode("{}"));
  assert.deepEqual(await ask("replace", enc.encode("holo")), { replaced: true });
  assert.deepEqual(made, [["workspace", "readFile", "src/App.lex.tex"], ["workspace", "writeFile", "src/App.lex.tex"], ["storage", "writeFile", `${SETTINGS}project.json`], ["build", "replace"]]);
});

test("an IDE that shares the page's origin is answered nothing, and touches nothing", async () => {
  const { made, space, build } = holospace();
  for (const call of Object.keys(RESOURCE)) {
    const args = call.startsWith("storage.") ? [`${SETTINGS}a`] : ["src/a"];
    await assert.rejects(answer({ kernels, walled: false, space, build }, call, args), { code: "ide.refused" }, call);
  }
  assert.deepEqual(made, []);
});

test("storage outside the IDE's settings, and any call the protocol does not name, are refused", async () => {
  const { made, space, build } = holospace();
  const ask = (call, ...args) => answer({ kernels, walled: true, space, build }, call, args);
  for (const path of ["/grants", "/prism-ide/../grants", "prism-ide/x", 42]) await assert.rejects(ask("storage.readFile", path), { code: "ide.refused" }, String(path));
  for (const call of ["store.getBlob", "keys.sign", "grants.set", "workspace.__proto__", "constructor", ""]) await assert.rejects(ask(call, "x"), { code: "ide.refused" }, call);
  assert.deepEqual(made, []);
});

test("a path the capability gate denies stays denied for the IDE", async () => {
  const { space, build } = holospace({ denied: ["secret/a"] });
  await assert.rejects(answer({ kernels, walled: true, space, build }, "workspace.writeFile", ["secret/a", enc.encode("x")]), { code: "fs.denied" });
});

// The protocol's shapes, whatever the holospace's provider gives: the IDE reads `type` (the editor's file-type bits).
// Before this, a stat passed on the provider's { dir, size, label }, the IDE took the workspace's root for a file, and
// its Explorer showed no folder.
test("a stat and a listing are answered in the protocol's shapes: a folder is type 2, a file type 1", async () => {
  const workspace = {
    stat: async (path) => (path === "" || path === "src" ? { dir: true, size: 0 } : { dir: false, size: 4, label: "blake3:" + "ab".repeat(32) }),
    readDirectory: async () => [{ name: "src", dir: true, size: 0 }, { name: "prism.toml", dir: false, size: 4 }],
  };
  const ask = (call, ...args) => answer({ kernels, walled: true, space: { workspace, storage: {} }, build: {} }, call, args);
  assert.deepEqual(await ask("workspace.stat", ""), { type: 2, size: 0, mtime: 0, ctime: 0, label: null });
  assert.deepEqual(await ask("workspace.stat", "prism.toml"), { type: 1, size: 4, mtime: 0, ctime: 0, label: "blake3:" + "ab".repeat(32) });
  assert.deepEqual(await ask("workspace.readDirectory", ""), [["src", 2], ["prism.toml", 1]]);
});

// What the editor says it draws itself, with its hello: told to the page, which then need not draw the same beside
// it. Only the editor's own frame, at its own origin, speaking the protocol, is heard; nothing is granted by it.
test("an editor's hello says what it draws itself, heard only from its own frame and origin", () => {
  const heard = [];
  const listeners = [];
  const posted = [];
  const ide = { postMessage: (message, origin) => posted.push([message.holospaceIde, origin]) };
  const view = { location: { origin: "http://page.example" }, addEventListener: (type, listener) => listeners.push(listener), removeEventListener: () => {} };
  const { space, build } = holospace();
  let drawn = 0;
  const stop = serveIde({ frame: { contentWindow: ide }, ideOrigin: "http://ide.example/", kernels, space, build, connect: {}, onShows: (shows) => heard.push(shows), onDrawn: () => { drawn += 1; }, window: view });
  const say = (data, { source = ide, origin = "http://ide.example" } = {}) => { for (const listener of listeners) listener({ source, origin, data }); };
  say({ holospaceIde: "hello", protocol: PROTOCOL, shows: ["preview"] }, { source: {} });
  say({ holospaceIde: "hello", protocol: PROTOCOL, shows: ["preview"] }, { origin: "http://other.example" });
  say({ holospaceIde: "hello", protocol: "holospace-ide/0", shows: ["preview"] });
  assert.deepEqual([heard, posted], [[], []], "a stranger's frame, another origin and another protocol are not heard");
  say({ holospaceIde: "hello", protocol: PROTOCOL, shows: ["preview", 7, { not: "a name" }] });
  assert.deepEqual(heard, [["preview"]], "only names are taken");
  say({ holospaceIde: "hello", protocol: PROTOCOL });
  assert.deepEqual(heard, [["preview"]], "an editor that says nothing of it changes nothing");
  assert.deepEqual(posted, [["connect", "http://ide.example"], ["connect", "http://ide.example"]], "each hello is answered with a connect, to the editor's origin alone");
  // "Drawn" is heard the same way, and answered with nothing: it is not a hello.
  say({ holospaceIde: "drawn", protocol: PROTOCOL }, { source: {} });
  say({ holospaceIde: "drawn", protocol: PROTOCOL }, { origin: "http://other.example" });
  say({ holospaceIde: "drawn", protocol: "holospace-ide/0" });
  assert.equal(drawn, 0);
  say({ holospaceIde: "drawn", protocol: PROTOCOL });
  assert.deepEqual([drawn, posted.length], [1, 2]);
  stop();
});

// An app whose machine has a screen says so in the connect message (app.screen), so an IDE does not open its own
// preview at first load: the page draws the screen beside it (prismpm#961 reads it).
test("the connect message carries the app's screen, so an IDE knows at first load not to preview it", () => {
  const listeners = [];
  const posted = [];
  const ide = { postMessage: (message) => posted.push(message) };
  const view = { location: { origin: "http://page.example" }, addEventListener: (type, listener) => listeners.push(listener), removeEventListener: () => {} };
  const { space, build } = holospace();
  const stop = serveIde({ frame: { contentWindow: ide }, ideOrigin: "http://ide.example/", kernels, space, build, connect: { app: { address: "blake3:" + "cd".repeat(32), name: "Holo Linux", screen: true } }, window: view });
  for (const listener of listeners) listener({ source: ide, origin: "http://ide.example", data: { holospaceIde: "hello", protocol: PROTOCOL } });
  assert.equal(posted.length, 1);
  assert.equal(posted[0].holospaceIde, "connect");
  assert.deepEqual(posted[0].app, { address: "blake3:" + "cd".repeat(32), name: "Holo Linux", screen: true });
  stop();
});

// One app, run once: the IDE's preview of the app the holospace already runs is that app, not a second start of it.
test("the app a holospace runs is not started again for its IDE; any other build is run for the IDE alone", async () => {
  const started = [];
  const asked = [];
  const label = (bytes) => `blake3:${[...bytes].join("")}`;
  let running = { label: label(Uint8Array.of(1)), app: { name: "Counter", view: { entry: "index.html" } } };
  const build = builds({
    replace: async () => ({ replaced: true }),
    open: async (bytes) => ({ verdict: bytes[0] === 9 ? "refused" : "verified", address: label(bytes), name: "Tried", view: null }),
    run: (judged) => { started.push(judged.address); return { step: async (request) => [`tried ${request}`] }; },
    labelOf: label, view: (files) => files, running: () => running, ask: async (request) => { asked.push(request); return `running ${request}`; },
  });
  const live = await build.open(Uint8Array.of(1));
  assert.deepEqual([live.handle, live.live, live.verdict, live.name, live.view], [RUNNING, true, "verified", "Counter", { entry: "index.html" }]);
  assert.deepEqual([started, build.tried()], [[], 0], "nothing was started for it");
  assert.equal(await build.dispatch(RUNNING, "inc"), "running inc");
  assert.deepEqual(asked, ["inc"]);
  // Another holo is judged and run apart, and closed when the IDE is done with it.
  const other = await build.open(Uint8Array.of(2));
  assert.deepEqual([other.handle, other.live, build.tried(), started], [1, false, 1, [label(Uint8Array.of(2))]]);
  assert.equal(await build.dispatch(other.handle, "inc"), "tried inc");
  await build.close(other.handle);
  await assert.rejects(build.dispatch(other.handle, "inc"), { code: "ide.refused" });
  // Once that build replaces the running app, asking for it again gives the running app, and closing RUNNING ends nothing.
  running = { label: label(Uint8Array.of(2)), app: { name: "Tried" } };
  assert.equal((await build.open(Uint8Array.of(2))).handle, RUNNING);
  await build.close(RUNNING);
  assert.equal(await build.dispatch(RUNNING, "again"), "running again");
  // A build that is not verified is given a handle nothing answers to.
  const refused = await build.open(Uint8Array.of(9));
  assert.equal(refused.verdict, "refused");
  await assert.rejects(build.dispatch(refused.handle, "x"), { code: "ide.refused" });
});

// One terminal: the editor's panel is drawn by the editor and answered by the holospace's own shell.
test("an IDE's terminal is the holospace's shell: asked only where files and a build are both allowed, typed text in, what the shell writes out", async () => {
  const { shellSession } = await import("../terminal-session.mjs");
  const said = [];
  const lines = [];
  const shell = () => ({ cwd: "/", ended: false, status: 0, resize: async () => {}, interrupt: async () => { lines.push("^interrupt"); }, run: async (line, io) => { lines.push(line); io.out(enc.encode(`ran ${line}\n`)); } });
  const terminal = terminals({ shell, session: shellSession, out: (id, text) => said.push([id, text]), most: 2 });
  const { space, build } = holospace();
  const ask = (call, ...args) => answer({ kernels, walled: true, space, build, terminal }, call, args);
  const { id, name } = await ask("terminal.open", 100, 30);
  assert.deepEqual([id, name, said], [1, "holospace", [[1, "/$ "]]], "the prompt is the shell's own");
  await ask("terminal.input", id, "ls\r");
  await new Promise((wait) => setTimeout(wait, 10));
  assert.deepEqual(lines, ["ls"]);
  assert.equal(said.map(([, text]) => text).join(""), "/$ ls\r\nran ls\r\n/$ ", "typed text is echoed, a line feed starts a new line, the prompt comes back");
  await ask("terminal.resize", id, 120, 40);
  // No more than it may have open; a closed one answers nothing; text only.
  await ask("terminal.open", 80, 24);
  await assert.rejects(ask("terminal.open", 80, 24), { code: "ide.refused" });
  await assert.rejects(ask("terminal.input", id, { not: "text" }), { code: "ide.refused" });
  await ask("terminal.close", id);
  assert.equal(terminal.count(), 1);
  await assert.rejects(ask("terminal.input", id, "x"), { code: "ide.refused" });
  // A frame that could reach the page is refused it, as it is refused the files; a holospace that offers none says so.
  await assert.rejects(answer({ kernels, walled: false, space, build, terminal }, "terminal.open", [80, 24]), { code: "ide.refused" });
  await assert.rejects(answer({ kernels, walled: true, space, build }, "terminal.open", [80, 24]), { code: "ide.refused" });
  assert.deepEqual([RESOURCE["terminal.open"], RESOURCE["terminal.input"]], ["terminal", "terminal"]);
});

// A machine's console as a terminal: the shell that opens it names it (space.mjs's consoleShell, "linux"), its session
// carries what is typed to the guest and what the guest prints back, and closing it detaches it (the machine runs on).
test("an IDE's terminal on a machine's console is named by it, carries keys in and output out, and closing detaches it", async () => {
  const said = [];
  const typed = [];
  let detached = 0;
  const consoleShell = () => {
    let finish, attached = null;
    const ended = new Promise((resolve) => { finish = resolve; });
    return {
      console: true, name: "linux",
      interrupt: async () => { attached?.dispose(); detached++; finish(0); },
      session: (term) => { attached = term.onData((data) => { typed.push(data); term.write(`echo:${data}`); }); term.write("root@holo-debian:~# "); return { ended }; },
    };
  };
  const terminal = terminals({ shell: consoleShell, session: async (term, made) => made.session(term), out: (id, text) => said.push([id, text]) });
  const { space, build } = holospace();
  const ask = (call, ...args) => answer({ kernels, walled: true, space, build, terminal }, call, args);
  const { id, name } = await ask("terminal.open", 80, 24);
  assert.deepEqual([name, said], ["linux", [[id, "root@holo-debian:~# "]]]);
  await ask("terminal.input", id, "uname\r");
  assert.deepEqual(typed, ["uname\r"]);
  await ask("terminal.close", id);
  assert.equal(detached, 1);
  assert.equal(terminal.count(), 0);
});

test("3.6: an extension, or the IDE, that asks for a secret is refused by the secret word, and nothing is reached", async () => {
  let reached = 0;
  const space = { workspace: new Proxy({}, { get: () => () => { reached += 1; } }), storage: {} };
  const ai = new Proxy({}, { get: () => () => { reached += 1; } });
  for (const [call, from] of [["ai.secret.reveal", "extension"], ["ai.secret.attach", "extension"], ["secret.get", "extension"], ["ai.secrets.list", undefined]]) {
    await assert.rejects(answer({ kernels, walled: true, space, build: {}, ai }, call, [{ name: "anthropic", from }]), (e) => e.code === "ide.refused" && /the secret word answered refuse for the (extension|ide)'s/.test(e.message), call);
  }
  assert.equal(reached, 0, "no workspace or agent call was made");
});

test("the IDE's voice: ai.voice reaches the holospace's voice, and each request's text goes to it marked spoken or typed", async () => {
  const { space, build } = holospace();
  const calls = [], marks = [], heard = [], events = [];
  const ai = { chat: async (question, { onEvent }) => { onEvent({ type: "text", text: "Proved. " }); onEvent({ type: "text", text: "All three." }); return { answer: `${question}: Proved. All three.` }; } };
  const voice = {
    call: async (o, notify) => { calls.push(o); notify({ stream: 0, kind: "voice", event: "state", state: "listening" }); return { answer: "listening" }; },
    speak: ({ mark }) => { marks.push(mark); return { text: (t) => heard.push(t), done: () => heard.push("<done>") }; },
  };
  const ask = (call, o) => answer({ kernels, walled: true, space, build, ai, voice, notify: (e) => events.push(e) }, call, [o]);
  assert.deepEqual(await ask("ai.voice", { action: "start", approval: true }), { answer: "listening" });
  assert.deepEqual(calls, [{ action: "start", approval: true }]);
  assert.deepEqual(events, [{ stream: 0, kind: "voice", event: "state", state: "listening" }]);
  assert.equal((await ask("ai.chat", { question: "Is it proved", voice: true, stream: 7 })).answer, "Is it proved: Proved. All three.");
  await ask("ai.chat", { question: "typed", stream: 8 });
  assert.deepEqual(marks, ["voice", "typed"]);
  assert.deepEqual(heard, ["Proved. ", "All three.", "<done>", "Proved. ", "All three.", "<done>"], "the relay word, not the bridge, decides what is spoken");
  // A holospace with no voice answers ai.voice with a refusal, and its requests are answered as before.
  await assert.rejects(answer({ kernels, walled: true, space, build, ai }, "ai.voice", [{ action: "start" }]), { code: "ide.refused" });
});

test("a question reaches the IDE with each call's input and a kept skill's calls; a missing input is left out, not made empty", async () => {
  const { space, build } = holospace();
  const events = [];
  const runs = [{ name: "web.follow", input: { words: "docs" } }];
  const ai = { run: async (goal, { ask }) => ({ answer: [...await ask([{ id: "a", name: "run_command", input: { command: "curl x" } }, { id: "b", name: "skill.run", input: { words: "go docs" }, result: { skill: "go <1>", runs } }, { id: "c", name: "web.back", input: {} }, { id: "d", name: "web.open" }])].join(",") }) };
  const ctx = { kernels, walled: true, space, build, ai, notify: (e) => events.push(e) };
  const running = answer(ctx, "ai.run", [{ goal: "x", stream: 3 }]);
  for (let i = 0; i < 200 && !events.length; i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(events, [{ stream: 3, kind: "ask", calls: [{ id: "a", name: "run_command", input: { command: "curl x" } }, { id: "b", name: "skill.run", input: { words: "go docs" }, runs }, { id: "c", name: "web.back", input: {} }, { id: "d", name: "web.open" }] }]);
  await answer(ctx, "ai.consent", [{ stream: 3, ids: ["a"] }]);
  assert.deepEqual(await running, { answer: "a" });
});

// ── Keep and Undo, as the editor and the home page ask for them, on a project kept in the store ──────────────────
const A = "src/A.lex.tex", B = "src/B.lex.tex", OLD = "src/Old.lex.tex", NEW = "src/New.lex.tex";
const WAS = "one\ntwo\nthree\nfour\nfive\n", NOW = "ONE\ntwo\nthree\nfour\nFIVE\n";
/** A Prism project in the store with the agent's change on its branch: A in two places, B whole, New added, Old removed. `tab` is a second tab of the person's. */
async function kept({ labelled = true, prism = true, over = (workspace) => workspace } = {}) {
  const map = new Map(), store = openStore(memoryBacking(map), kernels);
  const folder = storeFolder(store, "p"), files = workspaceProvider(folder);
  const workspace = labelled ? { ...files, label: folder.label } : files;
  await workspace.writeFiles({ ...(prism ? { "prism.toml": enc.encode('[app]\nname = "k"\n') } : {}), [A]: enc.encode(WAS), [B]: enc.encode("b\n"), [OLD]: enc.encode("old\n"), "README.md": enc.encode("read me\n") });
  const { ai, live } = await pageAgent({ kernels, store, workspace: over(workspace), vault: null, settings: async () => null });
  const put = (path, text) => { ai.branch.vfs.fs.writeFile(`/workspace/${path}`, enc.encode(text)); };
  put(A, NOW); put(B, "B\n"); put(NEW, "new\n"); ai.branch.vfs.fs.rm(`/workspace/${OLD}`);
  const call = (name, args = {}) => answer({ kernels, walled: true, space: { workspace }, build: null, ai }, name, [args]);
  const text = (read) => Promise.resolve().then(read).then((bytes) => new TextDecoder().decode(bytes), () => null);
  const paths = [A, B, OLD, NEW];
  const stored = () => Promise.all(paths.map((path) => text(() => workspace.readFile(path))));
  const copy = (vfs) => Promise.all(paths.map((path) => text(() => vfs.fs.readFile(`/workspace/${path}`))));
  return { ai, live, call, put, stored, copies: async () => [await copy(live), await copy(ai.branch.vfs)], workspace, check: () => ai.branch.judged("", async () => ({ status: 0 })),
    tab: workspaceProvider(storeFolder(openStore(memoryBacking(map), kernels), "p")) };
}
const BEFORE = [WAS, "b\n", "old\n", null], AFTER = [NOW, "B\n", null, "new\n"];

test("the editor's Keep saves to the person's project: every file, one file, or one part, and the next look at the review takes nothing back", async () => {
  const all = await kept();
  await all.call("ai.review");
  await assert.rejects(all.call("ai.file", { path: "", action: "accept" }), { code: "build.not-checked" });
  assert.deepEqual(await all.stored(), BEFORE, "nothing unchecked is saved");
  await all.check();
  assert.deepEqual([...new Set(await all.call("ai.file", { path: "", action: "accept" }))], ["accepted"]);
  assert.deepEqual(await all.call("ai.review"), []);
  assert.deepEqual([await all.stored(), ...(await all.copies())], [AFTER, AFTER, AFTER]);
  // With no Prism project, file by file and part by part.
  const some = await kept({ prism: false });
  const [a] = await some.call("ai.review");
  assert.equal(await some.call("ai.hunk", { path: A, id: a.hunks[0].id, action: "accept" }), "accepted");
  assert.deepEqual((await some.call("ai.review")).find((f) => f.path === A).hunks.map((h) => h.added), [["FIVE"]], "the second part is still to be decided");
  assert.equal((await some.stored())[0], "ONE\ntwo\nthree\nfour\nfive\n");
  await some.call("ai.file", { path: OLD, action: "accept" });
  await some.call("ai.file", { path: A, action: "reject" });
  await some.call("ai.review");
  assert.deepEqual([await some.stored(), (await some.copies())[1]], [["ONE\ntwo\nthree\nfour\nfive\n", "b\n", null, null], ["ONE\ntwo\nthree\nfour\nfive\n", "B\n", null, "new\n"]]);
});

test("what the person saves while a Keep runs is never written over: nothing is kept, and the next press is over the newer files", async () => {
  const own = (k) => k.workspace.writeFile(B, enc.encode("MINE\n")), elsewhere = (k) => k.workspace.writeFile("README.md", enc.encode("MINE\n")), tab = (k) => k.tab.writeFile(B, enc.encode("MINE\n"));
  // The home page's Keep all: the review, the snapshot for its Undo, the files. The person saves at one of these.
  for (const [who, save] of Object.entries({ own, elsewhere, tab })) for (const when of ["after the review", "after the snapshot", "while it is judged"]) {
    const k = await kept(), at = async (moment) => { if (moment === when) await save(k); };
    await k.check();
    await k.call("ai.review");
    await at("after the review");
    await k.call("ai.snapshotLive");
    await at("after the snapshot");
    const keeping = k.call("ai.file", { path: "", action: "accept" });
    keeping.catch(() => {});
    await at("while it is judged");
    const outcome = await keeping.then(() => "kept", (error) => error);
    const now = await k.stored(), theirs = new TextDecoder().decode(await k.workspace.readFile(who === "elsewhere" ? "README.md" : B));
    assert.equal(theirs, "MINE\n", `${who}, ${when}`);
    // A save that came after the whole Keep is simply the newer one; any other refused it whole.
    if (outcome === "kept") { assert.deepEqual([when, now[0]], ["while it is judged", NOW]); continue; }
    assert.deepEqual([outcome.code, outcome.message], ["agent.conflict", "Nothing was kept: you saved something meanwhile. Look at the change again."], `${who}, ${when}`);
    assert.deepEqual([now[0], now[2], now[3]], [WAS, "old\n", null], "no file of the change was written");
    assert.deepEqual((await k.call("ai.review")).map((f) => f.path), [A, B, NEW, OLD], "the agent's change is still there to look at");
    // The tree is another now, so it is checked again; then it is kept.
    await k.check();
    assert.ok(!(await k.call("ai.file", { path: "", action: "accept" })).includes("conflict"));
    assert.deepEqual((await k.stored())[0], NOW);
  }
});

test("a press counts only for what was shown: a save and a new look between the showing and the Keep refuse it", async () => {
  for (const picture of [false, true]) for (const when of ["before the snapshot", "after the snapshot", "in the same moment"]) {
    const k = await kept({ prism: false }), mine = picture ? new Uint8Array([255, 1]) : enc.encode("MINE\n");
    if (picture) { await k.workspace.writeFile(B, new Uint8Array([254, 1])); await k.ai.refresh(); k.ai.branch.vfs.fs.writeFile(`/workspace/${B}`, new Uint8Array([253, 1])); }
    const shown = JSON.stringify(await k.call("ai.review"));
    const at = async (moment) => { if (moment === when) { await k.workspace.writeFile(B, mine); await k.call("ai.review"); } };
    await at("before the snapshot");
    await k.call("ai.snapshotLive");
    await at("after the snapshot");
    const looking = at("in the same moment");
    if (when === "in the same moment") await new Promise((resolve) => setTimeout(resolve, 1));
    await assert.rejects(k.call("ai.file", { path: "", action: "accept", shown }), { code: "agent.conflict" }, `${picture}, ${when}`);
    await looking;
    assert.deepEqual(await k.workspace.readFile(B), mine, `${picture}, ${when}: the person's file is as they saved it`);
    assert.equal((await k.stored())[0], WAS, "no file of the change was written");
    const again = JSON.stringify(await k.call("ai.review"));
    assert.deepEqual([...new Set(await k.call("ai.file", { path: "", action: "accept", shown: again }))], ["accepted"]);
  }
});

test("the page's Undo after Keep all: a removed file comes back, and one written in since stops it, also after a new look", async () => {
  for (const [since, text] of [[null], [A, "MINE\n"], [OLD, "MINE\n"], [OLD, ""]]) {
    const k = await kept({ prism: false });
    const shown = JSON.stringify(await k.call("ai.review"));
    const { undo } = await k.call("ai.snapshotLive");
    const as = standingOf(filesOf(k.ai.branch.vfs, "/workspace"), [A, B, NEW, OLD]);
    await k.call("ai.file", { path: "", action: "accept", shown });
    assert.deepEqual(await k.stored(), AFTER);
    const undoing = () => k.call("ai.undoPromote", { undo, accept: true, only: [A, B, NEW, OLD], as });
    if (since === null) { assert.equal((await undoing()).answer, "apply"); assert.deepEqual(await k.stored(), BEFORE); continue; }
    await k.workspace.writeFile(since, enc.encode(text));
    await k.call("ai.review");
    await assert.rejects(undoing(), { code: "agent.conflict" });
    assert.equal(new TextDecoder().decode(await k.workspace.readFile(since)), text);
    assert.equal((await k.stored())[1], "B\n", "nothing else was undone either");
  }
});

test("with the disk beside it (dev mode): what is kept is saved and written there, a removal stays in the project, and a file the disk refuses is named as saved", async () => {
  for (const refused of [[], [A]]) {
    const posted = [];
    const fetch = async (_url, init) => { const { path } = JSON.parse(init.body); if (refused.includes(path)) return new Response("{}", { status: 403 }); posted.push(path); return new Response("{}"); };
    const k = await kept({ prism: false, over: (workspace) => mirroredWorkspace(workspace, { fetch }) });
    await k.call("ai.review");
    const press = k.call("ai.file", { path: "", action: "accept" });
    if (refused.length) await assert.rejects(press, (error) => error.code === "dev.refused" && error.message.startsWith("Saved in the project, but not on the disk: ") && error.message.includes(A));
    else await press;
    assert.deepEqual(posted.sort(), [A, B, NEW].filter((path) => !refused.includes(path)).sort());
    assert.deepEqual([await k.stored(), ...(await k.copies())], [AFTER, AFTER, AFTER]);
    assert.deepEqual(await k.call("ai.review"), []);
    k.put(B, "B again\n");
    assert.deepEqual(await k.call("ai.file", { path: B, action: "accept" }), ["accepted"], "the next Keep is over the version just saved");
  }
});

test("a part is kept after a save in another file, with no refusal; a look at the files that began before a Keep does not undo it", async () => {
  const k = await kept({ prism: false });
  const [a] = await k.call("ai.review");
  await k.workspace.writeFile("README.md", enc.encode("MINE\n"));
  assert.equal(await k.call("ai.hunk", { path: A, id: a.hunks[0].id, action: "accept" }), "accepted");
  assert.equal((await k.stored())[0], "ONE\ntwo\nthree\nfour\nfive\n");
  // The look has its list of files, and waits; the Keep is asked for meanwhile.
  const { tree } = k.workspace;
  k.workspace.tree = async (path) => { const found = await tree(path); await new Promise((resolve) => setTimeout(resolve, 60)); return found; };
  const look = k.ai.refresh();
  await new Promise((resolve) => setTimeout(resolve, 20));
  await k.call("ai.file", { path: "", action: "accept" });
  await look;
  k.workspace.tree = tree;
  assert.deepEqual([await k.stored(), ...(await k.copies())], [AFTER, AFTER, AFTER]);
  k.put(B, "B again\n");
  assert.deepEqual(await k.call("ai.file", { path: B, action: "accept" }), ["accepted"], "the version is the one just saved");
});

test("a save the store refuses keeps nothing anywhere; a folder with no label of its own is saved without a compare", async () => {
  const k = await kept();
  await k.check();
  await k.call("ai.review");
  const { writeFiles } = k.workspace;
  k.workspace.writeFiles = async () => { throw Object.assign(new Error("no room"), { code: "fs.quota" }); };
  await assert.rejects(k.call("ai.file", { path: "", action: "accept" }), { code: "fs.quota" });
  assert.deepEqual([await k.stored(), ...(await k.copies())], [BEFORE, BEFORE, AFTER]);
  k.workspace.writeFiles = writeFiles;
  await k.call("ai.file", { path: "", action: "accept" });
  assert.deepEqual(await k.stored(), AFTER);

  const bare = await kept({ labelled: false });
  await bare.check();
  await bare.call("ai.review");
  // Such a folder has no version to compare with, so what is saved there meanwhile is not guarded: an open gap, as on
  // main. Here nothing is written meanwhile, and the Keep is saved.
  await bare.call("ai.file", { path: "", action: "accept" });
  assert.deepEqual(await bare.stored(), AFTER);
});

test("Undo after Keep gives the project back as it was, and never over what the person saved since", async () => {
  const begun = async () => {
    const k = await kept();
    await k.check();
    await k.call("ai.review");
    const { undo } = await k.call("ai.snapshotLive");
    await k.call("ai.file", { path: "", action: "accept" });
    await k.call("ai.review");
    // The files as they were kept, as the panel hands them with its Undo.
    const as = standingOf(filesOf(k.ai.branch.vfs, "/workspace"), [A, B, OLD, NEW]);
    return { ...k, back: () => k.call("ai.undoPromote", { undo, accept: true, only: [A, B, OLD, NEW], as }) };
  };
  const k = await begun();
  await k.workspace.writeFile("README.md", enc.encode("mine, elsewhere\n"));
  await k.call("ai.review");
  assert.deepEqual(await k.back(), { answer: "apply", restored: 3 });
  assert.deepEqual([await k.stored(), new TextDecoder().decode(await k.workspace.readFile("README.md"))], [BEFORE, "mine, elsewhere\n"]);
  // A kept file saved after the last look at the files, before the Undo: the Undo would lose it, so nothing is undone.
  const late = await begun();
  await late.workspace.writeFile(A, enc.encode("MINE\n"));
  await assert.rejects(late.back(), { code: "agent.conflict", message: "Not undone: you changed these files after keeping them, and Undo would lose that." });
  assert.deepEqual([new TextDecoder().decode(await late.workspace.readFile(A)), (await late.stored()).slice(1)], ["MINE\n", AFTER.slice(1)]);
  // Another file saved then is not the Undo's: it is undone, and that file stays.
  const other = await begun();
  await other.workspace.writeFile("README.md", enc.encode("MINE\n"));
  assert.deepEqual(await other.back(), { answer: "apply", restored: 3 });
  assert.deepEqual([await other.stored(), new TextDecoder().decode(await other.workspace.readFile("README.md"))], [BEFORE, "MINE\n"]);
});

test("a promote is saved in the same one step, and a save before it stays", async () => {
  const k = await kept();
  await k.check();
  await k.call("ai.promote", { accept: true });
  assert.deepEqual(await k.stored(), AFTER);
  const late = await kept();
  await late.check();
  await late.workspace.writeFile(B, enc.encode("MINE\n"));
  assert.notEqual((await late.call("ai.promote", { accept: true })).answer, "apply");
  assert.deepEqual(await late.stored(), [WAS, "MINE\n", "old\n", null]);
});
