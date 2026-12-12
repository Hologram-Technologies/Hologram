// What every catalogue says, as κ objects, and how far the index takes it (HK-114, HK-115).
//
// A source is any catalogue of models: Hugging Face, ModelScope, OpenCSG, a torrent index, one a person adds. What it
// says is a claim: model M is listed here, or model M has file P of size S whose hash is H. A source's snapshot is a
// listing, a run of claims in one order. Each of the three is a κ object (afflom/containers' block form, through
// web/kappa/storage/kappa-blocks.mjs): a structured value is the payload of one { data } block, and the object is named
// by the κ label `blake3:<hex>` of that block's bytes. A κ is never a CID; where a block must travel as a link, the
// CID is derived from its κ at that boundary and nowhere else.
//
// How far a claim is taken is not decided here. The kernel decides it (app.holo, operation 10, the hubClaim word in
// app/src/HolospaceHubClaim.lex.tex), and this module only states the facts and asks: the same LexLean the page runs.
import { blake3, toHex } from "../../web/kappa/storage/hash.mjs";
import { encode, wrap, unwrap, PAYLOAD } from "../../web/kappa/storage/kappa-blocks.mjs";

export const SOURCE = "hologram.index.source/1", CLAIM = "hologram.index.claim/1", LISTING = "hologram.index.listing/1";

// The hubClaim word's fields and outcomes, in its table's order (app/tools/specs/hubClaim.json): the kernel is asked
// with each fact as the index of its value, and answers with the index of its outcome.
export const FACTS = {
  signed: ["valid", "invalid"],
  source: ["admitted", "unknown"],
  bytes: ["match", "differ", "unread"],
  witness: ["two", "one", "none"],
};
export const OUTCOMES = ["holds", "derived", "listed", "refused"];

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };

/** The κ label of a block: `blake3:` and the hex of its BLAKE3 hash. */
export const kappaOf = (block) => `blake3:${toHex(blake3(block))}`;

/** A value as one κ object: its block and the κ that names it. */
export function object(value) {
  const block = wrap(value);
  return { kappa: kappaOf(block), block };
}

/** The value a block carries, refused unless the block is the κ it was asked by. */
export function read(kappa, block) {
  if (kappaOf(block) !== kappa) refuse("index.kappa", `this block is not ${kappa}`);
  return unwrap(block);
}

/**
 * A source, as a κ object. `name` is how the page names it, `kind` what it is (catalogue, torrents, store), `address`
 * where its listing is read, and `hash` the axis its claims state (sha256, blake3, git-sha1, or none).
 */
export function source({ name, kind, address, hash }) {
  if (!name || !kind || !/^https:\/\//.test(address ?? "")) refuse("index.source", "a source names itself, its kind and an HTTPS address");
  return object({ kind: SOURCE, name, of: kind, address, hash: hash ?? "none" });
}

/**
 * One claim a source makes. A claim with no `path` says only that the model is listed there; one with a path names a
 * file, its size and the hash the source states for it (`{ axis, hex }`), which a reader can check by reading it.
 */
export function claim(sourceKappa, { model, revision = null, path = null, size = null, hash = null, at = null, also = null }) {
  if (typeof model !== "string" || !/^[^/\s]+\/[^/\s]+$/.test(model)) refuse("index.claim", `a claim names a model as owner/name, not ${JSON.stringify(model)}`);
  if (path !== null && (!hash || !/^(sha256|blake3|git-sha1)$/.test(hash.axis) || !/^[0-9a-f]+$/.test(hash.hex))) refuse("index.claim", `a file claim states its hash: ${model} ${path}`);
  return { kind: CLAIM, source: sourceKappa, model, revision, path, size, hash, at, also };
}

/**
 * A source's snapshot: its claims in one order (model, then path), cut into pages that each fit one block, and one
 * listing object naming the pages by κ. The same claims always give the same listing κ, whatever order they came in.
 */
export function listing(sourceKappa, claims, { read }) {
  const sorted = [...claims].sort((a, b) => (a.model < b.model ? -1 : a.model > b.model ? 1 : String(a.path ?? "") < String(b.path ?? "") ? -1 : String(a.path ?? "") > String(b.path ?? "") ? 1 : 0));
  // A page is filled by the encoded size of each claim, with room left for the page's own few bytes, so a listing of
  // hundreds of thousands of claims is cut in one pass.
  const pages = [], blocks = new Map();
  let page = [], size = 0;
  const close = () => { if (!page.length) return; const o = object({ kind: `${LISTING}#page`, claims: page }); pages.push(o.kappa); blocks.set(o.kappa, o.block); page = []; size = 0; };
  for (const c of sorted) {
    const own = encode(c).length;
    if (size + own > PAYLOAD - 1024) close();
    page.push(c); size += own;
  }
  close();
  const top = object({ kind: LISTING, source: sourceKappa, read, claims: sorted.length, pages });
  blocks.set(top.kappa, top.block);
  return { kappa: top.kappa, blocks };
}

/**
 * How far the index takes a claim, asked of the kernel. `facts` names a value of each of the word's fields; the answer
 * is one of OUTCOMES. A kernel that answers anything else is refused, so nothing here falls back to its own rule.
 */
export async function status(kernel, facts) {
  const request = new Uint8Array([10, ...Object.entries(FACTS).map(([field, values]) => {
    const at = values.indexOf(facts[field]);
    if (at < 0) refuse("index.facts", `${field} is one of ${values.join(", ")}, not ${facts[field]}`);
    return at;
  })]);
  const answer = await kernel.dispatch(request);
  if (answer.length !== 1 || answer[0] >= OUTCOMES.length) refuse("index.kernel", `the kernel answered ${[...answer]} to a claim`);
  return OUTCOMES[answer[0]];
}
