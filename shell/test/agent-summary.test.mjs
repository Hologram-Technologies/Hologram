import { test } from "node:test";
import assert from "node:assert/strict";
import { callSentence } from "../agent-summary.mjs";

test("a call the person is asked about reads as a plain sentence, never JSON", () => {
  assert.equal(callSentence({ tool: "run_command", args: { command: "sudo apt install x" } }), "Run: sudo apt install x");
  assert.equal(callSentence({ tool: "machine.run", args: { id: "desktop", command: "touch ~/notes" } }), "Run in desktop: touch ~/notes");
  assert.equal(callSentence({ tool: "machine.point", args: { id: "desktop", to: { x: 120, y: 40 } } }), "Click in desktop at 120, 40");
  assert.equal(callSentence({ tool: "machine.point", args: { action: "drag", from: { x: 1, y: 2 }, to: { x: 3, y: 4 } } }), "Drag from 1, 2 to 3, 4");
  assert.equal(callSentence({ tool: "machine.type", args: { text: "hello\nworld" } }), 'Type: "hello world"');
  assert.equal(callSentence({ tool: "web.open", args: { url: "https://example.com" } }), "Open: https://example.com");
  assert.equal(callSentence({ tool: "cluster.create", args: { nodes: 3, seat: 1, manifest: { a: 1 } } }), "Use cluster.create: nodes 3, seat 1");
  assert.equal(callSentence({ tool: "x", args: "bad" }), "Use x");
  assert.ok(callSentence({ tool: "run_command", args: { command: "a".repeat(1000) } }).length <= 300);
  for (const c of [{ tool: "write_file", args: { path: "p", content: "{\"k\":1}" } }, { tool: "cluster.apply", args: { manifest: { kind: "Pod" } } }]) assert.ok(!callSentence(c).includes("{"), callSentence(c));
});
