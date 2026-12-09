// The rules, projected once (rules-once.mjs) and kept as one piece by address, applied to an app's facts.
// No LexLean runs here: the piece is read, held to its address, and called. Gives what readProjection gives.
import { RUNTIME } from "./lib/ts-runtime.mjs";
import { kappa } from "./lib/blake3.mjs";

const ROOTS = ["count", "granted", "hostsOf", "kind", "lane", "listed", "planOf"], STEPS = ["hold", "page", "machine", "fetch", "run", "keep", "port", "refuse"];
const listOf = (v) => { const out = []; for (let x = v; x !== null; x = x.t) out.push(x.h); return out; };

/** `code`: the kept piece's bytes; `address`: the address it must have; `load(code)` imports it. Gives decide(). */
export async function openRules(code, address, load) {
  if (kappa(code) !== address) throw new Error("the kept rules do not have their address");
  const module = await load(code), fn = Object.fromEntries(ROOTS.map((r) => [r, module.roots[r](...module.names.map((n) => RUNTIME[n]))]));
  return function decide(f, { owner, repo, commit, tree, manifest, entry = "index.html", memory = 0, disk = 0 }) {
    const k = fn.kind(...[f.compose, f.docker, f.package, f.build, f.serve, f.cargo, f.go, f.python, f.make, f.shell ?? 0, f.index, f.foreign ?? 0, f.bundle ?? 0].map(BigInt)), l = fn.lane(k);
    const hosts = fn.hostsOf(k), plan = fn.planOf(l, k, manifest, entry, BigInt(memory), BigInt(disk));
    return { app: { owner, repo, commit, tree, manifest, entry, kind: Number(k), lane: Number(l), memory: Number(fn.granted(BigInt(memory), 4096n)), disk: Number(fn.granted(BigInt(disk), 8192n)) },
      hosts: listOf(hosts), sound: fn.listed(fn.count(hosts), plan) === true,
      plan: listOf(plan).map((s) => ({ step: STEPS[s.c], fields: Object.keys(s).filter((key) => key !== "c").map((key) => (typeof s[key] === "bigint" ? Number(s[key]) : s[key])) })) };
  };
}
