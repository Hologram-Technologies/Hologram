// kappa-agent-vault.mjs: vaults made and updated by agents (or anyone) with no person in the loop and no server that
// admits them, anchored in Prism ID.
//
// Who signs. Either the agent's own Prism ID (agent-account.mjs createAgentAccount: a software key, no passkey), so its
// vaults live in its own namespace; or a person's Prism ID through a delegate device whose bind names the vault head
// action (Prism ID's delegate role and scope), so its vaults live in the person's namespace.
//
// No admitting host. Each new head is kept as a head record, a κ object beside the vault's blocks on the same stores:
// the head, its Prism ID envelope, the signer's log (records only; the log is self-certifying) and the record before
// it. So a vault is a chain of records, and every reader checks the whole chain itself (checkVault): each head signed by
// the namespace's own Prism ID against exactly the log it names (kappa-upload headOf `log`), each following the one
// before, each log holding the one before, each version readable with its own count and size. Where the newest head
// is found (a signed DHT pointer, a link, a list anyone serves) is only a hint: a lying or stale hint can hide a newer
// head but never make a false one pass. The rules are the hub admission's (kappa-upload admit), run by the reader.
import { headFacts, namespaceOf, HEAD_ACTION } from "./kappa-upload.mjs";
import * as decide from "./kappa-decide.mjs";
import { publishVault } from "./kappa-vault.mjs";
import { openBucket, putObject, readObject } from "./kappa-bucket.mjs";
import { place } from "./kappa-providers.mjs";
import { openPrivate, openKey, KEY } from "./kappa-private.mjs";

export const RECORD_KIND = "hologram.vault-head/1";
/** What every vault head is signed for: vaults, not one host. */
export const VAULT_AUDIENCE = "hologram:vaults";
const CID = /^bafyr4i[a-z2-7]{52}$/;
const MOST_LINKS = 100000;
const refuse = (code, message, more = {}) => { throw Object.assign(new Error(message), { code, ...more }); };
const enc = new TextEncoder(), dec = new TextDecoder();

/** A head record's bytes and blocks: { cid, blocks }. `prev` is the record this head follows, or null. */
export function headRecord({ head, envelope, records, prev = null }) {
  const o = putObject(enc.encode(JSON.stringify({ kind: RECORD_KIND, head, envelope, records, prev })));
  return { cid: o.entry.list, blocks: o.blocks, size: o.entry.size };
}
async function readRecord(cid, read) {
  if (!CID.test(String(cid ?? ""))) refuse("vault.record", "a head record is named by its CID");
  const bytes = await readObject({ list: cid }, read);
  const r = JSON.parse(dec.decode(bytes));
  if (r?.kind !== RECORD_KIND) refuse("vault.record", "not a vault head record");
  return r;
}

/**
 * One link of a chain, checked alone: the head is well formed, the envelope signs exactly it for VAULT_AUDIENCE, the
 * signer is the namespace's own Prism ID and was allowed to sign it under the log the head names, and the version is
 * readable with the head's own count and size. Gives { log, prism, signer, role } or throws { code: "vault.refused" }.
 */
async function checkLink(Prism, record, read, prior) {
  // The reader gathers the facts of this link; the storage rules app says whether it is taken (Rules.linkFails).
  const prism = record.envelope?.body?.prism;
  let log = null; try { log = await Prism.logFromRecords(record.records ?? []); } catch { log = null; }
  const at = record.envelope?.body?.at;
  const f = await headFacts({ head: record.head, envelope: record.envelope }, {
    prior: prior ? prior.head : null,
    verify: (e) => (log ? Prism.verifyAction(prism, log, e, { audience: VAULT_AUDIENCE, now: at, window: 1, seen: new Set() }) : null),
    measure: async (v) => { try { const b = await openBucket(v, read); return { count: b.count, size: b.size }; } catch { return null; } },
  });
  f.namesLog = Boolean(f.head && f.head.log !== undefined && f.head.log !== null);
  f.sameSigner = !prior || prism === prior.prism;
  f.logResolves = log !== null;
  f.logIsNamed = Boolean(log && f.head && (await Prism.logRoot(log)) === f.head.log);
  f.logKeepsPrior = Boolean(log) && (!prior || [...prior.log.keys()].every((k) => log.has(k)));
  const reason = await decide.link(f);
  if (reason !== "ok") refuse("vault.refused", reason === "Prism ID" ? `Prism ID: ${f.checkedReason ?? "refused"}` : reason);
  const state = await Prism.resolvePrism(prism, log);
  return { head: f.head, log, prism, at, signer: record.envelope.signer, role: state.roles[record.envelope.signer] ?? null, agent: !state.devices[record.envelope.signer]?.presence };
}

/** A whole chain from its newest record back to seq 0, oldest first, every link checked. */
async function chainOf(Prism, tip, read) {
  const back = [];
  for (let cid = tip; cid !== null; ) {
    if (back.length >= MOST_LINKS) refuse("vault.refused", "too many links");
    const record = await readRecord(cid, read);
    back.push({ cid, record });
    cid = record.prev ?? null;
  }
  back.reverse();
  const links = [];
  for (let i = 0; i < back.length; i++) {
    const { cid, record } = back[i], prior = links[i - 1] ?? null;
    if ((record.prev ?? null) !== (prior?.cid ?? null)) refuse("vault.refused", "the chain is not linked");
    if (prior && (record.head?.bucket !== prior.head.bucket)) refuse("vault.refused", "the chain changes vault");
    links.push({ cid, ...(await checkLink(Prism, record, read, prior)) });
  }
  return links;
}

/**
 * A reader's view of one vault from any number of hints (record CIDs of possible newest heads). Every chain is checked
 * whole; the current head is the newest one signed by a device that is not revoked in the newest log the reader has
 * (all the chains' logs merged, and `logs` it already holds), so a revoked device's heads stop counting once anyone
 * hears of the revocation. Two different heads at the same newest seq are a fork: neither counts, and the reader stays
 * on the newest head both chains share. Gives { vault, current: link | null, refused: [{ tip, reason }], fork }.
 */
export async function checkVault(Prism, tips, read, { logs = [] } = {}) {
  const chains = [], refused = [];
  for (const tip of new Set(tips)) {
    try { chains.push(await chainOf(Prism, tip, read)); } catch (e) { refused.push({ tip, reason: e.reason ?? e.message }); }
  }
  if (!chains.length) return { vault: null, current: null, refused, fork: false };
  const vault = chains[0][0].head.bucket, prism = chains[0][0].prism;
  const ok = chains.filter((c) => c[0].head.bucket === vault);
  let merged = new Map();
  for (const c of ok) for (const l of c) merged = Prism.mergeLogs(merged, l.log);
  for (const l of logs) merged = Prism.mergeLogs(merged, l);
  const state = await Prism.resolvePrism(prism, merged);
  const live = ok.map((c) => { let n = c.length; while (n > 0 && state.revoked.includes(c[n - 1].signer)) n--; return c.slice(0, n); }).filter((c) => c.length);
  let top = 0; for (const c of live) if (await decide.later(top, c.length)) top = c.length;
  const ends = new Set(live.filter((c) => c.length === top).map((c) => c[top - 1].cid));
  const which = await decide.chosen({ live: live.length, ends: ends.size });
  if (which === "none") return { vault, current: null, refused, fork: false };
  if (which === "current") return { vault, current: live.find((c) => c.length === top)[top - 1], refused, fork: false };
  const tied = live.filter((c) => c.length === top);
  let n = 0; while (n < top && tied.every((c) => c[n].cid === tied[0][n].cid)) n++;
  const lower = live.filter((c) => c.length < top).map((c) => c[c.length - 1]).filter((l) => tied.every((c) => c.some((x) => x.cid === l.cid)));
  const shared = n > 0 ? tied[0][n - 1] : null;
  let current = null; for (const l of [shared, ...lower]) if (l && (current === null || (await decide.later(current.head.seq, l.head.seq)))) current = l;
  return { vault, current, refused, fork: true };
}

/**
 * The writer's side. `session` is a Prism ID session (an agent's own, or a delegate device's after linking). `targets`
 * are block stores with put; `read(cid)` reads blocks back from them. `board` is where newest heads are told and
 * found ({ announce(vault, cid), tips(vault) }): any channel, trusted for nothing. publish creates a vault on its first
 * call and adds a version on every later one; nothing waits on a person, and one vault's publishes run one at a time.
 */
export function agentVaults({ Prism, session, targets, read, board, need = targets?.length ?? 1, now = () => Date.now(), terms = null }) {
  if (!session?.prism || !session?.device) refuse("agent.session", "an agent signs with a Prism ID session");
  if (typeof read !== "function" || typeof board?.announce !== "function" || typeof board?.tips !== "function") refuse("agent.board", "an agent needs to read blocks and to tell where its heads are");
  const mine = new Map(), queue = new Map();
  const one = (id, fn) => { const p = (queue.get(id) ?? Promise.resolve()).then(fn, fn); queue.set(id, p.catch(() => {})); return p; };
  return {
    prism: session.prism,
    publish(name, files, { isPrivate = false, receipts = null } = {}) {
      const id = `${namespaceOf(session.prism)}/${name}`;
      return one(id, async () => {
        const seen = await checkVault(Prism, [...(await board.tips(id)), ...(mine.has(id) ? [mine.get(id)] : [])], read, { logs: [session.log] });
        const prior = seen.current;
        const log = await Prism.logRoot(session.log);
        let made = null;
        const submit = async ({ head, envelope }) => {
          const rec = headRecord({ head, envelope, records: [...session.log.values()], prev: prior?.cid ?? null });
          const rows = await place(rec.blocks, targets, { terms, request: head.version, receipts });
          if (rows.every((r) => r.failed.length)) return null;
          const check = await checkVault(Prism, [rec.cid], read, { logs: [session.log] });
          if (check.current?.cid !== rec.cid) { submit.reason = check.refused[0]?.reason ?? "the head is not current"; return null; }
          made = rec; return true;
        };
        try {
          const r = await publishVault({ name, files, prism: session.prism, targets, submit, isPrivate, need, log, terms, receipts,
            sign: (action, payload) => Prism.signAction(session, action, payload, { now: now(), audience: VAULT_AUDIENCE }),
            seal: isPrivate ? (v) => Prism.sealPrivate(session, v) : null,
            after: prior ? { version: prior.head.version, seq: prior.head.seq } : null });
          mine.set(id, made.cid);
          await board.announce(id, made.cid);
          return { ...r, record: made.cid };
        } catch (e) { if (e.code === "upload.refused") e.reason = submit.reason; throw e; }
      });
    },
  };
}
/**
 * One small private record that follows a person to every device: their terms, receipts, settings. save(body) seals
 * body as canonical JSON (keys sorted) into the private vault `name` and publishes a new version; load() takes the
 * newest version every reader can check (checkVault over the board's tips), opens the bucket key with the person's own
 * Prism ID (open = Prism ID's openPrivate for their session) and gives the body back, or null when there is none yet.
 * `vaults` is agentVaults(...) for the same session. The caller re-checks whatever the body itself claims.
 */
export function recordVault({ Prism, session, vaults, read, board, name, file = "record.json" }) {
  const id = `${namespaceOf(session.prism)}/${name}`, enc = new TextEncoder(), dec = new TextDecoder();
  const canon = (v) => (Array.isArray(v) ? `[${v.map(canon).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(",")}}` : JSON.stringify(v));
  return {
    vault: id,
    save: (body) => vaults.publish(name, new Map([[file, enc.encode(canon(body))]]), { isPrivate: true }),
    async load() {
      const seen = await checkVault(Prism, await board.tips(id), read, { logs: [session.log] });
      if (!seen.current) return null;
      const b = await openBucket(seen.current.head.version, read);
      const whole = async (key) => { const e = await b.lookup(key); return e ? readObject(e, read) : null; };
      const key = await openKey(await whole(KEY), (sealed) => Prism.openPrivate(session, sealed));
      const p = await openPrivate(key, async (k, { start, end } = {}) => { const all = await whole(k); return all && (start === undefined ? all : all.subarray(start, end)); });
      return JSON.parse(dec.decode(await p.get(file)));
    },
  };
}
export { HEAD_ACTION };
