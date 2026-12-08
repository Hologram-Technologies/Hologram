// jsh (jsh.mjs), the shell @holospace/api runs, held to bash: each line of the corpus below is run by bash with real
// Node in a folder on disk, and by jsh over a live tree holding the same files, with node in a worker of its own; the
// stdout and the status must be bash's. Then what only a terminal shows (the prompt, keys, history, Ctrl-C, jobs),
// and the commands a WebContainers app starts through jsh: npm, pnpm and yarn.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { createJsh } from "../jsh.mjs";
import { spawnNode } from "../node-host.mjs";
import { createNetwork } from "../network.mjs";
import { decisionTable } from "../resolve.mjs";
import { createVfs } from "../vfs.mjs";
import { kernels } from "./helpers.mjs";

const table = await decisionTable((line) => kernels.resolve.decide(line), (line) => kernels.format.decide(line));
const read = (line) => kernels.commandLine.decide(line);
const BASH = process.env.JSH_BASH ?? (process.platform === "win32" ? "C:/Program Files/Git/bin/bash.exe" : "/bin/bash");

/** Runs `line` by jsh over `files` in /w; gives { out (stdout), err, code, vfs }. */
async function ours(files, line) {
  const vfs = createVfs();
  const network = createNetwork();
  vfs.fs.mkdir("/w", { recursive: true });
  for (const [path, body] of Object.entries(files)) { vfs.fs.mkdir(`/w/${dirname(path)}`.replace(/\/\.$/, ""), { recursive: true }); vfs.fs.writeFile(`/w/${path}`, body); }
  // node in a worker of its own; anything else is not a command here.
  const launch = async ({ command, args, cwd, env }, sink) => {
    const p = await spawnNode({ vfs, argv: args, env, cwd, root: "/w", table, network, onOutput: (fd, text) => sink.output(fd, text), onSpawn: (spec, inner) => launch(spec, inner) });
    p.exit.then((code) => sink.exit(code));
    const writer = p.input.getWriter();
    return { input: (text) => writer.write(text).catch(() => {}), end: () => writer.close().catch(() => {}), kill: () => p.kill() };
  };
  let out = "", err = "";
  const shell = createJsh({ fs: vfs.fs, read, launch, has: (name) => name === "node", cwd: "/w", env: { PATH: "/usr/bin:/bin", HOME: "/w" }, write: (fd, text) => { if (fd === 2) err += text; else out += text; } });
  const code = await shell.run(line, { stdin: "none" });
  shell.killJobs();
  return { out, err, code: shell.ended ? shell.code : code, vfs };
}
/** The same by bash in a fresh folder; gives { out, code }. */
function theirs(files, line) {
  const dir = mkdtempSync(join(tmpdir(), "jsh-witness-"));
  try {
    for (const [path, body] of Object.entries(files)) { mkdirSync(join(dir, dirname(path)), { recursive: true }); writeFileSync(join(dir, path), body); }
    try { return { out: execFileSync(BASH, ["-c", line], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }), code: 0 }; }
    catch (error) { return { out: error.stdout ?? "", code: error.status ?? 1 }; }
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const ARGV = { "args.js": "console.log(JSON.stringify(process.argv.slice(2)));" };
const REVERSE = `node -e "let t='';process.stdin.on('data',(d)=>{t+=d}).on('end',()=>console.log(t.split(String.fromCharCode(10)).filter(Boolean).reverse().join(',')))"`;
const CORPUS = [
  [{}, "echo hello   world"],
  [{}, `node -e "console.log(1 + 1)" && echo ok || echo no`],
  [{}, `node -e "process.exit(3)"; echo status $?`],
  [{}, `false || echo fell; true && echo went; false && echo never; echo $?`],
  [{}, `node -p "[1, 2, 3].join(String.fromCharCode(10))" | ${REVERSE}`],
  [{}, `echo one > out.txt; echo two >> out.txt; node -e "process.stdin.pipe(process.stdout)" < out.txt`],
  [{}, `echo a b c | node -e "process.stdin.on('data', (d) => process.stdout.write(String(d).toUpperCase()))" | cat`],
  [{}, `export GREETING=hi; node -e "console.log(process.env.GREETING)"; LOCAL=x node -e "console.log(process.env.LOCAL)"; echo [$LOCAL]`],
  [{}, `NAME=shell; echo $NAME \${NAME}s "$NAME" '$NAME'; node -e "console.log(process.env.NAME === undefined)"`],
  [{}, `node -e "setTimeout(() => console.log('in the background'), 150)" & echo first; wait; echo after`],
  [{}, `mkdir -p d/e && cd d && node -e "console.log(require('path').basename(process.cwd()))" && cd e && node -p "require('path').basename(process.cwd())"`],
  [ARGV, `node args.js x "y z" 'q $HOME'`],
  [{}, `nosuchcommand; echo $?`],
  [{}, `node -e "process.stdout.write('no newline')" > f.txt; cat f.txt; echo; cat f.txt f.txt; echo`],
  [{ "server.js": `require("http").createServer((q, s) => s.end("pong " + q.url)).listen(3999, () => console.log("up"));` }, `node server.js & sleep 0.5; node -e "fetch('http://localhost:3999/x').then((r) => r.text()).then(console.log)"; kill %1; wait; echo done`],
  [{}, `echo line1 > a.txt; cat a.txt | node -e "process.stdin.on('data', (d) => console.log('got', String(d).trim()))"; ls`],
];

const hasBash = existsSync(BASH);
for (const [files, line] of CORPUS) {
  test(`${line}: what bash prints, and its status`, { skip: !hasBash && `no bash at ${BASH} (set JSH_BASH)` }, async () => {
    const mine = await ours(files, line);
    const bash = theirs(files, line);
    assert.equal(mine.out, bash.out, mine.err);
    // kill ends a job with 143 here (its worker is ended), bash's with SIGTERM's 143 too; wait gives it, then echo.
    assert.equal(mine.code, bash.code);
  });
}

test("a line the kernel refuses is a syntax error (status 2), and nothing of it runs", async () => {
  const refused = await ours({}, `echo 'open; echo ran`);
  assert.equal(refused.code, 2);
  assert.equal(refused.out, "");
  assert.match(refused.err, /syntax error: a quote is not closed/);
  const empty = await ours({}, `echo a && && echo b`);
  assert.equal(empty.code, 2);
});

test("@holospace/api: jsh at a terminal: a prompt, typed input to a program, Ctrl-C, history, jobs, exit", async () => {
  const { WebContainer } = await import("../api.mjs");
  const c = await WebContainer.boot({ kernels, warm: false });
  try {
    await c.mount({
      "ask.js": { file: { contents: `const rl = require("readline").createInterface({ input: process.stdin, output: process.stdout }); rl.question("name? ", (n) => { console.log("hello " + n); rl.close(); });` } },
      "forever.js": { file: { contents: `console.log("running"); setInterval(() => {}, 1000);` } },
    });
    const sh = await c.spawn("jsh", { terminal: { cols: 80, rows: 24 } });
    let screen = "";
    sh.output.pipeTo(new WritableStream({ write(d) { screen += d; } })).catch(() => {});
    const plain = () => screen.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "");
    const until = async (re, from = 0) => { for (let i = 0; i < 250 && !re.test(plain().slice(from)); i += 1) await new Promise((r) => setTimeout(r, 20)); assert.match(plain().slice(from), re); return plain().length; };
    const keys = sh.input.getWriter();
    let at = await until(/^~ ❯ $/);
    await keys.write("echo hi there\r");
    at = await until(/^echo hi there\r\nhi there\r\n~ ❯ $/, at);
    // A program reading its stdin is given each line typed, echoed as a terminal echoes it.
    await keys.write("node ask.js\r");
    at = await until(/name\? $/, at);
    await keys.write("Ada\r");
    at = await until(/Ada\r\nhello Ada\r\n~ ❯ $/, at);
    // Ctrl-C ends the foreground job; $? is 130.
    await keys.write("node forever.js\r");
    at = await until(/running\r\n$/, at);
    await keys.write("\x03");
    at = await until(/\^C\r\n~ ❯ $/, at);
    await keys.write("echo $?\r");
    at = await until(/130\r\n~ ❯ $/, at);
    // Up recalls the line before; Ctrl-U clears it.
    await keys.write("\x1b[A");
    at = await until(/echo \$\?$/, at);
    await keys.write("\x15");
    // A background job: its number at once, Done before a later prompt.
    await keys.write(`node -e "setTimeout(() => {}, 100)" &\r`);
    at = await until(/\[1\] 1001\r\n~ ❯ $/, at);
    await new Promise((r) => setTimeout(r, 400));
    await keys.write("true\r");
    at = await until(/\[1\]\+  Done +node -e setTimeout/, at);
    await keys.write("exit 4\r");
    assert.equal(await sh.exit, 4);
  } finally { c.teardown(); }
});
