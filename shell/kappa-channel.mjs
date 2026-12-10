// kappa-channel.mjs: "latest" as a signed chain of promotions, checked by any device, with no server.
//
// A channel is a name (such as "skills") under one Ed25519 key. Each promotion is one DAG-CBOR block (kappa-blocks.mjs):
//   { kind: "hologram.channel/1", channel, key, seq, prev, head, sig }
// key is the 32-byte public key; seq counts from 0; prev links the promotion before it (null for the first); head links
// the object now promoted (a skills index, a release); sig is the Ed25519 signature over the same map without sig.
// A promotion is named by the CID of its block, so the whole history is κ-addressed and every link is checked.
//
// A device keeps one promotion per channel and key: its checkpoint. It moves forward only along prev links that reach
// the checkpoint, each promotion signed by the same key and counting up by one. A promotion that does not descend from
// the checkpoint (two different successors, a rewritten history) is a conflict: it is refused and the checkpoint kept.
// Keys come only from what the app pins or the person sets, never from a record. This module signs nothing it is not
// handed a key for and opens no network; carrying promotions is a host's (mcp-bridge/kappa-share.mjs).
// Hologram follows the UOR Containers specification (afflom/containers) as its reference for channels; this is written
// from that reading and from the public DAG-CBOR and CID specifications, not copied from it.
import { encode, decode, Link, cidOfBlock } from "./kappa-blocks.mjs";
import { labelOfCid } from "./kappa-cid.mjs";

export const CHANNEL_KIND = "hologram.channel/1";
export const CHANNEL_REPOSITORY = "holospace/channel";

// The decision one promotion meets, the same as ChannelStep.lex.tex's decide (proved there for every case of its flags
// and of sequence numbers 0 to 2, and shown there to agree with this function on each of them).
export const STEP = Object.freeze({ moved: 0, already: 1, older: 2, conflict: 3, untrusted: 4, missing: 5, signature: 6 });
export function decideStep({ held, signed, trusted, hasNow, nowSeq, topSeq, same, descends }) {
  if (!held) return STEP.missing;
  if (!signed) return STEP.signature;
  if (!trusted) return STEP.untrusted;
  if (hasNow && (same || topSeq <= nowSeq)) return same ? STEP.already : topSeq === nowSeq ? STEP.conflict : STEP.older;
  return descends ? STEP.moved : STEP.conflict;
}
const NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (h) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));

const unsigned = ({ channel, key, seq, prev, head }) => ({ kind: CHANNEL_KIND, channel, key, seq, prev: prev ? new Link(prev) : null, head: new Link(head) });

/** A promotion signed with `privateKey` (a WebCrypto Ed25519 key): gives { cid, bytes }. */
export async function promote({ channel, publicKey, privateKey, seq, prev = null, head }, subtle = globalThis.crypto.subtle) {
  if (!NAME.test(channel)) refuse("channel.name", "a channel name is lower case letters, digits, '.', '_' or '-'");
  if (!Number.isSafeInteger(seq) || seq < 0 || (seq === 0) !== (prev === null)) refuse("channel.seq", "seq counts from 0, and only the first has no prev");
  labelOfCid(head); if (prev) labelOfCid(prev);
  const body = unsigned({ channel, key: publicKey, seq, prev, head });
  const sig = new Uint8Array(await subtle.sign({ name: "Ed25519" }, privateKey, encode(body)));
  const bytes = encode({ ...body, sig });
  return { cid: cidOfBlock(bytes), bytes };
}

/** A promotion's block checked: its shape, and its signature under its own key. Gives the promotion with CIDs as text. */
export async function checkPromotion(bytes, subtle = globalThis.crypto.subtle) {
  const p = decode(bytes);
  const keys = Object.keys(p ?? {}).sort().join(",");
  if (keys !== "channel,head,key,kind,prev,seq,sig" || p.kind !== CHANNEL_KIND) refuse("channel.shape", `a promotion is a ${CHANNEL_KIND} block`);
  if (!NAME.test(p.channel) || !(p.key instanceof Uint8Array) || p.key.length !== 32 || !(p.sig instanceof Uint8Array) || p.sig.length !== 64) refuse("channel.shape", "bad channel, key or signature");
  if (!Number.isSafeInteger(p.seq) || p.seq < 0 || !(p.head instanceof Link) || (p.seq === 0 ? p.prev !== null : !(p.prev instanceof Link))) refuse("channel.shape", "seq, prev or head");
  const pub = await subtle.importKey("raw", p.key, { name: "Ed25519" }, false, ["verify"]);
  const body = unsigned({ channel: p.channel, key: p.key, seq: p.seq, prev: p.prev?.cid ?? null, head: p.head.cid });
  if (!(await subtle.verify({ name: "Ed25519" }, pub, p.sig, encode(body)))) refuse("channel.signature", "the signature does not hold under its key");
  return { cid: cidOfBlock(bytes), channel: p.channel, key: hex(p.key), seq: p.seq, prev: p.prev?.cid ?? null, head: p.head.cid };
}

/**
 * The checkpoints a device keeps, one per channel and trusted key, in `store` (blocks by their plain BLAKE3, the
 * checkpoint as a tag). `advance(cid, get)` takes the newest promotion's CID and `get(cid)` (bytes or null, from
 * anywhere) and moves the checkpoint forward only if that promotion descends from it. Gives { current, advance }.
 */
export function openChannels({ store, subtle = globalThis.crypto.subtle, trusted = () => new Set() }) {
  const tagOf = (channel, key) => `${channel}-${key}`;
  async function current(channel, key) {
    const label = await store.getTag(CHANNEL_REPOSITORY, tagOf(channel, key));
    return label ? checkPromotion(await store.getBlob(label), subtle) : null;
  }
  async function fetchChecked(cid, get) {
    const bytes = await get(cid);
    if (!bytes) refuse("channel.missing", `promotion ${cid} is not held by anyone asked`);
    if (cidOfBlock(bytes) !== cid) refuse("channel.kappa", `promotion ${cid}: its bytes are not this κ`);
    return { bytes, p: await checkPromotion(bytes, subtle) };
  }
  /** Gives { moved: true, head, seq } or { moved: false, why, head }; refuses a conflict, keeping the checkpoint. */
  async function advance(cid, get) {
    const bytes = await get(cid);
    const held = !!bytes && cidOfBlock(bytes) === cid;
    let top = null; if (held) { try { top = await checkPromotion(bytes, subtle); } catch (e) { if (e.code !== "channel.signature") throw e; } }
    const signed = !!top, trust = signed && trusted().has(top.key);
    const now = trust ? await current(top.channel, top.key) : null;
    const flags = { held, signed, trusted: trust, hasNow: !!now, nowSeq: now?.seq ?? 0, topSeq: top?.seq ?? 0, same: !!now && top.cid === now.cid, descends: false };
    const chain = [];
    if (decideStep(flags) !== STEP.older && decideStep({ ...flags, descends: true }) === STEP.moved) {
      chain.push({ bytes, p: top });
      flags.descends = true;
      for (let at = top; now ? at.seq > now.seq + 1 : at.prev; ) {
        const back = await fetchChecked(at.prev, get);
        if (back.p.key !== top.key || back.p.channel !== top.channel || back.p.seq !== at.seq - 1) { flags.descends = false; break; }
        chain.push(back); at = back.p;
      }
      const last = chain[chain.length - 1].p;
      if (flags.descends && (now ? last.prev !== now.cid : last.seq !== 0)) flags.descends = false;
    }
    const step = decideStep(flags);
    if (step === STEP.missing) refuse(bytes ? "channel.kappa" : "channel.missing", bytes ? `promotion ${cid}: its bytes are not this κ` : `promotion ${cid} is not held by anyone asked`);
    if (step === STEP.signature) refuse("channel.signature", "the signature does not hold under its key");
    if (step === STEP.untrusted) refuse("channel.untrusted", "a promotion under a key this device does not trust is ignored");
    if (step === STEP.conflict) refuse("channel.conflict", now ? `promotion ${top.cid} does not descend from the checkpoint ${now.cid}, which is kept` : "the history does not reach a first promotion");
    if (step === STEP.already) return { moved: false, why: "already current", head: now.head };
    if (step === STEP.older) return { moved: false, why: `older than the checkpoint (seq ${now.seq})`, head: now.head };
    for (const s of chain.reverse()) { const { label } = await store.putBlob(s.bytes); if (label !== labelOfCid(s.p.cid).label) refuse("channel.store", "the store named a block by another digest"); }
    const expect = now ? await store.getTag(CHANNEL_REPOSITORY, tagOf(top.channel, top.key)) : null;
    await store.setTag(CHANNEL_REPOSITORY, tagOf(top.channel, top.key), labelOfCid(top.cid).label, { expect });
    return { moved: true, head: top.head, seq: top.seq };
  }
  return Object.freeze({ current, advance });
}

export { hex as bytesHex, unhex as hexBytes };
