// Agents that move (docs/CURSOR-PARITY.md 3.9; HK-34 delegate, HK-05 lifecycle): an agent session suspended mid-task as
// a snapshot of κ objects (the messages it had sent and been answered, its transcript head, its branch's checkpoint, its
// memo), signed by the device that suspended it, and resumed on another of the person's devices. The resuming tab
// fetches each object only when it first needs it, as Hologram's resume_lazy fetches pages, and keeps it only when its
// bytes are its κ (the admission kernel's decision): a forged object is refused and the session does not resume on it.
// The same messages, tree, rules and settings give the same next request, so the next step is the one the first device
// would have taken.
//
// A model running in the tab (agent-local.mjs) would also carry its KV state as pages; a provider's model keeps none in
// the tab, so the snapshot holds what the next request is made from.
import { ask } from "./agent-kernel.mjs";
import { canonical } from "./agent-context.mjs";
import { createVfs } from "./vfs.mjs";
import { openBranch } from "./agent-branch.mjs";
import { signObject, signerOf } from "./agent-capsule.mjs";

export const SNAPSHOT_SCHEMA = "holospace/agent-snapshot/1";
const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };

/**
 * Suspend: `suspended` is what session.run gave when it stopped ({ goal, messages, mode }); `branch` its branch;
 * `session` its name. Gives { label, snapshot }: the signed snapshot kept in `store`, every object it names there too.
 */
export async function suspend({ identity, store, session, branch, suspended, memo = null, grants }) {
  // The messages as they were sent (their key order is part of the next request), named by the κ of those bytes.
  const messages = (await store.putBlob(enc.encode(JSON.stringify(suspended.messages)))).label;
  const point = await branch.checkpoint(`suspended: ${String(suspended.goal).slice(0, 120)}`);
  const head = await store.getTag(`model/foundation/agent/${session}`, "head");
  const memoLabel = memo ? (await store.putBlob(enc.encode(canonical(memo.own())))).label : null;
  const snapshot = { schema: SNAPSHOT_SCHEMA, session, goal: suspended.goal, mode: suspended.mode, messages, head, checkpoint: point.label, memo: memoLabel, grants, expires: Date.now() + 86_400_000 };
  const { label } = await store.putBlob(enc.encode(canonical(await signObject(identity, snapshot))));
  return { label, snapshot };
}

/**
 * A store that fetches what it lacks on first touch: `pull(label)` gives the bytes from the device that suspended (or
 * null), and they are kept only when `admit(bytes, label)` (the admission kernel) accepts them as that κ. A refused
 * object throws `move.forged`; nothing of it is kept.
 */
export function lazyStore(store, { pull, admit }) {
  let fetched = 0;
  const wrapped = {};
  for (const name of Object.keys(store)) wrapped[name] = typeof store[name] === "function" ? store[name].bind(store) : store[name];
  wrapped.getBlob = async (label) => {
    const here = await store.getBlob(label).catch(() => null);
    if (here !== null) return here;
    const bytes = await pull(label);
    if (bytes === null || bytes === undefined) return null;
    if (!(await admit(bytes, label))) refuse("move.forged", `the object sent for ${label} is not its bytes`);
    await store.putBlob(bytes);
    fetched += 1;
    return bytes;
  };
  Object.defineProperty(wrapped, "fetched", { get: () => fetched });
  return Object.freeze(wrapped);
}

/**
 * Resume the snapshot kept under `label` on this device: signed by one of the person's devices (`verify`, `origin`,
 * `me`), the delegate word asked as for a capsule run, the branch rebuilt from its checkpoint by κ, the transcript
 * taken up at its head, and `makeSession(branch)` run from the suspended messages. Gives what session.run gives.
 */
export async function resume({ kernels, verify, origin, me, held, store, label, makeSession, root = "/workspace", now = Date.now(), runOptions = {} }) {
  const envelope = JSON.parse(dec.decode((await store.getBlob(label)) ?? refuse("store.missing", `${label} is not here, and no device gave it`)));
  const { value: snap, who, signature } = await signerOf(envelope, { verify, origin });
  if (snap.schema !== SNAPSHOT_SCHEMA) refuse("move.shape", "not an agent snapshot");
  const order = ["read", "write", "network"];
  const said = await ask(kernels, "delegate", { stage: "run", to: who?.account === me ? "device" : "other", grant: order.indexOf(snap.grants?.allowed) <= order.indexOf(held?.allowed) && order.includes(snap.grants?.allowed) ? "subset" : "wider", expiry: now <= snap.expires ? "live" : "expired", signature, shape: "branch", proof: "unchecked" });
  if (said !== "run") refuse("move.refused", `the delegate word answered ${said}`, { answer: said });
  const point = JSON.parse(dec.decode(await store.getBlob(snap.checkpoint)));
  const live = createVfs();
  for (const [path, l] of Object.entries(point.files)) {
    const at = `${root}/${path}`, dir = at.slice(0, at.lastIndexOf("/"));
    if (!live.fs.exists(dir)) live.fs.mkdir(dir, { recursive: true });
    live.fs.writeFile(at, await store.getBlob(l));
  }
  if (!live.fs.exists(root)) live.fs.mkdir(root, { recursive: true });
  const messages = JSON.parse(dec.decode(await store.getBlob(snap.messages)));
  // The transcript goes on from the same head: the chain is one, whichever device adds the next turn.
  if (snap.head) { await store.getBlob(snap.head); await store.setTag(`model/foundation/agent/${snap.session}`, "head", snap.head); }
  const branch = await openBranch({ kernels, store, live, session: snap.session, root });
  const session = await makeSession(branch, snap);
  return session.run(snap.goal, { ...runOptions, mode: snap.mode, resume: messages });
}

