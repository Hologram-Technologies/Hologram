// The native machine's face (docs/NATIVE-MACHINE.md): the same machine as the tab's, run by Hologram's desktop app on
// the computer's own hypervisor (hologram-compute's hologram-hv, through the app's `machine` plugin), with the same face
// as startMachine's (machine-app.mjs): run, task, type, console, files, sleep. A caller cannot tell which engine runs.
//
// The plugin's commands are named as that face is: `plugin:machine|engine`, `wake`, `run`, `type`, `console`, `files`,
// `sleep` and `stop`. The plugin decides by the machine's proved words (hologram-hv's model): a call to a sleeping machine
// is answered, never refused (run and type wake it first; files are served without waking), and only two refusals reach
// the page: a window that is not Hologram's own (`machine.grant`) and a call made while the machine is waking or going
// to sleep (`machine.busy`). Each comes back as an Error whose `code` is the refusal's name.

const enc = new TextEncoder();
const dec = new TextDecoder();

/** An Error from what the plugin refused with: "machine.busy: ..." (Tauri's rejection is the command's error string). */
export function refusalOf(said) {
  if (said instanceof Error) return said;
  const text = typeof said === "string" ? said : String(said?.message ?? said?.code ?? said);
  const code = /^(machine\.[a-z-]+)/.exec(typeof said?.code === "string" ? said.code : text)?.[1] ?? "machine.native";
  return Object.assign(new Error(text), { code });
}

/**
 * The desktop app's machine plugin, when this page runs in Hologram's desktop app (Tauri v2: `__TAURI_INTERNALS__`) and
 * the plugin says the native engine runs machines here (its `engine` command, decided by hologram-hv's proved engine
 * word: a hypervisor is there and the person allowed it). Null otherwise, so the tab's emulator runs the machine.
 */
export async function nativeMachine({ internals = globalThis.__TAURI_INTERNALS__ } = {}) {
  if (typeof internals?.invoke !== "function") return null;
  try {
    const said = await internals.invoke("plugin:machine|engine", {});
    return said?.engine === "native" ? internals : null;
  } catch {
    return null;
  }
}

/** Bytes as the plugin sends them: an array of numbers, an ArrayBuffer, a typed array, or text. */
function bytesOf(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  if (Array.isArray(value)) return Uint8Array.from(value);
  if (typeof value === "string") return enc.encode(value);
  return new Uint8Array(0);
}

/**
 * A channel for the console's bytes, as Tauri's own `Channel` is made (@tauri-apps/api core.ts): a callback the
 * internals keep by id, passed to the command as "__CHANNEL__:<id>", given `{ message, index }` in order.
 */
function channel(internals, onBytes) {
  let next = 0;
  const early = new Map();
  const id = internals.transformCallback((said) => {
    // Messages carry their index; one that comes early waits for the ones before it.
    if (said && typeof said === "object" && "index" in said && "message" in said) {
      early.set(said.index, said.message);
      while (early.has(next)) {
        onBytes(bytesOf(early.get(next)));
        early.delete(next);
        next++;
      }
      return;
    }
    onBytes(bytesOf(said));
  });
  return `__CHANNEL__:${id}`;
}

/**
 * Wake the machine `parts.record` names in the desktop app and give startMachine's face over it. `internals` is what
 * nativeMachine gave. `parts`: { record, name, places } (the record fetched and checked by fetchMachine, its label, and
 * the places that serve its pieces by label, which the app fetches from as the tab does).
 */
export async function startNativeMachine(internals, parts, { maximum = 16384, timeoutMs = 30_000 } = {}) {
  const call = async (command, args = {}) => {
    try {
      return await internals.invoke(`plugin:machine|${command}`, args);
    } catch (said) {
      throw refusalOf(said);
    }
  };
  let printed = "";
  const listeners = new Set();
  const typedBy = new Set();
  let terminals = 0;
  const heard = (bytes) => {
    const text = dec.decode(bytes, { stream: true });
    printed = (printed + text).slice(-262144);
    for (const listener of listeners) listener(text);
  };
  const started = performance.now();
  const woke = await call("wake", { machine: parts.name ?? null, places: parts.places ?? [] });
  await call("console", { channel: channel(internals, heard) });
  const resumeMs = Math.round(typeof woke?.ms === "number" ? woke.ms : performance.now() - started);
  const clip = (text) => {
    const bytes = enc.encode(text);
    return bytes.length <= maximum ? text : dec.decode(bytes.subarray(bytes.length - maximum)).replace(/^�+/, "");
  };
  // What the guest printed for a command, as one text: its standard output, then its errors.
  const task = async (command, { cwd = "/workspace", timeoutMs: limit = timeoutMs } = {}) => {
    const said = await call("run", { command: String(command), cwd, timeoutMs: limit });
    return { stdout: dec.decode(bytesOf(said?.stdout)), stderr: dec.decode(bytesOf(said?.stderr)), exitCode: typeof said?.exitCode === "number" ? said.exitCode : null };
  };
  let queue = Promise.resolve();
  const run = (command) => (queue = queue.then(() => task(command), () => task(command)).then(({ stdout, stderr }) => clip(`${stdout}${stderr}`.replace(/\n+$/, ""))));
  const type = async (text, who = "page") => {
    await call("type", { text: String(text) });
    if (who === "page") for (const f of typedBy) f();
  };
  const files = (op, path, bytes) => call("files", { op, path: String(path), ...(bytes ? { bytes: Array.from(bytes) } : {}) });
  const shared = Object.freeze({
    list: (path) => files("list", path),
    read: async (path) => {
      const said = await files("read", path);
      return said == null ? undefined : bytesOf(said);
    },
    write: (path, bytes) => files("write", path, bytesOf(bytes)),
    remove: (path) => files("remove", path),
  });
  return {
    engine: "native",
    loadMs: 0,
    resumeMs,
    hotBytes: null,
    runner: true,
    stored: null,
    restored: Boolean(woke?.restored),
    lazyStatus: async () => ({ native: true, absent: 0, streamedBytes: 0 }),
    crash: () => null,
    ready: Promise.resolve({ answered: true }),
    shared,
    onTyped: (f) => {
      typedBy.add(f);
      return () => typedBy.delete(f);
    },
    agentType: (text) => type(text, "agent"),
    recent: () => printed,
    note: async (text) => {
      printed += String(text);
      for (const listener of listeners) listener(String(text));
    },
    task,
    sleep: async () => {
      const said = await call("sleep", {});
      return { label: said?.label ?? null, manifest: null, pieces: null, fresh: null, ms: said?.ms ?? null };
    },
    run,
    output: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    terminal: (listener) => {
      terminals++;
      listeners.add(listener);
      listener(printed.slice(-65536));
      return {
        write: (text) => type(text),
        resize: async () => false,
        close: () => {
          if (listeners.delete(listener)) terminals--;
        },
      };
    },
    // The native machine's console is its serial line; it shows no screen here.
    display: { frame: async () => null, send: async () => false },
    attached: false,
    stop: () => {
      call("stop", {}).catch(() => {});
    },
  };
}
