// The page's end of the bridge, joined up (docs/HOLO-BUILD-PLAN.md, step 1.3a; agent-mcp.mjs holds the protocol).
//
// An outside agent (Claude Code, any MCP client) reaches a holospace through holospace-mcp-bridge, a program the
// person runs on their own machine. This is what the page does about it: it connects out to that program on this
// machine and nowhere else, shows the person the bridge's fingerprint, and pairs only on their yes, with the effect
// class they choose. After that every call is decided as agent-mcp.mjs decides it: the bridge word admits the frame,
// the tool word decides the tool. The agent works on the branch the person already reviews in the editor.
//
// Nothing here decides. A pairing is kept for this page's life only: a reload asks again.
import { mcpTab } from "./agent-mcp.mjs";
import { newKeyPair } from "./mcp-frame.mjs";

/** The port holospace-mcp-bridge listens on unless told otherwise. */
export const BRIDGE_PORT = 7358;
const coded = (code, message) => Object.assign(new Error(message), { code });

/**
 * `tools()` gives the agent's tools (agentTools) or null while there is no agent; `skill()` the pinned Prism skill's
 * files or null; `socket(url)` opens a WebSocket. Gives:
 *   connect(port, { approve, confirm })   approve(fingerprint) is the person's answer: null, or { allowed: "read" |
 *                                "write" | "network" }; confirm(fingerprint, { tool, args }) is their yes or no to
 *                                one call the tool word answered ask
 *   close()                      ends the connection; the pairing ends with it
 *   state()                      { at: "off" | "connecting" | "unreachable" | "pairing" | "paired" | "refused", port?, bridge?, allowed?, reason? }
 *   onState(listener)            told each state as it is reached; gives the remover
 */
export function bridgeLink({ kernels, tools, skill = null, socket = (url) => new WebSocket(url) }) {
  let state = Object.freeze({ at: "off" });
  let live = null;
  const heard = new Set();
  const set = (next) => { state = Object.freeze(next); for (const listener of heard) listener(state); };

  function close() {
    const was = live;
    live = null;
    try { was?.ws.close(); } catch { /* already closed */ }
    if (state.at !== "off") set({ at: "off" });
  }

  async function connect(port, { approve, confirm = null }) {
    const at = Number(port);
    if (!Number.isInteger(at) || at < 1024 || at > 65535) throw coded("bridge.port", "a port from 1024 to 65535");
    const held = tools();
    if (!held) throw coded("bridge.agent", "open the editor first: an outside agent works on the branch you review there");
    close();
    set({ at: "connecting", port: at });
    const pairings = new Map();
    let allowed = null;
    const tab = mcpTab({
      kernels, tools: held, keys: await newKeyPair(), skill,
      pairings: { get: async (fp) => pairings.get(fp), set: async (fp, value) => { pairings.set(fp, value); } },
      // The person's own answer, and nothing else, makes a pairing: the bridge's key is shown first, in full.
      approve: async (fp) => { set({ at: "pairing", port: at, bridge: fp }); const answer = await approve(fp); allowed = answer?.allowed ?? null; return answer; },
      // One call the tool word answered ask (a command in the machine after the session read what it cannot trust):
      // the person's yes is for that call alone. With no one to ask it stays unasked and does not run.
      confirm: confirm ? async (fp, call) => (await confirm(fp, call)) === true : null,
    });
    // This machine only: the address is made here from a number, never taken from anyone.
    const ws = socket(`ws://127.0.0.1:${at}`);
    const mine = { ws };
    live = mine;
    // What the tab says to the bridge tells the person where the pairing stands; it is passed on unchanged.
    const watched = {
      send: (text) => {
        try { const m = JSON.parse(text); if (m.t === "hello") set({ at: "paired", port: at, bridge: m.body.bridge, allowed }); else if (m.t === "refused") set({ at: "refused", port: at, reason: String(m.body?.reason ?? "") }); } catch { /* not ours to read */ }
        ws.send(text);
      },
      addEventListener: (type, listener) => ws.addEventListener(type, listener),
      close: () => ws.close(),
    };
    tab.attach(watched);
    ws.addEventListener("close", () => { if (live === mine) { live = null; if (state.at !== "refused") set({ at: "off" }); } });
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", () => { if (live === mine) { live = null; set({ at: "unreachable", port: at }); } reject(coded("bridge.unreachable", `nothing answers on this machine's port ${at}: start holospace-mcp-bridge first`)); }, { once: true });
    });
  }

  return Object.freeze({ connect, close, state: () => state, onState: (listener) => { heard.add(listener); return () => heard.delete(listener); } });
}
