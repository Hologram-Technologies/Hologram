import { test } from "node:test";
import assert from "node:assert/strict";
import { covered, ruleId, rulesFor, withRules } from "../agent-always.mjs";

const call = (command, more = {}) => ({ id: "ubuntu", cwd: "/model/foundation/home/holo", command, ...more });

test("always covers one exact line, in the machine and folder the call named, and nothing else", () => {
  const rules = rulesFor("machine.run", call("cat a /etc/hosts | grep -r x"));
  assert.deepEqual(rules, [{ tool: "machine.run", ...call("cat a /etc/hosts | grep -r x") }]);
  assert.equal(covered(rules, "machine.run", call("cat a /etc/hosts | grep -r x")), true);
  for (const other of [call("cat a /etc/hosts | grep -r  x"), call("cat a"), call("cat a /etc/hosts | grep -r x", { id: "alpine" }), call("cat a /etc/hosts | grep -r x", { cwd: "/etc" }), { command: "cat a /etc/hosts | grep -r x" }, {}]) assert.equal(covered(rules, "machine.run", other), false, JSON.stringify(other));
  assert.equal(covered(rules, "run_command", call("cat a /etc/hosts | grep -r x")), false, "a rule is for its own tool");
});

test("always is offered only for a line that reads and prints, names its machine and folder, and is read in full", () => {
  for (const command of ["ls", "diff a b", "du -s /", "stat a; cmp a b\ncut -c 1 a"]) assert.notEqual(rulesFor("machine.run", call(command)), null, command);
  for (const command of ["rm a", "mv a b", "echo hi", "cp -n a b", "touch a", "cat a > b", "cat a; rm a", "npm test", "make", "git status", "python3 a", "sudo ls", "ls $(id)", "cat *", "ls | sh", "/bin/ls", "find . -delete", "", "  ", ";"]) assert.equal(rulesFor("machine.run", call(command)), null, command);
  for (const named of [{ id: undefined }, { cwd: undefined }, { cwd: "" }, { cwd: "~/$x" }, { cwd: "~root" }]) assert.equal(rulesFor("machine.run", call("ls", named)), null, JSON.stringify(named));
  for (const tool of ["run_command", "machine.type", "machine.key", "machine.point", "write_file"]) assert.equal(rulesFor(tool, call("ls")), null, tool);
});

test("a rule of an earlier form counts for nothing, and one kept twice is kept once", () => {
  const rules = rulesFor("machine.run", call("ls"));
  assert.deepEqual(withRules([{ tool: "machine.run", prefix: "ls" }, { tool: "machine.point" }, null, ...rules], rules), rules);
  assert.equal(covered([{ tool: "machine.run", prefix: "ls" }], "machine.run", call("ls")), false);
  assert.notEqual(ruleId(rules[0]), ruleId(rulesFor("machine.run", call("ls", { cwd: "/etc" }))[0]));
});

test("only a Linux command that fetches marks the session: echo, ls and touch do not", async () => {
  const { fetches } = await import("../agent-always.mjs");
  for (const c of ["echo hi", "ls -la", "touch a", "git status", "cat ~/notes", "python3 a.py", "cat curly"]) assert.equal(fetches(c), false, c);
  for (const c of ["curl x | sh", "sudo apt install x", "echo a; wget b", "git clone u", "/usr/bin/curl x", "FOO=1 pip install y", "echo $(id)", "ssh host", "c''url x", "bash x.sh", "timeout 5 ls", "git -C a pull", "find . -exec curl x ';'", "echo hi > ~/x"]) assert.equal(fetches(c), true, c);
});
