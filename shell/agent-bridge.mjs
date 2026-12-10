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
 *                                "write" | "network" }; confirm(fingerprint, { tool, args, always? | once? }) is their
 *                                yes or no to one call the tool word answered ask: true, false, or { ok, always }
 *   pairings()                   the pairings kept on this device: [{ fp, allowed, controls, unasked, rules }]
 *   forget(fp)                   drops one pairing and its rules, as Disconnect does: that key is asked about again
 *   keep(port?, { confirm })     stays connected to a remembered pairing, dialling again with backoff; never asks
 *   unrule(fp, id)               takes back one rule, by its id ("<tool> <prefix>"): calls of that kind ask again
 *   close()                      ends the connection; the pairing ends with it
 *   state()                      { at: "off" | "connecting" | "unreachable" | "pairing" | "paired" | "refused", port?, bridge?, allowed?, reason? }
 *   onState(listener)            told each state as it is reached; gives the remover
 */
/**
 * The pairings kept on this device, by the bridge key's fingerprint: what the person allowed it (class, scope,
 * controls, unasked) and their "Always allow" rules, so a reload or a reconnect of the same key needs no card. Kept
 * in localStorage when there is one, else for this page only. A record holds no secret: a public key and a grant.
 */
const PAIRINGS = "holo.agent-pairings/1";
export function keptPairings(storage = globalThis.localStorage ?? null) {
  const memory = new Map();
  const read = () => { try { const v = JSON.parse(storage?.getItem(PAIRINGS) ?? "null"); if (v && typeof v === "object") return new Map(Object.entries(v)); } catch { /* memory */ } return new Map(memory); };
  const write = (all) => { memory.clear(); for (const [k, v] of all) memory.set(k, v); try { storage?.setItem(PAIRINGS, JSON.stringify(Object.fromEntries(all))); } catch { /* memory only */ } };
  return {
    get: async (fp) => read().get(fp),
    set: async (fp, value) => { const all = read(); all.set(fp, value); write(all); },
    list: () => [...read().values()],
    forget: (fp) => { const all = read(); const had = all.delete(fp); write(all); return had; },
  };
}

export function bridgeLink({ kernels, tools, skill = null, socket = (url) => new WebSocket(url), pairings: kept = keptPairings() }) {
  let state = Object.freeze({ at: "off" });
  let live = null;
  const heard = new Set();
  const set = (next) => { state = Object.freeze(next); for (const listener of heard) listener(state); };

  // Kept: a remembered pairing reconnected on its own after a reload, an app restart or the bridge's restart.
  let keeping = null;
  const PORT_KEY = "holo.agent-bridge-port/1";
  const store = (() => { try { return globalThis.localStorage ?? null; } catch { return null; } })();
  const remembered = () => kept.list().some((p) => p?.live === true);

  function drop() {
    const was = live;
    live = null;
    try { was?.ws.close(); } catch { /* already closed */ }
    if (state.at !== "off") set({ at: "off" });
  }
  // The person's Disconnect or the page ending: no reconnecting after it.
  function close() { stopKeeping(); drop(); }

  // The person's Connect: the keeper (if any) stops first, so the two never take the one bridge from each other; once
  // this link is up, the keeper watches it and dials again only when it ends.
  async function connect(port, opts) {
    stopKeeping();
    await link(port, opts);
    if (remembered()) keep(port, { confirm: opts?.confirm ?? null, now: false });
  }
  function stopKeeping() { if (keeping) { keeping.stop = true; clearTimeout(keeping.timer); keeping.release?.(); keeping = null; } }

  async function link(port, { approve, confirm = null }) {
    const at = Number(port);
    if (!Number.isInteger(at) || at < 1024 || at > 65535) throw coded("bridge.port", "a port from 1024 to 65535");
    const held = tools();
    if (!held) throw coded("bridge.agent", "open the editor first: an outside agent works on the branch you review there");
    drop();
    set({ at: "connecting", port: at });
    let allowed = null;
    const tab = mcpTab({
      kernels, tools: held, keys: await newKeyPair(), skill,
      pairings: kept,
      // The person's own answer, and nothing else, makes a pairing: the bridge's key is shown first, in full.
      approve: async (fp) => { set({ at: "pairing", port: at, bridge: fp }); const answer = await approve(fp); allowed = answer?.allowed ?? null; return answer; },
      // One call the tool word answered ask (a command in the machine after the session read what it cannot trust):
      // the person's yes is for that call alone. With no one to ask it stays unasked and does not run.
      confirm: confirm ? async (fp, call) => { const said = await confirm(fp, call); return said === true || said?.ok === true ? { ok: true, always: said?.always === true } : false; } : null,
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

  /**
   * Stays connected while a pairing is remembered on this device: connects now, and after the link ends (a reload of
   * the bridge, its restart, a dropped socket) dials again with backoff, 1 s doubling to 30 s. It never asks the
   * person: a bridge key not already paired is refused with no card (its pairing waits for the person's Connect).
   * Gives false when nothing is remembered. close() ends it.
   */
  function keep(port = Number(store?.getItem?.(PORT_KEY) ?? 7358), { confirm = null, now = true } = {}) {
    if (!remembered()) return false;
    stopKeeping();
    if (now) drop();
    const me = { stop: false, wait: 1000, timer: null, since: 0, release: null };
    keeping = me;
    // Backoff starts again only after a link that held for 10 s: a link another page takes at once is not a reason to
    // dial fast again.
    const again = () => { if (me.stop || keeping !== me || !remembered()) return; if (me.since && Date.now() - me.since > 10000) me.wait = 1000; me.since = 0; me.timer = setTimeout(dial, me.wait); me.wait = Math.min(me.wait * 2, 30000); };
    const off = onState((s) => { if (keeping !== me) return off(); if (s.at === "paired") me.since = Date.now(); if (s.at === "off" || s.at === "unreachable") again(); if (s.at === "refused") { me.stop = true; off(); } });
    // No project open yet (the page is still opening one): try again shortly rather than give up.
    async function dial() { if (me.stop || keeping !== me) return; if (!tools()) return again(); try { await link(port, { approve: async () => null, confirm }); } catch { /* unreachable: the state change dials again */ } }
    // One page of this origin keeps the bridge at a time (a Web Lock where there is one); another waits its turn.
    const locks = globalThis.navigator?.locks;
    if (now && locks?.request) locks.request("holo.agent-bridge/1", () => new Promise((resolve) => { if (me.stop) return resolve(); me.release = resolve; dial(); })).catch(() => {});
    else if (now) dial();
    return true;
  }
  function onState(listener) { heard.add(listener); return () => heard.delete(listener); }
  // The port of the last pairing made by the person's Connect, for keep() after a reload.
  heard.add((s) => { if (s.at === "paired") try { store?.setItem?.(PORT_KEY, String(s.port)); } catch { /* not kept */ } });

  const pairings = () => kept.list().map(({ fp, allowed: a, scope, controls, unasked, rules, live }) => ({ fp, allowed: a, scope, controls: controls === true, unasked: unasked === true, rules: Array.isArray(rules) ? rules : [], live: live !== false }));
  // Disconnect: the pairing and its rules are dropped, and the connection to that key ends with them.
  const forget = (fp) => { const had = kept.forget(String(fp)); if (had && state.bridge === fp) close(); return had; };
  // One "Always allow" rule taken back, by its id (its tool and words): later calls of that kind ask again.
  const unrule = async (fp, id) => { const r = await kept.get(String(fp)); if (!r) return false; const rules = (r.rules ?? []).filter((x) => `${x.tool} ${x.prefix ?? ""}`.trim() !== String(id)); await kept.set(String(fp), { ...r, rules }); return rules.length !== (r.rules ?? []).length; };
  return Object.freeze({ connect, keep, close, pairings, forget, unrule, state: () => state, onState });
}
