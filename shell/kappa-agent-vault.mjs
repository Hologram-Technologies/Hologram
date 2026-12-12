// kappa-agent-vault.mjs: an agent creates and updates vaults with no person in the loop, anchored in Prism ID.
//
// Who signs. Either the agent's own Prism ID (agent-account.mjs createAgentAccount: a software key, no passkey), so its
// vaults live in its own namespace; or a person's Prism ID through a delegate device whose bind names the vault head
// action (Prism ID's delegate role and scope), so its vaults live in the person's namespace. Either way the signature
// is Prism ID's own and the host checks it the same way: no API key, no account on the host, no human press per vault.
//
// What the agent sends. The signed head, the envelope, and its Prism ID log (the records only: the log is
// self-certifying, its genesis is the Prism ID). The host keeps the log it has merged so far for each Prism ID, so a
// signer cannot hide a later revocation by sending an older log.
//
// The host side, vaultHost, is the whole admission a hub runs: kappa-upload.mjs admit over Prism ID's verifyAction,
// the bucket's current head, and the version read back from the holders. It ranks nothing; each test is true or false.
import { admit, HEAD_ACTION } from "./kappa-upload.mjs";
import { publishVault } from "./kappa-vault.mjs";
import { openBucket } from "./kappa-bucket.mjs";

const refuse = (code, message, more = {}) => { throw Object.assign(new Error(message), { code, ...more }); };
const recordsOf = (log) => [...log.values()];

/**
 * The agent's side. `session` is a Prism ID session (the agent's own, or a delegate device's after linking). `hub` is
 * { admit({ head, envelope, records }) -> { admitted, reason }, head(vault) -> head | null }. `targets` are block
 * stores with put. `audience` names the host. Gives { namespace, publish(name, files, { isPrivate }) }.
 * publish creates the vault on its first call and adds a version on every later one; nothing waits on a person.
 */
export function agentVaults({ Prism, session, hub, targets, audience, need = targets?.length ?? 1, now = () => Date.now() }) {
  if (!session?.prism || !session?.device) refuse("agent.session", "an agent signs with a Prism ID session");
  if (typeof hub?.admit !== "function" || typeof hub?.head !== "function") refuse("agent.hub", "an agent needs a host that admits heads");
  const sign = (action, payload) => Prism.signAction(session, action, payload, { now: now(), audience });
  const submit = async ({ head, envelope }) => {
    const r = await hub.admit({ head, envelope, records: recordsOf(session.log) });
    if (!r?.admitted) Object.assign(submit, { last: r });
    return r?.admitted ? r : null;
  };
  return {
    prism: session.prism,
    async publish(name, files, { isPrivate = false } = {}) {
      const id = `${session.prism.replace(/^sha256:/, "")}/${name}`;
      const prior = await hub.head(id);
      try {
        return await publishVault({ name, files, prism: session.prism, sign, targets, submit, isPrivate, need,
          seal: isPrivate ? (v) => Prism.sealPrivate(session, v) : null, after: prior ? { version: prior.version, seq: prior.seq } : null });
      } catch (e) { if (e.code === "upload.refused") e.reason = submit.last?.reason; throw e; }
    },
  };
}

/**
 * A hub's admission of vault heads from any Prism ID. `read(cid)` gives a block's bytes from the holders, or null.
 * Gives { admit, head, list }. Heads and merged logs are kept in memory here; a hub keeps them where it keeps state.
 */
export function vaultHost({ Prism, audience, read, now = () => Date.now(), window = 60000 }) {
  const heads = new Map(), logs = new Map(), seen = new Set(), meta = new Map();
  const locks = new Map();
  // One head at a time per vault, so two signed heads that follow the same prior cannot both be admitted.
  const serial = (id, fn) => { const p = (locks.get(id) ?? Promise.resolve()).then(fn, fn); locks.set(id, p.catch(() => {})); return p; };
  return {
    async admit({ head, envelope, records }) {
      const prism = envelope?.body?.prism, id = head?.bucket;
      if (typeof prism !== "string" || typeof id !== "string") return { admitted: false, reason: "not a signed head" };
      return serial(id, async () => {
        let log;
        try {
          const sent = await Prism.logFromRecords(records ?? []);
          log = logs.has(prism) ? Prism.mergeLogs(logs.get(prism), sent) : sent;
          await Prism.resolvePrism(prism, log);
        } catch { return { admitted: false, reason: "the signer's Prism ID log does not resolve" }; }
        const r = await admit({ head, envelope }, {
          prior: heads.get(id) ?? null,
          verify: (e) => Prism.verifyAction(prism, log, e, { audience, now: now(), window, seen }),
          measure: async (v) => { try { const b = await openBucket(v, read); return { count: b.count, size: b.size }; } catch { return null; } },
        });
        if (r.admitted) {
          logs.set(prism, log); heads.set(id, head);
          const state = await Prism.resolvePrism(prism, log);
          meta.set(id, { at: now(), signer: envelope.signer, role: state.roles[envelope.signer] ?? null, agent: !state.devices[envelope.signer]?.presence });
        }
        return r;
      });
    },
    head: async (id) => heads.get(id) ?? null,
    list: () => [...heads].map(([id, h]) => ({ id, ns: id.split("/")[0], name: id.split("/").slice(1).join("/"), seq: h.seq, version: h.version, files: h.count, size: h.size, ...meta.get(id) })),
    action: HEAD_ACTION,
  };
}
