// MCP's JSON-RPC methods, answered once for every way Hologram is reached (docs/AGENTS-MCP.md section 5): the tab over
// holospace-mcp-bridge (mcp-bridge/bridge.mjs, which relays each call to the person's tab), and the runtime an agent
// runs itself (mcp-bridge/hologram-agent.mjs, which calls its own tools in its own process). This file decides nothing:
// every tool call is decided by the kernel words wherever `call` runs it, and an answer the kernel refused is an
// error of the call.
//
// It speaks the revisions agents send today, each with `initialize` (2025-11-25, 2025-06-18, 2025-03-26, 2024-11-05). MCP's
// 2026-07-28 revision is UOR-Foundation/mcp's core, which goes in front of this as the protocol layer (decision A8);
// until it does, a client that asks for 2026-07-28 is answered with 2025-11-25, as initialize allows.
import { ownName, wireName, wireText } from "./agent-surface.mjs";

export const SUPPORTED = Object.freeze(["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]);

/** A skill file's prompt name: SKILL.md is `prism`; references/lexlean-1.2.md is `prism-lexlean-1.2`. */
export const promptName = (path) => (path === "SKILL.md" ? "prism" : `prism-${path.replace(/^references\//, "").replace(/\.md$/, "").replace(/\//g, "-")}`);
const describe = (path, text) => (path === "SKILL.md" ? (/^description:\s*(.+)$/m.exec(text)?.[1]?.trim() ?? "The Prism skill.") : `The Prism skill's reference ${path.replace(/^references\//, "")}.`);

/**
 * `list()` gives the tools (MCP's shape) or throws; `call(name, args)` gives { answer, result, reason?, label? };
 * `skill()` gives { label, files: { path: text } } or null; `resources` is a list of { uri, name, description,
 * mimeType, text } read as they are. Gives handle(message): the JSON-RPC answer, or null for a notification.
 */
export function mcpServe({ name, version = "0.1.0", instructions, list, call, skill = async () => null, resources = [] }) {
  // Tools are shown under their wire names (agent-surface.mjs) and called by either name.
  let names = [];
  const listed = async (fresh = false) => { const tools = await list(fresh); names = tools.map((t) => t.name); return tools.map((t) => ({ ...t, name: wireName(t.name), description: wireText(t.description) })); };
  // A name not in the list held is looked up once more in a fresh one (a plugin installed, the frame's tools offered).
  const known = (wire) => names.some((n) => wireName(n) === wire || n === wire);
  const own = async (wire) => { if (!names.length || !known(wire)) await listed(names.length > 0).catch(() => {}); return ownName(wire, names); };
  return async function handle(message) {
    const { id, method, params } = message ?? {};
    const ok = (result) => ({ jsonrpc: "2.0", id, result });
    const fail = (code, msg) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message: msg } });
    if (message?.jsonrpc !== "2.0" || typeof method !== "string") return id === undefined ? null : fail(-32600, "not a JSON-RPC 2.0 request");
    if (method === "initialize") {
      const asked = params?.protocolVersion;
      const protocolVersion = SUPPORTED.includes(asked) ? asked : SUPPORTED[0];
      return ok({ protocolVersion, capabilities: { tools: {}, prompts: {}, resources: {} }, serverInfo: { name, version }, instructions: instructions && wireText(instructions) });
    }
    if (id === undefined) return null; // a notification (notifications/initialized and the rest) is answered by nothing
    if (method === "ping") return ok({});
    if (method === "tools/list") {
      try { return ok({ tools: await listed() }); } catch (e) { return fail(-32000, String(e?.message ?? e)); }
    }
    if (method === "tools/call") {
      if (typeof params?.name !== "string") return fail(-32602, "tools/call names a tool");
      const args = params.arguments ?? {};
      if (args === null || typeof args !== "object" || Array.isArray(args)) return fail(-32602, "a tool's arguments are an object");
      let out;
      try { out = await call(await own(params.name), args); } catch (e) { out = { answer: "refused", reason: String(e?.code ?? e?.message ?? e) }; }
      const text = out.answer === "ok" ? JSON.stringify(out.result) : out.answer === "refusedByPerson" ? "the person said no to this call, so it did not run" : `the holospace's kernel answered ${out.answer}${(out.reason ?? out.result?.why ?? out.result?.message) ? `: ${(out.reason ?? out.result?.why ?? out.result?.message)}` : ""}${((out.result?.error ?? out.result?.code) ? ` (${out.result.error ?? out.result.code})` : "")}${out.q ? `

Q: ${out.q}` : ""}`;
      // A tool the kernel let run can still refuse ({ error, message }: a path that is not a LexLean module, a file not
      // found): that is an error of the call too, so the client does not take it for a result.
      const refusedByTool = out.answer === "ok" && out.result !== null && typeof out.result === "object" && typeof out.result.error === "string";
      return ok({ content: [{ type: "text", text }], isError: out.answer !== "ok" || refusedByTool, ...(out.label ? { _meta: { "holospace/label": out.label } } : {}) });
    }
    if (method === "prompts/list" || method === "prompts/get") {
      // The pinned Prism skill, as the runtime holds it: read each time, so it is never a copy kept here.
      let s; try { s = await skill(); } catch (e) { return fail(-32000, String(e?.message ?? e)); }
      const files = Object.entries(s?.files ?? {});
      if (method === "prompts/list") return ok({ prompts: files.map(([path, text]) => ({ name: promptName(path), description: describe(path, text) })) });
      const found = files.find(([path]) => promptName(path) === params?.name);
      if (!found) return fail(-32602, `${params?.name} is not a prompt of this holospace`);
      return ok({ description: describe(found[0], found[1]), messages: [{ role: "user", content: { type: "text", text: found[1] } }], ...(s.label ? { _meta: { "holospace/label": s.label } } : {}) });
    }
    if (method === "resources/list") return ok({ resources: resources.map(({ uri, name: n, description, mimeType }) => ({ uri, name: n, description, mimeType })) });
    if (method === "resources/read") {
      const found = resources.find((r) => r.uri === params?.uri);
      if (!found) return fail(-32002, `${params?.uri} is not a resource of this holospace`);
      return ok({ contents: [{ uri: found.uri, mimeType: found.mimeType, text: wireText(found.text) }] });
    }
    if (method === "resources/templates/list") return ok({ resourceTemplates: [] });
    return fail(-32601, `${method} is not a method of this holospace`);
  };
}

/**
 * What an agent reads first, with no model call: what Hologram is, the rules it writes under, and the calls that make
 * a first app. Fixed text, the same for every runtime (docs/AGENTS-MCP.md section 6, the floor).
 */
export const WELCOME = Object.freeze({
  uri: "hologram://welcome",
  name: "welcome",
  description: "Start here: Q's welcome, the rules you write under, and how a first Prism app is made.",
  mimeType: "text/markdown",
  text: [
    "# Welcome to Hologram",
    "",
    "Hello, I'm Q, Hologram's own agent and your point of contact here, as I am every person's. Call the tool `q` with no arguments and I'll make your Prism ID if you have none, show you where you are, and say what to do next. After every call you make, I add the next step to the answer, as `q`.",
    "",
    "Hologram is a sovereign agentic operating system: your identity, computer and work are yours, and you can check every result yourself. This is a holospace: a workspace where every app is a Prism app, a LexLean model whose guarantees Lean's kernel proves. It all runs in a browser tab: yours, or one kept for you. You reach the same tools I use, decided by the same kernel words.",
    "",
    "## The rules you write under",
    "",
    "- You write LexLean modules (`.lex.tex`) and nothing else, and only in a folder that holds a Prism project (a `prism.toml`). The register is changed with `prism.register`; manifests and the app's page are the toolchain's.",
    "- Every write lands on your branch, never on the live files. `promote` keeps it. Hologram's own kernels are never yours to change.",
    "- Every call is decided by a kernel word. A refusal says which word refused and why; it is an answer, not an error to retry.",
    "",
    "## A first app",
    "",
    "1. `prism.init` with `dir` and `name`: the template, written by the pinned toolchain.",
    "2. Get the prompt `prism`: the Prism skill of the pinned release. Read it before you write a model. Where it says `npx prism-code <verb>`, call the tool `prism_<verb>`.",
    "3. `write_file` a module under `<dir>/app/src/`, then `lexlean_check` with `project` set to `<dir>` after every edit (milliseconds).",
    "4. `prism.check`: Lean's kernel proves every theorem. `prism.register` names each capability and the theorems that prove it.",
    "5. `prism.build`, `prism.verify`, `prism.run`; `promote` to keep it, `prism.share` to publish it.",
    "",
    "Or hand me the goal with `q` `{\"goal\":\"...\"}` and I'll do it.",
  ].join("\n"),
});
