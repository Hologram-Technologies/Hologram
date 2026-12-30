// A repository's space: the definition of the holospace a repository opened from its source runs in (holospace.mjs
// source()), and the names its previews are served at. Kept apart from holospace.mjs so a page that only needs the
// space's κ (project.mjs) does not load the whole runtime; holospace.mjs makes its spaces from this same function.
//
// The space is keyed by the source and the person, never by the files: the same repository opened by the same person
// is the same space on every commit, so what it stored is still there; a fork is another source; two people on one
// device are two spaces. A guest's key has no person. "Start clean" adds fresh: n (a whole number from 1, absent when
// there has been none), kept on this device per person and source, so the same list gives the same space again.
// What two people on one device do share is the page's content store (the BLAKE3 cache of packages and imported files):
// it is keyed by content, so it holds no one's data and gives each the same bytes; their spaces, and so their origins and
// what each app stored, are apart.
import { ARCHITECTURES, identityOf } from "./host.mjs";

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const SOURCE = /^github:[a-z0-9](?:[a-z0-9-]{0,38})\/[a-z0-9._-]{1,100}$/;

/** The definition of a source's space: { source, person?, fresh? }. The source is "github:owner/repo", lower case as GitHub compares them. */
export function sourceDefinition({ source, person = null, fresh = 0 } = {}) {
  const at = String(source ?? "").toLowerCase();
  if (!SOURCE.test(at)) refuse("source.form", `${JSON.stringify(source)} is not a source: "github:owner/repo"`);
  if (person !== null && (typeof person !== "string" || !/^[\x21-\x7e]{1,200}$/.test(person))) refuse("source.person", "a person is a Prism ID, or none for a guest");
  if (fresh !== 0 && !(Number.isSafeInteger(fresh) && fresh >= 1)) refuse("source.fresh", `${JSON.stringify(fresh)} is not a whole number from 1`);
  return { source: at, ...(person === null ? {} : { person }), ...(fresh ? { fresh } : {}) };
}

/** The space's κ, as holospace.mjs's spaces are named (identityOf of the definition, ARCHITECTURES[0] as app() and project() default to), and its base32 form. */
export async function sourceSpace(fields, arch = ARCHITECTURES[0]) {
  const { base32 } = await import("./origin.mjs");
  const label = identityOf(sourceDefinition(fields), arch);
  const hex = label.slice("blake3:".length);
  return { label, name: base32(Uint8Array.from(hex.match(/../g), (pair) => parseInt(pair, 16))) };
}

/**
 * A preview's name: kind and part in one host label, the κ in the next, so that no label passes the 63 characters a
 * host name allows (the κ is 52). "space--8080.<κ>" for port 8080, "space--check.<κ>" for the pin check. One place, so
 * that the form agreed with the app's host rule (desktop-tauri hosts.rs) is changed here alone.
 */
export const previewName = (kappa, part, kind = "space") => `${kind}--${part}.${kappa}`;

// "Start clean": the count of fresh spaces for a person and a source, on this device.
const FRESH = "hologram.space.fresh/1";
const keyOf = (source, person) => `${person ?? "guest"} ${String(source).toLowerCase()}`;
const read = (storage) => { try { const v = JSON.parse(storage.getItem(FRESH) ?? "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; } };
/** How many times this person started this source clean on this device: 0 when never. */
export const freshOf = (source, person = null, storage = globalThis.localStorage) => { const n = read(storage)[keyOf(source, person)]; return Number.isSafeInteger(n) && n >= 1 ? n : 0; };
/** Starts this source clean for this person: the next space is a new one. Gives the new count. */
export function startClean(source, person = null, storage = globalThis.localStorage) {
  const all = read(storage), n = freshOf(source, person, storage) + 1;
  all[keyOf(source, person)] = n;
  try { storage.setItem(FRESH, JSON.stringify(all)); } catch { /* not kept: the next open is the old space */ }
  return n;
}
/** A space's name with no part, as the desktop app's list of open names takes it (window.hologramNames.open): "space.<κ>". */
export const spaceName = (kappa, kind = "space") => `${kind}.${kappa}`;
