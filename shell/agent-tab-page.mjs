// The page agent.html: opens the agent's Hologram in this tab (agent-tab.mjs) and offers it as `hologram.mcp`, and to a
// browser that lets pages offer tools to its agent (WebMCP, `navigator.modelContext`), as those tools too. Nothing is
// decided here.
const state = document.getElementById("state");
const said = (text) => { state.textContent = text; };
let resolve, reject;
const ready = new Promise((ok, no) => { resolve = ok; reject = no; });
ready.catch(() => {});
// Set before anything opens, so an agent that finds the page early waits on `ready` rather than finding nothing.
Object.defineProperty(globalThis, "hologram", { value: Object.freeze({ ready, mcp: async (message) => (await ready).mcp(message) }), enumerable: true });
try {
  const t0 = performance.now();
  const { openAgentTab } = await import("./agent-tab.mjs");
  const { wireName } = await import("./agent-surface.mjs");
  const tab = await openAgentTab();
  resolve(tab);
  said(`Ready in ${Math.round(performance.now() - t0)} ms: holospace "${tab.space}". Call hologram.mcp(message).`);
  // WebMCP, where the browser has it: each tool offered to the browser's own agent, called as an outside agent calls it.
  const context = globalThis.navigator?.modelContext;
  if (context && typeof context.registerTool === "function") {
    for (const tool of await tab.list()) {
      try {
        context.registerTool({ name: wireName(tool.name), description: tool.description, inputSchema: tool.inputSchema, execute: async (args) => {
          const out = await tab.call(tool.name, args ?? {});
          const text = out.answer === "ok" ? JSON.stringify(out.result) : `the holospace's kernel answered ${out.answer}${(out.reason ?? out.result?.why ?? out.result?.message) ? `: ${(out.reason ?? out.result?.why ?? out.result?.message)}` : ""}${((out.result?.error ?? out.result?.code) ? ` (${out.result.error ?? out.result.code})` : "")}`;
          return { content: [{ type: "text", text }], isError: out.answer !== "ok" || typeof out.result?.error === "string" };
        } });
      } catch { /* a browser that refuses one tool refuses only that one */ }
    }
  }
} catch (error) {
  reject(error);
  said(`Hologram could not open here: ${error?.message ?? error}`);
}

// The console: the same `hologram.mcp`, for an agent that types into the page and reads it.
const form = document.getElementById("console");
const answer = document.getElementById("answer");
form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  let message;
  try { message = JSON.parse(document.getElementById("message").value); }
  catch (error) { answer.textContent = `Not JSON: ${error.message}`; return; }
  answer.textContent = "Working…";
  try { const out = await globalThis.hologram.mcp(message); answer.textContent = out === null ? "(a notification: no answer)" : JSON.stringify(out, null, 2); }
  catch (error) { answer.textContent = `Refused: ${error?.message ?? error}`; }
});
