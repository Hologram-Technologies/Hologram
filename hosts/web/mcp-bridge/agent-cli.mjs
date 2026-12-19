#!/usr/bin/env node
// holospace-agent (docs/CURSOR-PARITY.md 2.8): run the person's holospace agent on a goal from a terminal or CI.
//
// It starts holospace-mcp-bridge (bridge.mjs, the person's own program: loopback only, the named origin only, every
// call signed), speaks MCP to it over stdio, waits for the person's holospace tab to connect, and calls the tab's
// `agent.run` tool. The agent runs in the tab, on its own branch, with every model call and tool call decided by the
// tab's kernel; nothing here decides or holds a key. It prints the answer and what was made, by BLAKE3 label: the
// branch's checkpoint, the tree, the transcript's head. Exit 0 when the agent answered, 1 when the tab refused, 2 on
// a usage error.
//
//   holospace-agent "<goal>" [--mode agent|plan|ask] [--background [--read-only]] [--port 7358] [--origin <holospace page origin>] [--key <file>] [--json]
//
// With --background, the tab signs the task with its Prism ID and sends it to the person's other devices
// (`agent.delegate`, docs/CURSOR-PARITY.md 3.3); the CLI prints the capsule's label and the result arrives in the
// IDE's inbox for Q (Holospace: Q's Inbox), to be kept as a branch there.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const argv = process.argv.slice(2);
const option = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const FLAGS = ["--json", "--background", "--read-only"];
const goal = argv.find((a, i) => !a.startsWith("--") && !(i > 0 && argv[i - 1].startsWith("--") && !FLAGS.includes(argv[i - 1])));
const background = argv.includes("--background");
if (!goal) { process.stderr.write("usage: holospace-agent \"<goal>\" [--mode agent|plan|ask] [--background [--read-only]] [--port 7358] [--origin <origin>] [--key <file>] [--json]\n"); process.exit(2); }
const json = argv.includes("--json");
const pass = ["--port", "--origin", "--key"].flatMap((name) => argv.flatMap((a, i) => (a === name ? [a, argv[i + 1]] : [])));
const bridge = spawn(process.execPath, [fileURLToPath(new URL("./bridge.mjs", import.meta.url)), ...pass], { stdio: ["pipe", "pipe", "inherit"] });

const waiting = new Map();
let pending = "";
bridge.stdout.on("data", (d) => {
  pending += d;
  let i;
  while ((i = pending.indexOf("\n")) >= 0) {
    const line = pending.slice(0, i); pending = pending.slice(i + 1);
    let msg; try { msg = JSON.parse(line); } catch { continue; }
    waiting.get(msg.id)?.(msg); waiting.delete(msg.id);
  }
});
let next = 0;
const rpc = (method, params) => new Promise((resolve) => { const id = ++next; waiting.set(id, resolve); bridge.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`); });
const done = (code) => { bridge.kill(); process.exit(code); };

const init = await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "holospace-agent", version: "0.1.0" } });
if (!init.result) { process.stderr.write(`holospace-agent: the bridge did not start: ${JSON.stringify(init.error ?? init)}\n`); done(1); }
// The bridge answers tool calls only once the person's tab is connected and paired; ask until it is.
let answer;
for (let tries = 0; tries < 600; tries += 1) {
  answer = await rpc("tools/call", background ? { name: "agent.delegate", arguments: { task: goal, allowed: argv.includes("--read-only") ? "read" : "write" } } : { name: "agent.run", arguments: { goal, mode: option("--mode", "agent") } });
  const text = answer.result?.content?.[0]?.text ?? "";
  if (!(answer.result?.isError && /not connected|no holospace|waiting/i.test(text))) break;
  if (tries === 0) process.stderr.write("holospace-agent: waiting for your holospace tab to connect to the bridge…\n");
  await new Promise((r) => setTimeout(r, 500));
}
const text = answer.result?.content?.[0]?.text ?? JSON.stringify(answer.error ?? answer);
if (answer.result?.isError || !answer.result) { process.stderr.write(`holospace-agent: refused: ${text}\n`); done(1); }
const out = JSON.parse(text);
if (background) { process.stdout.write(json ? `${JSON.stringify(out)}
` : `sent to your other devices: ${out.capsule}
base:   ${out.base}
Its result arrives in the IDE's inbox for Q (Holospace: Q's Inbox).
`); done(0); }
if (json) process.stdout.write(`${JSON.stringify(out)}\n`);
else process.stdout.write(`${out.answer ?? "(no answer)"}\n\nbranch:     ${out.branch}\ntree:       ${out.tree}\ntranscript: ${out.transcript}\nchanged:    ${out.changed.length ? out.changed.join(", ") : "nothing"}\n`);
done(0);
