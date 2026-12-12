// `npm`, `npx`, `pnpm` and `yarn` for @holospace/api: the commands a WebContainers app runs (npm install, npm run
// dev, npx vite, pnpm i, yarn dev), as processes of the page that start others. An install is install.mjs's (the
// runtime kernel's semver, install and tree words decide it); a script's line is run by jsh (jsh.mjs: read by the
// kernel's line word; pipes, redirections, & and the rest), with node_modules/.bin first on PATH, as npm runs it.
//
// pnpm and yarn are their common verbs (install, add, run, a script by name, exec, dlx) over the same installer
// and runner: the layout is npm's and the lockfile package-lock.json; pnpm-lock.yaml and yarn.lock are not read or
// written. npm's own features beyond these (audit, publish, link, workspaces, a package's install scripts) are not
// provided: asked for, they are refused with a message, never answered by a stand-in. The version npm reports is
// the one bundled with the Node a process reports (v22.21.0 bundles npm 10.9.4).
import { createJsh } from "./jsh.mjs";
import { blake3Hex } from "./hash.mjs";

export const NPM_VERSION = "10.9.4";
export const PNPM_VERSION = "9.15.9";
export const YARN_VERSION = "1.22.22";

/**
 * Runs `npm`, `npx`, `pnpm` or `yarn` (`name`) with `args` in `cwd` (a path of the live tree). `fs` is the live tree's,
 * `install(cwd)` the API's installer (gives install.mjs's report), `start(command, args, { cwd, env })` starts any
 * other command and gives a process; a script's line is run by jsh with `read` (the kernel's line word), `launch` and
 * `has` (jsh.mjs). Gives a process: { output, input, exit, kill, resize }.
 */
export function npmProcess(name, args, { fs, cwd, env = {}, install, start, read, launch, has }) {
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
  const ctx = { fs, env, install, run, say, start, read, launch, has, shell: null };
  const exit = (async () => {
    try { return await (name === "npx" ? npx(args, cwd, ctx) : name === "pnpm" ? pnpm(args, cwd, ctx) : name === "yarn" ? yarn(args, cwd, ctx) : npm(args, cwd, ctx)); }
    catch (error) { say(`npm error ${error.code ? `code ${error.code}\nnpm error ` : ""}${error.message}\n`); return 1; }
  })().then((code) => { try { controller.close(); } catch { /* closed */ } return killed ? 143 : code; });
  return {
    output,
    // What npm is given goes to the script running now; its end ends that script's stdin.
    input: new WritableStream({ write: (chunk) => ctx.shell?.input(typeof chunk === "string" ? chunk : new TextDecoder().decode(chunk)), close: () => ctx.shell?.endInput() }),
    exit,
    kill: () => { killed = true; current?.kill(); ctx.shell?.interrupt(); ctx.shell?.killJobs(); },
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
  // npm's own options before the script's name: -s / --silent say less, --if-present makes a missing script no failure.
  const own = []; while (args.length && /^-/.test(args[0]) && args[0] !== "--") own.push(args.shift());
  const ifPresent = own.includes("--if-present");
  const [name, ...rest] = args;
  if (name !== undefined && ifPresent && scripts[name] === undefined) return 0;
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

// pnpm: install (i), add, run, a script by its name, exec and dlx; the rest is refused.
async function pnpm(args, cwd, ctx) {
  const [command = "", ...rest] = args;
  if (command === "-v" || command === "--version") { ctx.say(`${PNPM_VERSION}\n`); return 0; }
  if (["install", "i"].includes(command)) return npm(["install", ...rest.filter((a) => a !== "--frozen-lockfile")], cwd, ctx);
  if (command === "add") return npm(["install", ...rest.map((a) => (a === "--save-dev" ? "-D" : a))], cwd, ctx);
  if (command === "run" || command === "run-script") return npm(["run", ...rest], cwd, ctx);
  if (command === "start" || command === "test" || command === "t") return npm([command, ...rest], cwd, ctx);
  if (command === "exec" || command === "dlx") return npx(rest, cwd, ctx);
  return byScriptName("pnpm", command, rest, cwd, ctx);
}

// yarn (1): install, add, run, a script by its name, exec and dlx; yarn alone installs.
async function yarn(args, cwd, ctx) {
  const [command = "install", ...rest] = args;
  if (command === "-v" || command === "--version") { ctx.say(`${YARN_VERSION}\n`); return 0; }
  if (command === "install") return npm(["install", ...rest.filter((a) => a !== "--frozen-lockfile" && a !== "--immutable")], cwd, ctx);
  if (command === "add") return npm(["install", ...rest.map((a) => (a === "--dev" || a === "-D" ? "-D" : a))], cwd, ctx);
  if (command === "run") return npm(["run", ...rest], cwd, ctx);
  if (command === "start" || command === "test") return npm([command, ...rest], cwd, ctx);
  if (command === "exec" || command === "dlx") return npx(rest, cwd, ctx);
  return byScriptName("yarn", command, rest, cwd, ctx);
}

// `pnpm dev` and `yarn dev`: a script of package.json by its name, else a command from node_modules/.bin.
async function byScriptName(tool, command, rest, cwd, ctx) {
  const root = projectOf(ctx.fs, cwd);
  const scripts = root ? readJson(ctx.fs, join(root, "package.json"))?.scripts ?? {} : {};
  if (typeof scripts[command] === "string") return npm(["run", command, ...rest], cwd, ctx);
  if (command && binOf(ctx.fs, command, cwd)) return npx([command, ...rest], cwd, ctx);
  refuse("ENOTPROVIDED", `${tool} ${command} is not provided here (install, add, run, exec, dlx, or a script's name)`);
}

// npx <package>[@<version>] [args]: a package's command, from node_modules/.bin here (when no version is named), else
// installed first, as npm's npx does, into a folder of its own under ~/.npm/_npx named by the BLAKE3 of the spec, so
// the same spec runs from the same install every time (and its files come from the page's package cache). --no-install
// (or --no) refuses to fetch.
async function npx(args, cwd, ctx) {
  const noInstall = args.includes("--no-install") || args.includes("--no");
  const plain = args.filter((a) => a !== "--yes" && a !== "-y" && a !== "--no-install" && a !== "--no");
  const [spec, ...rest] = plain;
  if (!spec) refuse("EUSAGE", "npx needs a command");
  const at = spec.indexOf("@", 1);
  const pkg = at > 0 ? spec.slice(0, at) : spec;
  const range = at > 0 ? spec.slice(at + 1) : "latest";
  const name = pkg.replace(/^@[^/]+\//, "");
  let bin = at < 0 ? binOf(ctx.fs, name, cwd) : null;
  if (!bin) {
    if (noInstall) refuse("ENOTINSTALLED", `${spec} is not installed here, and --no-install was given`);
    if (!/^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i.test(pkg)) refuse("EINVALIDPACKAGENAME", `${spec} is not a package this npx fetches (registry packages only)`);
    const dir = `${(ctx.env.HOME ?? "/home").replace(/\/+$/, "")}/.npm/_npx/${blake3Hex(new TextEncoder().encode(`${pkg}@${range}`)).slice(0, 16)}`;
    if (!ctx.fs.exists(`${dir}/node_modules/${pkg}/package.json`)) {
      ctx.fs.mkdir(dir, { recursive: true });
      ctx.fs.writeFile(`${dir}/package.json`, `${JSON.stringify({ name: "npx", version: "0.0.0", dependencies: { [pkg]: range } }, null, 2)}
`);
      // A fetch that fails leaves nothing behind.
      try { await ctx.install(dir); } catch (error) { ctx.fs.rm(dir, { recursive: true, force: true }); throw error; }
    }
    const manifest = readJson(ctx.fs, `${dir}/node_modules/${pkg}/package.json`);
    const bins = typeof manifest?.bin === "string" ? { [name]: manifest.bin } : manifest?.bin ?? {};
    const target = bins[name] ?? Object.values(bins)[0];
    if (!target) refuse("ENOBIN", `${spec} has no command to run`);
    bin = join(`${dir}/node_modules/${pkg}`, String(target));
  }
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
 * Runs a script's line in `cwd` by jsh, with node_modules/.bin (from `cwd` up) first on PATH, as npm runs it, and
 * `extraEnv` beside the environment. Gives the line's status; a job it left running in the background ends with it.
 */
export async function runLine(line, cwd, ctx, extraEnv = {}) {
  const bins = [];
  for (let dir = cwd; ; dir = dir.slice(0, dir.lastIndexOf("/")) || "/") { bins.push(`${dir === "/" ? "" : dir}/node_modules/.bin`); if (dir === "/") break; }
  const shell = createJsh({ fs: ctx.fs, read: ctx.read, launch: ctx.launch, has: ctx.has, cwd, env: { ...ctx.env, ...extraEnv, PATH: [...bins, ctx.env.PATH ?? ""].filter(Boolean).join(":") }, write: (_fd, text) => ctx.say(text) });
  ctx.shell = shell;
  try {
    // A script reads npm's own stdin, as under npm: it stays open until npm's input ends (a dev server waits on it).
    const code = await shell.run(line, { stdin: "given" });
    return shell.ended ? shell.code : code;
  } finally { shell.killJobs(); ctx.shell = null; }
}

