// The bridge on the page that shows Linux (the app's home page): an outside agent, paired by the person, reaches the
// Linux machine and nothing else. The tools are the agent's own machine rows (agent-machines.mjs) inside the agent's
// own tools (agent-tools.mjs), so the proved tool word decides every call exactly as it does on a project's page;
// here every other tool is left out of the list and refused by name, because this page has no project to work on.
//
// It is loaded from agent-page.bundle.mjs, as every module of the agent is. Nothing is kept: the store behind the
// tools is in memory, and a pairing lasts the page's life (agent-bridge.mjs).
import { createVfs } from "./vfs.mjs";
import { memoryBacking, openStore } from "./store.mjs";
import { openBranch } from "./agent-branch.mjs";
import { agentTools } from "./agent-tools.mjs";
import { bridgeLink } from "./agent-bridge.mjs";
import { machineDriver } from "./machine-driver.mjs";

const ours = (name) => typeof name === "string" && name.startsWith("machine.");

/** `tools` with only the machine's rows: the rest are not listed, and a call to one is refused without being run. */
export function machineOnly(tools) {
  return {
    ...tools,
    list: () => tools.list().filter((t) => ours(t.name)),
    // What an outside agent is shown (agent-mcp.mjs asks for it): the same rows, in MCP's form.
    mcpList: () => tools.list().filter((t) => ours(t.name)).map((t) => ({ name: t.name, description: t.description, inputSchema: t.schema, annotations: { readOnlyHint: tools.effectOf?.(t.name) === "read", openWorldHint: tools.effectOf?.(t.name) === "network" } })),
    async call(calls, caller) {
      // A command in the person's Linux is asked of them every time, whatever was allowed at pairing and whatever
      // the tool word would say of a first call: it runs only as the one call they said yes to (agent-mcp.mjs's
      // confirm puts that call's id in `consent`). Asked here, it is not put to the tools at all until then.
      // A pairing that only sees is not asked anything: its command goes to the tools, which refuse it.
      const asked = (c) => c.name === "machine.run" && caller?.allowed === "network" && !caller?.consent?.has?.(c.id);
      const kept = calls.filter((c) => ours(c.name) && !asked(c));
      const done = kept.length ? await tools.call(kept, caller) : [];
      let next = 0;
      return calls.map((c) => (!ours(c.name) ? { id: c.id, name: c.name, answer: "refuse" } : asked(c) ? { id: c.id, name: c.name, answer: "ask" } : done[next++]));
    },
  };
}

/**
 * The bridge's link (agent-bridge.mjs bridgeLink) over the machine's tools, or null where the app's machine bridge
 * is not here. `machine` is window.hologramMachine; `screen(id)` gives the canvas Linux is drawn on, or null.
 */
export async function linuxBridge({ kernels, machine, screen = () => null, socket }) {
  const machines = machineDriver(machine, { screen });
  if (!machines) return null;
  const live = createVfs();
  live.fs.mkdir("/workspace", { recursive: true });
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "linux-bridge" });
  const tools = machineOnly(agentTools({ kernels, branch, store, machines }));
  return bridgeLink({ kernels, tools: () => tools, ...(socket ? { socket } : {}) });
}
