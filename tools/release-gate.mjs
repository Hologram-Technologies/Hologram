// Whether this run may publish gethologram.ai. The site is published by a release and never by a push to main (owner
// decision, 2026-12-10). A release is a promotion on the channel deploy/release-channel.json pins (hosts/web/kappa-channel.mjs),
// signed by k of n keys (owner decision, 2026-12-10), whose head names a release manifest of a commit. The site serves
// the promotion it was published from at release/promotion.cbor: that is the checkpoint. This run publishes only when
// the newest promotion moves the checkpoint (advance gives moved === true). A promotion that is older, or the one the
// site already serves, gives moved: false without throwing, and a run that only did not throw must not publish.
//
// The promotions and manifests are committed under deploy/releases/, each file named by its CID, so two releases never
// conflict. A promotion is committed after the commit it releases. The commit this run builds may differ from the
// released one only in deploy/releases/, so what is built is what was signed.
//
// The reference for channels is the UOR Containers specification (afflom/containers at
// b859324443a6e43c3d3f19560a063127d60d33aa); nothing is copied from it.
//
//   node tools/release-gate.mjs [--live <url or file>]   prints deploy=, why=, promotion=, seq= for $GITHUB_OUTPUT
//   node tools/release-gate.mjs --manifest <commit>      writes the manifest of a release of that commit; prints its CID
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openChannels, shapeOf } from "../hosts/web/kappa-channel.mjs";
import { cidOfBlock } from "../hosts/web/kappa-blocks.mjs";
import { cidOf, labelOfCid } from "../hosts/web/kappa-cid.mjs";
import { blake3Hex } from "../hosts/web/vendor/prism-code/src/blake3.mjs";

export const MANIFEST_KIND = "hologram.release/1";
export const RELEASES = "deploy/releases";
export const PIN = "deploy/release-channel.json";
export const LIVE = "https://gethologram.ai/release/promotion.cbor";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const enc = new TextEncoder();
const labelOf = (bytes) => `blake3:${blake3Hex(bytes)}`;

/** A release manifest: the bytes that name one commit, and their raw CID. */
export function manifestOf(commit) {
  if (!/^[0-9a-f]{40}$/.test(commit)) throw Object.assign(new Error(`${commit} is no commit id`), { code: "release.commit" });
  const bytes = enc.encode(`${MANIFEST_KIND}\ncommit ${commit}\n`);
  return { cid: cidOf(labelOf(bytes), "raw"), bytes };
}

/** The commit a manifest names, after checking its bytes are its CID. */
export function commitOf(cid, bytes) {
  if (!bytes || cidOf(labelOf(bytes), "raw") !== cid) throw Object.assign(new Error(`manifest ${cid}: its bytes are not this κ`), { code: "release.manifest" });
  const m = new TextDecoder().decode(bytes).match(/^hologram\.release\/1\ncommit ([0-9a-f]{40})\n$/);
  if (!m) throw Object.assign(new Error(`manifest ${cid} is no ${MANIFEST_KIND}`), { code: "release.manifest" });
  return m[1];
}

/** A store held in memory, the shape openChannels asks for. */
export function memoryStore() {
  const blobs = new Map(), tags = new Map();
  return {
    async getBlob(label) { const b = blobs.get(label); if (!b) throw new Error(`no blob ${label}`); return b; },
    async putBlob(bytes) { const label = labelOf(bytes); blobs.set(label, bytes); return { label }; },
    async getTag(repo, tag) { return tags.get(`${repo}\n${tag}`) ?? null; },
    async setTag(repo, tag, label, { expect } = {}) {
      const key = `${repo}\n${tag}`;
      if ((tags.get(key) ?? null) !== (expect ?? null)) throw Object.assign(new Error("the checkpoint moved"), { code: "channel.race" });
      tags.set(key, label);
    },
  };
}

/**
 * The decision, from what the run holds: `pin` ({ root } or null), `blocks` (Map of CID to bytes, every file in
 * deploy/releases), `live` (the promotion bytes the site serves, or null the first time), `building` (the commit this run
 * builds) and `changed(from, to)` (the paths that differ between two commits). Gives { deploy, why, promotion, seq }.
 * Throws, with the channel's code, on a promotion that is not signed by enough keys, does not descend, or is not this κ.
 */
export async function decide({ pin, blocks, live, building, changed, subtle = globalThis.crypto.subtle }) {
  if (!pin?.root) return { deploy: false, why: `no release channel is pinned in ${PIN}` };
  const channels = openChannels({ store: memoryStore(), subtle, trusted: () => new Set([pin.root]) });
  const liveCid = live ? cidOfBlock(live) : null;
  const get = async (cid) => blocks.get(cid) ?? (cid === liveCid ? live : null);
  if (live) {
    const seeded = await channels.advance(liveCid, get);
    if (!seeded.moved) throw Object.assign(new Error(`the promotion the site serves did not open the channel: ${seeded.why}`), { code: "release.live" });
  }
  const promotions = [];
  for (const [cid, bytes] of blocks) {
    let p; try { p = shapeOf(bytes); } catch { continue; }
    if ((p.seq === 0 ? p.cid : p.root) === pin.root && cid === p.cid) promotions.push(p);
  }
  if (!promotions.length) return { deploy: false, why: `no promotion on the pinned channel in ${RELEASES}` };
  const top = Math.max(...promotions.map((p) => p.seq));
  const newest = promotions.filter((p) => p.seq === top);
  if (newest.length > 1) throw Object.assign(new Error(`${newest.length} promotions at seq ${top}`), { code: "channel.conflict" });
  const step = await channels.advance(newest[0].cid, get);
  if (step.moved !== true) return { deploy: false, why: step.why, promotion: newest[0].cid, seq: top };
  const released = commitOf(step.head, blocks.get(step.head));
  const outside = changed(released, building).filter((p) => !p.startsWith(`${RELEASES}/`));
  if (outside.length) return { deploy: false, why: `this commit differs from the released ${released.slice(0, 12)} outside ${RELEASES}: ${outside.slice(0, 5).join(" ")}`, promotion: newest[0].cid, seq: top };
  return { deploy: true, why: `release seq ${top} of ${released.slice(0, 12)}`, promotion: newest[0].cid, seq: top };
}

const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8" });

async function readLive(where) {
  if (/^https:\/\//.test(where)) {
    const res = await fetch(where, { headers: { "cache-control": "no-cache" } });
    if (res.status === 404) return null;
    if (!res.ok) throw Object.assign(new Error(`${where}: HTTP ${res.status}`), { code: "release.live" });
    return new Uint8Array(await res.arrayBuffer());
  }
  return existsSync(where) ? new Uint8Array(readFileSync(where)) : null;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  if (args[0] === "--manifest") {
    const { cid, bytes } = manifestOf(git("rev-parse", `${args[1]}^{commit}`).trim());
    mkdirSync(join(ROOT, RELEASES), { recursive: true });
    writeFileSync(join(ROOT, RELEASES, cid), bytes);
    process.stdout.write(`${cid}\n`);
  } else {
    const pin = existsSync(join(ROOT, PIN)) ? JSON.parse(readFileSync(join(ROOT, PIN), "utf8")) : null;
    const blocks = new Map();
    const dir = join(ROOT, RELEASES);
    if (existsSync(dir)) for (const name of readdirSync(dir)) { try { labelOfCid(name); blocks.set(name, new Uint8Array(readFileSync(join(dir, name)))); } catch { /* not a block */ } }
    const live = await readLive(args.includes("--live") ? args[args.indexOf("--live") + 1] : LIVE);
    const changed = (from, to) => { git("cat-file", "-e", `${from}^{commit}`); return git("diff", "--name-only", "--no-renames", from, to).split("\n").filter(Boolean); };
    const r = await decide({ pin, blocks, live, building: git("rev-parse", "HEAD").trim(), changed });
    process.stdout.write(`deploy=${r.deploy}\nwhy=${r.why.replace(/\n/g, " ")}\npromotion=${r.promotion ?? ""}\nseq=${r.seq ?? ""}\n`);
  }
}
