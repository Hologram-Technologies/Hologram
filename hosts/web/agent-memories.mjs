// Memories (docs/CURSOR-PARITY.md 2.6; HK-62, the memory half of HK-33): what the person wants every agent to
// remember, as Cursor's Memories. A memory is saved only when the person writes it or says yes to it (the remember
// word); an agent's proposal, from a clean or a tainted session, waits for the person. A saved memory is a file of
// the live workspace, `.holospace/memories/<64 hex>.md`, named by the BLAKE3 label of its text, so the same memory
// is one file however often it is proposed, and the folder syncs only where the person's workspace does. Every
// later request reads them as the person's own rules (agent-rules.mjs, the instruct word).
import { ask } from "./agent-kernel.mjs";
import { labelOf } from "./store.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder();
export const MEMORY_DIR = ".holospace/memories";
const MEMORY_MOST = 2000;
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };

/** The memories of the workspace in `vfs` (the live tree) under `root`. */
export function openMemories({ kernels, vfs, root = "/workspace" }) {
  const dir = `${root.replace(/\/$/, "")}/${MEMORY_DIR}`;
  const fileOf = (label) => `${dir}/${label.slice(7)}.md`;

  /**
   * Propose a memory: { text, principal: "person" | "agent" | "model", consent: boolean, tainted: boolean }.
   * Gives { answer: "save" | "ask", label }: saved only on save.
   */
  async function propose({ text, principal = "agent", consent = false, tainted = false }) {
    const body = String(text ?? "").trim();
    if (!body || body.length > MEMORY_MOST) refuse("agent.memory", `a memory is 1 to ${MEMORY_MOST} characters`);
    const label = labelOf(enc.encode(body));
    const answer = await ask(kernels, "remember", { principal, consent: consent ? "fresh" : "none", tainted: tainted ? "yes" : "no" });
    if (answer !== "save") return { answer, label };
    if (!vfs.fs.exists(dir)) vfs.fs.mkdir(dir, { recursive: true });
    vfs.fs.writeFile(fileOf(label), enc.encode(`${body}\n`));
    return { answer, label };
  }

  /** Every memory: [{ label, text }], by label. A file whose name is not its text's label is not a memory. */
  function list() {
    if (!vfs.fs.exists(dir)) return [];
    const out = [];
    for (const name of vfs.fs.readdir(dir).sort()) {
      const m = /^([0-9a-f]{64})\.md$/.exec(name);
      if (!m) continue;
      const text = dec.decode(vfs.fs.readFile(`${dir}/${name}`)).trim();
      if (labelOf(enc.encode(text)) === `blake3:${m[1]}`) out.push({ label: `blake3:${m[1]}`, text });
    }
    return out;
  }

  /** The person forgets one. */
  function forget(label) { if (vfs.fs.exists(fileOf(label))) vfs.fs.rm(fileOf(label)); }

  /** The memories as the person's rules, for rulesFor (agent-rules.mjs). */
  const asRules = () => list().map((m) => ({ name: `memory ${m.label.slice(7, 15)}`, source: "person", kind: "always", description: "", globs: [], text: m.text, label: m.label }));

  return Object.freeze({ propose, list, forget, asRules });
}
