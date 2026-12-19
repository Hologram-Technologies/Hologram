// Q's model in the tab, without the model (agent-local-chat.mjs): the prompt as Qwen2.5's chat template writes it,
// the reply read back into the session's events, and only the tools a change to a model needs offered. An engine that
// answers from a script stands in for wllama; test/agent-local-chat.browser.test.mjs runs the real one.
import assert from "node:assert/strict";
import test from "node:test";
import { LOCAL_TOOLS, chatPrompt, localChatProvider, parseReply } from "../agent-local-chat.mjs";

const TOOLS = [
  { name: "read_file", description: "Read a file of the branch. It gives the text.", schema: { type: "object", properties: { path: { type: "string" } } } },
  { name: "surface.patch", description: "Change an interface by patches.", schema: { type: "object", properties: {} } },
  { name: "run_command", description: "Run a line in the terminal.", schema: { type: "object", properties: {} } },
];

test("the prompt is Qwen2.5's chat template: the tools, each turn, a tool call and its result", () => {
  const prompt = chatPrompt("You are Q.", [
    { role: "user", content: "Rename the heading." },
    { role: "assistant", content: [{ type: "text", text: "Reading it." }, { type: "tool_use", id: "a", name: "read_file", input: { path: "model/foundation/interface/x.lex.tex" } }] },
    { role: "user", content: [{ type: "tool_result", tool_use_id: "a", content: "the file" }] },
  ], TOOLS.slice(0, 1));
  assert.ok(prompt.startsWith("<|im_start|>system\nYou are Q.\n\n# Tools\n"));
  assert.ok(prompt.includes('{"type":"function","function":{"name":"read_file","description":"Read a file of the branch."'), "each tool, its description cut to its first sentence");
  assert.ok(prompt.includes("<|im_start|>user\nRename the heading.<|im_end|>\n"));
  assert.ok(prompt.includes('<|im_start|>assistant\nReading it.\n<tool_call>\n{"name":"read_file","arguments":{"path":"model/foundation/interface/x.lex.tex"}}\n</tool_call><|im_end|>\n'));
  assert.ok(prompt.includes("<|im_start|>user\n<tool_response>\nthe file\n</tool_response><|im_end|>\n"));
  assert.ok(prompt.endsWith("<|im_start|>assistant\n"));
  assert.equal(chatPrompt("", [{ role: "user", content: "hi" }]), "<|im_start|>user\nhi<|im_end|>\n<|im_start|>assistant\n");
});

test("a reply is read back: its words, and each call of a tool it was offered; one written wrong is said, not run", () => {
  assert.deepEqual(parseReply('I will read it.\n<tool_call>\n{"name": "read_file", "arguments": {"path": "a"}}\n</tool_call>'), { text: "I will read it.", calls: [{ name: "read_file", input: { path: "a" } }] });
  assert.deepEqual(parseReply("Done.<|im_end|>trailing"), { text: "Done.", calls: [] });
  // As the 1.5B model wrote it in Chromium: the call in a <tools> block.
  assert.deepEqual(parseReply('<tools>\n{"name": "surface.read", "arguments": {"path": "model/foundation/interface/app/src/AiSettingsSurface.lex.tex"}}\n</tools>'), { text: "", calls: [{ name: "surface.read", input: { path: "model/foundation/interface/app/src/AiSettingsSurface.lex.tex" } }] });
  const wrong = parseReply('<tool_call>{"name": "run_command", "arguments": {}}</tool_call><tool_call>not json</tool_call>');
  assert.deepEqual(wrong.calls, []);
  assert.match(wrong.text, /could not be read: \{"name": "run_command"/);
  assert.match(wrong.text, /could not be read: not json/);
});

test("the provider offers only a model change's tools, streams the words, and gives tool, usage and stop", async () => {
  assert.ok(LOCAL_TOOLS.includes("surface.patch") && !LOCAL_TOOLS.includes("run_command"));
  const asked = [];
  const reply = ['I will ', 'change it.', '\n<tool_', 'call>\n{"name": "surface.patch", "arguments": {"path": "model/foundation/interface/x.lex.tex", "patches": []}}\n</tool_call>'];
  const provider = localChatProvider({ open: async () => ({ complete: async (prompt, { maxTokens, onText }) => { asked.push({ prompt, maxTokens }); for (const piece of reply) onText(piece); return { text: reply.join(""), tokens: 30, promptTokens: 400 }; } }) });
  const request = provider.request({ model: "m", system: "S", messages: [{ role: "user", content: "go" }], tools: TOOLS, maxTokens: 4096 });
  assert.deepEqual(request.body.tools, ["read_file", "surface.patch"], "run_command is not offered");
  assert.equal(request.body.max_tokens, 1024);
  assert.ok(!request.body.prompt.includes("run_command"));
  const events = [];
  for await (const event of provider.run(request)) events.push(event);
  assert.equal(events.filter((e) => e.type === "text").map((e) => e.text).join("").trim(), "I will change it.");
  assert.ok(!events.some((e) => e.type === "text" && e.text.includes("tool_call")), "no part of a tool call is shown as words");
  const tool = events.find((e) => e.type === "tool");
  assert.equal(tool.name, "surface.patch");
  assert.deepEqual(tool.input, { path: "model/foundation/interface/x.lex.tex", patches: [] });
  assert.deepEqual(events.at(-2), { type: "usage", input: 400, output: 30 });
  assert.deepEqual(events.at(-1), { type: "stop", reason: "tool_use" });
  assert.equal(asked.length, 1);
});

test("the turn ends when the engine does, though its last words came before (the race that hung the real one)", async () => {
  const provider = localChatProvider({ open: async () => ({ complete: async (prompt, { onText }) => { onText('<tools>\n{"name": "read_file", "arguments": {"path": "a"}}'); await new Promise((r) => setTimeout(r, 20)); onText("\n</tools>"); return { text: "", tokens: 9 }; } }) });
  const request = provider.request({ model: "m", messages: [{ role: "user", content: "go" }], tools: TOOLS });
  const events = [];
  const ran = (async () => { for await (const event of provider.run(request)) events.push(event); })();
  await Promise.race([ran, new Promise((_, no) => setTimeout(() => no(new Error("the turn did not end")), 2000))]);
  assert.deepEqual(events.filter((e) => e.type === "text"), [], "no part of the call is shown as words");
  assert.deepEqual(events.find((e) => e.type === "tool")?.input, { path: "a" });
  assert.equal(events.at(-1).reason, "tool_use");
});

test("a run's long prompt is cut to the model's budget: Q's own instruction, the first request, the latest turns", async () => {
  const { withinBudget, PROMPT_MOST, SYSTEM_MOST } = await import("../agent-local-chat.mjs");
  const system = `${"A learned skill. ".repeat(400)}You are Q, Hologram's own agent. ${"Rules of the project. ".repeat(800)}`;
  const big = "x".repeat(5000);
  const messages = [{ role: "user", content: "Rename the heading." }];
  for (let i = 0; i < 8; i += 1) {
    messages.push({ role: "assistant", content: [{ type: "tool_use", id: `c${i}`, name: "read_file", input: { path: `f${i}` } }] });
    messages.push({ role: "user", content: [{ type: "tool_result", tool_use_id: `c${i}`, content: big }] });
  }
  const kept = withinBudget(system, messages, TOOLS.slice(0, 1));
  assert.ok(kept.system.startsWith("You are Q") && kept.system.length <= SYSTEM_MOST, "Q's own instruction, cut");
  assert.equal(kept.messages[0].content, "Rename the heading.", "the first request is kept");
  assert.equal(kept.messages.at(-1), messages.at(-1), "the latest turn is kept");
  assert.equal(kept.messages[1].role, "assistant", "a tool's result is not kept without the call that asked for it");
  assert.ok(chatPrompt(kept.system, kept.messages, TOOLS.slice(0, 1)).length <= PROMPT_MOST);
  assert.ok(kept.dropped.messages > 0 && kept.dropped.system > 0);
  // A short run is given whole.
  assert.deepEqual(withinBudget("You are Q.", messages.slice(0, 1)).messages, messages.slice(0, 1));
});
