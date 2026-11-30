// A kappa-registry (UOR-Foundation/kappa-registry) as a remote for the shell's store: push an object (a manifest
// and every blob it names) by its BLAKE3 labels, and pull one back, every byte hashed again on arrival.
//
// It follows what docs/WEBCONTAINERS-PARITY.md ("Content addressing") found the registry needs of a client:
//   - every blob is pushed under its `blake3:` label (a monolithic PUT to /v2/{ns}/blobs/<label>), so a BLAKE3 read
//     finds it; the registry adds its own `sha256:` alias;
//   - a manifest is put by its BLAKE3 label with the tag in the same request (/v2/{ns}/manifests/<label>?tag=<t>),
//     as a put by tag alone is addressed by SHA-256;
//   - the manifest's blobs are pinned (/v2/{ns}/gc/pin), so a sweep keeps what this object reaches;
//   - a tag starting with `_` is refused here (kappa hides it and does not reconcile it).
// Nothing read is trusted: a blob whose bytes do not hash to the label asked for is refused (kappa.mismatch),
// whoever served it. A refusal by the registry is kappa.remote, with its status and OCI error code.
import { labelOf } from "./store.mjs";

const LABEL = /^blake3:[0-9a-f]{64}$/;
const refuse = (code, message, more = {}) => { throw Object.assign(new Error(message), { code, ...more }); };
const dec = new TextDecoder();

/** The registry at `base` (an origin, e.g. http://127.0.0.1:5000), namespace `namespace`. */
export function kappaRemote(base, namespace, { fetch: f = globalThis.fetch.bind(globalThis) } = {}) {
  if (!/^[a-z0-9]+(?:[._-][a-z0-9]+)*(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)*$/.test(namespace)) refuse("kappa.namespace", `${namespace} is not a namespace`);
  const at = (path) => new URL(`/v2/${namespace}/${path}`, base).href;
  const label = (value) => { if (!LABEL.test(value)) refuse("store.label", `${value} is not a BLAKE3 κ-label`); return value; };
  async function failed(response, what) {
    let detail = "";
    try { const body = await response.json(); detail = body?.errors?.[0]?.code ?? body?.error ?? ""; } catch { /* no body */ }
    refuse("kappa.remote", `${what}: the registry answered ${response.status}${detail ? ` ${detail}` : ""}`, { status: response.status, detail });
  }
  const verified = (bytes, expected) => {
    const got = labelOf(bytes);
    if (got !== expected) refuse("kappa.mismatch", `the registry served ${got} for ${expected}; refused`);
    return bytes;
  };

  const remote = {
    base, namespace,
    async hasBlob(value) {
      const response = await f(at(`blobs/${label(value)}`), { method: "HEAD" });
      if (response.status === 404) return false;
      if (!response.ok) await failed(response, `HEAD ${value}`);
      return true;
    },
    async getBlob(value) {
      const response = await f(at(`blobs/${label(value)}`));
      if (response.status === 404) return null;
      if (!response.ok) await failed(response, `GET ${value}`);
      return verified(new Uint8Array(await response.arrayBuffer()), value);
    },
    /** Pushes bytes under their label unless the registry has them. Returns { label, pushed }. */
    async putBlob(bytes, { contentType = "application/octet-stream" } = {}) {
      const value = labelOf(bytes);
      if (await remote.hasBlob(value)) return { label: value, pushed: false };
      const response = await f(at(`blobs/${value}`), { method: "PUT", headers: { "content-type": contentType }, body: bytes });
      if (!response.ok) await failed(response, `PUT ${value}`);
      return { label: value, pushed: true };
    },
    /** Puts a manifest by its BLAKE3 label, tagged `tag` in the same request. */
    async putManifest(bytes, tag, { mediaType } = {}) {
      if (tag !== undefined && (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(tag))) refuse("kappa.tag", `${tag} is not a tag this client pushes (a tag starting with "_" is hidden by kappa)`);
      const value = labelOf(bytes);
      mediaType ??= JSON.parse(dec.decode(bytes)).mediaType;
      const response = await f(at(`manifests/${value}${tag === undefined ? "" : `?tag=${encodeURIComponent(tag)}`}`), { method: "PUT", headers: { "content-type": mediaType }, body: bytes });
      if (!response.ok) await failed(response, `PUT manifest ${value}`);
      return value;
    },
    /** A manifest's bytes by label (verified) or by tag (verified against the label the registry names, if it names one). */
    async getManifest(reference, { accept = "application/vnd.oci.image.manifest.v1+json" } = {}) {
      const response = await f(at(`manifests/${reference}`), { headers: { accept } });
      if (response.status === 404) return null;
      if (!response.ok) await failed(response, `GET manifest ${reference}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (LABEL.test(reference)) verified(bytes, reference);
      return { bytes, label: labelOf(bytes), digest: response.headers.get("docker-content-digest") };
    },
    async tags() {
      const response = await f(at("tags/list"));
      if (response.status === 404) return [];
      if (!response.ok) await failed(response, "GET tags");
      return (await response.json()).tags ?? [];
    },
    async pin(value) {
      const response = await f(at("gc/pin"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kappa: label(value) }) });
      if (!response.ok) await failed(response, `pin ${value}`);
    },
    async sweep() {
      const response = await f(at("gc/sweep"), { method: "POST" });
      if (!response.ok) await failed(response, "sweep");
      return response.json().catch(() => ({}));
    },
  };
  return Object.freeze(remote);
}

const labelsOf = (manifest) => [manifest.config.digest, ...manifest.layers.map((layer) => layer.digest)];

/**
 * Pushes the object `manifestLabel` names in `store` (manifest, config, every layer) to `remote` as `tag`, its blobs
 * pinned. Returns { manifest, blobs, pushed }.
 */
export async function pushObject(store, remote, manifestLabel, tag) {
  const manifestBytes = await store.getBlob(manifestLabel);
  if (manifestBytes === null) refuse("store.missing", `${manifestLabel} is not in the store`);
  const manifest = JSON.parse(dec.decode(manifestBytes));
  let pushed = 0;
  const blobs = [...new Set(labelsOf(manifest))];
  for (const value of blobs) {
    const bytes = await store.getBlob(value);
    if (bytes === null) refuse("store.missing", `a blob of ${manifestLabel} is not in the store`);
    if ((await remote.putBlob(bytes)).pushed) pushed += 1;
  }
  const put = await remote.putManifest(manifestBytes, tag);
  if (put !== manifestLabel) refuse("kappa.mismatch", `the manifest went up as ${put}, not ${manifestLabel}`);
  for (const value of blobs) await remote.pin(value);
  await remote.pin(manifestLabel);
  return { manifest: manifestLabel, blobs: blobs.length, pushed };
}

/**
 * Pulls the object `reference` (a tag or a label) from `remote` into `store`, every blob verified, and returns its
 * manifest's label. With `tag: [repository, name]` the store's own tag is pointed at it.
 */
export async function pullObject(remote, store, reference, { tag } = {}) {
  const got = await remote.getManifest(reference);
  if (got === null) refuse("store.missing", `${reference} is not in ${remote.namespace}`);
  let manifest;
  try { manifest = JSON.parse(dec.decode(got.bytes)); } catch { refuse("kappa.manifest", `${reference} is not a manifest`); }
  if (manifest?.schemaVersion !== 2 || !LABEL.test(manifest.config?.digest ?? "") || !Array.isArray(manifest.layers) || !manifest.layers.every((layer) => LABEL.test(layer?.digest ?? ""))) {
    refuse("kappa.manifest", `${reference} is not a manifest named by BLAKE3 labels`);
  }
  for (const value of new Set(labelsOf(manifest))) {
    if (await store.hasBlob(value)) continue;
    const bytes = await remote.getBlob(value);
    if (bytes === null) refuse("store.missing", `a blob of ${reference} is not in ${remote.namespace}`);
    await store.putBlob(bytes);
  }
  await store.putBlob(got.bytes);
  if (tag) await store.setTag(tag[0], tag[1], got.label);
  return got.label;
}
