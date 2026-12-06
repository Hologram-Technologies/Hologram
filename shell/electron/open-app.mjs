// An Electron app opened by its κ alone: gethologram.ai/run.html#blake3:<hex>.
//
// The app is a folder manifest in the store (host.mjs's storeApp: one blob per file, by BLAKE3). If this browser does
// not hold it, it is pulled from the Prism registry (registry.uor.foundation, a kappa-registry that any origin may
// read) by kappa-remote.mjs's pullObject: the manifest and each blob it names, every byte hashed again on arrival, so
// where the bytes came from never matters, only that they are the label. Blobs already held are not fetched: a second
// visit, or a new version that shares files, costs only what changed. Then the app is launched (launchElectron).
import { kappaRemote, pullObject } from "../kappa-remote.mjs";
import { launchElectron } from "./host.mjs";

/** Where apps are pulled from when the browser does not hold them: the Prism registry. */
export const REGISTRY = "https://registry.uor.foundation";
/** The registry's namespace for Hologram's Electron-format apps. */
export const NAMESPACE = "hologram/apps";
const LABEL = /^blake3:[0-9a-f]{64}$/;

/** The κ a link names (run.html#blake3:<hex>), or null. */
export function labelOfLink(hash) {
  const value = decodeURIComponent(String(hash ?? "").replace(/^#/, ""));
  return LABEL.test(value) ? value : null;
}

/**
 * The app `label` from `store`, pulled from `registry`/`namespace` first when the store lacks it, then launched with
 * `launch` (launchElectron's options). Gives { run, pulled, ms }: `pulled` false when every byte was already held.
 */
export async function openByLabel({ label, store, registry = REGISTRY, namespace = NAMESPACE, fetch: f = globalThis.fetch.bind(globalThis), ...launch }) {
  if (!LABEL.test(label ?? "")) throw Object.assign(new Error(`${JSON.stringify(label)} is not a BLAKE3 κ-label`), { code: "store.label" });
  const started = performance.now();
  const pulled = !(await store.hasBlob(label));
  if (pulled) await pullObject(kappaRemote(registry, namespace, { fetch: f }), store, label);
  const run = await launchElectron({ store, label, ...launch });
  return { run, pulled, ms: performance.now() - started };
}
