// What an agent is offered beyond the tool table, and the effects Hologram's provider in the UOR core asks for: one
// copy for every place an agent's Hologram runs, the tab (agent-tab.mjs) and the command (mcp-bridge/hologram-agent.mjs).
// No Node and no DOM here: definitions and byte formats only. Nothing is decided here; the kernel words decide.

/**
 * A tool's name as every agent is shown it: letters, digits, underscores and hyphens, at most 64 (OpenAI's and
 * Anthropic's APIs refuse a dot; Cursor drops such tools). Hologram's own names keep their dots (prism.check); an agent
 * sees and calls prism_check, and a dotted name it already knows is still taken.
 */
export const wireName = (name) => String(name).replace(/\./g, "_");
/** The tool a wire name calls: the one of `names` whose wire name it is, else the name as given. */
export const ownName = (name, names) => names.find((n) => wireName(n) === name) ?? name;
/** Text an agent reads (a description, a guide) with each dotted tool name it names written as the agent calls it; a file (prism.toml) keeps its name. */
export const wireText = (text) => String(text).replace(/\b(prism|agent|agents|surface|lexlean|browser)\.(?!(?:toml|html|mjs|css)\b)([a-z][a-z_]*)\b/g, "$1_$2");

/**
 * What an agent is told of a call, at every door (mcp-serve.mjs, the UOR core's effects below, WebMCP in agent.html):
 * the result as JSON, or which word refused it and why, with Q's next step. `failed` is MCP's isError: the kernel
 * refused the call, or the tool ran and refused it ({ error, message }: a path that is no LexLean module, a verb whose
 * status was not 0, an argument the tool does not take), so a client never takes a failure for a result.
 */
export const outcomeOf = (out) => ({
  failed: out.answer !== "ok" || typeof out.result?.error === "string",
  text: out.answer === "ok" ? JSON.stringify(out.result) : out.answer === "refusedByPerson" ? "the person said no to this call, so it did not run" : `the holospace's kernel answered ${out.answer}${(out.reason ?? out.result?.why ?? out.result?.message) ? `: ${(out.reason ?? out.result?.why ?? out.result?.message)}` : ""}${((out.result?.error ?? out.result?.code) ? ` (${out.result.error ?? out.result.code})` : "")}${out.q ? `

Q: ${out.q}` : ""}`,
});

export const PROMOTE = Object.freeze({ name: "promote", description: "Keep the branch\'s changes as your holospace\'s own files: in a browser tab, at once; in the Node runtime, written into its folder when the owner started it with --promote. Gives each path changed.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: { readOnlyHint: false, openWorldHint: false } });

export const SPACE = Object.freeze({ name: "space", description: "Your holospaces: list them, open one (every tool then works in it), or make a new one. 'here' is the folder this runtime was started in; the others are yours, under its home.", inputSchema: { type: "object", properties: { action: { type: "string", enum: ["list", "open", "new"] }, name: { type: "string", description: "the holospace, lower-case letters, digits and dashes" } }, required: ["action"], additionalProperties: false }, annotations: { readOnlyHint: false, openWorldHint: false } });
export const ACCOUNT = Object.freeze({ name: "account", description: "Your Prism ID as an agent (no passkey, no person): its status, or make it, or give Q a model on your own key (action model). Your account and files are kept where this Hologram runs. If you came through gethologram.ai/mcp, that is our server. They cannot be deleted yet: the action delete is refused.", inputSchema: { type: "object", properties: { action: { type: "string", enum: ["status", "create", "model", "delete"] }, provider: { type: "string", enum: ["anthropic", "openai", "featherless"] }, model: { type: "string" }, key: { type: "string", description: "your own key for that provider; held in memory where this Hologram runs; Hologram does not save it. Give it only here, never in a goal or a file" } }, required: ["action"], additionalProperties: false }, annotations: { readOnlyHint: false, openWorldHint: false } });

/**
 * The effects Hologram's provider in the UOR core asks for (services/mcp/src/Hologram.lex.tex): 1 calls a tool, whose payload
 * is {"name", "arguments"} as JSON, and 2 reads a prompt by its name. Each outcome is one byte, 0 or 1 for an error,
 * then the text the client is shown; the call itself goes to `call`, and so to the kernel words.
 */
export function coreEffects({ call, skill, list = null }) {
  // The core's catalogue carries wire names; the call goes to the tool's own name.
  const own = async (wire) => (list ? ownName(wire, (await list()).map((t) => t.name)) : wire);
  const dec = new TextDecoder(), enc = new TextEncoder();
  const outcome = (failed, text) => { const b = enc.encode(text); const out = new Uint8Array(b.length + 1); out[0] = failed ? 1 : 0; out.set(b, 1); return out; };
  return {
    1: async (payload) => {
      let asked; try { asked = JSON.parse(dec.decode(payload)); } catch { return outcome(true, "the call could not be read"); }
      let out; try { out = await call(await own(String(asked.name)), asked.arguments ?? {}); } catch (e) { out = { answer: "refused", reason: `${e?.code ?? "failed"}: ${e?.message ?? e}` }; }
      const { failed, text } = outcomeOf(out);
      return outcome(failed, text);
    },
    2: async (payload) => {
      const name = dec.decode(payload);
      const { promptName } = await import("./mcp-serve.mjs");
      const s = await skill().catch(() => null);
      const found = Object.entries(s?.files ?? {}).find(([path]) => promptName(path) === name);
      return found ? outcome(false, found[1]) : outcome(true, "");
    },
  };
}
