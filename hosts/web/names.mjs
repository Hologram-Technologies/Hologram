// A binding: the record that an external name led to these bytes, whose κ is this, and which check tied them
// (docs/prompts/INTERNET-OS-PROMPT.md, sections 0 and 9). Subject κ, relation, object, evidence; canonical JSON; a κ of
// its own; kept in the store, found again by the name or by the subject, and written out as an in-toto Statement v1 in
// a DSSE envelope.
//
// This module is glue. It decides nothing: what kind of name a text is, is the names kernel's `name` word; whether the
// name is bound, and how, is its `bind` word (names-kernel.mjs). It fetches, hashes and compares, puts what it found
// to the word as facts, and acts on the answer. Nothing is kept before the word has answered fixed or movable.
//
// Made from what the shell has: the store's blobs and tags (store.mjs), its BLAKE3 (labelOf), the registry's
// integrity check (integrityOf, install.mjs), and the canonical JSON writer the piece tables use (canonical,
// agent-context.mjs through agent-pieces.mjs). That writer is RFC 8785 for the values a binding holds (see `sound`).
//
// κ here is the blob κ: the BLAKE3 of the bytes the name led to. A SHA-256 of the same bytes is kept beside it as a
// checked field, and is never the name of the thing (decision D1).
import { labelOf } from "./store.mjs";
import { canonical } from "./agent-context.mjs";
import { REGISTRY, integrityOf } from "./install.mjs";
import { namesKernel } from "./names-kernel.mjs";
import { PROFILE, structureBytes, structureOf } from "./structure.mjs";
import { SOURCE_HOSTS } from "./sources.mjs";

export const BINDING_SCHEMA = "holospace/binding/1";
export const STATEMENT_TYPE = "https://in-toto.io/Statement/v1";
export const PREDICATE_TYPE = "https://gethologram.ai/binding/v1";
export const PAYLOAD_TYPE = "application/vnd.in-toto+json";
/** The hosts a name may be fetched from in this phase: exactly those names.html's policy admits. */
export const HOSTS = Object.freeze(["registry.npmjs.org", "cdn.jsdelivr.net", "huggingface.co", ...SOURCE_HOSTS]);
/** The most bytes one name may lead to here: a binding's subject is one blob. */
export const BYTES_MAXIMUM = 64 * 1024 * 1024;
/** The largest subject read as JSON for a structural address. */
export const STRUCTURE_MAXIMUM = 8 * 1024 * 1024;
/** How long a name with no digest is called fresh after it was fetched. The host's number; what follows from it is the ready word's. */
export const FRESH_FOR = 24 * 60 * 60 * 1000;
const BOUND = "model/network/names/bound";
const REVOKED = "model/network/names/revoked";
const STRUCTURES = "model/network/names/structure";
const TARBALLS = "npm/tarball";

const enc = new TextEncoder();
const dec = new TextDecoder();
const LABEL = /^blake3:[0-9a-f]{64}$/;
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };
const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
const sha256Of = async (bytes) => hex(await crypto.subtle.digest("SHA-256", bytes));
const tagOf = (name) => labelOf(enc.encode(name)).slice(7);
const subjects = (label) => `model/network/names/subject/${label.slice(7)}`;

/** The name of an npm package and version as a Package URL: a scope's @ is written %40, as the purl specification has it. */
export const packageName = (name, version) => `pkg:npm/${String(name).replace(/^@/, "%40")}@${version}`;

/**
 * Whether a value is one the canonical writer writes as RFC 8785 does: null, booleans, safe integers, strings with no
 * lone surrogate, arrays and plain objects of those. Outside that set the writer and RFC 8785 part ways (see the
 * tests), so a binding is never made of anything else.
 */
export function sound(value) {
  if (value === null || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isSafeInteger(value) && !Object.is(value, -0);
  if (typeof value === "string") return value.isWellFormed?.() ?? !/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(value);
  if (Array.isArray(value)) return value.every(sound);
  if (typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) return Object.entries(value).every(([key, member]) => sound(key) && sound(member));
  return false;
}

/** A binding's canonical bytes and its own κ. */
export function bindingBytes(binding) {
  if (binding?.schema !== BINDING_SCHEMA || !LABEL.test(binding.subject?.kappa ?? "") || !sound(binding)) refuse("name.record", "this is not a binding record");
  const bytes = enc.encode(canonical(binding));
  return { bytes, kappa: labelOf(bytes) };
}

/**
 * The record. `subject` is the κ of the bytes with their size and their SHA-256; `object` the external name and its
 * parts; `evidence` what was checked here and what the word answered. A movable binding carries the time, since its
 * name can come to mean other bytes; a fixed one carries none, so the same name bound on two devices is one record
 * with one κ.
 */
export function makeBinding({ kappa, size, sha256, name, parts, answer, checks = [], source = null, at = null, structure = null }) {
  const object = { name, kind: parts.kind };
  if (parts.kind === "package") Object.assign(object, { package: parts.package, version: parts.version });
  if (parts.kind === "pinned" || parts.kind === "url" || parts.kind === "data") Object.assign(object, { url: parts.url, host: parts.host });
  const evidence = { grade: "recomputed", word: "bind", answer, checks };
  if (source !== null) evidence.source = source;
  if (answer === "movable") evidence.at = at;
  const subject = { kappa, kind: "blob", size, sha256 };
  // JSON has a second address, of the data and not of the bytes (structure.mjs). It is kept beside the κ and the
  // SHA-256, names its profile, and is absent from a subject that is not JSON: such a binding is the record it was.
  // Its `kappa` is the store's own rule applied to the canonical text: the label that text has as an object, and the
  // label @uor-foundation/uor-addr gives the JSON. So the data has a κ by the one rule there is, and the bytes keep theirs.
  if (structure !== null) subject.structure = { profile: structure.profile, sha256: structure.sha256, ...(structure.kappa ? { kappa: structure.kappa } : {}) };
  return { schema: BINDING_SCHEMA, subject, relation: "named", object, evidence };
}

/** The SHA-256 a Repr-Digest field states (RFC 9530: `sha-256=:<base64>:`), as hex, or null when it states none this reads. */
export function reprDigest(field) {
  const found = /(?:^|,)\s*sha-256=:([A-Za-z0-9+/]{43}=):(?:\s*(?:,|$))/.exec(String(field ?? ""));
  return found ? hex(Uint8Array.from(atob(found[1]), (c) => c.charCodeAt(0))) : null;
}

/** The structural address of bytes that are JSON this device reads exactly, else null: most subjects are not JSON. */
export async function structured(bytes) {
  if (bytes.length > STRUCTURE_MAXIMUM) return null;
  const first = bytes.find((b) => b !== 0x20 && b !== 0x0a && b !== 0x0d && b !== 0x09);
  if (first !== 0x7b && first !== 0x5b) return null;
  try { const text = structureBytes(bytes); return { profile: PROFILE, sha256: await sha256Of(text), kappa: labelOf(text) }; } catch (error) { if (String(error?.code).startsWith("structure.")) return null; throw error; }
}

/** Standard base64 of bytes, as DSSE writes a payload. */
const base64 = (bytes) => { let text = ""; for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(text); };

/** The binding as an in-toto Statement v1: one subject, named by the external name, with its SHA-256 and BLAKE3 digests. */
// in-toto's DigestSet (spec/v1/digest_set.md) names sha256 and does not name blake3 (read 2026-12-07). It lets a new
// algorithm be used when its encoding is documented, and has a consumer ignore one it does not know. So: `blake3` is
// the 32-byte BLAKE3 hash of the subject's bytes in lowercase hex, the κ without its `blake3:` prefix; `sha256` is the
// digest a consumer that knows only the standard's own names holds the subject to.
export function statementOf(binding) {
  const { kappa } = bindingBytes(binding);
  return {
    _type: STATEMENT_TYPE,
    subject: [{ name: binding.object.name, digest: { sha256: binding.subject.sha256, blake3: binding.subject.kappa.slice(7) } }],
    predicateType: PREDICATE_TYPE,
    predicate: { binding: kappa, record: binding },
  };
}

/** A SHA-256 as a Named Information URI (RFC 6920): a registered scheme the open web already reads a digest in. */
export const ni = (sha256) => `ni:///sha-256;${base64(Uint8Array.from(sha256.match(/../g), (pair) => parseInt(pair, 16))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;

/**
 * The context that reads a binding as RDF (JSON-LD 1.1). A binding is a statement about a subject, with a predicate,
 * an object and the evidence for it: RDF's own reified statement, with W3C PROV for how it came to be known. The
 * context is laid over the record; the record, its canonical bytes and its κ do not change. It is carried inline, so
 * reading a binding as linked data fetches nothing. Where schema.org already has the term it is used and none is
 * coined: a subject is a MediaObject with schema.org's own `sha256` and `contentSize`, a package a SoftwareApplication
 * with `name`, `softwareVersion` and `identifier`, a URL a CreativeWork with `url`. What schema.org has no word for
 * (κ, the relation, the word's answer) falls to this vocabulary.
 */
export const LINKED_CONTEXT = Object.freeze({
  "@version": 1.1,
  "@vocab": `${PREDICATE_TYPE}#`,
  rdf: "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
  prov: "http://www.w3.org/ns/prov#",
  sdo: "https://schema.org/",
  xsd: "http://www.w3.org/2001/XMLSchema#",
  id: "@id",
  type: "@type",
  subject: { "@id": "rdf:subject" },
  relation: { "@id": "rdf:predicate", "@type": "@vocab" },
  object: { "@id": "rdf:object" },
  evidence: { "@id": "prov:wasGeneratedBy" },
  at: { "@id": "prov:endedAtTime", "@type": "xsd:dateTime" },
  source: { "@id": "prov:used", "@type": "@id" },
  url: { "@id": "sdo:url", "@type": "@id" },
  size: { "@id": "sdo:contentSize", "@type": "xsd:integer" },
  sha256: "sdo:sha256",
  name: "sdo:identifier",
  version: "sdo:softwareVersion",
  package: "sdo:name",
});

/**
 * A binding of JSON data at a URL, described as a schema.org Dataset: generated from the record, never written by
 * hand, so what a search engine or any schema.org reader is told is what the binding states. The data's own
 * identifiers are its structural address in both forms; the one download is the URL the bytes came from, with the
 * SHA-256 and size of those bytes. Null for a binding that is not of JSON at a URL: nothing is described as a dataset
 * that was not read as data. schema.org asks a Dataset for a name and a description: they are the publisher's to give.
 */
export function datasetOf(binding, { name = null, description = null } = {}) {
  const { subject, object } = binding ?? {};
  if (!subject?.structure || typeof object?.url !== "string") return null;
  return {
    "@context": "https://schema.org/", "@type": "Dataset",
    ...(name === null ? {} : { name }), ...(description === null ? {} : { description }),
    url: object.url,
    identifier: [`${ni(subject.structure.sha256)}?ct=application/json`, ...(subject.structure.kappa ? [subject.structure.kappa] : [])],
    distribution: [{ "@type": "DataDownload", contentUrl: object.url, encodingFormat: "application/json", sha256: subject.sha256, contentSize: String(subject.size), identifier: subject.kappa }],
  };
}

/**
 * The binding as JSON-LD: the record under LINKED_CONTEXT, with every node named so the graph has no blank node.
 * The binding and its subject are named by `ni:` URIs of their SHA-256 (RFC 6920), the object by the external name
 * itself (a `pkg:` Package URL or an `https:` URL, both registered schemes), and JSON's structural address by the
 * `ni:` URI of its canonical text with RFC 6920's `ct` (so it is never the node of a subject whose bytes happen to be
 * canonical already), and two bindings of the same data written in other bytes meet at that one node. Each κ
 * stays what it is, a `kappa` beside the URI: `blake3:` is not a registered scheme, and is not passed off as one.
 */
export async function linkedOf(binding) {
  const { bytes, kappa } = bindingBytes(binding);
  const id = ni(await sha256Of(bytes));
  const subject = { id: ni(binding.subject.sha256), type: "sdo:MediaObject", ...binding.subject };
  if (subject.structure) subject.structure = { id: `${ni(subject.structure.sha256)}?ct=application/json`, ...subject.structure };
  return {
    "@context": LINKED_CONTEXT, id, type: "rdf:Statement", kappa, ...binding, subject,
    object: { id: binding.object.name, type: binding.object.kind === "package" ? "sdo:SoftwareApplication" : "sdo:CreativeWork", ...binding.object },
    evidence: { id: `${id}#evidence`, type: "prov:Activity", ...binding.evidence, checks: binding.evidence.checks.map((check, i) => ({ id: `${id}#check-${i + 1}`, ...check })) },
  };
}

/**
 * The statement in a DSSE envelope. `signer` is { keyid, sign(bytes) -> signature bytes } over DSSE's pre-authentication
 * encoding (signatures.mjs's `pae`, the one the shell verifies bundles with); with none the envelope carries no
 * signature and says so by its empty list: it is a statement, not yet an attestation.
 */
export async function envelopeOf(binding, { signer = null } = {}) {
  const payload = enc.encode(canonical(statementOf(binding)));
  const signatures = [];
  if (signer) {
    const { pae } = await import("./signatures.mjs");
    signatures.push({ keyid: String(signer.keyid ?? ""), sig: base64(new Uint8Array(await signer.sign(pae(PAYLOAD_TYPE, payload)))) });
  }
  return { payloadType: PAYLOAD_TYPE, payload: base64(payload), signatures };
}

/**
 * Bindings over a store. `kernels` are the opened kernels (kernel.mjs), `fetch` how a host is asked, `hosts` the hosts
 * the page admits, `now` the clock a movable binding is stamped by. Gives:
 *   bind(text, { grant })   read the name, fetch and hash what it leads to, ask `bind`, keep the bytes and the binding.
 *                           Gives { kappa, binding, bindingKappa, answer, from, requests, ready, same } ; `from` is "store" when the
 *                           name was bound before (nothing is fetched then, so `requests` is 0), else "network".
 *                           A label gives { kappa, size, bindings }: it is already a κ, shown with what is bound to it.
 *   lookUp(text)            the binding a name was given here, or null: { binding, bindingKappa }.
 *   bindingsOf(label)       every binding whose subject is that κ.
 *   sameData(sha256)        every binding of JSON with that structural address: the same data, in other bytes or the same.
 *   readiness(binding)      what the ready word answers for it now, with the facts it was given.
 *   revoke(text)            take a binding back: ready answers unauthorized for it from then on.
 *   hold(text, reference)   hold a bound name's bytes to a structural address published for them (the same word).
 *   bindTarball(entry)      what install.mjs calls once a tarball is held to the registry's integrity and kept.
 * Every refusal carries a code: name.form, name.host, name.mismatch, name.absent, name.integrity, name.ask (the
 * kernel's answers), and name.fetch, name.size, name.registry (what could not be read at all).
 */
export function openNames({ store, kernels, fetch: ask = (...args) => globalThis.fetch(...args), hosts = HOSTS, registry = REGISTRY, now = () => new Date().toISOString() }) {
  const kernel = namesKernel(kernels);
  const admitted = (url) => { try { const at = new URL(url); return at.protocol === "https:" && hosts.includes(at.host) ? "admitted" : "other"; } catch { return "other"; } };

  async function read(binding) {
    const { bytes, kappa } = bindingBytes(binding);
    return { bytes, kappa };
  }

  /** Keep a binding: its bytes as a blob, found again by its name and by its subject. */
  async function keep(binding) {
    const { bytes, kappa } = await read(binding);
    await store.putBlob(bytes);
    await store.setTag(BOUND, tagOf(binding.object.name), kappa);
    await store.setTag(subjects(binding.subject.kappa), kappa.slice(7), kappa);
    if (binding.subject.structure?.profile === PROFILE) {
      await store.setTag(`${STRUCTURES}/${binding.subject.structure.sha256}`, kappa.slice(7), kappa);
      if (binding.subject.structure.kappa) await store.setTag(`${STRUCTURES}/${binding.subject.structure.kappa.slice(7)}`, kappa.slice(7), kappa);
    }
    return kappa;
  }

  async function bindingAt(label) {
    const bytes = label ? await store.getBlob(label) : null;
    if (bytes === null) return null;
    let binding;
    try { binding = JSON.parse(dec.decode(bytes)); } catch { return null; }
    try { if ((await read(binding)).kappa !== label) return null; } catch { return null; }
    return { binding, bindingKappa: label };
  }

  const lookUp = async (text) => bindingAt(await store.getTag(BOUND, tagOf(String(text))));

  async function bindingsOf(label) {
    if (!LABEL.test(label ?? "")) refuse("name.form", `${label} is not a BLAKE3 label`);
    let tags = [];
    // A backing that cannot list what it holds has no bindings to show by subject; each is still found by its name.
    try { tags = await store.tagsOf(subjects(label)); } catch (error) { if (error?.code !== "store.list") throw error; }
    const found = await Promise.all(tags.sort().map((tag) => bindingAt(`blake3:${tag}`)));
    return found.filter((entry) => entry?.binding.subject.kappa === label);
  }

  /** Every binding whose subject is JSON with that structural address: the same data, in whatever bytes each name led to. */
  async function sameData(address) {
    // Asked by either form of the one address: the SHA-256 of the canonical text, or that text's κ (`blake3:`).
    const [field, digest] = /^blake3:[0-9a-f]{64}$/.test(address ?? "") ? ["kappa", address.slice(7)] : ["sha256", address];
    if (!/^[0-9a-f]{64}$/.test(digest ?? "")) refuse("name.form", `${address} is not a structural address`);
    let tags = [];
    try { tags = await store.tagsOf(`${STRUCTURES}/${digest}`); } catch (error) { if (error?.code !== "store.list") throw error; }
    const found = await Promise.all(tags.sort().map((tag) => bindingAt(`blake3:${tag}`)));
    return found.filter((entry) => entry?.binding.subject.structure?.[field] === address);
  }
  /** The other names bound here to the same data in other bytes. */
  const others = async (binding) => binding.subject.structure
    ? (await sameData(binding.subject.structure.sha256)).filter((entry) => entry.binding.subject.kappa !== binding.subject.kappa)
    : [];

  /**
   * Whether what a binding names is ready to be used now, as the ready word answers: ready, stale, unauthentic or
   * unauthorized. The facts are gathered here: the bytes in hand are hashed again by both rules the binding states,
   * a movable binding's time is held to FRESH_FOR, and the person's grant and any revocation are read.
   */
  async function readiness(binding, { bytes = null, grant = "granted" } = {}) {
    const authentic = bytes === null ? "unchecked" : labelOf(bytes) === binding.subject.kappa && await sha256Of(bytes) === binding.subject.sha256 ? "recomputed" : "differs";
    const age = Date.parse(now()) - Date.parse(binding.evidence.at ?? "");
    const current = binding.evidence.answer === "fixed" ? "fixed" : Number.isFinite(age) ? (age >= 0 && age < FRESH_FOR ? "fresh" : "stale") : "unknown";
    const authorized = await store.getTag(REVOKED, tagOf(binding.object.name)) === bindingBytes(binding).kappa ? "revoked" : grant;
    const facts = { authentic, current, authorized };
    return { answer: await kernel.ask("ready", facts), ...facts };
  }

  /** Take back a binding made here. Its record and bytes stay, since a κ is not unsaid; the ready word answers unauthorized for it from then on. */
  async function revoke(text) {
    const before = await lookUp(String(text).trim());
    if (before === null) refuse("name.absent", `${text} is not bound here`);
    await store.setTag(REVOKED, tagOf(before.binding.object.name), before.bindingKappa);
    return before.bindingKappa;
  }

  /**
   * Hold the bytes a bound name led to, to a structural address published for that data: the paper's check, answered
   * by the same word. `from` is where the reference came from, "owner" or "copy"; only the caller knows, and it is
   * a fact like the others. Gives { answer, reference, read, address }.
   */
  async function hold(text, reference, { from = "copy" } = {}) {
    const before = await lookUp(String(text).trim());
    const bytes = before ? await store.getBlob(before.binding.subject.kappa) : null;
    if (bytes === null) refuse("name.absent", `${text} is not bound here`);
    const usable = reference?.profile === PROFILE && /^[0-9a-f]{64}$/.test(reference?.sha256 ?? "");
    const facts = { reference: usable ? (from === "owner" ? "owner" : "copy") : "none", read: "exact", address: "none" };
    try { facts.address = (await structureOf(bytes)).sha256 === reference?.sha256 ? "equal" : "differs"; }
    catch (error) { if (error?.code === "structure.invalid") facts.read = "invalid"; else if (error?.code === "structure.unsupported") facts.read = "unsupported"; else throw error; }
    return { answer: await kernel.ask("same", facts), ...facts };
  }

  /** One request to an admitted host, counted. Anything but an answer is name.fetch; an answer from elsewhere is name.host. */
  async function get(url, counter) {
    counter.requests += 1;
    let response;
    try { response = await ask(url, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", redirect: "follow" }); }
    catch (error) { refuse("name.fetch", `${url} could not be read: ${error?.message ?? error} (no network, or the host does not let a page read it)`, { url }); }
    if (response.url && admitted(response.url) !== "admitted") refuse("name.host", `${url} was answered by ${new URL(response.url).host}, a host this page does not admit`, { url, answer: "host" });
    if (!response.ok) refuse("name.fetch", `${url} answered ${response.status}`, { url, status: response.status });
    return response;
  }
  async function bytesOf(url, counter, said = null) {
    const response = await get(url, counter);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > BYTES_MAXIMUM) refuse("name.size", `${url} is ${bytes.length} bytes; one name leads to at most ${BYTES_MAXIMUM} here`, { url });
    // What the host itself says the bytes are: HTTP's Repr-Digest (RFC 9530), read when the host lets a page see it.
    if (said) said.sha256 = reprDigest(response.headers?.get?.("repr-digest"));
    return bytes;
  }

  /** Ask `bind`, and only on fixed or movable keep the bytes and the binding. */
  async function settle({ name, parts, facts, bytes, kappa, checks, source, counter }) {
    const answer = await kernel.demand("bind", facts);
    const binding = makeBinding({ kappa, size: bytes.length, sha256: await sha256Of(bytes), name, parts, answer, checks, source, at: answer === "movable" ? now() : null, structure: await structured(bytes) });
    await store.putBlob(bytes);
    const bindingKappa = await keep(binding);
    return { kappa, binding, bindingKappa, answer, from: "network", requests: counter.requests, ready: await readiness(binding, { bytes, grant: facts.grant }), same: await others(binding) };
  }

  async function bind(text, { grant = "granted", fresh = false } = {}) {
    const name = String(text).trim();
    const parts = await kernel.read(name);
    const counter = { requests: 0 };

    if (parts.kind === "label") {
      // Already a κ. The store hashes what it holds again on the way out, so a hit is the label computed here.
      const bytes = await store.getBlob(parts.label);
      const held = bytes !== null;
      await kernel.demand("bind", { kind: "label", host: "admitted", digest: held ? "matched" : "none", kappa: held ? "computed" : "none", grant });
      return { kappa: parts.label, size: bytes.length, bindings: await bindingsOf(parts.label), answer: "fixed", from: "store", requests: 0 };
    }

    // A name bound before is answered from the store: the binding by its name, the bytes by their κ, nothing fetched.
    // A movable name is fetched again only when asked to be (`fresh`).
    const before = await lookUp(name);
    if (before && !(fresh && before.binding.evidence.answer === "movable")) {
      const bytes = await store.getBlob(before.binding.subject.kappa);
      if (bytes !== null) return { kappa: before.binding.subject.kappa, ...before, answer: before.binding.evidence.answer, from: "store", requests: 0, ready: await readiness(before.binding, { bytes, grant }), same: await others(before.binding) };
    }

    if (parts.kind === "package") {
      const about = `${registry}${parts.package.replace("/", "%2f")}/${parts.version}`;
      if (admitted(about) !== "admitted") await kernel.demand("bind", { kind: "package", host: "other", digest: "none", kappa: "none", grant });
      const response = await get(about, counter);
      let listed;
      try { listed = await response.json(); } catch { refuse("name.registry", `${about} is not a version's record`, { url: about }); }
      const dist = listed?.dist ?? {};
      if (typeof dist.tarball !== "string") refuse("name.registry", `${about} names no tarball`, { url: about });
      if (admitted(dist.tarball) !== "admitted") await kernel.demand("bind", { kind: "package", host: "other", digest: "none", kappa: "none", grant });
      // The tarball an install kept is the same bytes: found by the registry's own SHA-512, hashed again by the store.
      const sri = String(dist.integrity ?? "").split(/\s+/).find((part) => part.startsWith("sha512-"));
      const sha512 = sri ? hex(Uint8Array.from(atob(sri.slice(7)), (c) => c.charCodeAt(0))) : null;
      const keptLabel = sha512 ? await store.getTag(TARBALLS, sha512) : null;
      const bytes = (keptLabel ? await store.getBlob(keptLabel) : null) ?? await bytesOf(dist.tarball, counter);
      const checked = await integrityOf(bytes, dist.integrity, null);
      const checks = [];
      let digest = checked.integrity === "sha512" ? "matched" : checked.integrity === "differs" ? "differs" : "none";
      if (digest === "matched") checks.push({ algorithm: "sha512", digest: checked.sha512, from: new URL(about).host });
      if (parts.digest) {
        const mine = parts.digest.algorithm === "sha512" ? checked.sha512 : await sha256Of(bytes);
        if (mine !== parts.digest.hex) digest = "differs";
        else checks.push({ algorithm: parts.digest.algorithm, digest: mine, from: "name" });
      }
      const kappa = labelOf(bytes);
      const result = await settle({ name, parts, facts: { kind: "package", host: "admitted", digest, kappa: "computed", grant }, bytes, kappa, checks, source: dist.tarball, counter });
      await store.setTag(TARBALLS, checked.sha512, kappa);
      return result;
    }

    // A URL, with a digest after it or bare.
    if (admitted(parts.url) !== "admitted") await kernel.demand("bind", { kind: parts.kind, host: "other", digest: "none", kappa: "none", grant });
    const said = { sha256: null };
    const bytes = await bytesOf(parts.url, counter, said);
    const kappa = labelOf(bytes);
    const checks = [];
    let digest = "none";
    // A host that states a SHA-256 for what it sent is held to it: bytes that are not it are refused as a mismatch.
    // One that matches is recorded as a check and no more: it says what was sent now, so a bare URL stays movable.
    const sent = said.sha256 === null ? null : await sha256Of(bytes);
    if (sent !== null && sent !== said.sha256) await kernel.demand("bind", { kind: parts.kind, host: "admitted", digest: "differs", kappa: "computed", grant });
    if (sent !== null) checks.push({ algorithm: "sha256", digest: sent, from: parts.host });
    if (parts.kind === "pinned") {
      const mine = await sha256Of(bytes);
      digest = mine === parts.digest.hex ? "matched" : "differs";
      if (digest === "matched") checks.push({ algorithm: "sha256", digest: mine, from: "name" });
    }
    if (parts.kind === "data") {
      // The name carries the digest of the data, not of the bytes: any serialization of that data is what it names.
      // Bytes that are not JSON this profile reads have no such digest, so they are not what the name carries.
      const mine = (await structured(bytes))?.sha256 ?? null;
      digest = mine === parts.digest.hex ? "matched" : "differs";
      if (digest === "matched") checks.push({ algorithm: "sha256", of: PROFILE, digest: mine, from: "name" });
    }
    return settle({ name, parts, facts: { kind: parts.kind, host: "admitted", digest, kappa: "computed", grant }, bytes, kappa, checks, source: null, counter });
  }

  /**
   * A tarball an install has just held to the registry's integrity and kept under `label`, bound to its package name
   * as the page would bind it: the same record, so the same κ. The word is asked; a refusal writes nothing, and is
   * given back, never thrown: an install is not undone by a binding.
   */
  async function bindTarball({ name, version, resolved, integrity, sha512, label, bytes }) {
    const text = packageName(name, version);
    const parts = { kind: "package", package: name, version };
    const facts = { kind: "package", host: admitted(resolved), digest: integrity === "sha512" ? "matched" : "none", kappa: LABEL.test(label ?? "") ? "computed" : "none", grant: "granted" };
    const answer = await kernel.ask("bind", facts);
    if (answer !== "fixed") return { answer, bindingKappa: null };
    const binding = makeBinding({ kappa: label, size: bytes.length, sha256: await sha256Of(bytes), name: text, parts, answer, checks: [{ algorithm: "sha512", digest: sha512, from: new URL(resolved).host }], source: resolved });
    return { answer, bindingKappa: await keep(binding) };
  }

  return Object.freeze({ bind, lookUp, bindingsOf, sameData, readiness, revoke, hold, bindTarball, read: kernel.read, kernel });
}
