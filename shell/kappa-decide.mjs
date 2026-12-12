// kappa-decide.mjs: the storage decisions, asked of the built LexLean app (shell/kappa-rules, built by prism-code into
// kappa-rules/kappa-storage.holo). The hosts beside it fetch, hash-check and store; whenever they must choose, they lay
// out the facts as bytes and take the app's answer. Nothing here decides: a question is facts in, the answer out.
//
// The app is loaded once and verified by its digests (vendor/prism-code loadArchive). A question it cannot answer
// is a refusal, never a guess.
import { loadArchive } from "./vendor/prism-code/src/index.mjs";

const HOLO = new URL("./kappa-rules/kappa-storage.holo", import.meta.url);
let app = null;
async function bytesOf(url) {
  if (url.protocol === "file:") { const { readFile } = await import("node:fs/promises"); return new Uint8Array(await readFile(url)); }
  const r = await fetch(url); if (!r.ok) throw Object.assign(new Error(`the storage rules app did not load (${r.status})`), { code: "decide.load" });
  return new Uint8Array(await r.arrayBuffer());
}
const rules = () => (app ??= bytesOf(HOLO).then((b) => loadArchive(b, {})).then((a) => {
  if (a.identities?.verified !== true) throw Object.assign(new Error("the storage rules app is not the build it says it is"), { code: "decide.load" });
  return a;
}));

const u64 = (n) => { if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`not a count: ${n}`); const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n)); return b; };
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };
/** One question to the app; its answer is text. */
export async function ask(bytes) { return new TextDecoder().decode(await (await rules()).dispatch(bytes)); }

/** After a placement: "sign", or why not, in the order a caller can act on ("refuse: payment" | "refuse: terms" | "refuse: unheld"). Rules.refusal. */
export const refusal = ({ held, need, asking, unmet }) => ask(join(Uint8Array.of(0x72), u64(held), u64(need), u64(asking), u64(unmet)));
/** Whether a store holds an object after a placement. Rules.holds. */
export const holds = async ({ takesWrites, failed, placed, total }) => (await ask(join(Uint8Array.of(0x68, takesWrites ? 1 : 0), u64(failed), u64(placed), u64(total)))) === "holds";
