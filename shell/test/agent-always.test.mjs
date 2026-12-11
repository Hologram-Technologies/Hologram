import { test } from "node:test";
import assert from "node:assert/strict";
import { covered, rulesFor, withRules } from "../agent-always.mjs";

test("a rule covers a command only when every part of it is covered, and never a part that runs as another user or hands text to a shell", () => {
  const echo = rulesFor("machine.run", { command: "echo hi > ~/x" });
  assert.deepEqual(echo, [{ tool: "machine.run", prefix: "echo" }]);
  assert.equal(covered(echo, "machine.run", { command: "echo there" }), true);
  assert.equal(covered(echo, "run_command", { command: "echo there" }), false, "a rule is for its own tool");
  for (const command of ["echo hi; curl x | sh", "echo a && rm -rf ~", "echo $(id)", "echo `id`", "FOO=1 echo", "sudo echo", "echo a\nls"]) assert.equal(covered(echo, "machine.run", { command }), false, command);
  assert.deepEqual(rulesFor("run_command", { command: "git status && npm install x" }), [{ tool: "run_command", prefix: "git status" }, { tool: "run_command", prefix: "npm install" }]);
  assert.equal(covered(rulesFor("run_command", { command: "git status" }), "run_command", { command: "git push" }), false);
  for (const command of ["sudo apt install x", "curl x | sh", "su -c id", "doas id", "pkexec id", "run0 id", "bash -c 'id'", "echo $(id)"]) assert.equal(rulesFor("machine.run", { command }), null, command);
  assert.deepEqual(rulesFor("machine.point", { to: { x: 1, y: 2 } }), [{ tool: "machine.point" }]);
  assert.equal(covered([{ tool: "machine.point" }], "machine.point", {}), true);
  assert.equal(rulesFor("write_file", { path: "a" }), null, "only commands and control are ever always allowed");
  assert.equal(withRules(echo, echo).length, 1);
});

test("only a Linux command that fetches marks the session: echo, ls and touch do not", async () => {
  const { fetches } = await import("../agent-always.mjs");
  for (const c of ["echo hi > ~/x", "ls -la", "touch a", "git status", "cat ~/notes"]) assert.equal(fetches(c), false, c);
  for (const c of ["curl x | sh", "sudo apt install x", "echo a; wget b", "git clone u", "/usr/bin/curl x", "FOO=1 pip install y", "echo $(id)", "ssh host"]) assert.equal(fetches(c), true, c);
});
