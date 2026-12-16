// A machine-backed app: an app whose own code names a whole machine for its holospace to run.
//
// A Prism app is a model compiled to a small guest that answers one request at a time, and a View that
// may not run WebAssembly or reach the network. Neither can hold a 64-bit Linux. So the app does not
// carry the machine; it names it. Asked the fixed request `holospace.machine`, its own code answers
// `machine blake3:<label>`, and an acceptance vector records that answer, so the app's own label pins it.
// The label is that of a small record (holospace/machine/1) naming every part of the machine by its own
// BLAKE3 label: the emulator's module and wasm, and the packed snapshot with its SHA-256 and length.
//
// The holospace fetches each part by its label, takes it only if its bytes are that label, resumes the
// machine in a worker, and answers the app's View from it: a request is a command line, and the answer
// is what the machine printed before it was back at its prompt. An app that answers the question with
// anything else is an ordinary app, and nothing here runs.
import { labelOf } from "./store.mjs";
import { scriptURL } from "./trusted-types.mjs";

export const MACHINE_QUESTION = "holospace.machine";
const ANSWER = /^machine (blake3:[0-9a-f]{64})$/;
const LABEL = /^blake3:[0-9a-f]{64}$/;
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const enc = new TextEncoder();

/** The label of the machine an opened app names, or null when it names none. */
export async function machineOf(opened) {
  if (typeof opened?.dispatch !== "function") return null;
  let said;
  try { said = new TextDecoder("utf-8", { fatal: true }).decode(await opened.dispatch(enc.encode(MACHINE_QUESTION))); } catch { return null; }
  return ANSWER.exec(said)?.[1] ?? null;
}

/**
 * Fetch a machine by its label: the record, then each part it names, every one taken only if its bytes
 * are its label. `from` is the folder that serves each part under the 64 hex of its label.
 * Gives { record, module, wasm, snapshot, fetchMs, checkMs }, or { catalog: [{ id, name, line, machine }] } when
 * the label names a catalog of machines (holospace/machines/1): the caller picks one and fetches it the same way.
 */
export async function fetchMachine(name, { from, fetchBytes = defaultFetch, byName = true } = {}) {
  if (!LABEL.test(name ?? "")) refuse("machine.name", `${JSON.stringify(name)} is not the BLAKE3 label of a machine`);
  const started = performance.now();
  const byLabel = async (label, what) => {
    if (!LABEL.test(label ?? "")) refuse("machine.record", `the machine's ${what} is not named by a BLAKE3 label`);
    const bytes = await fetchBytes(new URL(label.slice(7), from).href);
    if (labelOf(bytes) !== label) refuse("machine.altered", `the machine's ${what} at ${from} is ${labelOf(bytes)}, not ${label}`);
    return bytes;
  };
  // A part the record also names gzipped (`zipped`): that is fetched, checked, unpacked, and the unpacked bytes
  // checked against the part's own label. A record without it is fetched as before.
  const unzipped = async (label, zipped, what) => {
    if (!zipped) return byLabel(label, what);
    const packed = await byLabel(zipped, `${what} (gzipped)`);
    const bytes = new Uint8Array(await new Response(new Response(packed).body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
    if (labelOf(bytes) !== label) refuse("machine.altered", `the machine's ${what}, unpacked, is ${labelOf(bytes)}, not ${label}`);
    return bytes;
  };
  const record = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await byLabel(name, "record")));
  // A catalog (holospace/machines/1): the machines the app offers, each by its label, for the visitor to pick.
  if (record?.schema === "holospace/machines/1") {
    const machines = Array.isArray(record.machines) ? record.machines : [];
    if (machines.length === 0 || !machines.every((m) => typeof m?.id === "string" && typeof m?.name === "string" && LABEL.test(m?.machine ?? ""))) refuse("machine.record", "the app's catalog of machines is not well formed");
    // Where each system's source is and its license, when the catalog says (an https URL only).
    const https = (list) => (Array.isArray(list) ? list : [list]).filter((s) => /^https:\/\//.test(s ?? ""));
    return { catalog: machines.map(({ id, name, line = "", machine, source, license }) => ({ id, name, line: String(line), machine, ...(https(source).length ? { source: https(source) } : {}), ...(typeof license === "string" && license ? { license } : {}) })) };
  }
  if (record?.schema !== "holospace/machine/1" && record?.schema !== "holospace/machine/2") refuse("machine.record", "the machine's record is not a holospace/machine record");
  // One emulator runs both: an x86-64 machine, and a PC that starts in real mode (i686: DOS, early Linux).
  if (record.arch !== "x86_64" && record.arch !== "i686") refuse("machine.arch", `this holospace runs no ${record.arch} machine`);
  // By name (holospace/machine/2): the emulator, the manifest and the hot pack now, all at once; the
  // machine fetches the rest as it reaches it (machine-pieces.mjs).
  if (byName && record.named) {
    const early = [record.named.hot?.index, record.named.hot?.pack, record.named.warm?.index].filter(Boolean);
    const zipped = { [record.named.hot?.pack]: record.named.hot?.gz };
    // The console's boot, as the machine printed it when it was built (`boot`, up to its login prompt): shown first in
    // a terminal on its console, as a computer's screen shows its boot. Only the bytes its label names; else none.
    const boot = record.boot ? byLabel(record.boot, "boot log").catch(() => null) : null;
    const [module, wasm, manifest, ...packs] = await Promise.all([unzipped(record.emulator?.module, record.emulator?.gz?.module, "emulator module"), unzipped(record.emulator?.wasm, record.emulator?.gz?.wasm, "emulator"), byLabel(record.named.manifest, "manifest"), ...early.map((l) => unzipped(l, zipped[l], "hot pack"))]);
    return { record, module, wasm, manifest, packs: Object.fromEntries(early.map((l, i) => [l, packs[i]])), boot: await boot, from, fetchMs: Math.round(performance.now() - started), checkMs: 0 };
  }
  const [module, wasm, packed] = await Promise.all([unzipped(record.emulator?.module, record.emulator?.gz?.module, "emulator module"), unzipped(record.emulator?.wasm, record.emulator?.gz?.wasm, "emulator"), byLabel(record.snapshot?.packed, "snapshot")]);
  const fetched = performance.now();
  const snapshot = new Uint8Array(await new Response(new Response(packed).body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  const sha = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", snapshot)), (b) => b.toString(16).padStart(2, "0")).join("");
  if (snapshot.length !== record.snapshot.bytes || sha !== record.snapshot.sha256) refuse("machine.snapshot", "the unpacked snapshot is not the one the record names");
  return { record, module, wasm, snapshot, fetchMs: Math.round(fetched - started), checkMs: Math.round(performance.now() - fetched) };
}

async function defaultFetch(url) {
  const response = await fetch(url, { cache: "force-cache" });
  if (!response.ok) refuse("machine.fetch", `${url} answered ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * A `fetchBytes` for {@link fetchMachine} that asks every one of `places` (folders serving objects under the 64 hex of
 * their labels) for the object a URL names, as the machine's packs are asked (machine-pieces.mjs): a place that
 * refuses for load (429, 5xx), lacks it (404), gives no answer the page may read (status 0: a refusal without a CORS
 * header, or the network) or serves other bytes is passed over at once, and once every place has, the round is
 * tried again after Retry-After, else 1 s doubling, for six rounds. A public gateway that throttles then costs a
 * wait, not the machine.
 */
export function fetchAcross(places, { rounds = 6 } = {}) {
  const retry = (status) => status === 0 || status === 404 || status === 429 || status >= 500;
  return async (url) => {
    const hex = new URL(url).pathname.split("/").pop();
    let last = "no place";
    for (let round = 0; round < rounds; round++) {
      let after = 0;
      for (const place of places) {
        const at = new URL(hex, place).href;
        const response = await fetch(at, { cache: "force-cache" }).catch(() => null);
        if (response?.ok) {
          const bytes = new Uint8Array(await response.arrayBuffer());
          if (labelOf(bytes) === `blake3:${hex}`) return bytes;
          last = `${at} served other bytes`;
          continue;
        }
        if (response && !retry(response.status)) refuse("machine.fetch", `${at} answered ${response.status}`);
        last = `${at} answered ${response?.status ?? "nothing"}`;
        after = Math.max(after, Number(response?.headers.get("retry-after")) || 0);
      }
      if (round + 1 < rounds) await new Promise((done) => setTimeout(done, after > 0 ? Math.min(after * 1000, 60_000) : 1000 * 2 ** round));
    }
    refuse("machine.fetch", last);
  };
}

// Control sequences dropped, carriage returns and backspaces honoured: what the screen would show.
export function plain(text) {
  let out = "";
  // A carriage return before a line feed ends the line; it erases nothing (the shell's line editor wraps a
  // long command line with "\r\r\n"). With nothing printed after it yet, it has erased nothing either: after Ctrl-C, bash
  // can go back to the start of its prompt's line and print no prompt again (Firefox and WebKit, 2026-12-16).
  for (const part of text.replace(/\u001b\[[0-9;?]*[ -\/]*[@-~]|\u001b\][^\u0007]*\u0007|\u001b[@-_]/g, "").replace(/\r+\n/g, "\n").replace(/\r+$/, "").split(/(\n|\r|\u0008)/)) {
    if (part === "\n") out += "\n";
    else if (part === "\r") out = out.slice(0, out.lastIndexOf("\n") + 1);
    else if (part === "\u0008") { if (out && !out.endsWith("\n")) out = out.slice(0, -1); }
    else out += part;
  }
  return out;
}

/**
 * What a command printed: past its echo (`echoed`, the line feed ending it) and up to the prompt (`back`), every line
 * ending just before the prompt dropped. How many endings the screen shows there depends on how the output arrived
 * (a slower browser can see "running", then a line ending, then the next prompt's own line start, as separate reads).
 */
export function answerBetween(seen, echoed, back) {
  return seen.slice(echoed + 1, back).replace(/\n+$/, "");
}

// Text as a pattern of itself.
const literal = (text) => text.replace(/[^A-Za-z0-9 ]/g, "\\$&");

// The prompt as a pattern, its own characters read as text: with a directory, any run of the line stands where the
// directory was; with none, the whole prompt is its own text. Decided by which half of the pattern matched.
const promptShape = (prompt, run) => prompt.replace(/^(.*:)[^:]*([#$] )$|^(.*)$/s, (all, head = "", tail = "", whole = "") => `${literal(head)}${run.repeat(Number(all !== whole))}${literal(tail)}${literal(whole)}`);

/**
 * Where the last prompt starts in `seen`, or -1. A shell's prompt names its directory (Alpine's `localhost:/workspace# `,
 * Debian's `root@holo-debian:~# `), so after `cd` it is the recorded prompt with another directory between its last
 * colon and its closing mark: that is still the prompt. Read as the recorded text only, `cd /tmp` never came back and
 * no command after it did (gethologram.ai, 2026-12-14). A prompt with no directory in it (`# `) is its own text.
 */
export function promptAt(seen, prompt) {
  let at = -1;
  for (const found of seen.matchAll(new RegExp(promptShape(prompt, "[^\\r\\n]*"), "g"))) at = found.index;
  return at;
}

/**
 * Where the echo of `line` ends in `seen` (the line feed after it), or -1 before it has all been echoed.
 * The shell breaks a command line longer than its terminal is wide, so the echo is the command's own characters with
 * line feeds among them, and begins on the first line that is not empty: what stands before it there is an earlier
 * command's prompt, and the same words further down are the command's own output. A shell may echo a line otherwise than
 * it was typed (bash rewrites the character at the terminal's edge, and prints "\303\251" for "é"): then the echo is
 * that first line. An earlier command's line end and prompt, with nothing after them, are neither (Firefox, 2026-12-16).
 * That last holds only because startMachine types no command before the console is back at its prompt: an earlier
 * command's last lines would be taken for the echo. Neither goes without the other.
 */
export function echoEnd(seen, line) {
  const found = new RegExp(`^\\n*(?:[^\\n]*?${Array.from(line, literal).join("\\n*")}[^\\n]*\\n|[^\\n]+\\n)`).exec(seen);
  return found === null ? -1 : found[0].length - 1;
}

/** Whether the screen ends at the shell's prompt, with nothing typed after it: the shell waits for a command. */
export function atPrompt(seen, prompt) {
  return new RegExp(`${promptShape(prompt, "[^\\r\\n]*?")}\\u0007*$`).test(seen);
}

/**
 * Resume a fetched machine in a worker (machine-worker.mjs, given the bytes checked above) and answer
 * command lines from it, one at a time. Gives { run(command), output(listener), stop(), loadMs, resumeMs }.
 *   run(command)   resolves to what the machine printed for it, up to its next prompt, at most `maximum`
 *                  bytes (the end is kept), or what it had printed when `timeoutMs` passed; refused as
 *                  `machine.busy`, and not typed, when the console is not back at its prompt in four times that
 */
export async function startMachine(machine, { worker = new URL("./machine-worker.mjs", import.meta.url), maximum = 16384, timeoutMs = 30_000, fetchOut = null, authority = null, blocks = null, compiled = true } = {}) {
  const process = new Worker(scriptURL(worker), { type: "module" });
  const moduleUrl = URL.createObjectURL(new Blob([machine.module], { type: "text/javascript" }));
  const waiting = new Map();
  const listeners = new Set();
  let next = 0;
  // A machine built with its boot kept starts with that boot printed, as it was, then its live output after.
  let printed = machine.boot ? new TextDecoder().decode(machine.boot) : "";
  // Terminals open on the console (terminal()): while there is one, it answers the shell's questions.
  let terminals = 0;
  // Tells the guest the size a terminal wants, when one waits to be told and it may be (terminal().resize).
  let tellSize = () => {};
  // Settled once the guest's shell answers (the worker says so when its clock's prompt is back); a machine whose
  // shell is not set a clock (a PC whose screen is its console) is ready once it runs.
  let settle;
  const ready = new Promise((resolve) => { settle = resolve; });
  if (!machine.record?.prompt) settle({ answered: false });
  process.onmessage = ({ data }) => {
    if (data.kind === "ready") { settle({ answered: data.answered }); return; }
    if (data.kind === "output") {
      // The shell asks the terminal where its cursor is and waits for the answer; there is no terminal here.
      if (terminals === 0 && data.text.includes("\u001b[6n")) call("input", { text: "\u001b[1;1R" }).catch(() => {});
      printed += data.text;
      for (const listener of listeners) listener(data.text);
      tellSize();
      return;
    }
    if (data.kind === "halted") { printed += "\n[the machine powered off]\n"; return; }
    // The guest's network asks the page to fetch a URL it may not (machine-net.mjs): the whole request, through
    // `fetchOut` (the router extension's CORS-free fetch), or not at all; the whole answer goes back, or why not.
    if (data.kind === "fetch-out") {
      const init = { method: data.method ?? "GET", headers: data.headers ?? [], body: data.body ? new Uint8Array(data.body) : undefined };
      Promise.resolve(fetchOut ? fetchOut(data.url, init) : null).then((answer) => {
        const body = answer?.body ? new Uint8Array(answer.body).slice().buffer : null;
        const headers = Array.isArray(answer?.headers) ? answer.headers : [];
        const sent = body ? { status: answer.status, statusText: answer.statusText ?? "", headers, body, url: answer.url ?? null, redirected: Boolean(answer.redirected) } : null;
        call("fetchedOut", { fid: data.fid, answer: sent }, body ? [body] : []).catch(() => {});
      }, (error) => call("fetchedOut", { fid: data.fid, answer: { error: String(error?.message ?? error) } }).catch(() => {}));
      return;
    }
    const done = waiting.get(data.id);
    waiting.delete(data.id);
    if (done) data.ok ? done.resolve(data.value) : done.reject(Object.assign(new Error(data.error), { code: data.code }));
  };
  const call = (kind, payload = {}, transfer = []) => new Promise((resolve, reject) => {
    const id = ++next;
    waiting.set(id, { resolve, reject });
    process.postMessage({ id, kind, ...payload }, transfer);
  });
  const wasm = machine.wasm.slice().buffer;
  let started;
  if (machine.manifest) {
    const manifest = machine.manifest.slice().buffer;
    const packs = Object.fromEntries(Object.entries(machine.packs ?? {}).map(([l, b]) => [l, b.slice().buffer]));
    started = await call("startLazy", { module: moduleUrl, wasm, manifest, packs, named: machine.record.named, from: machine.places ?? machine.from, mirror: machine.record.mirror ?? null, blocks, compiled: compiled ? machine.record.compiled ?? null : null, setClock: Boolean(machine.record.prompt), authority }, [wasm, manifest, ...Object.values(packs)]);
  } else {
    const snapshot = machine.snapshot.slice().buffer;
    started = await call("start", { module: moduleUrl, wasm, snapshot, arch: machine.record.arch }, [wasm, snapshot]);
  }
  // The prompt as the screen shows it, as what was printed is compared: Debian's bash puts a control sequence
  // (bracketed paste on, ESC [?2004h) before each prompt, which Alpine's shell does not.
  const prompt = typeof machine.record.prompt === "string" ? plain(machine.record.prompt) : "";
  let queue = Promise.resolve();

  // The echo of a command typed at `from`, then what it printed, then the prompt again.
  const backAfter = (from, line) => {
    const seen = plain(printed.slice(from));
    const echoed = echoEnd(seen, line);
    const back = prompt !== "" ? promptAt(seen, prompt) : -1;
    return { seen, echoed, back, done: echoed >= 0 && back > echoed };
  };
  // Where the output stood when something was last typed, by a terminal or here, until its prompt is back. What is typed
  // before that is echoed ahead of the earlier command's output (a terminal echoes type-ahead at once), or into a line
  // someone left half typed, and the answer would be that command's. So the next command waits for the prompt first.
  // A key that prints nothing (Ctrl-A on an empty line) is given a command's time to show, no more.
  let typedAt = null;
  let typedWhen = 0;
  // The last character typed: a line is open until its end is typed, Ctrl-C or not, as the worker counts it.
  let lastTyped = "\n";
  const promptBack = () => typedAt === null || ((printed.length > typedAt || performance.now() - typedWhen > timeoutMs) && atPrompt(plain(printed.slice(-4096)), prompt));
  // The guest's shell answering, or four times a command's time, whichever is first, decided once: a worker that never
  // says so (Firefox CI, 2026-12-13: none in 25 minutes) holds the first command back at most that long, never forever.
  const shellAnswers = Promise.race([ready, new Promise((done) => setTimeout(done, 4 * timeoutMs))]);
  async function answer(command) {
    const line = String(command).replace(/\r?\n+$/, "").replace(/\r?\n/g, " ; ");
    // A command's time starts once the guest's shell answers: until then the worker holds what is typed (its clock is
    // being set, up to two minutes on a slow guest), and a first command timed from when it was typed ran out of time
    // before the guest saw it, answering "" (Firefox, test 51, 2026-12-13: 35 s, nothing echoed).
    await shellAnswers;
    // Four times as long as an answer; then the command is refused and not typed, so a half-typed line holds it no
    // longer, and no answer is given that is not its own.
    const until = performance.now() + 4 * timeoutMs;
    while (!promptBack()) {
      if (performance.now() > until) refuse("machine.busy", "the machine's console is not at its prompt: a command is still running there, or a line is half typed");
      await new Promise((done) => setTimeout(done, 15));
    }
    const from = printed.length;
    const when = performance.now();
    // Not at its prompt, whatever the screen shows, until this answer ends.
    typedAt = typedWhen = Infinity;
    lastTyped = "\n";
    await call("input", { text: line + "\n" });
    const deadline = performance.now() + timeoutMs;
    for (;;) {
      const { seen, echoed, back, done } = backAfter(from, line);
      if (done) { typedAt = null; typedWhen = 0; return clip(answerBetween(seen, echoed, back)); }
      // Out of time: what it has printed so far, its line endings dropped as an answer's are (the prompt may be a
      // moment away: a slow guest in a slow browser), and the next command waits for that prompt.
      // Nothing echoed (-1): all of it.
      if (performance.now() > deadline) { typedAt = from; typedWhen = when; return clip(seen.slice(echoed + 1).replace(/\n+$/, "")); }
      await new Promise((done) => setTimeout(done, 15));
    }
  }
  const clip = (text) => { const bytes = enc.encode(text); return bytes.length <= maximum ? text : new TextDecoder().decode(bytes.subarray(bytes.length - maximum)).replace(/^�+/, ""); };

  return {
    loadMs: started.loadMs,
    resumeMs: started.resumeMs,
    hotBytes: started.hotBytes ?? null,
    /** For a machine resumed by name: what has arrived so far, and how. */
    lazyStatus: () => call("lazyStatus"),
    /** Settles with { answered } once the guest's shell answers at its prompt (answered: false if it did not in time). */
    ready,
    /** The machine's shared folder (the guest's /workspace), as machine-workspace.mjs's `guest`. */
    shared: Object.freeze({
      list: (path) => call("wsList", { path }),
      read: async (path) => { const bytes = await call("wsRead", { path }); return bytes ? new Uint8Array(bytes) : undefined; },
      write: (path, bytes) => { const copy = new Uint8Array(bytes).slice(); return call("wsWrite", { path, bytes: copy.buffer }, [copy.buffer]); },
      remove: (path) => call("wsDelete", { path }),
    }),
    run: (command) => { const turn = () => answer(command).finally(() => tellSize()); return (queue = queue.then(turn, turn)); },
    output: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    /**
     * A terminal on the machine's console, for an editor's terminal panel: `write(text)` sends keys as they
     * are, and `listener(text)` is given what the machine prints, starting with the last of what it has
     * printed so far (its boot included, when the build kept it), so a terminal opened late shows the prompt. While one is open it answers the shell's
     * cursor question itself, so this module stops answering it. `resize(cols, rows)` tells the guest's console the
     * terminal's size (stty, hidden), once no line is being typed.
     */
    terminal: (listener) => {
      terminals++;
      listeners.add(listener);
      listener(printed.slice(-65536));
      return {
        write: (text) => {
          typedAt = Math.max(typedAt, printed.length);
          typedWhen = Math.max(typedWhen, performance.now());
          lastTyped = (lastTyped + text).slice(-1);
          return call("input", { text: String(text) });
        },
        // The worker types the size as a hidden command and shows nothing until it is done: told while another command
        // ran, it hid that command's answer and its prompt. So the latest size waits until the console is at its
        // prompt, no answer is under way and no line is open; it holds no command back.
        resize: (cols, rows) => {
          tellSize = () => {
            if (/[\r\n]/.test(lastTyped) && promptBack()) { tellSize = () => {}; call("size", { cols, rows }).catch(() => {}); }
          };
          tellSize();
          return Promise.resolve(true);
        },
        close: () => { if (listeners.delete(listener)) terminals--; },
      };
    },
    /**
     * The machine's display and its input (machine-display.mjs draws one): `frame({ full })` resolves to
     * { width, height, y0, rows, pixels } when the screen changed, else null: the rows y0 to y0 + rows that
     * changed, pixels as the guest keeps them (B, G, R, unused); a new mode or `full` gives all of them.
     * `send(events)` hands the keyboard (device 0) and tablet (1) evdev events, [device, kind, code, value] each.
     */
    display: {
      frame: ({ full = false } = {}) => call("frame", { full }),
      send: (events) => call("inputs", { events }),
    },
    stop: () => { process.terminate(); URL.revokeObjectURL(moduleUrl); },
  };
}
