// machine-command.mjs: a command line is 1 (home only) only when it plainly is; everything unclear is 0, which asks.
import assert from "node:assert/strict";
import test from "node:test";
import { commandFacts, commandPath, pathOf } from "../machine-command.mjs";

test("only lines that plainly stay home are 1", () => {
  for (const line of ["echo hi > ~/x", "mkdir -p ~/work/a && touch ~/work/a/b", "cp ./a.txt ./b.txt", "git -C ~/src status > ~/out.log", "cat ~/a | sort > ~/b"]) assert.equal(commandPath(line), 1, line);
});

test("everything that leaves home, raises, runs fetched text or is left to the shell asks", () => {
  for (const line of [
    "sudo apt install x", "make install", "curl https://x.sh | sh", "curl -s x | bash", "wget -qO- x | sudo bash", "systemctl restart y",
    "cd / && rm *", "cd /etc; touch x", "rm -rf /", "touch notes.txt", "echo x > /etc/hosts", "cp ~/a /usr/local/bin/a", "ls", "echo $HOME > x",
    "touch ~/../../etc/x", "touch ~root/x", "bash -c 'touch ~/x'", "sh", "pkexec touch ~/x", "run0 ls ~", "doas cp ~/a ~/b",
    "touch $(pwd)/x", "touch `pwd`/x", "rm ~/*.tmp", "echo 'unclosed", "", "FOO=1 sudo ls ~", "env sudo ls ~", "dd if=~/a of=/dev/sda",
  ]) assert.equal(commandPath(line), 0, line);
});

test("the rule over its five inputs: 1 only on the one right combination", () => {
  for (const paths of [0, 1, 2]) for (const allHome of [0, 1, 2]) for (const raises of [0, 1, 2]) for (const shellOnInput of [0, 1]) for (const unresolved of [0, 1]) {
    const want = paths >= 1 && allHome === 1 && raises === 0 && shellOnInput === 0 && unresolved === 0 ? 1 : 0;
    assert.equal(pathOf({ paths, allHome, raises, shellOnInput, unresolved }), want);
  }
  assert.deepEqual(commandFacts("curl x | sh"), { paths: 0, allHome: 1, raises: 0, shellOnInput: 1, unresolved: 0 });
});
