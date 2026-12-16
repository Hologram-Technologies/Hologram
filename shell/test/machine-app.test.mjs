// What a command line answers, read from what Alpine's shell printed for it (machine-app.mjs).
import assert from "node:assert/strict";
import test from "node:test";
import { answerBetween, echoEnd, fetchAcross, plain, promptAt } from "../machine-app.mjs";
import { labelOf } from "../store.mjs";

// What the shell answered after a command: past its echo, up to the prompt, as run() reads it.
const answerOf = (printed, line, prompt = "localhost:/workspace# ") => {
  const seen = plain(printed);
  return answerBetween(seen, echoEnd(seen, line), seen.lastIndexOf(prompt));
};

// Debian's bash, as Firefox has seen it: the answer, then a line ending and the next prompt's own (bracketed paste
// on, a fresh line) arriving apart, so two line endings stand before the prompt. The answer is the same either way.
test("an answer is the same however many line endings stand before the prompt", () => {
  const prompt = "root@holo-debian:~# ";
  const line = "systemctl is-system-running";
  assert.equal(answerOf(`${line}\r\n\u001b[?2004lrunning\r\n\u001b[?2004h${prompt}`, line, prompt), "running");
  assert.equal(answerOf(`${line}\r\n\u001b[?2004lrunning\r\n\r\n\u001b[?2004h${prompt}`, line, prompt), "running");
  assert.equal(answerOf(`${line}\r\n\u001b[?2004lrunning\r\n\r\r\n\u001b[?2004h${prompt}`, line, prompt), "running");
  // Blank lines inside an answer are the answer's own.
  assert.equal(answerOf(`${line}\r\none\r\n\r\ntwo\r\n${prompt}`, line, prompt), "one\n\ntwo");
});

test("a command line longer than the terminal is wide answers without a piece of its echo", () => {
  // Alpine's shell, as it printed these (the line editor breaks its echo with "\r\r\n").
  const line = "cat /etc/alpine-release; uname -srm; cat /proc/cmdline | grep -o init_on_free=1";
  const printed = "cat /etc/alpine-release; uname -srm; cat /proc/cmdline | g\r\r\nrep -o init_on_free=1\r\n3.24.4\r\nLinux 6.18.60-0-virt x86_64\r\ninit_on_free=1\r\nlocalhost:/workspace# \u001b[6n";
  assert.equal(answerOf(printed, line), "3.24.4\nLinux 6.18.60-0-virt x86_64\ninit_on_free=1");

  const x = "x".repeat(170);
  const long = `echo ${x}; echo done`;
  const printedLong = `echo ${x.slice(0, 55)}\r\r\n${x.slice(55, 135)}\r\r\n${x.slice(135)}; echo done\r\n${x}\r\ndone\r\nlocalhost:/workspace# \u001b[6n`;
  assert.equal(answerOf(printedLong, long), `${x}\ndone`);
});

test("a short command line answers as before, and an echo still arriving is waited for", () => {
  assert.equal(answerOf("uname -m\r\nx86_64\r\nlocalhost:/workspace# ", "uname -m"), "x86_64");
  assert.equal(echoEnd(plain("cat /etc/alpine-rel"), "cat /etc/alpine-release"), -1);
  // A line rewritten in place (a carriage return alone) still shows only what was written last.
  assert.equal(plain("10%\r55%\r100%\r\n"), "100%\n");
});

// A record that names its startup parts gzipped as well: the gzipped ones are fetched, unpacked and held to the
// parts' own labels; a gzipped part that unpacks to other bytes is refused; a catalog lists its machines.
test("a machine's gzipped parts are unpacked and held to their own labels, and a catalog lists its machines", async () => {
  const { gzipSync } = await import("node:zlib");
  const { labelOf } = await import("../store.mjs");
  const objects = new Map();
  const put = (bytes) => { const b = new Uint8Array(bytes); const l = labelOf(b); objects.set(l.slice(7), b); return l; };
  const enc = new TextEncoder();
  const module = enc.encode("export default 1;"), wasm = new Uint8Array(4096).fill(7), hot = new Uint8Array(8192).fill(3);
  const record = {
    arch: "x86_64", schema: "holospace/machine/2", prompt: "# ",
    emulator: { module: put(module), wasm: put(wasm), gz: { module: put(gzipSync(module)), wasm: put(gzipSync(wasm)) } },
    named: { manifest: put(enc.encode("manifest")), hot: { index: put(new Uint8Array(32)), pack: labelOf(hot), gz: put(gzipSync(hot)) } },
  };
  const name = put(enc.encode(JSON.stringify(record)));
  const fetchBytes = async (url) => { const hex = url.slice(url.lastIndexOf("/") + 1); if (!objects.has(hex)) throw new Error(`no ${hex}`); return objects.get(hex); };
  const { fetchMachine } = await import("../machine-app.mjs");
  const parts = await fetchMachine(name, { from: "https://example.invalid/kappa/", fetchBytes });
  assert.deepEqual(parts.wasm, wasm);
  assert.deepEqual(parts.module, module);
  assert.deepEqual(parts.packs[labelOf(hot)], hot);
  // The raw hot pack was never fetched: only its gzipped form is published here.
  assert.equal(objects.has(labelOf(hot).slice(7)), false);

  const lying = { ...record, named: { ...record.named, hot: { ...record.named.hot, gz: put(gzipSync(new Uint8Array(8192).fill(4))) } } };
  await assert.rejects(fetchMachine(put(enc.encode(JSON.stringify(lying))), { from: "https://example.invalid/kappa/", fetchBytes }), (e) => e.code === "machine.altered");

  const catalog = put(enc.encode(JSON.stringify({ schema: "holospace/machines/1", machines: [{ id: "a", name: "A", line: "first", machine: name }] })));
  assert.deepEqual(await fetchMachine(catalog, { from: "https://example.invalid/kappa/", fetchBytes }), { catalog: [{ id: "a", name: "A", line: "first", machine: name }] });
});

test("a machine's part is asked of the next place when one throttles, lacks it or serves other bytes", async () => {
  const bytes = new TextEncoder().encode("a machine's part");
  const hex = labelOf(bytes).slice(7);
  const asked = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    asked.push(url);
    if (url.startsWith("https://busy.test/")) return new Response("slow down", { status: 429 });
    if (url.startsWith("https://wrong.test/")) return new Response("other bytes");
    if (url.startsWith("https://gone.test/")) throw new TypeError("Failed to fetch");
    return new Response(bytes);
  };
  try {
    const across = fetchAcross(["https://busy.test/x/", "https://wrong.test/x/", "https://gone.test/x/", "https://site.test/kappa/"], { rounds: 1 });
    assert.deepEqual(await across(`https://busy.test/x/${hex}`), bytes);
    assert.deepEqual(asked, ["busy", "wrong", "gone", "site"].map((h, i) => `https://${h}.test/${i === 3 ? "kappa" : "x"}/${hex}`));
    // A refusal that is not for load (403) is the answer: the part is not taken from a place that forbids it.
    globalThis.fetch = async () => new Response("no", { status: 403 });
    await assert.rejects(fetchAcross(["https://busy.test/x/"], { rounds: 1 })(`https://busy.test/x/${hex}`), { code: "machine.fetch" });
  } finally { globalThis.fetch = real; }
});

// A shell's prompt names its directory, so `cd` changes it. The prompt is found wherever the shell stands.
test("the prompt is found after cd changed the directory it names, and a prompt with no directory is its own text", () => {
  assert.equal(promptAt("cd /tmp; pwd\n/tmp\nlocalhost:/tmp# ", "localhost:/workspace# "), 18);
  assert.equal(promptAt("pwd\n/root/a b\nroot@holo-debian:~/a b# ", "root@holo-debian:~# "), 14);
  assert.equal(promptAt("ls\nlocalhost:/workspace# ", "localhost:/workspace# "), 3, "where it was recorded, as before");
  assert.equal(promptAt("one\nlocalhost:/a# two\nlocalhost:/b# ", "localhost:/workspace# "), 22, "the last one");
  assert.equal(promptAt("echo localhost:\nlocalhost:\n", "localhost:/workspace# "), -1, "not back yet");
  assert.equal(promptAt("id\nuid=0\n# ", "# "), 9);
  assert.equal(promptAt("a.b:x$ ", "a.b:~$ "), 0, "the prompt's own characters are read as text, not as a pattern");
  assert.equal(promptAt("aXb:x$ ", "a.b:~$ "), -1);
});

// After `cd`, the command answers and so does every command after it (it did not: the recorded prompt never came back).
test("a command that changes the shell's directory answers, and so does the next", async () => {
  const PROMPT = "localhost:/workspace# ";
  class FakeWorker {
    constructor() { this.dir = "/workspace"; }
    print(text) { setTimeout(() => this.onmessage?.({ data: { kind: "output", text } }), 0); }
    postMessage(message) {
      const reply = (value) => setTimeout(() => this.onmessage?.({ data: { id: message.id, ok: true, value } }), 0);
      if (message.kind === "start") { setTimeout(() => this.onmessage?.({ data: { kind: "ready", answered: true } }), 0); return reply({ loadMs: 0, resumeMs: 0 }); }
      if (message.kind === "input") {
        const line = message.text.replace(/\n$/, "");
        const to = /^cd (\S+); pwd$/.exec(line);
        if (to) this.dir = to[1];
        this.print(`${line}\r\n${this.dir}\r\nlocalhost:${this.dir}# `);
        return reply(true);
      }
      reply(null);
    }
    terminate() {}
  }
  const saved = [globalThis.Worker, Object.getOwnPropertyDescriptor(globalThis, "location")];
  globalThis.Worker = FakeWorker;
  Object.defineProperty(globalThis, "location", { value: new URL("http://localhost/space.html"), configurable: true });
  try {
    const { startMachine } = await import("../machine-app.mjs");
    const machine = await startMachine({ record: { arch: "x86_64", prompt: PROMPT }, module: new Uint8Array(0), wasm: new Uint8Array(8), snapshot: new Uint8Array(8) }, { worker: new URL("http://localhost/machine-worker.mjs"), timeoutMs: 400 });
    const began = performance.now();
    assert.equal(await machine.run("cd /tmp; pwd"), "/tmp");
    assert.equal(await machine.run("pwd"), "/tmp");
    assert.ok(performance.now() - began < 350, "neither waited out its time");
    machine.stop?.();
  } finally {
    globalThis.Worker = saved[0];
    if (saved[1]) Object.defineProperty(globalThis, "location", saved[1]); else delete globalThis.location;
  }
});

// A command that outlives its answer's time: what it printed so far is its answer, line endings dropped, and the next
// command is typed only once its prompt is back, so each answer after is its own.
test("after a command outlives its answer's time, its answer is trimmed, the next waits for its prompt, and every answer is its own", async () => {
  const PROMPT = "root@holo-debian:~# ";
  // A shell behind a terminal: what is typed is echoed at once (type-ahead included); lines run one at a time. "slow"
  // prints "running" at once and its prompt 300 ms later; any other prints "<line>-out".
  class FakeWorker {
    constructor() { this.lines = []; this.busy = false; }
    print(text) { setTimeout(() => this.onmessage?.({ data: { kind: "output", text } }), 0); }
    next() {
      if (this.busy || this.lines.length === 0) return;
      const line = this.lines.shift();
      this.busy = true;
      if (line === "slow") this.print("running\r\n");
      setTimeout(() => { this.print(`${line === "slow" ? "" : `${line}-out\r\n`}${PROMPT}`); this.busy = false; this.next(); }, line === "slow" ? 300 : 5);
    }
    postMessage(message) {
      const reply = (value) => setTimeout(() => this.onmessage?.({ data: { id: message.id, ok: true, value } }), 0);
      // As the real worker does once its clock is set: the shell answers, and commands may be timed.
      if (message.kind === "start") { setTimeout(() => this.onmessage?.({ data: { kind: "ready", answered: true } }), 0); return reply({ loadMs: 0, resumeMs: 0 }); }
      if (message.kind === "input") {
        this.print(message.text.replace(/\n/g, "\r\n"));
        for (const line of message.text.split("\n").filter(Boolean)) this.lines.push(line);
        this.next();
        return reply(true);
      }
      reply(null);
    }
    terminate() {}
  }
  const saved = [globalThis.Worker, Object.getOwnPropertyDescriptor(globalThis, "location")];
  globalThis.Worker = FakeWorker;
  Object.defineProperty(globalThis, "location", { value: new URL("http://localhost/space.html"), configurable: true });
  try {
    const { startMachine } = await import("../machine-app.mjs");
    const machine = await startMachine({ record: { arch: "x86_64", prompt: PROMPT }, module: new Uint8Array(0), wasm: new Uint8Array(8), snapshot: new Uint8Array(8) }, { worker: new URL("http://localhost/machine-worker.mjs"), timeoutMs: 100 });
    assert.equal(await machine.run("slow"), "running", "what it printed when its time was up, without the line ending");
    assert.equal(await machine.run("fast"), "fast-out");
    assert.equal(await machine.run("again"), "again-out");
    machine.stop?.();
  } finally {
    globalThis.Worker = saved[0];
    if (saved[1]) Object.defineProperty(globalThis, "location", saved[1]); else delete globalThis.location;
  }
});

// The first command is timed from when the guest's shell answers, not from when it was typed: a guest slow to set its
// clock holds what is typed, and the command must not run out of time before the guest has seen it.
test("a command typed before the shell answers is timed from when it answers, and gets its own answer", async () => {
  const PROMPT = "/ # ";
  let worker = null;
  class SlowWorker {
    constructor() { worker = this; this.held = []; this.answered = false; }
    print(text) { setTimeout(() => this.onmessage?.({ data: { kind: "output", text } }), 0); }
    answer() {
      this.answered = true;
      this.onmessage?.({ data: { kind: "ready", answered: true } });
      for (const text of this.held.splice(0)) this.type(text);
    }
    type(text) { this.print(text.replace(/\n/g, "\r\n")); for (const line of text.split("\n").filter(Boolean)) this.print(`${line}-out\r\n${PROMPT}`); }
    postMessage(message) {
      const reply = (value) => setTimeout(() => this.onmessage?.({ data: { id: message.id, ok: true, value } }), 0);
      if (message.kind === "start") return reply({ loadMs: 0, resumeMs: 0 });
      if (message.kind === "input") { if (this.answered) this.type(message.text); else this.held.push(message.text); return reply(true); }
      reply(null);
    }
    terminate() {}
  }
  const saved = [globalThis.Worker, Object.getOwnPropertyDescriptor(globalThis, "location")];
  globalThis.Worker = SlowWorker;
  Object.defineProperty(globalThis, "location", { value: new URL("http://localhost/space.html"), configurable: true });
  try {
    const { startMachine } = await import("../machine-app.mjs");
    const machine = await startMachine({ record: { arch: "x86_64", prompt: PROMPT }, module: new Uint8Array(0), wasm: new Uint8Array(8), snapshot: new Uint8Array(8) }, { worker: new URL("http://localhost/machine-worker.mjs"), timeoutMs: 100 });
    const asked = machine.run("first");
    // The shell answers three times later than a command's time.
    setTimeout(() => worker.answer(), 300);
    assert.equal(await asked, "first-out", "the first command waited for the shell, then was answered in its own time");
    assert.equal(await machine.run("second"), "second-out");
    machine.stop?.();
  } finally {
    globalThis.Worker = saved[0];
    if (saved[1]) Object.defineProperty(globalThis, "location", saved[1]); else delete globalThis.location;
  }
});

// A worker that never says its shell answers holds the first command back four times its time at most, not forever.
test("a command is typed after four times its time when the shell is never said to answer", async () => {
  const PROMPT = "/ # ";
  class SilentWorker {
    print(text) { setTimeout(() => this.onmessage?.({ data: { kind: "output", text } }), 0); }
    postMessage(message) {
      const reply = (value) => setTimeout(() => this.onmessage?.({ data: { id: message.id, ok: true, value } }), 0);
      if (message.kind === "input") { this.print(message.text.replace(/\n/g, "\r\n")); for (const line of message.text.split("\n").filter(Boolean)) this.print(`${line}-out\r\n${PROMPT}`); }
      reply(message.kind === "start" ? { loadMs: 0, resumeMs: 0 } : true);
    }
    terminate() {}
  }
  const saved = [globalThis.Worker, Object.getOwnPropertyDescriptor(globalThis, "location")];
  globalThis.Worker = SilentWorker;
  Object.defineProperty(globalThis, "location", { value: new URL("http://localhost/space.html"), configurable: true });
  try {
    const { startMachine } = await import("../machine-app.mjs");
    const machine = await startMachine({ record: { arch: "x86_64", prompt: PROMPT }, module: new Uint8Array(0), wasm: new Uint8Array(8), snapshot: new Uint8Array(8) }, { worker: new URL("http://localhost/machine-worker.mjs"), timeoutMs: 50 });
    const from = Date.now();
    assert.equal(await machine.run("first"), "first-out");
    assert.ok(Date.now() - from < 1000, "held back for about four times its time, not forever");
    assert.equal(await machine.run("second"), "second-out");
    machine.stop?.();
  } finally {
    globalThis.Worker = saved[0];
    if (saved[1]) Object.defineProperty(globalThis, "location", saved[1]); else delete globalThis.location;
  }
});

// An earlier command's last line end and prompt, printed after a command was asked, are not its echo and its prompt.
test("an earlier command's prompt is not taken for a command's own", () => {
  const prompt = "root@holo-debian:~# ";
  const line = "cat /workspace/kept.txt";
  const old = plain(`\r\n\u001b[?2004h${prompt}`);
  assert.equal(echoEnd(old, line), -1, "nothing of the command is echoed yet");
  const seen = plain(`\r\n\u001b[?2004h${prompt}${line}\r\n\u001b[?2004lkept-42\r\n\u001b[?2004h${prompt}`);
  assert.equal(answerBetween(seen, echoEnd(seen, line), promptAt(seen, prompt)), "kept-42");
});

// Debian's bash does not echo every line as it was typed (as it printed these in Firefox, 2026-12-16): at the terminal's
// edge it prints the next character, a carriage return and that character again, and "é" is printed as its bytes.
test("a command whose echo is not what was typed answers, an earlier command's prompt before it or not", () => {
  const back = "\r\n\u001b[?2004hroot@holo-debian:/workspace# ";
  const nine = "abcdefghi ".repeat(9).trim();
  for (const [line, echo, right] of [
    [`echo ${nine}; echo end`, "echo abcdefghi abcdefghi abcdefghi abcdefghi abcdefg\rghi abcdefghi abcdefghi abcdefghi abcdefghi; echo end", `${nine}\nend`],
    [". /etc/os-release; echo $VERSION_CODENAME; uname -r | cut -d. -f1,2; uname -m", ". /etc/os-release; echo $VERSION_CODENAME; uname -r \r | cut -d. -f1,2; uname -m", "trixie\n6.12\nx86_64"],
    ["echo café", "echo caf\\303\\251", "café"],
    ["printf 'a\tb\\n'", "printf 'a\u0007b\\n'", "ab"],
  ]) {
    const printed = `${echo}\r\n\u001b[?2004l\r${right.replace(/\n/g, "\r\n")}${back}`;
    for (const before of ["", back]) assert.equal(answerOf(before + printed, line, "root@holo-debian:/workspace# "), right, JSON.stringify(before + echo));
    assert.equal(echoEnd(plain(back + echo), line), -1, "not all echoed yet");
  }
  // An output that holds the whole command line is all answered; a background job's line before the echo loses nothing.
  const [long, edge] = [`echo ${nine}; echo end`, "echo abcdefghi abcdefghi abcdefghi abcdefghi abcdefg\rghi abcdefghi abcdefghi abcdefghi abcdefghi; echo end"];
  assert.equal(answerOf(`${edge}\r\n\u001b[?2004l\rfirst\r\n  501  ${long}\r\nafter${back}`, long, "root@holo-debian:/workspace# "), `first\n  501  ${long}\nafter`);
  assert.equal(answerOf(`[1]+  Done   sleep 1\r\necho kept\r\nkept${back}`, "echo kept", "root@holo-debian:/workspace# "), "echo kept\nkept");
  // Alpine's shell, whose echo breaks with a line feed of its own: its first piece, arrived alone, ends no answer.
  const alpine = "localhost:/workspace# ";
  const whole = `echo abcdefghi abcdefghi abcdefghi abcdefghi abcdefghi abc\r\r\ndefghi abcdefghi abcdefghi abcdefghi; echo end\r\n${nine}\r\nend\r\n${alpine}`;
  for (const before of ["", `\r\n${alpine}`]) assert.equal(answerOf(before + whole, `echo ${nine}; echo end`, alpine), `${nine}\nend`);
  const piece = plain(`\r\n${alpine}${whole.slice(0, whole.indexOf("defghi abcdefghi abcdefghi abcdefghi; echo end"))}`);
  assert.ok(promptAt(piece, alpine) < echoEnd(piece, `echo ${nine}; echo end`), "no prompt after it yet, so no answer");
  for (const before of ["", `\r\n${alpine}`]) assert.equal(answerOf(`${before}printf 'a\u0007b\\n'\r\nab\r\n${alpine}`, "printf 'a\tb\\n'", alpine), "ab");
});

// After Ctrl-C, Debian's bash can go back to the start of its prompt's line and print no prompt again (5 of 83 times in
// Firefox and WebKit, 2026-12-16). It is not ready then: a command typed there ran without its first letter ("=0" for
// "i=0", WebKit). So the next command is refused, and not typed, until a key typed in the terminal brings a prompt.
test("after a Ctrl-C that brought no new prompt, every command is refused and not typed, until a key brings one", async () => {
  const saved = [globalThis.Worker, Object.getOwnPropertyDescriptor(globalThis, "location")];
  globalThis.Worker = ConsoleWorker;
  Object.defineProperty(globalThis, "location", { value: new URL("http://localhost/space.html"), configurable: true });
  try {
    const { startMachine } = await import("../machine-app.mjs");
    const machine = await startMachine({ record: { arch: "x86_64", prompt: CONSOLE_PROMPT }, module: new Uint8Array(0), wasm: new Uint8Array(8), snapshot: new Uint8Array(8) }, { worker: new URL("http://localhost/machine-worker.mjs"), timeoutMs: 100 });
    assert.equal(await machine.run("first"), "first-out");
    const terminal = machine.terminal(() => {});
    ConsoleWorker.inputs = [];
    terminal.write("\u0003");
    ConsoleWorker.latest.print("\u001b[?2004l\r\u001b[?2004h");
    for (const ask of ["held", "held too"]) await assert.rejects(machine.run(ask), { code: "machine.busy", message: /^the command was not typed: .* then ask again$/ });
    assert.deepEqual(ConsoleWorker.inputs, ["\u0003"], "nothing typed");
    terminal.write("\r");
    assert.equal(await machine.run("after"), "after-out");
    machine.stop?.();
  } finally {
    globalThis.Worker = saved[0];
    if (saved[1]) Object.defineProperty(globalThis, "location", saved[1]); else delete globalThis.location;
  }
});

// A terminal and an asked command on one console: the shell runs a line at a time, "slow" for 200 ms, and prints its
// prompt apart from a line's output, as Firefox has seen it.
const CONSOLE_PROMPT = "root@holo-debian:~# ";
class ConsoleWorker {
  constructor() { ConsoleWorker.inputs = []; ConsoleWorker.latest = this; this.counted = 0; this.line = ""; this.lines = []; this.busy = false; }
  print(text) { this.onmessage?.({ data: { kind: "output", text } }); }
  next() {
    if (this.busy || this.lines.length === 0) return;
    const line = this.lines.shift();
    this.busy = true;
    const late = line === "slow" || (line === "count" && this.counted === 0);
    const said = line === "count" ? `count-${++this.counted}` : `${line}-out`;
    setTimeout(() => {
      this.print(said);
      setTimeout(() => { this.busy = false; this.print(`\r\n\u001b[?2004h${CONSOLE_PROMPT}`); this.next(); }, 40);
    }, line === "long" ? 600 : late ? 200 : 5);
  }
  postMessage(message) {
    const reply = (value) => setTimeout(() => this.onmessage?.({ data: { id: message.id, ok: true, value } }), 0);
    if (message.kind === "start") { setTimeout(() => this.onmessage?.({ data: { kind: "ready", answered: true } }), 0); return reply({ loadMs: 0, resumeMs: 0 }); }
    if (message.kind === "input") {
      ConsoleWorker.inputs.push(message.text);
      setTimeout(() => {
        for (const key of message.text) {
          if (key < " " && key !== "\n" && key !== "\r") continue;   // a key that prints nothing
          this.print(key === "\n" || key === "\r" ? "\r\n" : key);
          if (key !== "\n" && key !== "\r") { this.line += key; continue; }
          this.lines.push(this.line);
          this.line = "";
        }
        this.next();
      }, 5);
      return reply(true);
    }
    if (message.kind === "size") ConsoleWorker.inputs.push(`size ${message.cols}${this.busy || this.line ? ", while a command runs" : ""}`);
    reply(true);
  }
  terminate() {}
}

test("a command asked while a terminal's is finishing gets its own answer, and a half-typed line is refused by name", async () => {
  const saved = [globalThis.Worker, Object.getOwnPropertyDescriptor(globalThis, "location")];
  globalThis.Worker = ConsoleWorker;
  Object.defineProperty(globalThis, "location", { value: new URL("http://localhost/space.html"), configurable: true });
  try {
    const { startMachine } = await import("../machine-app.mjs");
    const machine = await startMachine({ record: { arch: "x86_64", prompt: CONSOLE_PROMPT }, module: new Uint8Array(0), wasm: new Uint8Array(8), snapshot: new Uint8Array(8) }, { worker: new URL("http://localhost/machine-worker.mjs"), timeoutMs: 100 });
    assert.equal(await machine.run("first"), "first-out");
    let shown = "";
    const terminal = machine.terminal((text) => { shown += text; });
    for (const key of "slow\r") terminal.write(key);
    while (!shown.includes("slow-out")) await new Promise((done) => setTimeout(done, 1));
    assert.equal(await machine.run("asked"), "asked-out", "its own answer, not the earlier command's prompt");
    for (const key of "half") terminal.write(key);
    const began = performance.now();
    await assert.rejects(machine.run("held"), { code: "machine.busy" });
    assert.ok(performance.now() - began < 2000, "refused in a limited time");
    assert.ok(!ConsoleWorker.inputs.some((text) => text.includes("held")), "and never typed into the half-typed line");
    terminal.write("\r");
    assert.equal(await machine.run("after"), "after-out", "the line ended, the next command answers");
    terminal.write("\u0001");
    assert.equal(await machine.run("last"), "last-out", "a key that prints nothing does not hold the console for ever");
    machine.stop?.();
  } finally {
    globalThis.Worker = saved[0];
    if (saved[1]) Object.defineProperty(globalThis, "location", saved[1]); else delete globalThis.location;
  }
});

// An answer is the asked command's own, never the one before it: after an answer taken too early, the next command was
// given the earlier one's (Firefox on the live site, 2026-12-16, round 2), and what a command prints after its time is up
// is nobody's answer.
test("no answer is given to a later command, after a typed command or one that ran out of time", async () => {
  const saved = [globalThis.Worker, Object.getOwnPropertyDescriptor(globalThis, "location")];
  globalThis.Worker = ConsoleWorker;
  Object.defineProperty(globalThis, "location", { value: new URL("http://localhost/space.html"), configurable: true });
  try {
    const { startMachine } = await import("../machine-app.mjs");
    const machine = await startMachine({ record: { arch: "x86_64", prompt: CONSOLE_PROMPT }, module: new Uint8Array(0), wasm: new Uint8Array(8), snapshot: new Uint8Array(8) }, { worker: new URL("http://localhost/machine-worker.mjs"), timeoutMs: 100 });
    let shown = "";
    const terminal = machine.terminal((text) => { shown += text; });
    for (const key of "typed\r") terminal.write(key);
    while (!shown.includes("typed-out")) await new Promise((done) => setTimeout(done, 1));
    assert.deepEqual([await machine.run("one"), await machine.run("two"), await machine.run("three")], ["one-out", "two-out", "three-out"]);
    assert.equal(await machine.run("slow"), "", "nothing printed in its time");
    assert.deepEqual([await machine.run("four"), await machine.run("five")], ["four-out", "five-out"], "what it printed later is in neither");
    assert.deepEqual([await machine.run("count"), await machine.run("count")], ["", "count-2"], "nor is it given to the same command asked again");
    machine.stop?.();
  } finally {
    globalThis.Worker = saved[0];
    if (saved[1]) Object.defineProperty(globalThis, "location", saved[1]); else delete globalThis.location;
  }
});

// A PC whose screen is its console (FreeDOS) records no prompt: each command answers with what was printed in its time.
test("a machine with no recorded prompt answers one command after another", async () => {
  class PlainWorker {
    postMessage(message) {
      setTimeout(() => {
        if (message.kind === "input") this.onmessage?.({ data: { kind: "output", text: message.text.replace(/^(.*)\n$/, "$1\r\n$1-out\r\n") } });
        this.onmessage?.({ data: { id: message.id, ok: true, value: { loadMs: 0, resumeMs: 0 } } });
      }, 0);
    }
    terminate() {}
  }
  const saved = [globalThis.Worker, Object.getOwnPropertyDescriptor(globalThis, "location")];
  globalThis.Worker = PlainWorker;
  Object.defineProperty(globalThis, "location", { value: new URL("http://localhost/space.html"), configurable: true });
  try {
    const { startMachine } = await import("../machine-app.mjs");
    const machine = await startMachine({ record: { arch: "i686" }, module: new Uint8Array(0), wasm: new Uint8Array(8), snapshot: new Uint8Array(8) }, { worker: new URL("http://localhost/machine-worker.mjs"), timeoutMs: 50 });
    assert.equal(await machine.run("dir"), "dir-out");
    assert.equal(await machine.run("ver"), "ver-out");
    machine.stop?.();
  } finally {
    globalThis.Worker = saved[0];
    if (saved[1]) Object.defineProperty(globalThis, "location", saved[1]); else delete globalThis.location;
  }
});

// The worker types a terminal's size into the console as a hidden command and shows nothing until it is done: told
// while another command ran, it hid that command's answer and its prompt (WebKit's "" after 30 s, 2026-12-16, fits it).
for (const when of ["before a typed command", "during one", "after its output, its prompt not back yet"]) test(`a terminal's size changed ${when} is told between commands, and the next command answers`, async () => {
  const saved = [globalThis.Worker, Object.getOwnPropertyDescriptor(globalThis, "location")];
  globalThis.Worker = ConsoleWorker;
  Object.defineProperty(globalThis, "location", { value: new URL("http://localhost/space.html"), configurable: true });
  try {
    const { startMachine } = await import("../machine-app.mjs");
    const machine = await startMachine({ record: { arch: "x86_64", prompt: CONSOLE_PROMPT }, module: new Uint8Array(0), wasm: new Uint8Array(8), snapshot: new Uint8Array(8) }, { worker: new URL("http://localhost/machine-worker.mjs"), timeoutMs: 400 });
    let shown = "";
    const terminal = machine.terminal((text) => { shown += text; });
    if (when.startsWith("before")) terminal.resize(100, 30);
    terminal.write("slow\r");
    if (when.startsWith("during")) { await new Promise((done) => setTimeout(done, 50)); terminal.resize(100, 30); }
    while (!shown.includes("slow-out")) await new Promise((done) => setTimeout(done, 1));
    if (when.startsWith("after")) terminal.resize(100, 30);
    assert.equal(await machine.run("asked"), "asked-out");
    assert.deepEqual(ConsoleWorker.inputs, when.startsWith("before") ? ["size 100", "slow\r", "asked\n"] : ["slow\r", "size 100", "asked\n"]);
    machine.stop?.();
  } finally {
    globalThis.Worker = saved[0];
    if (saved[1]) Object.defineProperty(globalThis, "location", saved[1]); else delete globalThis.location;
  }
});

test("a terminal's size waits for an answer, an ended line and the prompt; only the last is told, and none is dropped", async () => {
  const saved = [globalThis.Worker, Object.getOwnPropertyDescriptor(globalThis, "location")];
  globalThis.Worker = ConsoleWorker;
  Object.defineProperty(globalThis, "location", { value: new URL("http://localhost/space.html"), configurable: true });
  try {
    const { startMachine } = await import("../machine-app.mjs");
    const machine = await startMachine({ record: { arch: "x86_64", prompt: CONSOLE_PROMPT }, module: new Uint8Array(0), wasm: new Uint8Array(8), snapshot: new Uint8Array(8) }, { worker: new URL("http://localhost/machine-worker.mjs"), timeoutMs: 400 });
    const terminal = machine.terminal(() => {});
    const pause = (ms) => new Promise((done) => setTimeout(done, ms));
    const told = async (what, inputs) => { await pause(20); assert.deepEqual(ConsoleWorker.inputs.splice(0), inputs, what); };
    const asked = machine.run("slow");
    await pause(50);
    for (const cols of [100, 110, 120]) terminal.resize(cols, 30);
    assert.equal(await asked, "slow-out");
    await told("three while asked: the last, after the answer", ["slow\n", "size 120"]);
    // Ctrl-C ends no line for the worker: it would keep the size and type it behind the next command.
    terminal.write("\u0003");
    terminal.resize(90, 20);
    assert.equal(await machine.run("after"), "after-out");
    await told("Ctrl-C, size, asked", ["\u0003", "after\n", "size 90"]);
    // A program that runs longer than an answer is waited for (a full-screen one, say): told once its prompt is back.
    const late = machine.run("long");
    await pause(50);
    terminal.resize(80, 10);
    assert.equal(await late, "");
    await told("asked, out of time: not yet", ["long\n"]);
    await pause(400);
    await told("its prompt back", ["size 80"]);
    assert.equal(await machine.run("last"), "last-out");
    machine.stop?.();
  } finally {
    globalThis.Worker = saved[0];
    if (saved[1]) Object.defineProperty(globalThis, "location", saved[1]); else delete globalThis.location;
  }
});
