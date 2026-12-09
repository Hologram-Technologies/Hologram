// A repository's files at one commit over git's own transport (smart HTTP), for where a page's cross-origin rules do
// not apply: Node, and a desktop app. Two requests to github.com, no api.github.com, so no 60-an-hour limit.
// Everything is checked by git's own names: the pack's objects are each hashed (SHA-1 of "<type> <size>\0" + body),
// the commit object must hash to the commit id asked for, the commit names its root tree, each tree names its
// entries. So here the commit id fixes every byte; only "which commit a branch name means" is GitHub's word.
// Same result shape as import.mjs's readRepository. A tab cannot use this route: github.com answers no other origin.
import { inflateSync } from "node:zlib";
import { createHash } from "node:crypto";
import { parseAddress, LIMITS } from "./import.mjs";
import { kappa } from "./lib/blake3.mjs";

const enc = new TextEncoder(), dec = new TextDecoder(), HEX40 = /^[0-9a-f]{40}$/, TYPES = { 1: "commit", 2: "tree", 3: "blob", 4: "tag" };
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const pkt = (text) => { const body = enc.encode(text); return Buffer.concat([Buffer.from((body.length + 4).toString(16).padStart(4, "0")), body]); };
const idOf = (type, body) => createHash("sha1").update(`${type} ${body.length}\0`).update(body).digest("hex");
function* lines(buffer, from = 0) { let at = from; while (at + 4 <= buffer.length) { const n = parseInt(buffer.subarray(at, at + 4).toString(), 16); if (Number.isNaN(n)) return; if (n === 0) { at += 4; yield { flush: true, end: at }; continue; } yield { text: buffer.subarray(at + 4, at + n), end: at + n }; at += n; } }

// A delta: copy and insert instructions over a base object.
function applyDelta(base, delta) {
  let at = 0; const size = () => { let n = 0, shift = 0, b; do { b = delta[at++]; n |= (b & 0x7f) << shift; shift += 7; } while (b & 0x80); return n >>> 0; };
  if (size() !== base.length) refuse("integrity", "a delta names a base of another size");
  const out = Buffer.alloc(size()); let to = 0;
  while (at < delta.length) {
    const op = delta[at++];
    if (op & 0x80) { let offset = 0, length = 0; for (let i = 0; i < 4; i++) if (op & (1 << i)) offset |= delta[at++] << (8 * i); for (let i = 0; i < 3; i++) if (op & (0x10 << i)) length |= delta[at++] << (8 * i); offset >>>= 0; if (length === 0) length = 0x10000; base.copy(out, to, offset, offset + length); to += length; }
    else if (op) { delta.copy(out, to, at, at + op); to += op; at += op; } else refuse("integrity", "a delta has an empty instruction");
  }
  if (to !== out.length) refuse("integrity", "a delta did not fill its result");
  return out;
}

/** The pack's objects, each under the id its own bytes hash to. */
function readPack(pack) {
  if (pack.subarray(0, 4).toString() !== "PACK") refuse("http", "the answer holds no pack");
  const count = pack.readUInt32BE(8), objects = new Map(), byOffset = new Map(), waiting = []; let at = 12;
  for (let i = 0; i < count; i++) {
    const start = at; let b = pack[at++]; const type = (b >> 4) & 7; let shift = 4;
    while (b & 0x80) { b = pack[at++]; shift += 7; }   // the size is not needed: the inflated length is the size
    let base = null;
    if (type === 7) { base = { id: pack.subarray(at, at + 20).toString("hex") }; at += 20; }
    else if (type === 6) { let c = pack[at++], offset = c & 0x7f; while (c & 0x80) { c = pack[at++]; offset = ((offset + 1) << 7) | (c & 0x7f); } base = { offset: start - offset }; }
    const { buffer, engine } = inflateSync(pack.subarray(at), { info: true }); at += engine.bytesWritten;
    if (base) waiting.push({ start, base, delta: buffer }); else { const entry = { type: TYPES[type], body: buffer }; if (!entry.type) refuse("integrity", "an object of no known type"); objects.set(idOf(entry.type, buffer), entry); byOffset.set(start, entry); }
  }
  // Deltas, each once its base is known.
  for (let left = waiting.length, pass = waiting; pass.length; ) {
    const next = [];
    for (const w of pass) { const base = w.base.id ? objects.get(w.base.id) : byOffset.get(w.base.offset); if (!base) { next.push(w); continue; } const entry = { type: base.type, body: applyDelta(base.body, w.delta) }; objects.set(idOf(entry.type, entry.body), entry); byOffset.set(w.start, entry); }
    if (next.length === left) refuse("integrity", "a delta's base is not in the pack"); left = next.length; pass = next;
  }
  return objects;
}

export async function readRepositoryGit(address, { fetch: f = globalThis.fetch.bind(globalThis), limits = LIMITS } = {}) {
  const where = parseAddress(address), ms = {}, url = `https://github.com/${where.owner}/${where.repo}.git`, agent = { "user-agent": "git/2.45.0", "git-protocol": "version=0" };
  let t = performance.now();
  // 1. What the names mean.
  const advert = await f(`${url}/info/refs?service=git-upload-pack`, { headers: agent });
  if (advert.status === 404 || advert.status === 401) refuse("notfound", `${where.owner}/${where.repo}: no such public repository`);
  if (!advert.ok) refuse("http", `github.com answered ${advert.status}`);
  const refs = new Map(); for (const line of lines(Buffer.from(await advert.arrayBuffer()))) { if (!line.text) continue; const text = line.text.toString().split("\0")[0].trim(), m = /^([0-9a-f]{40}) (\S+)$/.exec(text); if (m) refs.set(m[2], m[1]); }
  const ref = where.ref, commit = !ref ? refs.get("HEAD") : HEX40.test(ref) ? ref : refs.get(`refs/tags/${ref}^{}`) ?? refs.get(`refs/heads/${ref}`) ?? refs.get(`refs/tags/${ref}`);
  if (!commit) refuse("notfound", `${where.owner}/${where.repo}: no ref ${ref ?? "HEAD"}`);
  ms.resolve = performance.now() - t; t = performance.now();
  // 2. That one commit and what it holds, nothing older.
  const body = Buffer.concat([pkt(`want ${commit} shallow no-progress agent=git/2.45.0\n`), pkt("deepen 1\n"), Buffer.from("0000"), pkt("done\n")]);
  const answer = await f(`${url}/git-upload-pack`, { method: "POST", headers: { ...agent, "content-type": "application/x-git-upload-pack-request", accept: "application/x-git-upload-pack-result" }, body });
  if (!answer.ok) refuse("http", `github.com answered ${answer.status} to the pack request`);
  const raw = Buffer.from(await answer.arrayBuffer()), packAt = raw.indexOf("PACK");
  if (packAt < 0) refuse("http", `github.com sent no pack: ${raw.subarray(0, 200).toString()}`);
  if (raw.length > limits.bytes * 2) refuse("large", "the pack is over the size limit");
  ms.fetch = performance.now() - t; t = performance.now();
  const objects = readPack(raw.subarray(packAt));
  // 3. Down from the commit id, by git's own names.
  const top = objects.get(commit); if (!top || top.type !== "commit") refuse("integrity", "the pack does not hold the commit asked for");
  const tree = /^tree ([0-9a-f]{40})$/m.exec(top.body.toString())?.[1]; if (!tree) refuse("integrity", "the commit names no tree");
  const files = [], skipped = [];
  const walk = (id, prefix) => {
    const node = objects.get(id); if (!node || node.type !== "tree") refuse("integrity", `the tree ${id} is not in the pack`);
    for (let at = 0; at < node.body.length; ) {
      const space = node.body.indexOf(32, at), nul = node.body.indexOf(0, space), mode = node.body.subarray(at, space).toString().padStart(6, "0"), name = node.body.subarray(space + 1, nul).toString(), entry = node.body.subarray(nul + 1, nul + 21).toString("hex"), path = `${prefix}${name}`; at = nul + 21;
      if (mode === "040000") walk(entry, `${path}/`);
      else if (mode === "160000") skipped.push({ path, reason: "a submodule, not followed" });
      else { const blob = objects.get(entry); if (!blob || blob.type !== "blob") refuse("integrity", `${path}: its bytes are not in the pack`); files.push({ path, mode, bytes: new Uint8Array(blob.body), git: entry, named: entry }); }
    }
  };
  walk(tree, "");
  if (files.length > limits.files) refuse("large", `${files.length} files is over the limit of ${limits.files}`);
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  ms.git = performance.now() - t; t = performance.now();
  for (const file of files) { file.kappa = kappa(file.bytes); file.size = file.bytes.length; }
  const manifest = { profile: "hologram/tree/1", git: tree, files: files.map((x) => [x.path, x.kappa, x.size, x.mode]) };
  const manifestBytes = enc.encode(JSON.stringify(manifest)), manifestKappa = kappa(manifestBytes);
  ms.kappa = performance.now() - t;
  return { ...where, commit, tree, files, skipped, manifest, manifestBytes, manifestKappa, calls: 0, requests: 2, packBytes: raw.length, fetchedBytes: files.reduce((a, x) => a + x.size, 0), ms, route: "git" };
}
