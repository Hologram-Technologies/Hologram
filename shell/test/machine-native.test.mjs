// The native machine's face (machine-native.mjs) held to the tab machine's (machine-app.mjs startMachine) and to the
// plugin contract in docs/NATIVE-MACHINE.md: the same calls, a sleeping machine answered and never refused, and only two
// refusals reaching the page, each by its name.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fetchMachine } from "../machine-app.mjs";
import { nativeMachine, refusalOf, startNativeMachine } from "../machine-native.mjs";
import { labelOf } from "../store.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder();

/** The keys of the face startMachine gives (its returned object), read from its source. */
function emulatorFace() {
  const source = readFileSync(new URL("../machine-app.mjs", import.meta.url), "utf8");
  const start = source.indexOf("export async function startMachine(");
  const body = source.slice(start);
  const open = body.indexOf("\n  return {\n");
  const close = body.indexOf("\n  };\n", open);
  assert.ok(open > 0 && close > open, "startMachine's face is where this test reads it");
  return [...body.slice(open, close).matchAll(/^ {4}([A-Za-z]+)[:,]/gm)].map((m) => m[1]);
}

/**
 * The desktop app's machine plugin as the contract says it answers (hologram-hv's merged model): its state, its
 * window, and how many times it woke. A call from another window is refused (`machine.grant`); a call while waking or
 * sleeping is refused (`machine.busy`); run and type wake a sleeping machine first; files never wake it.
 */
function plugin({ own = true, engine = "native" } = {}) {
  const callbacks = new Map();
  let next = 1;
  const p = { state: "asleep", wakes: 0, calls: [], console: null, files: new Map([["/notes.txt", enc.encode("kept")]]) };
  const refuse = (code) => { throw `${code}: refused by the machine's model`; };
  const wakeNow = async () => {
    p.state = "waking";
    await new Promise((r) => setTimeout(r, 5));
    p.state = "awake";
    p.wakes++;
  };
  const say = (text, index) => callbacks.get(p.console)?.({ message: Array.from(enc.encode(text)), index });
  p.say = say;
  p.internals = {
    transformCallback: (f) => { const id = next++; callbacks.set(id, f); return id; },
    invoke: async (command, args) => {
      p.calls.push([command, args]);
      const name = command.replace(/^plugin:machine\|/, "");
      if (name === "engine") return { engine };
      if (!own) refuse("machine.grant");
      if (p.state === "waking" || p.state === "sleeping") refuse("machine.busy");
      switch (name) {
        case "wake":
          if (p.state === "awake") return { restored: true, ms: 0 };
          await wakeNow();
          return { restored: p.wakes > 1, ms: 42 };
        case "console":
          p.console = Number(String(args.channel).replace("__CHANNEL__:", ""));
          return null;
        case "run":
          if (p.state === "asleep") await wakeNow();
          if (args.command === "exit 3") return { stdout: [], stderr: Array.from(enc.encode("bye\n")), exitCode: 3 };
          return { stdout: Array.from(enc.encode(`ran ${args.command} in ${args.cwd}\n`)), stderr: [], exitCode: 0 };
        case "type":
          if (p.state === "asleep") await wakeNow();
          return null;
        case "files":
          if (args.op === "read") return p.files.has(args.path) ? Array.from(p.files.get(args.path)) : null;
          if (args.op === "write") { p.files.set(args.path, Uint8Array.from(args.bytes)); return null; }
          if (args.op === "list") return [...p.files.keys()].map((name) => ({ name, dir: false }));
          if (args.op === "remove") { p.files.delete(args.path); return null; }
          return refuse("machine.call");
        case "sleep":
          p.state = "sleeping";
          await new Promise((r) => setTimeout(r, 5));
          p.state = "asleep";
          return { label: `blake3:${"a".repeat(64)}`, ms: 7 };
        case "stop":
          p.state = "asleep";
          return null;
        default:
          return refuse("machine.call");
      }
    },
  };
  return p;
}

test("the native face has every call the tab machine's face has", async () => {
  const p = plugin();
  const native = await startNativeMachine(p.internals, { name: "x", places: [] });
  const keys = emulatorFace();
  assert.ok(keys.length >= 15, `read ${keys.length} keys of startMachine's face`);
  const missing = keys.filter((k) => !(k in native));
  assert.deepEqual(missing, [], `the native face lacks ${missing.join(", ")}`);
  assert.equal(native.engine, "native");
});

test("the native engine is chosen only where the desktop app's plugin says native", async () => {
  assert.equal(await nativeMachine({ internals: undefined }), null);
  assert.equal(await nativeMachine({ internals: plugin({ engine: "emulator" }).internals }), null);
  assert.equal(await nativeMachine({ internals: { invoke: async () => { throw "Command plugin:machine|engine not found"; } } }), null);
  const p = plugin();
  assert.equal(await nativeMachine({ internals: p.internals }), p.internals);
});

test("a command's answer: its output as run gives it, and stdout, stderr and exit code as task gives them", async () => {
  const p = plugin();
  const m = await startNativeMachine(p.internals, { name: "x", places: [] });
  assert.equal(await m.run("uname -a"), "ran uname -a in /workspace");
  assert.deepEqual(await m.task("exit 3", { cwd: "/root" }), { stdout: "", stderr: "bye\n", exitCode: 3 });
  const run = p.calls.find(([c, a]) => c === "plugin:machine|run" && a.command === "exit 3");
  assert.equal(run[1].cwd, "/root");
  assert.equal(typeof run[1].timeoutMs, "number");
});

test("a sleeping machine is answered, never refused: files without waking, run and type by waking it", async () => {
  const p = plugin();
  const m = await startNativeMachine(p.internals, { name: "x", places: [] });
  assert.equal(p.wakes, 1);
  const slept = await m.sleep();
  assert.equal(slept.label, `blake3:${"a".repeat(64)}`);
  assert.equal(slept.manifest, null);
  assert.equal(dec.decode(await m.shared.read("/notes.txt")), "kept");
  await m.shared.write("/new.txt", enc.encode("hi"));
  assert.equal(p.wakes, 1, "files did not wake it");
  assert.equal(await m.run("true"), "ran true in /workspace");
  assert.equal(p.wakes, 2, "run woke it");
  assert.equal(await m.shared.read("/missing"), undefined);
});

test("the two refusals reach the page by name, and nothing else is refused", async () => {
  const other = plugin({ own: false });
  await assert.rejects(startNativeMachine(other.internals, { name: "x", places: [] }), (e) => e.code === "machine.grant");
  const p = plugin();
  const m = await startNativeMachine(p.internals, { name: "x", places: [] });
  const sleeping = m.sleep();
  await assert.rejects(m.run("true"), (e) => e.code === "machine.busy");
  await sleeping;
  assert.equal(refusalOf("machine.busy: the machine is going to sleep").code, "machine.busy");
  assert.equal(refusalOf({ code: "machine.grant", message: "no" }).code, "machine.grant");
  assert.equal(refusalOf("something else").code, "machine.native");
});

test("the console's bytes arrive in order, to every listener and to what it printed lately", async () => {
  const p = plugin();
  const m = await startNativeMachine(p.internals, { name: "x", places: [] });
  const heard = [];
  m.output((text) => heard.push(text));
  p.say("two ", 1);
  p.say("one ", 0);
  p.say("three", 2);
  assert.deepEqual(heard, ["one ", "two ", "three"]);
  assert.equal(m.recent(), "one two three");
  const seen = [];
  const t = m.terminal((text) => seen.push(text));
  assert.equal(seen[0], "one two three");
  let typed = 0;
  m.onTyped(() => typed++);
  await t.write("ls\r");
  await m.agentType("pwd\r");
  assert.equal(typed, 1, "only the page's typing is the person's");
  t.close();
});

test("a native machine fetches its record only, none of the emulator's parts", async () => {
  const fields = { schema: "holospace/machine/2", arch: "x86_64", emulator: { module: `blake3:${"b".repeat(64)}`, wasm: `blake3:${"c".repeat(64)}` }, named: { manifest: `blake3:${"d".repeat(64)}` } };
  const record = enc.encode(JSON.stringify({ ...fields, native: { base: `blake3:${"e".repeat(64)}`, arch: "x86_64" } }));
  const name = labelOf(record);
  const asked = [];
  const fetchBytes = async (url) => { asked.push(url); if (url.endsWith(name.slice(7))) return record; throw new Error(`not served: ${url}`); };
  const parts = await fetchMachine(name, { from: "https://example.test/", fetchBytes, native: true });
  assert.equal(parts.native, true);
  assert.equal(parts.name, name);
  assert.equal(parts.record.arch, "x86_64");
  assert.equal(asked.length, 1);
  await assert.rejects(fetchMachine(name, { from: "https://example.test/", fetchBytes }), /not served/);
  // A record that names no native base runs in the emulator: its parts are fetched, native or not.
  const plain = enc.encode(JSON.stringify(fields));
  const plainName = labelOf(plain);
  const fetchPlain = async (url) => { if (url.endsWith(plainName.slice(7))) return plain; throw new Error(`not served: ${url}`); };
  await assert.rejects(fetchMachine(plainName, { from: "https://example.test/", fetchBytes: fetchPlain, native: true }), /not served/);
});
