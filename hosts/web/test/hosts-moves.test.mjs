// The hosts gate (tools/hub/hosts.py) on files that move: a move changes no total, and adds no room for a new branch.
// Each case is a small repository made here: a base commit, then a change, judged by the gate's own bytes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { kappa } from "../hash.mjs";

const gate = fileURLToPath(new URL("../../../tools/hub/hosts.py", import.meta.url));
const prism = fileURLToPath(new URL("../vendor/prism-code", import.meta.url));
const python = process.platform === "win32" ? "python" : "python3";
const SELF = "tools/hub/hosts.py";
const A = "if (a) b();\nif (c) d();\n"; // two branches
const B = "while (x) y();\n"; // one

// A repository whose ledger is true: `ledger` names the files that have a row, with their branches.
const repository = (files, ledger, generated) => {
  const at = mkdtempSync(join(tmpdir(), "hosts-moves-"));
  test.after(() => rmSync(at, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false", ...args], { cwd: at, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  const put = (path, text) => { mkdirSync(dirname(join(at, path)), { recursive: true }); writeFileSync(join(at, path), text); };
  const move = (from, to) => { mkdirSync(dirname(join(at, to)), { recursive: true }); renameSync(join(at, from), join(at, to)); };
  const rows = (branches, generated = "") => {
    const own = readFileSync(gate, "utf8").split("\n").length - 1;
    put("model/network/hub/model/hosts.toml", `[[capability]]\nid = "c"\n\n${Object.entries({ [SELF]: self, ...branches }).map(([file, n]) =>
      `[[host]]\nfile = "${file}"\nbranches = ${n}\nlines = ${file === SELF ? own : readFileSync(join(at, file), "utf8").split("\n").length - 1}\nneeds = ["c"]\n`).join("\n")}\n${generated}`);
  };
  const judge = () => {
    git("add", "-A");
    const { status, stdout, stderr } = spawnSync(python, ["-I", join(at, SELF), "--base", "HEAD"], { cwd: at, encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf8", PRISM_CODE_DIR: prism } });
    assert.equal(stderr, "");
    return { ok: status === 0, out: stdout };
  };
  git("init", "-q");
  mkdirSync(join(at, "tools/hub"), { recursive: true });
  cpSync(gate, join(at, SELF));
  put("model/network/hub/model/hosts.toml", "");
  git("add", "-A");
  const listed = spawnSync(python, ["-I", join(at, SELF), "--write"], { cwd: at, encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1", PRISM_CODE_DIR: prism } });
  const self = Number(listed.stdout.match(/(\d+) tools\/hub\/hosts\.py/)[1]);
  for (const [path, text] of Object.entries(files)) put(path, text);
  rows(ledger, generated);
  git("add", "-A"); git("commit", "-q", "-m", "base");
  return { at, put, move, rows, judge };
};
const total = (out) => out.match(/(?:total {4}|ROSE {5}host branches )(\d+).*?(\d+) (?:at|now)/)?.slice(1).map(Number);
const outside = (out) => out.match(/outside_branches (\d+) .*?(\d+)/)?.slice(1).map(Number);

// A row for Rust the LexLean export wrote, which the workflow w.yml holds to a fresh projection.
const RUST = "fn f(a: u8) -> u8 { if a > 1 { 2 } else { 3 } }\n"; // one branch, the model's
const exported = (file) => `[[host]]\nfile = "${file}"\ngenerated = true\nfrom = "m.lex.tex"\nkappa = "${kappa(new TextEncoder().encode(RUST))}"\nchecked_by = "w.yml"\n`;
const level = (out, why) => {
  const [now, was] = total(out), [there, then] = outside(out);
  assert.equal(now, was, `${why}: the ledger's total\n${out}`);
  assert.equal(there, then, `${why}: the count outside it\n${out}`);
};

test("a move is level, inside the ledger and outside it", () => {
  const inside = repository({ "payments/a.mjs": A, "other/b.mjs": B }, { "payments/a.mjs": 2 });
  inside.move("payments/a.mjs", "hosts/payments/a.mjs"); inside.rows({ "hosts/payments/a.mjs": 2 });
  const one = inside.judge();
  assert.ok(one.ok, one.out); level(one.out, "inside");
  const apart = repository({ "first/a.mjs": A }, {});
  apart.move("first/a.mjs", "second/a.mjs");
  const two = apart.judge();
  assert.ok(two.ok, two.out); level(two.out, "outside");
});

test("a generated file that moves is level too, and leaves no room: one branch added beside it fails by exactly one", () => {
  const made = () => {
    const r = repository({ "first/g.rs": RUST, "first/a.mjs": A, ".github/workflows/w.yml": "first/g.rs\n" }, {}, exported("first/g.rs"));
    r.move("first/g.rs", "second/g.rs"); r.move("first/a.mjs", "second/a.mjs");
    r.put(".github/workflows/w.yml", "second/g.rs\n"); r.rows({}, exported("second/g.rs"));
    return r;
  };
  const pure = made().judge();
  assert.ok(pure.ok, pure.out); level(pure.out, "with a generated file");
  const r = made(); r.put("second/a.mjs", `${A}${B}`);
  const more = r.judge();
  assert.equal(more.ok, false);
  assert.match(more.out, /^ROSE {5}outside_branches 2 at HEAD, 3 now/m);
});

test("a generated file that turns hand-written shows its whole count", () => {
  const r = repository({ "first/g.rs": RUST, ".github/workflows/w.yml": "first/g.rs\n" }, {}, exported("first/g.rs"));
  r.rows({});
  const { ok, out } = r.judge();
  assert.equal(ok, false);
  assert.match(out, /^ROSE {5}outside_branches 0 at HEAD, 1 now/m);
});

test("a move with one branch added fails by exactly one, and so does a copy by its whole count", () => {
  const inside = repository({ "payments/a.mjs": A }, { "payments/a.mjs": 2 });
  inside.move("payments/a.mjs", "hosts/payments/a.mjs"); inside.put("hosts/payments/a.mjs", `${A}${B}`); inside.rows({ "hosts/payments/a.mjs": 3 });
  const one = inside.judge();
  assert.equal(one.ok, false);
  assert.match(one.out, /^ROSE {5}host branches 2 at HEAD, 3 now/m);
  const copied = repository({ "first/a.mjs": A }, {});
  copied.put("second/a.mjs", A);
  const two = copied.judge();
  assert.equal(two.ok, false);
  assert.match(two.out, /^ROSE {5}outside_branches 2 at HEAD, 4 now/m);
});

test("a ledger row follows its file: one left at the old path is stale", () => {
  const r = repository({ "payments/a.mjs": A }, { "payments/a.mjs": 2 });
  r.move("payments/a.mjs", "hosts/payments/a.mjs");
  const { ok, out } = r.judge();
  assert.equal(ok, false);
  assert.match(out, /^MISSING {2}hosts\/payments\/a\.mjs/m);
  assert.match(out, /^STALE {4}payments\/a\.mjs/m);
});

const refused = (r, says) => {
  const { ok, out } = r.judge();
  assert.equal(ok, false, out);
  assert.match(out, says);
  return out;
};

test("rule G1 refuses a new hand-written file in each counted language, and an added branch", () => {
  for (const [path, text] of [["other/n.mjs", "export const n = 1;\n"], ["other/n.py", "n = 1\n"], ["other/n.rs", "fn n() {}\n"], ["other/n.sh", "n=1\n"]]) {
    const r = repository({ "first/a.mjs": A }, {});
    r.put(path, text);
    refused(r, /NEW FILE/);
  }
  const added = repository({ "first/a.mjs": A }, {});
  added.put("first/a.mjs", `${A}${B}`);
  refused(added, /BRANCH|ROSE/);
});

test("rule G1 refuses a new file offset by a deletion, a false generated claim, a false vendored claim, a linguist override, and code wrapped in .tex", () => {
  const offset = repository({ "first/a.mjs": A, "first/b.mjs": `${A}${B}` }, {});
  unlinkSync(join(offset.at, "first/b.mjs"));
  offset.put("first/c.mjs", B);
  refused(offset, /NEW FILE/);
  const generated = repository({ "first/g.rs": RUST, ".github/workflows/w.yml": "first/g.rs\n" }, {}, exported("first/g.rs").replace(/kappa = "[^"]+"/, 'kappa = "blake3:00"'));
  refused(generated, /KAPPA|CLAIM|GENERATED/);
  const vendored = repository({ "first/a.mjs": A }, {});
  vendored.put("vendor/lib/x.mjs", A);
  refused(vendored, /CLAIM|NEW FILE|ROSE/);
  const linguist = repository({ "first/a.mjs": A, ".gitattributes": "* -text\n" }, {});
  linguist.put(".gitattributes", "* -text\nfirst/a.mjs linguist-generated=true\n");
  refused(linguist, /EVASION|linguist/);
  const wrapped = repository({ "first/a.mjs": A }, {});
  wrapped.put("notes.tex", "function stolen() { if (x) y(); }\n");
  refused(wrapped, /EVASION|wrapped/);
});

test("rule G1 passes a documentation change and a real reduction, and refuses a missing base", () => {
  const docs = repository({ "first/a.mjs": A, "docs/note.md": "one\n" }, {});
  docs.put("docs/note.md", "two\n");
  const pass = docs.judge();
  assert.ok(pass.ok, pass.out);
  const reduced = repository({ "first/a.mjs": A, "first/b.mjs": B }, {});
  unlinkSync(join(reduced.at, "first/b.mjs"));
  const down = reduced.judge();
  assert.ok(down.ok, down.out);
  const lex = repository({ "first/a.mjs": A }, {});
  lex.put("model/x.lex.tex", "\\begin{lexlean}{X}\n\\end{lexlean}\n");
  const only = lex.judge();
  assert.ok(only.ok, only.out);
  const missing = repository({ "first/a.mjs": A }, {});
  const ran = spawnSync(python, ["-I", join(missing.at, SELF), "--require-base"], { cwd: missing.at, encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1", PRISM_CODE_DIR: prism } });
  assert.equal(ran.status, 1);
  assert.match(ran.stdout, /MISSING BASE/);
});

// A row that says a page file is a model's print. No printer is allowed until the owner names one, so each is refused.
const printed = (file, text) => `[[host]]\nfile = "${file}"\ngenerated = true\nfrom = "model/x/app/src/P.lex.tex"\npage = "P.page"\nkappa = "${kappa(new TextEncoder().encode(text))}"\n`;

test("rule G1 refuses a page file called printed while no printer is allowed, and any kind but .mjs and .css", () => {
  for (const path of ["first/p.mjs", "first/p.css"]) {
    const r = repository({ "first/a.mjs": A }, {});
    r.put(path, "\n"); r.rows({}, printed(path, "\n"));
    refused(r, /^UNPRINTED .*no printer is allowed yet/m);
  }
  for (const path of ["first/p.js", "first/p.html", "first/p.sh"]) {
    const r = repository({ "first/a.mjs": A }, {});
    r.put(path, "\n"); r.rows({}, printed(path, "\n"));
    refused(r, /^GENERATED /m);
  }
});

test("rule G1 never relabels a hand-written page file: not in its place, not as a copy, not under a new first line", () => {
  const there = repository({ "first/a.mjs": A }, {});
  there.rows({}, printed("first/a.mjs", A));
  refused(there, /^RELABEL {2}first\/a\.mjs/m);
  for (const text of [A, `/* Printed from model/x/app/src/P.lex.tex. */\n${A}`]) {
    const r = repository({ "first/a.mjs": A }, {});
    unlinkSync(join(r.at, "first/a.mjs")); r.put("first/b.mjs", text); r.rows({}, printed("first/b.mjs", text));
    refused(r, /^RELABEL {2}first\/b\.mjs/m);
  }
});

// What the gate's own functions say, asked without its main: the last line, which runs it, is left out.
const asked = (code, given) => {
  const ran = spawnSync(python, ["-I", "-c", `import json, sys\nsource = open(sys.argv[1], encoding="utf-8").read()\nassert source.rstrip().endswith("\\nsys.exit(main())")\ngate = {"__file__": sys.argv[1]}\nexec(source.rstrip().rpartition("\\n")[0], gate)\ngiven = json.loads(sys.argv[2])\n${code}`, gate, JSON.stringify(given)], { encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1", PRISM_CODE_DIR: prism } });
  assert.equal(ran.stderr, "");
  return JSON.parse(ran.stdout);
};

test("rule G1 finds a choice a printed page makes by itself, and none in a look-up", () => {
  const none = [
    ["p.mjs", 'const T = "0112";\nbox.onclick = (e) => [none, stop, go][Number(T[Math.min(3, keys.indexOf(e.key) + 1)])](e);\nfor (const k of keys) add(k);\n'],
    ["p.mjs", 'say("if (a < b) && c?.d"); // a === b\n'],
    ["p.mjs", "ask(a).then(go, failed);\nfor (const [k, v] of pairs) add(k, v);\n"],
    ["p.css", "/* @media */\n#w > a:hover { color: red; }\n#w:has(b[data-state~=\"on\"]) a:not(:first-child) { width: min(3px, 50%); }\n"],
  ];
  const some = [
    ["p.mjs", "if (a) b();"], ["p.mjs", "a && b();"], ["p.mjs", "a ? b() : c();"], ["p.mjs", "[x, y][+(a < 3)]();"], ["p.mjs", "[x, y][+(a >= 3)]();"],
    ["p.mjs", "[x, y][+(a === b)]();"], ["p.mjs", "a?.b();"], ["p.mjs", "for (let i = 0; i; ) b();"], ["p.mjs", "l.findIndex(f);"], ["p.mjs", "`${a ? 1 : 2}`;"],
    ...["if (a) b(); else c();", "a || b();", "a ?? b();", "switch (a) { default: b(); }", "switch (a) { case 1: b(); }", "while (a) b();", "do b(); while (a);", "for (const k in a) b();", "for (let i = f(); i; ) b();",
      "try { a(); } catch { b(); }", "a().catch(b);", "l.filter(f);", "l.some(f);", "l.every(f);", "l.find(f);", "[x, y][+l.includes(a)]();", "[x, y][+(k in a)]();", "[x, y][+(a instanceof B)]();",
      "[x, y][+!a]();", "[x, y][+Object.is(a, b)]();", "[x, y][+s.has(a)]();", "[x, y][+/r/.test(a)]();", "l.sort(f);"].map((code) => ["p.mjs", code]),
    ["p.css", "@MEDIA print { a { color: red; } }"], ["p.css", "@supports (color: red) { a { color: red; } }"], ["p.css", '@import "a.css" print;'], ["p.css", "a { color: light-dark(red, blue); }"], ["p.css", "a { color: if(style(--x: 1): red; else: blue); }"],
    ["p.css", "@media (prefers-reduced-motion: reduce) { a { color: red; } }"], ["p.css", "@container tab (max-width: 99px) { a { color: red; } }"],
  ];
  const say = asked('print(json.dumps([gate["choices"](text, path) for path, text in given]))', [...none, ...some]);
  assert.deepEqual(say.slice(0, none.length), none.map(() => 0));
  for (const [i, n] of say.slice(none.length).entries()) assert.ok(n > 0, some[i][1]);
});

test("rule G1 leaves the allowed printer's own address out of the stored hashes, there only, and counts any other", () => {
  const [a, b] = ["a", "b"].map((c) => `blake3:${c.repeat(64)}`);
  const count = (allowed, text, path) => asked('gate["PRINTER"]["kappa"] = given[0]\nprint(json.dumps(gate["stored"](given[1], given[2], None)))', [allowed, text, path]);
  assert.deepEqual([[null, a, SELF], [a, a, SELF], [a, `${a} ${b}`, SELF], [a, a, "x.mjs"]].map((x) => count(...x)), [1, 0, 1, 1]);
});
