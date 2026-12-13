// q-skills-hub.mjs: skills read from a hub's bucket, with nothing taken on the hub's word.
//
// A hub keeps executable skills in one bucket (hologram/skills) under modules/<64 hex>.lex.tex, the hex being the
// BLAKE3 of the module text (the contract with holohub, 2026-12-11). This module reads them through openStorage
// (kappa-storage.mjs), so every block is checked against its CID and a holder that sends other bytes is struck. Then,
// on this device: the text's BLAKE3 must be the hex in its key; the text must be exactly what q-skills.mjs's writer
// writes; the record is shaped against this device's own tools. A skill that fails any of these is listed as refused
// with its code and is never kept.
//
// The hex in a key is a key and a check, not an address: a skill's address is the CID of its chain's first block
// (the owner's "Chain only", 2026-12-11), given here as `cid`. A skill that arrives is kept with received: true, which
// q-skills.mjs keeps off: it is listed, and its words run nothing.
import { blake3, toHex } from "./hash.mjs";
import { toBlocks } from "./kappa-blocks.mjs";
import { gatewaySource } from "./kappa-sources.mjs";
import { MOST, admit, recordOfLexlean } from "./q-skills.mjs";

export const SKILLS_BUCKET = "hologram/skills";
export const MODULES = "modules/";
const KEY = /^modules\/([0-9a-f]{64})\.lex\.tex$/;
// A record is at most MOST.bytes as JSON; its module text adds the fixed frame and the constructors around each value.
export const TEXT_MOST = 16 * MOST.bytes;
const dec = new TextDecoder("utf-8", { fatal: true });

/**
 * The modules of `bucket`, each checked: { version, skills: [{ key, label, cid, record }], refused: [{ key, code,
 * message }] }. `storage` is an openStorage; `tools` the names of this device's tools. Keys that are not
 * modules/<64 hex>.lex.tex are not modules and are passed over.
 */
export async function skillsFromHub(storage, { tools, kernels, bucket = SKILLS_BUCKET, most = 10000 } = {}) {
  const skills = [], refused = [];
  let after = "", version = null;
  for (let seen = 0; seen < most;) {
    const page = await storage.list(bucket, { prefix: MODULES, after, max: 1000 });
    version ??= page.version;
    for (const item of page.contents) {
      seen += 1;
      const m = KEY.exec(item.key);
      if (!m) continue;
      try {
        if (item.size > TEXT_MOST) throw Object.assign(new Error(`a skill's text is at most ${TEXT_MOST} bytes`), { code: "skill.size" });
        const parts = []; for await (const p of await storage.get(bucket, item.key)) parts.push(p);
        const bytes = parts.length === 1 ? parts[0] : Uint8Array.from(parts.flatMap((p) => [...p]));
        if (toHex(blake3(bytes)) !== m[1]) throw Object.assign(new Error("the text is not the bytes its key names"), { code: "skill.key" });
        let text; try { text = dec.decode(bytes); } catch { throw Object.assign(new Error("the text is not UTF-8"), { code: "skill.text" }); }
        const record = recordOfLexlean(text);
        // Held to this device's tools by the skill kernel (QSkill.admitRecord), as a record kept here is.
        if (!(await admit(kernels, record, tools))) throw Object.assign(new Error("the skill kernel does not admit this skill with this device's tools"), { code: "skill.admit" });
        if (record.received) throw Object.assign(new Error("a hub publishes no skill it received"), { code: "skill.received" });
        skills.push({ key: item.key, label: `blake3:${m[1]}`, cid: toBlocks(bytes).root, record });
      } catch (error) {
        refused.push({ key: item.key, code: error?.code ?? "skill.error", message: String(error?.message ?? error) });
      }
    }
    if (!page.truncated) break;
    after = page.next ?? page.contents.at(-1)?.key ?? "";
    if (!after) break;
  }
  return { version, skills, refused };
}

/** Keep one skill a hub gave, off (received: true), in the person's skills (openSkills). Gives its label here. */
export const keepFromHub = (skills, found) => skills.save({ ...found.record, received: true });

/**
 * A hub's two public routes as sources for openStorage: GET <base>/_hologram/containers/buckets, a map of bucket id
 * to version CID, names a bucket; GET <base>/_hologram/containers/ipfs/<cid>?format=raw gives a block. What either
 * answers is checked by the reader, never believed: a wrong version fails its own κ, a wrong block is struck.
 */
export function holohubSources(base, fetcher = fetch, name = "holohub") {
  const root = `${String(base).replace(/\/+$/, "")}/_hologram/containers`;
  return [
    { name: `${name} names`, kind: "kappa-registry", async resolve(bucket) {
      const r = await fetcher(`${root}/buckets`, { headers: { accept: "application/json" } });
      if (r.status !== 200) throw new Error(`${name} answered ${r.status} for its buckets`);
      const map = await r.json();
      const v = map && typeof map === "object" && Object.hasOwn(map, bucket) ? map[bucket] : null;
      return typeof v === "string" ? v : null;
    } },
    gatewaySource(name, root, fetcher),
  ];
}
