// The person's agent inbox (docs/CURSOR-PARITY.md 3.1, 3.2, 3.9): what arrives from their other devices and granted
// peers by device sync, sorted by kind, and acted on only when the person asks. A capsule addressed to this device is
// listed and runs only on the person's word, under the capsule's grants narrowed further by this device's own settings
// (a capsule never makes a session wider than either); its result goes back by device sync until the sender returns.
// A result of a capsule this device sent is listed, and kept as a branch only on the person's word. A suspended
// session is listed, and resumed only on the person's word. Every decision inside is the delegate word's (HK-34).
import { canonical } from "./agent-context.mjs";
import { withoutPhrases } from "./agent-phrases.mjs";
import { CAPSULE_SCHEMA, CAPSULE_TAG, RESULT_SCHEMA, RESULT_TAG, SIGNED, keepResult, keepSending, runCapsule, sendCapsule } from "./agent-capsule.mjs";
import { SNAPSHOT_SCHEMA, lazyStore, resume } from "./agent-move.mjs";
import { labelOf } from "./store.mjs";
import { POLICY_SCHEMA, narrowed } from "./agent-policy.mjs";

const dec = new TextDecoder();
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };

/** `settings` narrowed to a capsule's grants: its class, and only the models and hosts it names. */
export function underGrants(settings, grants) {
  return narrowed(withoutPhrases(settings), { schema: POLICY_SCHEMA, allowed: grants.allowed, ...(grants.models ? { models: grants.models } : {}), ...(grants.hosts ? { hosts: grants.hosts } : {}) }).settings;
}

/**
 * The inbox over `sync` (device-sync.mjs). `settings()` gives this device's effective agent settings;
 * `sessionFor(branch, settings)` makes an agent session on a branch with those settings; `identity`, `verify`, `origin`,
 * `me` and `peers()` are as agent-capsule.mjs takes them. Gives { take, list, send, run, keep, resume, sent }.
 */
export function agentInbox({ kernels, store: local, sync, identity, verify, origin, me, peers = () => new Set(), settings, sessionFor, root = "/workspace" }) {
  const items = new Map(); // label -> { kind, label, task, from, at }
  const sent = new Set();
  // What a task, a result or a session names and this device does not hold yet is asked for by its label from the
  // person's other devices when it is first read (device-sync.mjs `want`), and kept only as that label. What is sent
  // is still pushed as well, so a device that was closed when it was sent finds it on the relay when it reopens.
  const admit = async (bytes, label) => (await kernels.admission.decide(`${labelOf(bytes) === label ? "matches" : "differs"} blake3 import none`)) === "accept";
  const store = typeof sync?.want === "function" ? lazyStore(local, { pull: (label) => sync.want(label).then((got) => got.bytes, () => null), admit }) : local;

  /** Look at an object that arrived; list it when it is something the inbox acts on. Anything else is ignored. */
  async function take(label) {
    let envelope, value;
    try { envelope = JSON.parse(dec.decode(await store.getBlob(label))); value = JSON.parse(envelope.text); } catch { return null; }
    if (envelope?.kind !== SIGNED || canonical(value) !== envelope.text) return null;
    if (value.schema === CAPSULE_SCHEMA && (value.to?.device === identity.account()?.key || (value.to?.kind === "peer" && value.to.account === identity.account()?.id))) {
      items.set(label, { kind: "task", label, task: value.task, from: value.from, expires: value.expires });
    } else if (value.schema === RESULT_SCHEMA && (sent.has(value.capsule) || (await store.getTag(CAPSULE_TAG, value.capsule.slice(7))))) {
      await store.setTag(RESULT_TAG, value.capsule.slice(7), label);
      items.set(label, { kind: "result", label, capsule: value.capsule, answer: value.answer });
    } else if (value.schema === SNAPSHOT_SCHEMA) {
      items.set(label, { kind: "session", label, goal: value.goal, session: value.session });
    } else return null;
    return items.get(label);
  }
  sync?.on?.("received", (event) => { take(event.label).catch(() => null); });

  return Object.freeze({
    me,
    take,
    list: () => [...items.values()],
    sent: () => [...sent],
    /** Send `task` over `live` to `to`, within this device's own settings; shared now and again when devices return. */
    async send({ live, task, grants, to }) {
      const held = await settings();
      if (!held) refuse("inbox.settings", "no agent settings here: nothing can be delegated");
      const out = await sendCapsule({ kernels, identity, store, live, root, task, grants, held, to });
      sent.add(out.label);
      if (sync) await keepSending(sync, [...out.blobs, out.label]);
      return out;
    },
    /** Run a task listed here, on the person's word (this call is it). */
    async run(label) {
      const item = items.get(label);
      if (item?.kind !== "task") refuse("inbox.missing", `${label} is not a task in this inbox`);
      const held = await settings();
      const out = await runCapsule({ kernels, identity, verify, origin, me, peers: peers(), held, store, label, root, session: (branch, grants) => sessionFor(branch, underGrants(held, grants)) });
      items.delete(label);
      if (sync) await keepSending(sync, [...out.blobs, out.label]);
      return out;
    },
    /** Keep a result listed here as a branch, on the person's word; `check` judges a peer's branch first. */
    async keep(label, { check = null } = {}) {
      const item = items.get(label);
      if (item?.kind !== "result") refuse("inbox.missing", `${label} is not a result in this inbox`);
      const out = await keepResult({ kernels, verify, origin, me, peers: peers(), store, capsuleLabel: item.capsule, resultLabel: label, check, root });
      items.delete(label);
      return out;
    },
    /** Resume a session listed here, on the person's word. */
    async resume(label, runOptions = {}) {
      const item = items.get(label);
      if (item?.kind !== "session") refuse("inbox.missing", `${label} is not a session in this inbox`);
      const held = await settings();
      const out = await resume({ kernels, verify, origin, me, held, store, label, root, runOptions, makeSession: (branch, snap) => sessionFor(branch, underGrants(held, snap.grants ?? { allowed: held.allowed })) });
      items.delete(label);
      return out;
    },
  });
}
