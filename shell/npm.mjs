// `npm` and `npx` for @holospace/api: the commands a WebContainers app runs (npm install, npm run dev, npx vite), as
// processes of the page that start others. An install is install.mjs's (the runtime kernel's semver, install and
// tree words decide it); a script is a command line run here: node, a package's command from node_modules/.bin (run
// by node, as its #! line says), npm and npx again, or a command of the container. A script line may join commands
// with &&, || and ; and set variables before one (A=b cmd); pipes, redirections and jobs belong to the shell
// (Phase 2, shell) and are refused here, never half-read.
//
// npm's own features beyond these (audit, publish, link, workspaces, a package's install scripts) are not provided:
// asked for, they are refused with a message, never answered by a stand-in. The version npm reports is the one
// bundled with the Node a process reports (v22.21.0 bundles npm 10.9.4).
import { words } from "./node/child_process.mjs";

export const NPM_VERSION = "10.9.4";

/**
 * Runs `npm` or `npx` (`name`) with `args` in `cwd` (a path of the live tree). `fs` is the live tree's, `install(cwd)`
 * the API's installer (gives install.mjs's report), `start(command, args, { cwd, env })` starts any other command (node
 * and the container's) and gives a process. Gives a process: { output, input, exit, kill, resize }.
 */
export function npmProcess(name, args, { fs, cwd, env = {}, install, start }) {
  let controller;
  const output = new ReadableStream({ start: (c) => { controller = c; } });
  const say = (text) => { try { controller.enqueue(text.replace(/\r?\n/g, "\r\n")); } catch { /* closed */ } };
  let current = null, killed = false;
  // Runs one command, its output on this one's; gives its exit code.
  const run = async (command, argv, options) => {
    if (killed) return 143;
    const p = await start(command, argv, options);
    current = p;
    await p.output.pipeTo(new WritableStream({ write: (chunk) => { try { controller.enqueue(chunk); } catch { /* closed */ } } })).catch(() => {});
    const code = await p.exit;
    current = null;
    return code;
  };
  const ctx = { fs, env, install, run, say, start };
  const exit = (async () => {
    try { return await (name === "npx" ? npx(args, cwd, ctx) : npm(args, cwd, ctx)); }
    catch (error) { say(`npm error ${error.code ? `code ${error.code}\nnpm error ` : ""}${error.message}\n`); return 1; }
  })().then((code) => { try { controller.close(); } catch { /* closed */ } return code; });
  return {
    output,
    input: new WritableStream(),
    exit,
    kill: () => { killed = true; current?.kill(); },
    resize() {},
  };
}

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const join = (dir, path) => (path.startsWith("/") ? path : `${dir === "/" ? "" : dir}/${path}`).replace(/\/\.(?=\/|$)/g, "").replace(/\/+$/, "") || "/";
const readJson = (fs, path) => { try { return JSON.parse(fs.readFile(path, "utf8")); } catch (error) { if (error.code === "ENOENT") return null; throw Object.assign(new Error(`${path}: ${error.message}`), { code: "EJSONPARSE" }); } };

// The folder holding package.json, from `cwd` up, as npm finds its project.
function projectOf(fs, cwd) {
  for (let dir = cwd; ; dir = dir.slice(0, dir.lastIndexOf("/")) || "/") {
    if (fs.exists(`${dir === "/" ? "" : dir}/package.json`)) return dir;
    if (dir === "/") return null;
  }
}

async function npm(args, cwd, ctx) {
  const { fs, say } = ctx;
  const [command = "", ...rest] = args;
  if (command === "-v" || command === "--version" || command === "version" && rest.length === 0) { say(`${NPM_VERSION}\n`); return 0; }
  if (command === "" || command === "help" || command === "-h") { say(`npm <command>\n\nprovided here: install (i, ci, add), run (run-script), start, test, exec, init, -v\n`); return command === "" ? 1 : 0; }
  if (command === "init") return init(rest, cwd, ctx);
  const root = projectOf(fs, cwd);
  if (["install", "i", "add", "ci", "in", "ins", "inst", "insta", "instal", "isnt", "isntall"].includes(command)) {
    if (!root) refuse("ENOENT", `Could not read package.json: there is none in ${cwd} or above it`);
    return installIn(root, rest, command === "ci", ctx);
  }
  if (["run", "run-script", "rum", "urn"].includes(command)) return runScript(root, rest, ctx, cwd);
  if (command === "start" || command === "test" || command === "t" || command === "tst" || command === "stop" || command === "restart") {
    const script = { t: "test", tst: "test" }[command] ?? command;
    return runScript(root, [script, ...rest], ctx, cwd, true);
  }
  if (command === "exec" || command === "x") return npx(rest[0] === "--" ? rest.slice(1) : rest, cwd, ctx);
  refuse("ENOTPROVIDED", `npm ${command} is not provided here (install, run, start, test, exec, init are)`);
}

async function init(args, cwd, { fs, say }) {
  const at = join(cwd, "package.json");
  if (fs.exists(at) && !args.includes("-y") && !args.includes("--yes")) refuse("EEXIST", "package.json is here already");
  const name = (cwd.slice(cwd.lastIndexOf("/") + 1) || "project").toLowerCase().replace(/[^a-z0-9._-]/g, "-");
  const manifest = { name, version: "1.0.0", main: "index.js", scripts: { test: 'echo "Error: no test specified" && exit 1' }, keywords: [], author: "", license: "ISC", description: "" };
  const text = `${JSON.stringify(manifest, null, 2)}\n`;
  fs.writeFile(at, text);
  say(`Wrote to ${at}:\n\n${text}\n\n`);
  return 0;
}

// npm install [spec...]: the project's dependencies, with any named added to package.json first (as ^version once
// installed, or the range given).
async function installIn(root, args, ci, ctx) {
  const { fs, say, install } = ctx;
  const flags = args.filter((a) => a.startsWith("-"));
  const specs = args.filter((a) => !a.startsWith("-"));
  if (ci && specs.length) refuse("EUSAGE", "npm ci takes no packages");
  const at = join(root, "package.json");
  const manifest = readJson(fs, at);
  if (ci && !fs.exists(join(root, "package-lock.json"))) refuse("EUSAGE", "npm ci needs a package-lock.json; run npm install first");
  const field = flags.some((f) => f === "-D" || f === "--save-dev") ? "devDependencies" : flags.some((f) => f === "-O" || f === "--save-optional") ? "optionalDependencies" : "dependencies";
  const added = [];
  if (specs.length) {
    for (const spec of specs) {
      const at2 = spec.indexOf("@", 1);
      const [pkg, range] = at2 > 0 ? [spec.slice(0, at2), spec.slice(at2 + 1)] : [spec, "latest"];
      if (!/^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i.test(pkg)) refuse("EINVALIDPACKAGENAME", `${spec} is not a package name this npm installs (registry packages only)`);
      for (const other of ["dependencies", "devDependencies", "optionalDependencies"]) if (other !== field) delete manifest[other]?.[pkg];
      (manifest[field] ??= {})[pkg] = range;
      added.push([pkg, range]);
    }
    fs.writeFile(at, `${JSON.stringify(manifest, null, 2)}\n`);
  }
  const ran = await lifecycle(root, manifest, ["preinstall"], ctx);
  if (ran !== 0) return ran;
  const report = await install(root);
  // A package named without a range is saved as ^ the version installed, as npm saves it.
  if (added.some(([, range]) => range === "latest")) {
    const lockAt = join(root, "package-lock.json");
    const lock = readJson(fs, lockAt);
    for (const [pkg, range] of added) {
      if (range !== "latest") continue;
      const version = readJson(fs, join(root, `node_modules/${pkg}/package.json`))?.version;
      if (!version) continue;
      manifest[field][pkg] = `^${version}`;
      if (lock?.packages?.[""]?.[field]) lock.packages[""][field][pkg] = `^${version}`;
    }
    fs.writeFile(at, `${JSON.stringify(manifest, null, 2)}\n`);
    if (lock) fs.writeFile(lockAt, `${JSON.stringify(lock, null, 2)}\n`);
  }
  const seconds = report.ms < 1000 ? "<1s" : `${Math.round(report.ms / 1000)}s`;
  say(report.fromLockfile && report.fetched === 0 && report.fromStore === 0 && report.packages === 0 ? `\nup to date in ${seconds}\n` : `\nadded ${report.packages} package${report.packages === 1 ? "" : "s"} in ${seconds}\n`);
  if (report.skipped.length) say(`skipped ${report.skipped.length}: ${report.skipped.map((s) => `${s.name}@${s.version}`).join(", ")}\n`);
  if (report.scripts.length) say(`\n${report.scripts.length} package${report.scripts.length === 1 ? " has" : "s have"} install scripts, not run here: ${report.scripts.join(", ")}\n`);
  return lifecycle(root, manifest, ["install", "postinstall", "prepare"], ctx);
}

// The project's own install scripts, as npm runs them around an install.
async function lifecycle(root, manifest, names, ctx) {
  for (const name of names) {
    const line = manifest.scripts?.[name];
    if (typeof line !== "string") continue;
    ctx.say(`\n> ${manifest.name ?? ""}${manifest.version ? `@${manifest.version}` : ""} ${name}\n> ${line}\n\n`);
    const code = await runLine(line, root, ctx);
    if (code !== 0) return code;
  }
  return 0;
}

async function runScript(root, args, ctx, cwd, short = false) {
  const { fs, say } = ctx;
  if (!root) refuse("ENOENT", `Could not read package.json: there is none in ${cwd} or above it`);
  const manifest = readJson(fs, join(root, "package.json"));
  const scripts = manifest.scripts ?? {};
  const [name, ...rest] = args;
  if (name === undefined) {
    const names = Object.keys(scripts);
    say(names.length ? `Scripts available in ${manifest.name ?? root} via \`npm run-script\`:\n${names.map((n) => `  ${n}\n    ${scripts[n]}\n`).join("")}` : "");
    return 0;
  }
  const extra = rest[0] === "--" ? rest.slice(1) : rest;
  let line = scripts[name];
  if (line === undefined && name === "start" && fs.exists(join(root, "server.js"))) line = "node server.js";
  if (line === undefined) refuse("ENOSCRIPT", short && name === "test" ? "Missing script: \"test\"" : `Missing script: "${name}"\n\nTo see a list of scripts, run:\n  npm run`);
  for (const step of [`pre${name}`, name, `post${name}`]) {
    const text = step === name ? line : scripts[step];
    if (typeof text !== "string") continue;
    const full = step === name && extra.length ? `${text} ${extra.map(quote).join(" ")}` : text;
    say(`\n> ${manifest.name ?? ""}${manifest.version ? `@${manifest.version}` : ""} ${step}\n> ${full}\n\n`);
    const code = await runLine(full, root, ctx, { npm_lifecycle_event: step, npm_package_name: manifest.name ?? "", npm_package_version: manifest.version ?? "" });
    if (code !== 0) return code;
  }
  return 0;
}
const quote = (word) => (/^[\w@%+=:,./-]+$/.test(word) ? word : `'${word.replace(/'/g, "'\\''")}'`);

// npx <command> [args]: a package's command from node_modules/.bin, nearest first. Not installed: refused (npx would
// fetch it; here an install is `npm install`'s).
async function npx(args, cwd, ctx) {
  const plain = args.filter((a) => a !== "--yes" && a !== "-y" && a !== "--no-install" && a !== "--no");
  const [command, ...rest] = plain;
  if (!command) refuse("EUSAGE", "npx needs a command");
  const bin = binOf(ctx.fs, command.replace(/@[^/@]*$/, "").replace(/^@[^/]+\//, ""), cwd);
  if (!bin) refuse("ENOTINSTALLED", `${command} is not installed in node_modules here: npm install it first (npx does not fetch packages here)`);
  return ctx.run("node", [bin, ...rest], { cwd, env: ctx.env });
}

// A package's command: node_modules/.bin/<name> from `cwd` up, followed to the file it links.
function binOf(fs, name, cwd) {
  if (!/^[\w.@+-]+$/.test(name)) return null;
  for (let dir = cwd; ; dir = dir.slice(0, dir.lastIndexOf("/")) || "/") {
    const link = `${dir === "/" ? "" : dir}/node_modules/.bin/${name}`;
    try {
      const st = fs.lstat(link);
      if (st.isSymbolicLink()) { const target = fs.readlink(link); return join(link.slice(0, link.lastIndexOf("/")), target); }
      if (st.isFile()) return link;
    } catch { /* not here */ }
    if (dir === "/") return null;
  }
}

/**
 * Runs a script's command line in `cwd`: commands joined by &&, || and ;, each with variables set before it. Gives the
 * exit code of the last command run.
 */
export async function runLine(line, cwd, ctx, extraEnv = {}) {
  let code = 0;
  for (const [joiner, command] of commandsOf(line)) {
    if (joiner === "&&" && code !== 0) continue;
    if (joiner === "||" && code === 0) continue;
    code = await runCommand(command, cwd, ctx, extraEnv);
  }
  return code;
}

// A line split at &&, || and ; outside quotes; a pipe, redirection, background job or substitution is refused.
function commandsOf(line) {
  const out = [];
  let joiner = ";", start = 0, quote = null;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quote) { if (c === quote) quote = null; else if (c === "\\" && quote === '"') i += 1; continue; }
    if (c === "'" || c === '"') { quote = c; continue; }
    if (c === "\\") { i += 1; continue; }
    const two = line.slice(i, i + 2);
    if (two === "&&" || two === "||") { out.push([joiner, line.slice(start, i)]); joiner = two; i += 1; start = i + 1; continue; }
    if (c === ";") { out.push([joiner, line.slice(start, i)]); joiner = ";"; start = i + 1; continue; }
    if (c === "|" || c === ">" || c === "<" || c === "&" || c === "`" || two === "$(") refuse("ENOTPROVIDED", `this script line needs a shell (${c === "`" || two === "$(" ? "a substitution" : c === "|" ? "a pipe" : c === "&" ? "a background job" : "a redirection"}), which is not here yet: ${line}`);
  }
  out.push([joiner, line.slice(start)]);
  return out.filter(([, text]) => text.trim() !== "");
}

async function runCommand(text, cwd, ctx, extraEnv) {
  const env = { ...ctx.env, ...extraEnv };
  const expanded = text.replace(/\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/g, (_, name) => env[name] ?? "");
  const list = words(expanded);
  while (list.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(list[0])) { const [k, ...v] = list.shift().split("="); env[k] = v.join("="); }
  const [command, ...args] = list;
  if (command === undefined) return 0;
  if (command === "exit") return Number(args[0] ?? 0) | 0;
  if (command === "echo") { ctx.say(`${args.join(" ")}\n`); return 0; }
  if (command === "true") return 0;
  if (command === "false") return 1;
  if (command === "cd") refuse("ENOTPROVIDED", "cd in a script line needs the shell, which is not here yet");
  if (command === "node" || command === "npm" || command === "npx") return ctx.run(command, args, { cwd, env });
  // A path to a file, or a package's command: run by node.
  if (command.includes("/")) {
    const path = join(cwd, command);
    if (ctx.fs.exists(path)) return ctx.run("node", [path, ...args], { cwd, env });
  }
  const bin = binOf(ctx.fs, command, cwd);
  if (bin) return ctx.run("node", [bin, ...args], { cwd, env });
  return ctx.run(command, args, { cwd, env });
}

