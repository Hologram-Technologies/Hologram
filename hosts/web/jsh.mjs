// jsh: the shell @holospace/api runs as `jsh`, as WebContainers runs its own, and the shell npm runs a script's line
// in. Every line is read and grouped by the kernel's line word (HK-14 and HK-15, through prism-shell.mjs's parse):
// words, quotes, $NAME and $?, NAME=value, pipes, > >> <, && || ;, and & (the command runs in the background).
// What runs is started by `launch` (@holospace/api: node in a worker of its own, npm, npx, pnpm, yarn, the
// container's WebAssembly commands), or is a builtin here.
//
// A pipeline's commands run at once, each one's stdout streamed into the next one's stdin as it is written; its
// status is the last one's. Redirections read and write files of the live tree. A job started with & keeps running
// while the shell reads on; jobs, fg, wait and kill reach it; jobs end with their shell. Interactive (given a
// terminal), it reads keys as a terminal sends them: a prompt, editing at the end of the line, history (up and down),
// Ctrl-C (ends the foreground job, or the line), Ctrl-D (ends input), Ctrl-L, Ctrl-U; while a job runs in the
// foreground, a typed line is its stdin (echoed, as a terminal's line discipline does). Not yet: a command's stderr
// into a pipe (2>, 2>&1), suspending a job (Ctrl-Z), subshells, functions, globs, here-documents, the cursor moved
// within a line, tab completion.
import { bindCommand, parse } from "./prism-shell.mjs";
import { normalize } from "./vfs.mjs";

const BUILTINS = new Set(["cd", "pwd", "echo", "export", "unset", "env", "exit", "true", "false", ":", "jobs", "fg", "bg", "wait", "kill", "clear", "which", "type", "cat", "ls", "mkdir", "rm", "touch", "mv", "cp", "sleep", "history"]);
/** Commands that are never looked up in PATH: started by `launch` by name. */
const STARTED = new Set(["node", "npm", "npx", "pnpm", "yarn", "jsh", "sh"]);
const dec = new TextDecoder();

/**
 * A shell over `fs` (the live tree's), in `cwd`, with `env` (every variable exported). `read` is the kernel's line
 * word. `launch({ command, args, cwd, env }, { output(fd, text), exit(code), error(error) })` starts a command and gives
 * { input(text), end(), kill() } (or null when it could not start); `has(name)` says whether it starts `name` (a
 * command it does not is not found here, 127). `write(fd, text)` is where the shell's own output
 * and its commands' go. Gives { run(line, { stdin }) -> status, cwd, env, jobs, killJobs(), ended, code }.
 */
export function createJsh({ fs, read, launch, has = () => true, cwd = "/", env = {}, write, interactive = false }) {
  const state = { cwd: normalize(cwd), vars: { ...env }, exported: new Set(Object.keys(env)), status: 0, ended: false, code: 0, history: [] };
  state.vars.PWD = state.cwd;
  state.exported.add("PWD");
  const jobs = new Map();
  let nextJob = 1;
  const exportedEnv = () => Object.fromEntries([...state.exported].filter((k) => state.vars[k] !== undefined).map((k) => [k, String(state.vars[k])]));
  const say = (text) => write(1, text);
  const complain = (text) => write(2, text);
  const at = (path) => normalize(String(path).replace(/^~(?=\/|$)/, state.vars.HOME ?? "/"), state.cwd);
  const exists = (path) => { try { fs.lstat(path); return true; } catch { return false; } };

  // ---- commands ----
  // Where a command name leads: a builtin, a JavaScript file run by node, or a command started by name.
  function lookup(name, cmdEnv) {
    if (BUILTINS.has(name)) return { kind: "builtin" };
    if (STARTED.has(name) && name !== "jsh" && name !== "sh") return { kind: "started", command: name };
    if (name.includes("/")) {
      const path = at(name);
      // Node, npm and the shell where a program names them (process.execPath is /usr/local/bin/node), unless a file is there.
      const system = /^\/(?:usr\/(?:local\/)?)?bin\/(node|npm|npx|jsh|sh)$/.exec(path);
      if (system && !exists(path)) return lookup(system[1], cmdEnv);
      if (!exists(path)) return { kind: "missing", message: `jsh: ${name}: No such file or directory\n`, code: 127 };
      return scriptOf(path) ?? { kind: "missing", message: `jsh: ${name}: Permission denied\n`, code: 126 };
    }
    for (const dir of String(cmdEnv.PATH ?? "").split(":")) {
      if (!dir.startsWith("/")) continue;
      const path = `${dir.replace(/\/+$/, "")}/${name}`;
      if (exists(path)) { const found = scriptOf(path); if (found) return found; }
    }
    if (!has(name)) return { kind: "missing", message: `jsh: command not found: ${name}\n`, code: 127 };
    return { kind: "started", command: name };
  }
  // A file node runs: JavaScript by its name, or by a #! line naming node.
  function scriptOf(path) {
    let real = path;
    try { for (let i = 0; i < 40 && fs.lstat(real).isSymbolicLink(); i += 1) real = normalize(fs.readlink(real), real.slice(0, real.lastIndexOf("/")) || "/"); } catch { return null; }
    try { if (!fs.stat(real).isFile()) return null; } catch { return null; }
    if (/\.(c|m)?js$/.test(real)) return { kind: "node", path: real };
    const head = dec.decode(fs.readFile(real).subarray(0, 128));
    return /^#!.*\bnode\b/.test(head) ? { kind: "node", path: real } : null;
  }

  /** Starts one command: { input(text), end(), kill(), exit: Promise<code> }. Its stdout goes to `stdout`. */
  function start(command, stdout) {
    const cmdEnv = { ...exportedEnv(), ...Object.fromEntries(command.assigns) };
    const [name, ...args] = command.argv;
    let resolveExit;
    const exit = new Promise((r) => { resolveExit = r; });
    const found = lookup(name, cmdEnv);
    if (found.kind === "builtin") return builtin(name, args, stdout, cmdEnv);
    if (found.kind === "missing") { complain(found.message); resolveExit(found.code); return { input() {}, end() {}, kill() {}, exit }; }
    const [startedName, startedArgs] = found.kind === "node" ? ["node", [found.path, ...args]] : [found.command, args];
    let handle = null, done = false, queued = [];
    const finish = (code) => { if (done) return; done = true; resolveExit(code); };
    const decoders = {};
    const asText = (fd, data) => (typeof data === "string" ? data : (decoders[fd] ??= new TextDecoder()).decode(data, { stream: true }));
    Promise.resolve(launch({ command: startedName, args: startedArgs, cwd: state.cwd, env: cmdEnv }, {
      output: (fd, data) => { const text = asText(fd, data); if (text) (fd === 2 ? complain(text) : stdout(text)); },
      exit: finish,
      error: (error) => { complain(`jsh: ${name}: ${error?.message ?? error}\n`); finish(error?.code === "ENOENT" ? 127 : 126); },
    })).then((h) => {
      handle = h;
      if (!h) return;
      for (const [kind, text] of queued) (kind === "end" ? h.end() : kind === "kill" ? h.kill() : h.input(text));
      queued = null;
    }, (error) => { complain(`jsh: ${name}: ${error?.message ?? error}\n`); finish(126); });
    const send = (kind, text) => { if (done && kind !== "kill") return; if (queued) queued.push([kind, text]); else if (handle) (kind === "end" ? handle.end() : kind === "kill" ? handle.kill() : handle.input(text)); };
    return { input: (text) => send("input", text), end: () => send("end"), kill: () => send("kill"), exit };
  }

  // A builtin runs here; one that reads stdin (cat) reads what the command before it wrote.
  function builtin(name, args, stdout, cmdEnv) {
    const chunks = [];
    let ended = false, wake = null, killed = false;
    const stdin = { async *[Symbol.asyncIterator]() { while (true) { if (chunks.length) { yield chunks.shift(); continue; } if (ended) return; await new Promise((r) => { wake = r; }); wake = null; } } };
    const exit = (async () => {
      // The rest of its pipeline is started first: what it writes has somewhere to go.
      await null;
      try { return await builtins[name](args, { out: stdout, err: complain, stdin, env: cmdEnv, killed: () => killed }); }
      catch (error) { complain(`jsh: ${name}: ${error.message}\n`); return 1; }
    })();
    return { input: (text) => { chunks.push(text); wake?.(); }, end: () => { ended = true; wake?.(); }, kill: () => { killed = true; ended = true; wake?.(); }, exit };
  }

  const builtins = {
    cd: async ([dir]) => {
      const target = at(dir ?? state.vars.HOME ?? "/");
      try { if (!fs.stat(target).isDirectory()) { complain(`jsh: cd: ${dir}: Not a directory\n`); return 1; } } catch { complain(`jsh: cd: ${dir}: No such file or directory\n`); return 1; }
      state.cwd = target; state.vars.OLDPWD = state.vars.PWD; state.vars.PWD = target;
      return 0;
    },
    pwd: async (_a, { out }) => { out(`${state.cwd}\n`); return 0; },
    echo: async (args, { out }) => { const n = args[0] === "-n"; out(`${(n ? args.slice(1) : args).join(" ")}${n ? "" : "\n"}`); return 0; },
    export: async (args, { out }) => {
      if (args.length === 0) { for (const k of [...state.exported].sort()) if (state.vars[k] !== undefined) out(`declare -x ${k}="${state.vars[k]}"\n`); return 0; }
      for (const arg of args) {
        const eq = arg.indexOf("=");
        const name = eq < 0 ? arg : arg.slice(0, eq);
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) { complain(`jsh: export: \`${arg}': not a valid identifier\n`); return 1; }
        if (eq >= 0) state.vars[name] = arg.slice(eq + 1);
        state.exported.add(name);
      }
      return 0;
    },
    unset: async (args) => { for (const name of args) { delete state.vars[name]; state.exported.delete(name); } return 0; },
    env: async (_a, { out, env: e }) => { for (const [k, v] of Object.entries(e)) out(`${k}=${v}\n`); return 0; },
    exit: async ([code]) => { state.ended = true; state.code = code === undefined ? state.status : Number(code) & 255; return state.code; },
    true: async () => 0,
    false: async () => 1,
    ":": async () => 0,
    clear: async (_a, { out }) => { out("\x1b[H\x1b[2J"); return 0; },
    history: async (_a, { out }) => { state.history.forEach((line, i) => out(`${String(i + 1).padStart(5)}  ${line}\n`)); return 0; },
    sleep: async ([s], { killed }) => { const ms = Number(s) * 1000; if (!(ms >= 0)) { complain(`jsh: sleep: invalid time interval '${s}'\n`); return 1; } const until = Date.now() + ms; while (Date.now() < until && !killed()) await new Promise((r) => setTimeout(r, Math.min(50, until - Date.now()))); return killed() ? 130 : 0; },
    which: async (args, { out, env: e }) => { let code = 0; for (const name of args) { const f = lookup(name, e); if (f.kind === "builtin") out(`${name}: shell built-in command\n`); else if (f.kind === "node") out(`${f.path}\n`); else if (f.kind === "started" && STARTED.has(name)) out(`/usr/local/bin/${name}\n`); else { code = 1; } } return code; },
    type: async (args, { out, env: e }) => { let code = 0; for (const name of args) { const f = lookup(name, e); if (f.kind === "builtin") out(`${name} is a shell builtin\n`); else if (f.kind === "node") out(`${name} is ${f.path}\n`); else if (STARTED.has(name)) out(`${name} is /usr/local/bin/${name}\n`); else { complain(`jsh: type: ${name}: not found\n`); code = 1; } } return code; },
    cat: async (args, { out, stdin }) => {
      if (args.length === 0 || (args.length === 1 && args[0] === "-")) { for await (const chunk of stdin) out(chunk); return 0; }
      let code = 0;
      for (const arg of args) { try { out(fs.readFile(at(arg), "utf8")); } catch (error) { complain(`cat: ${arg}: ${error.code === "EISDIR" ? "Is a directory" : "No such file or directory"}\n`); code = 1; } }
      return code;
    },
    ls: async (args, { out }) => {
      const all = args.some((a) => /^-\w*a/.test(a)), long = args.some((a) => /^-\w*l/.test(a));
      const paths = args.filter((a) => !a.startsWith("-"));
      let code = 0;
      for (const p of paths.length ? paths : ["."]) {
        try {
          const target = at(p);
          const names = fs.stat(target).isDirectory() ? fs.readdir(target).filter((n) => all || !n.startsWith(".")).sort() : [p];
          if (paths.length > 1) out(`${p}:\n`);
          if (long) for (const n of names) { const s = fs.lstat(fs.stat(target).isDirectory() ? `${target === "/" ? "" : target}/${n}` : target); out(`${s.isDirectory() ? "d" : s.isSymbolicLink() ? "l" : "-"} ${String(s.size).padStart(8)} ${n}\n`); }
          else if (names.length) out(`${names.join("  ")}\n`);
        } catch { complain(`ls: cannot access '${p}': No such file or directory\n`); code = 2; }
      }
      return code;
    },
    mkdir: async (args) => { const p = args.includes("-p"); let code = 0; for (const a of args.filter((x) => !x.startsWith("-"))) { try { fs.mkdir(at(a), { recursive: p }); } catch (error) { complain(`mkdir: cannot create directory '${a}': ${error.code === "EEXIST" ? "File exists" : "No such file or directory"}\n`); code = 1; } } return code; },
    rm: async (args) => { const r = args.some((a) => /^-\w*[rR]/.test(a)), f = args.some((a) => /^-\w*f/.test(a)); let code = 0; for (const a of args.filter((x) => !x.startsWith("-"))) { try { fs.rm(at(a), { recursive: r, force: f }); } catch (error) { if (!f) { complain(`rm: cannot remove '${a}': ${error.code === "EISDIR" || error.code === "ENOTEMPTY" ? "Is a directory" : "No such file or directory"}\n`); code = 1; } } } return code; },
    touch: async (args) => { for (const a of args) { const p = at(a); if (!exists(p)) fs.writeFile(p, ""); } return 0; },
    mv: async (args) => { const [from, to] = args.filter((x) => !x.startsWith("-")); try { let dest = at(to); try { if (fs.stat(dest).isDirectory()) dest = `${dest}/${from.split("/").pop()}`; } catch { /* a new name */ } fs.rename(at(from), dest); return 0; } catch { complain(`mv: cannot move '${from}' to '${to}'\n`); return 1; } },
    cp: async (args) => { const [from, to] = args.filter((x) => !x.startsWith("-")); try { let dest = at(to); try { if (fs.stat(dest).isDirectory()) dest = `${dest}/${from.split("/").pop()}`; } catch { /* a new name */ } fs.writeFile(dest, fs.readFile(at(from))); return 0; } catch { complain(`cp: cannot copy '${from}' to '${to}'\n`); return 1; } },
    jobs: async (_a, { out }) => { for (const job of [...jobs.values()]) { out(`[${job.id}]  ${job.done ? (job.code === 0 ? "Done" : `Exit ${job.code}`) : "Running"}                 ${job.line}\n`); if (job.done) jobs.delete(job.id); } return 0; },
    // The job becomes the foreground one: what is typed is its stdin, Ctrl-C ends it, and the line waits for it.
    fg: async ([spec]) => { const job = jobOf(spec); if (!job) { complain(`jsh: fg: ${spec ?? "current"}: no such job\n`); return 1; } say(`${job.line}\n`); jobs.delete(job.id); const was = foreground; foreground = job.run; const code = await job.run.exit; foreground = was; return code; },
    bg: async ([spec]) => { const job = jobOf(spec); if (!job) { complain(`jsh: bg: ${spec ?? "current"}: no such job\n`); return 1; } say(`[${job.id}]+ ${job.line} &\n`); return 0; },
    wait: async (args) => { const list = args.length ? args.map(jobOf).filter(Boolean) : [...jobs.values()]; let code = 0; for (const job of list) { code = await job.run.exit; jobs.delete(job.id); } return code; },
    kill: async (args) => { let code = 0; for (const spec of args.filter((a) => !/^-/.test(a))) { const job = jobOf(spec); if (!job) { complain(`jsh: kill: ${spec}: arguments must be process or job IDs\n`); code = 1; continue; } job.run.kill(); } return code; },
  };
  const jobOf = (spec) => {
    if (spec === undefined || spec === "%" || spec === "%+") return [...jobs.values()].at(-1);
    const n = Number(String(spec).replace(/^%/, ""));
    return jobs.get(n) ?? [...jobs.values()].find((j) => j.pid === n);
  };

  // ---- pipelines ----
  /** Runs a pipeline: { exit: Promise<status>, input(text), end(), kill() } (input is its first command's stdin). */
  function pipeline(written, { stdin }) {
    // Each command given its values now, as bash gives them when it runs.
    const commands = written.map((c) => bindCommand(c, { env: state.vars, status: state.status }));
    const running = [];
    let firstInput = null;
    let killed = false;
    for (let i = 0; i < commands.length; i += 1) {
      const command = commands[i];
      const last = i === commands.length - 1;
      // Where its stdout goes: a file, the next command, or the shell's own output.
      const to = command.redirects.filter((r) => r.op !== "<").at(-1);
      let stdout;
      const ambiguous = command.redirects.find((r) => r.path === null);
      if (ambiguous) { complain("jsh: ambiguous redirect\n"); running.push({ exit: Promise.resolve(1), input() {}, end() {}, kill() {} }); continue; }
      if (to) {
        const path = at(to.path);
        try { if (to.op === ">") fs.writeFile(path, ""); else if (!exists(path)) fs.writeFile(path, ""); }
        catch (error) { complain(`jsh: ${to.path}: ${error.code === "EISDIR" ? "Is a directory" : "No such file or directory"}\n`); running.push({ exit: Promise.resolve(1), input() {}, end() {}, kill() {} }); continue; }
        stdout = (text) => { try { fs.appendFile(path, text); } catch { /* gone */ } };
      } else if (last) stdout = say;
      else stdout = (text) => running[i + 1]?.input(text);
      const run = command.argv.length === 0 ? { exit: Promise.resolve(0), input() {}, end() {}, kill() {} } : start(command, stdout);
      running.push(run);
      // Where its stdin comes from: a file, the command before it, or the pipeline's own.
      const from = command.redirects.filter((r) => r.op === "<").at(-1);
      if (from) {
        try { const text = fs.readFile(at(from.path), "utf8"); run.input(text); } catch { complain(`jsh: ${from.path}: No such file or directory\n`); run.kill(); }
        run.end();
      } else if (i === 0) firstInput = run;
    }
    // When a command ends, the one after it reads to its end.
    running.forEach((run, i) => { if (i + 1 < running.length) run.exit.then(() => running[i + 1].end()); });
    if (firstInput && stdin === "none") firstInput.end();
    const exit = Promise.all(running.map((r) => r.exit)).then((codes) => (killed ? 130 : codes.at(-1)));
    return {
      exit,
      input: (text) => firstInput?.input(text),
      end: () => firstInput?.end(),
      kill: () => { killed = true; for (const r of running) r.kill(); },
    };
  }

  // ---- lines ----
  let foreground = null;
  /** Reports the jobs that have ended since it was last asked, as a prompt does before it is written. */
  function reap() {
    for (const job of [...jobs.values()]) if (job.done) { say(`[${job.id}]+  ${job.code === 0 ? "Done" : `Exit ${job.code}`}                    ${job.line}\n`); jobs.delete(job.id); }
  }

  /**
   * Runs one line; gives its status. `stdin` is "none" (a foreground command's stdin ends at once) or "given" (it is
   * what input() sends while the line runs).
   */
  async function run(line, { stdin = "given" } = {}) {
    if (state.ended) return state.code;
    if (line.trim()) state.history.push(line);
    let list;
    try { list = await parse(line, { read, env: state.vars, status: state.status, lazy: true }); }
    catch (error) {
      if (error?.code !== "shell.syntax") throw error;
      complain(`jsh: syntax error: ${error.message}\n`);
      state.status = 2;
      return 2;
    }
    for (const item of list) {
      if (state.ended) break;
      if ((item.op === "&&" && state.status !== 0) || (item.op === "||" && state.status === 0)) continue;
      // Assignments alone set the shell's variables; a command that came to nothing does nothing.
      if (item.pipeline.length === 1) {
        const only = bindCommand(item.pipeline[0], { env: state.vars, status: state.status });
        if (only.argv.length === 0 && only.redirects.length === 0) {
          for (const [k, v] of only.assigns) state.vars[k] = v;
          state.status = 0;
          continue;
        }
      }
      if (item.background) {
        const p = pipeline(item.pipeline, { stdin: "none" });
        const id = nextJob++;
        const text = lineOf(item.pipeline.map((c) => bindCommand(c, { env: state.vars, status: state.status })));
        const job = { id, pid: 1000 + id, line: text, run: p, done: false, code: null };
        jobs.set(id, job);
        p.exit.then((code) => { job.done = true; job.code = code; });
        // As bash: a job's number is told only to a person at a terminal.
        if (interactive) say(`[${id}] ${job.pid}\n`);
        state.status = 0;
        continue;
      }
      const p = pipeline(item.pipeline, { stdin });
      foreground = p;
      state.status = await p.exit;
      foreground = null;
    }
    return state.status;
  }
  const lineOf = (commands) => commands.map((c) => [...c.assigns.map(([k, v]) => `${k}=${v}`), ...c.argv].join(" ")).join(" | ");

  return {
    run,
    get cwd() { return state.cwd; },
    get env() { return exportedEnv(); },
    get status() { return state.status; },
    get ended() { return state.ended; },
    get code() { return state.code; },
    history: state.history,
    jobs,
    reap,
    /** What a foreground line is given on stdin; end() ends it; interrupt() ends the line's commands (status 130). */
    input: (text) => foreground?.input(text),
    endInput: () => foreground?.end(),
    interrupt: () => { if (!foreground) return false; foreground.kill(); return true; },
    get busy() { return foreground !== null; },
    killJobs: () => { for (const job of jobs.values()) job.run.kill(); jobs.clear(); },
  };
}

/**
 * The `jsh` process: `jsh -c <line>` runs one line; `jsh` with a terminal reads keys and runs each line typed, with a
 * prompt; `jsh` without one runs each line it is given on input, then ends. Gives { output, input, exit, kill, resize }.
 */
export function jshProcess(args, { fs, read, launch, has, cwd, env, terminal = null, home = "/" }) {
  let controller;
  const output = new ReadableStream({ start: (c) => { controller = c; } });
  const write = (_fd, text) => { try { controller.enqueue(String(text).replace(/\r?\n/g, "\r\n")); } catch { /* closed */ } };
  const shell = createJsh({ fs, read, launch, has, cwd, env: { HOME: home, ...env }, write, interactive: Boolean(terminal) && !args.includes("-c") });
  let resolveExit;
  const exit = new Promise((r) => { resolveExit = r; });
  let finished = false;
  const finish = (code) => { if (finished) return; finished = true; shell.killJobs(); try { controller.close(); } catch { /* closed */ } resolveExit(code); };
  const size = { cols: terminal?.cols ?? 80, rows: terminal?.rows ?? 24 };

  let feed; // what input does with text
  const ci = args.indexOf("-c");
  if (ci >= 0) {
    const line = args[ci + 1] ?? "";
    feed = (text) => shell.input(text);
    queueMicrotask(async () => { try { const code = await shell.run(line); finish(shell.ended ? shell.code : code); } catch (error) { write(2, `jsh: ${error.message}\n`); finish(1); } });
    return processOf();
  }
  if (!terminal) {
    // Lines on input, run in order; input's end ends the shell.
    let buffer = "", chain = Promise.resolve();
    feed = (text) => {
      buffer += text;
      let at;
      while ((at = buffer.indexOf("\n")) >= 0) { const line = buffer.slice(0, at).replace(/\r$/, ""); buffer = buffer.slice(at + 1); chain = chain.then(() => (shell.ended ? null : shell.run(line, { stdin: "none" }))); }
    };
    const end = () => { chain = chain.then(() => (buffer && !shell.ended ? shell.run(buffer, { stdin: "none" }) : null)).then(() => finish(shell.ended ? shell.code : shell.status), () => finish(1)); };
    return processOf(end);
  }
  // Interactive: a prompt, keys, history; a running line is given what is typed, a line at a time.
  const short = () => { const h = home.replace(/\/+$/, ""); return shell.cwd === h ? "~" : shell.cwd.startsWith(`${h}/`) ? `~${shell.cwd.slice(h.length)}` : shell.cwd; };
  const prompt = () => { shell.reap(); if (!shell.ended) write(1, `\x1b[1;34m${short()}\x1b[0m \x1b[1;35m❯\x1b[0m `); };
  let line = "", running = false, recall = -1, typed = "";
  const runLine = async (text) => {
    running = true;
    try { await shell.run(text); } catch (error) { write(2, `jsh: ${error.message}\n`); }
    running = false;
    line = "";
    if (shell.ended) { finish(shell.code); return; }
    prompt();
  };
  const redraw = (text) => { write(1, `\r\x1b[K`); prompt(); write(1, text); };
  feed = (text) => {
    for (let i = 0; i < text.length; i += 1) {
      const c = text[i];
      if (c === "\x1b") {
        const m = /^\x1b\[([0-9;]*)([A-Za-z~])/.exec(text.slice(i));
        if (m) { i += m[0].length - 1; if (!running && (m[2] === "A" || m[2] === "B")) { const h = shell.history; if (recall < 0) typed = line; recall = m[2] === "A" ? (recall < 0 ? h.length - 1 : Math.max(0, recall - 1)) : (recall < 0 ? -1 : recall + 1); if (recall >= h.length) recall = -1; line = recall < 0 ? typed : h[recall]; redraw(line); } }
        continue;
      }
      if (c === "\x03") { // Ctrl-C
        write(1, "^C\n");
        if (running) { shell.interrupt(); line = ""; } else { line = ""; prompt(); }
        continue;
      }
      if (c === "\x04") { // Ctrl-D
        if (running) { if (line) { shell.input(line); line = ""; } shell.endInput(); }
        else if (!line) { write(1, "exit\n"); finish(shell.status); return; }
        continue;
      }
      if (c === "\x0c") { write(1, "\x1b[H\x1b[2J"); if (!running) { prompt(); write(1, line); } continue; }
      if (c === "\x15") { line = ""; if (!running) redraw(""); else write(1, "\r\x1b[K"); continue; }
      if (c === "\x1a") { if (running) write(1, "\njsh: suspending a job is not provided here\n"); continue; }
      if (c === "\x7f" || c === "\b") { if (line) { line = line.slice(0, -1); write(1, "\b \b"); } continue; }
      if (c === "\r" || c === "\n") {
        if (c === "\r" && text[i + 1] === "\n") i += 1;
        write(1, "\n");
        recall = -1;
        if (running) { shell.input(`${line}\n`); line = ""; continue; }
        const now = line;
        line = "";
        runLine(now);
        continue;
      }
      if (c >= " " || c === "\t") { line += c; write(1, c); }
    }
  };
  queueMicrotask(prompt);
  return processOf();

  function processOf(onEnd = () => shell.endInput()) {
    return {
      output,
      input: new WritableStream({ write: (chunk) => feed(typeof chunk === "string" ? chunk : new TextDecoder().decode(chunk)), close: () => onEnd() }),
      exit,
      kill: () => { shell.interrupt(); finish(143); },
      resize: ({ cols, rows } = {}) => { size.cols = cols ?? size.cols; size.rows = rows ?? size.rows; },
    };
  }
}
