// One device of a κ-session, for the multi-device test. Each browser context that opens this page is a separate device:
// its own ECDSA key, its own memory, no shared storage. Devices share only a stand-in for the person's stores
// (run-devices.mjs): a block store addressed by κ and one head pointer that only moves on a matching compare.
// Every decision about a step is the model's (Kappa.Session in the built accounts holo); this page moves bytes,
// hashes and signs, and checks every block it fetches against its κ.
import { load } from "/hosts/web/vendor/prism-code/src/browser.mjs";
import { wrap, unwrap, encode, cidOfBlock } from "/hosts/web/kappa-blocks.mjs";
import { asLabel, cidOf } from "/hosts/web/kappa-cid.mjs";

const dec = new TextDecoder(), hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));
const digest = (cid) => unhex(asLabel(cid).slice(7));
const w8 = (n) => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n)); return b; };
const cat = (...p) => { const o = new Uint8Array(p.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
const log = (t) => (document.getElementById("log").textContent += t + "\n");
const RUNTIME = new Uint8Array(32).fill(0x11);
const GENESIS = cidOf(`blake3:${"00".repeat(32)}`, "dag-cbor");

let tampered = 0;
async function getBlock(cid) { // a block is used only if its bytes hash to the κ it was asked for; a bad copy is refetched
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`/blocks/${cid}`); if (!r.ok) throw new Error(`missing ${cid}`);
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (cidOfBlock(bytes) === cid) return bytes;
    tampered++;
  }
  throw new Error(`block ${cid} never matched its κ`);
}
const putBlock = async (bytes) => { const cid = cidOfBlock(bytes); await fetch(`/blocks/${cid}`, { method: "PUT", body: bytes }); return cid; };

window.device = {
  async init(name, signer) {
    document.getElementById("h").textContent = `device ${name}`;
    this.name = name; this.signer = signer; this.offline = false; this.pending = [];
    this.app = await load(new URL("/accounts.holo", location.href).href);
    if (!this.app.identities?.verified) throw new Error("holo not verified");
    this.keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
    const pub = new Uint8Array(await crypto.subtle.exportKey("raw", this.keys.publicKey));
    this.keyCid = await putBlock(wrap({ kind: "hologram.session/1/device-key", key: pub }));
    log(`key ${this.keyCid.slice(0, 16)}…`);
    return this.keyCid;
  },
  async head() { const r = await (await fetch("/head")).json(); return r; },
  async grantOf(keyCid) { const g = await (await fetch("/grants")).json(); return g[keyCid] ?? 0; },
  async ask(req) { return dec.decode(await this.app.dispatch(req)); },
  // One step: read the head, write the step block with the model, have the model judge it, then sign, store and move
  // the head only if no other device moved it first. A lost race is judged again on the new head and redone.
  async step(item, value, { kind = 1, tightens = 0 } = {}) {
    const input = await putBlock(wrap({ kind: "hologram.session/1/setting", item, value, device: this.name }));
    for (let attempt = 0; attempt < 50; attempt++) {
      const head = await this.head();
      const prev = head.cid ?? GENESIS, seq = head.seq + 1;
      const block = await this.app.dispatch(cat([110, 107], RUNTIME, digest(prev), w8(seq), digest(input)));
      const cid = await putBlock(block);
      const level = await this.grantOf(this.keyCid);
      const key = digest(this.keyCid);
      const judge = cat([110, 115], RUNTIME, RUNTIME, digest(prev), digest(unwrap(block).prev.cid), key, key, [level, 2, 1], w8(head.seq), w8(seq), [kind, this.signer, tightens]);
      const answer = await this.ask(judge);
      if (answer !== "step: accept") return { answer, attempts: attempt + 1 };
      const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, this.keys.privateKey, digest(cid)));
      await fetch(`/sigs/${cid}`, { method: "PUT", body: JSON.stringify({ key: this.keyCid, sig: hex(sig) }) });
      const moved = await fetch("/head", { method: "POST", body: JSON.stringify({ expect: head.cid ?? null, cid, seq }) });
      if (moved.ok) return { answer, cid, seq, attempts: attempt + 1 };
      // another device moved the head first: the model must refuse this step on the new head
      const now = await this.head();
      const again = await this.ask(cat([110, 115], RUNTIME, RUNTIME, digest(now.cid), digest(prev), key, key, [level, 2, 1], w8(now.seq), w8(seq), [kind, this.signer, tightens]));
      this.stale = (this.stale ?? 0) + (again === "step: does not extend the head" ? 1 : 0);
      this.lost = (this.lost ?? 0) + 1;
      // back off a random while that grows with each lost race, so contending devices spread out and every one lands
      await new Promise((ok) => setTimeout(ok, Math.random() * Math.min(250, 4 * 2 ** attempt)));
    }
    return { answer: "gave up" };
  },
  // Replays a step this device already took: its block and signature, onto the head as it is now.
  async replay(cid) {
    const block = await getBlock(cid), step = unwrap(block), head = await this.head(), level = await this.grantOf(this.keyCid), key = digest(this.keyCid);
    const seqOf = new DataView(step.seq.buffer, step.seq.byteOffset, 8).getBigUint64(0);
    return this.ask(cat([110, 115], RUNTIME, RUNTIME, digest(head.cid), digest(step.prev.cid), key, key, [level, 2, 1], w8(head.seq), w8(Number(seqOf)), [1, this.signer, 0]));
  },
  // Rebuilds the whole session from the stores alone: every block checked against its κ, every signature against the
  // key it names, the chain linear back to the start. Gives what a device with no local copy would see.
  async walk() {
    const head = await this.head(); const seen = []; let cid = head.cid, seq = head.seq, badSig = 0, items = {}; tampered = 0;
    while (cid && cid !== GENESIS) {
      const block = await getBlock(cid);
      const step = unwrap(block);
      const n = Number(new DataView(step.seq.buffer, step.seq.byteOffset, 8).getBigUint64(0));
      if (n !== seq) throw new Error(`chain broken at ${cid}: seq ${n}, expected ${seq}`);
      const s = await (await fetch(`/sigs/${cid}`)).json();
      const pub = unwrap(await getBlock(s.key)).key;
      const k = await crypto.subtle.importKey("raw", pub, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
      if (!(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k, unhex(s.sig), digest(cid)))) badSig++;
      const input = unwrap(await getBlock(step.input.cid));
      if (!(input.item in items)) items[input.item] = input.value;
      seen.push({ cid, seq: n, device: input.device });
      cid = step.prev.cid; seq -= 1;
    }
    if (seq !== 0) throw new Error(`chain ends at seq ${seq}, not at the start`);
    return { head: head.cid, length: seen.length, perDevice: seen.reduce((m, x) => ((m[x.device] = (m[x.device] ?? 0) + 1), m), {}), tampered, badSig, items };
  },
};
window.ready = true;
