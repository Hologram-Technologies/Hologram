// Audit a Prism app (docs/CURSOR-PARITY.md 3.11): what prism-code's inspect, vectors and verify say of a holo, all
// read in this page, and the proof record re-proved here by Lean's kernel. The audit is a κ object kept beside the holo
// in the store, found again by the holo's label (tag `holospace/audit/<hex>`), so an audit is never repeated for the
// same bytes and never stands for other bytes. Each thing found wrong is a finding in it; an app with none is clean.
//
// The vendored prism-code reader (vendor/prism-code, browser-safe) gives inspect and the attestation section; the
// holospace's own open gives the verdict, the vectors replayed and the re-proof. A Sigstore signature on an
// attestation is not checked in a page (prism-code's verify-attestation needs Node's sigstore packages): the audit
// says so for each signed bundle rather than calling it checked.
import { inspect, readAttestations } from "./vendor/prism-code/src/index.mjs";
import { labelOf } from "./store.mjs";

export const AUDIT_SCHEMA = "holospace/audit/1";
export const AUDIT_TAG = "holospace/audit";
const enc = new TextEncoder();
const dec = new TextDecoder();

/** Canonical JSON (sorted keys): the same audit is the same bytes, so the same κ. */
const canonical = (v) => Array.isArray(v) ? `[${v.map(canonical).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}` : JSON.stringify(v ?? null);

/**
 * Audit `bytes` (a holo). `open(bytes, { prove })` is the holospace's judgement (holospace.mjs open). With `store`, the
 * audit is kept there and tagged by the holo's label, and an audit already kept for these bytes is given back as it was
 * (`kept: true`). Gives { label, audit, kept }: `audit.clean` is true only when nothing was found.
 */
export async function auditHolo(bytes, { open, store = null } = {}) {
  const holo = labelOf(bytes);
  if (store) {
    const found = await store.getTag(AUDIT_TAG, holo.slice(7)).catch(() => null);
    if (found) return { label: found, audit: JSON.parse(dec.decode(await store.getBlob(found))), kept: true };
  }
  const findings = [];
  const find = (code, message) => findings.push({ code, message });
  let inspection = null;
  try { inspection = await inspect(bytes); } catch (error) { find("inspect.refused", `inspect refused the archive: ${error?.message ?? error}`); }
  const integrity = inspection?.verification ?? {};
  for (const [check, ok] of Object.entries(integrity)) if (ok !== true) find(`integrity.${check}`, `the archive's ${check.replace(/_/g, " ")} do not check`);
  let bundles = [];
  try { bundles = inspection ? readAttestations(bytes) : []; } catch (error) { find("attestations.unreadable", `the attestation section does not read: ${error?.message ?? error}`); }
  const attestations = bundles.map((b) => {
    if (b.resolved !== true) find("attestations.subjects", `attestation ${b.index} names subjects that are not blobs of this holo`);
    if (b.signed) find("attestations.signature-unchecked", `attestation ${b.index} (${b.predicateType}) is signed; its Sigstore signature is not checked in a page: run prism-code verify-attestation`);
    return { index: b.index, predicateType: b.predicateType ?? null, signed: b.signed === true, subjects: (b.subjects ?? []).map((s) => ({ name: s.name, blob: s.blob ?? null })), resolved: b.resolved === true };
  });
  const opened = await open(bytes, { prove: true });
  const facts = opened.facts ?? {};
  if (opened.verdict !== "verified") find("verdict", `the launch verdict is ${opened.verdict}`);
  for (const [fact, good] of [["seal", "intact"], ["members", "match"]]) if (facts[fact] !== undefined && facts[fact] !== good) find(`facts.${fact}`, `${fact} is ${facts[fact]}`);
  const replay = opened.replay ?? null;
  if (replay && replay.passed !== replay.total) find("vectors.failed", `${replay.total - replay.passed} of ${replay.total} acceptance vectors answer otherwise than the model states`);
  if (opened.reproved && opened.reproved.passed === false) find("proof.refused", `the proof record is not proved here: ${opened.reproved.reason ?? "refused"}`);
  if (!opened.reproved) find("proof.unchecked", "the proof record was not re-proved: this holospace has no Lean kernel");
  const audit = {
    schema: AUDIT_SCHEMA, holo, name: inspection?.name ?? opened.name ?? null, size: bytes.length,
    format: inspection ? { physical: inspection.physical_version, sha256: inspection.digest?.sha256 ?? null } : null,
    sections: (inspection?.sections ?? []).map((s) => ({ role: s.role, length: s.length, label: s.label ?? null })),
    world: inspection?.world ? { contract: inspection.world.contract, pure: inspection.world.pure === true, effects: inspection.world.effects ?? [] } : null,
    integrity, attestations,
    verdict: opened.verdict, proved: opened.proved === true, theorems: opened.reproved?.theorems?.length ?? 0,
    vectors: replay ? { passed: replay.passed, total: replay.total } : null,
    findings, clean: findings.length === 0,
  };
  if (!store) return { label: null, audit, kept: false };
  const { label } = await store.putBlob(enc.encode(canonical(audit)));
  await store.setTag(AUDIT_TAG, holo.slice(7), label);
  return { label, audit, kept: false };
}
