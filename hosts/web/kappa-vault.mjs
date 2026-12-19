// kappa-vault.mjs: a vault is published in one step: files and the person's approval in, a live vault out.
// There is no separate create, login, form or install (kappa-rules vaultPublished, publishSteps). The first publish of a
// name is the vault; the namespace is the person's Prism ID, so the name cannot collide with anyone else's.
// A private vault is sealed on the device first (kappa-private.mjs), and its key is sealed for the person's own
// devices with Prism ID, so every holder keeps only what it cannot read.
import { upload, bucketOf } from "./kappa-upload.mjs";
import { privateKey, sealBucket, sealKey, KEY } from "./kappa-private.mjs";

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const NAME = /^[a-z0-9](?:[a-z0-9._-]{0,94}[a-z0-9])?$/;

/** A vault name from what the person chose: a folder's or a single file's name, made safe. */
export const nameFrom = (label) => String(label ?? "").toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9._-]+/g, "-").replace(/^[-._]+|[-._]+$/g, "").slice(0, 96) || "files";

/**
 * Publishes `files` (Map of path -> bytes) as vault `name` of `prism`. `sign` is the person's approval (Prism ID
 * signAction); `seal` is Prism ID sealPrivate for their session, needed only when `isPrivate`. `targets` are block
 * sources with put; `submit` is the host's admission. `after` is the vault's current head for an update.
 * Gives { vault, head, envelope, holders, blocks, sealed }.
 */
export async function publishVault({ name, files, prism, sign, targets, submit, isPrivate = false, seal = null, after = null, need = 1, key = null, log = null, terms = null, receipts = null }) {
  if (!NAME.test(name ?? "")) refuse("vault.name", "a vault name is lower-case letters, digits, '.', '_' and '-'");
  if (!(files instanceof Map) || files.size === 0) refuse("vault.files", "a vault needs at least one file");
  let out = files, sealed = false;
  if (isPrivate) {
    if (typeof seal !== "function") refuse("vault.seal", "a private vault needs the person's sealing");
    const k = key ?? privateKey();
    out = await sealBucket(k, files);
    out.set(KEY, await sealKey(k, seal));
    sealed = true;
  }
  const vault = bucketOf(prism, name);
  const r = await upload({ bucket: vault, prism, files: out, after, targets, need, sign, submit, log, terms, receipts });
  return { vault, head: r.head, envelope: r.envelope, holders: r.holders, blocks: r.blocks, sealed };
}
