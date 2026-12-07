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

export const BINDING_SCHEMA = "holospace/binding/1";
export const STATEMENT_TYPE = "https://in-toto.io/Statement/v1";
export const PREDICATE_TYPE = "https://gethologram.ai/binding/v1";
export const PAYLOAD_TYPE = "application/vnd.in-toto+json";
/** The hosts a name may be fetched from in this phase: exactly those names.html's policy admits. */
export const HOSTS = Object.freeze(["registry.npmjs.org", "cdn.jsdelivr.net", "huggingface.co"]);
/** The most bytes one name may lead to here: a binding's subject is one blob. */
export const BYTES_MAXIMUM = 64 * 1024 * 1024;
const BOUND = "names/bound";
const TARBALLS = "npm/tarball";

const enc = new TextEncoder();
const dec = new TextDecoder();
const LABEL = /^blake3:[0-9a-f]{64}$/;
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };
const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
const sha256Of = async (bytes) => hex(await crypto.subtle.digest("SHA-256", bytes));
const tagOf = (name) => labelOf(enc.encode(name)).slice(7);
const subjects = (label) => `names/subject/${label.slice(7)}`;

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
export function makeBinding({ kappa, size, sha256, name, parts, answer, checks = [], source = null, at = null }) {
  const object = { name, kind: parts.kind };
  if (parts.kind === "package") Object.assign(object, { package: parts.package, version: parts.version });
  if (parts.kind === "pinned" || parts.kind === "url") Object.assign(object, { url: parts.url, host: parts.host });
  const evidence = { grade: "recomputed", word: "bind", answer, checks };
  if (source !== null) evidence.source = source;
  if (answer === "movable") evidence.at = at;
  return { schema: BINDING_SCHEMA, subject: { kappa, kind: "blob", size, sha256 }, relation: "named", object, evidence };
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
 *                           Gives { kappa, binding, bindingKappa, answer, from, requests } ; `from` is "store" when the
 *                           name was bound before (nothing is fetched then, so `requests` is 0), else "network".
 *                           A label gives { kappa, size, bindings }: it is already a κ, shown with what is bound to it.
 *   lookUp(text)            the binding a name was given here, or null: { binding, bindingKappa }.
 *   bindingsOf(label)       every binding whose subject is that κ.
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
  async function bytesOf(url, counter) {
    const bytes = new Uint8Array(await (await get(url, counter)).arrayBuffer());
    if (bytes.length > BYTES_MAXIMUM) refuse("name.size", `${url} is ${bytes.length} bytes; one name leads to at most ${BYTES_MAXIMUM} here`, { url });
    return bytes;
  }

  /** Ask `bind`, and only on fixed or movable keep the bytes and the binding. */
  async function settle({ name, parts, facts, bytes, kappa, checks, source, counter }) {
    const answer = await kernel.demand("bind", facts);
    const binding = makeBinding({ kappa, size: bytes.length, sha256: await sha256Of(bytes), name, parts, answer, checks, source, at: answer === "movable" ? now() : null });
    await store.putBlob(bytes);
    const bindingKappa = await keep(binding);
    return { kappa, binding, bindingKappa, answer, from: "network", requests: counter.requests };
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
      if (bytes !== null) return { kappa: before.binding.subject.kappa, ...before, answer: before.binding.evidence.answer, from: "store", requests: 0 };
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
    const bytes = await bytesOf(parts.url, counter);
    const kappa = labelOf(bytes);
    const checks = [];
    let digest = "none";
    if (parts.kind === "pinned") {
      const mine = await sha256Of(bytes);
      digest = mine === parts.digest.hex ? "matched" : "differs";
      if (digest === "matched") checks.push({ algorithm: "sha256", digest: mine, from: "name" });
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

  return Object.freeze({ bind, lookUp, bindingsOf, bindTarball, read: kernel.read, kernel });
}
