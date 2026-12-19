// Hologram's own model, as a project (docs/SELF-EDIT-STRESS.md): what of the repository is the model, and how the
// site names it. Hologram is written as LexLean models, so building Hologram inside Hologram begins with those models
// open as a project. The site publishes them by content: self/index.json lists each file's path with the BLAKE3 label
// and size of its bytes, and self/kappa/<hex> holds each distinct file once (self.mjs writes both from git). A page
// that opens Hologram itself fetches the index and each label it names from its own origin, and holds every file to
// its label: nothing is taken on the index's word but which label a path has. No other host is asked.
// Shared by the page (agents.mjs) and the Node script that publishes (self.mjs), so both name the same files.

/** The repository, for a site that publishes no index (a build without self.mjs): read from GitHub instead (github.mjs). */
export const SELF = Object.freeze({
  repository: "Hologram-Technologies/holospace", ref: "main", name: "hologram",
  // The launch kernel's project and every LexLean project of the repository. The shell's own code and its built files
  // (97 MB) are not the model, and are not read.
  folders: Object.freeze(["model/foundation/sandbox", "model/foundation/interface", "model/foundation/agent", "model/compute/workspace", "model/compute/runtime", "model/foundation/voice", "model/network/networking", "model/network/fleet", "model/network/names", "model/foundation/ui-kit"]),
  files: Object.freeze(["AGENTS.md", "README.md"]),
});
export const SELF_SCHEMA = "holospace/self/1";
export const SELF_INDEX = "./self/index.json";
export const SELF_MOST = 4 << 20;

/** Whether a path of the repository, of this size, is part of Hologram's model. */
export const selfKeep = (path, size) => size <= SELF_MOST && (SELF.files.includes(path) || SELF.folders.some((dir) => path.startsWith(`${dir}/`)));

const LABEL = /^blake3:[0-9a-f]{64}$/;
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };

/**
 * Hologram's model from the site's own index: { commit, files: [[path, bytes]], fetched, distinct, ms }, or null where
 * the site publishes none. `labelOf(bytes)` is the store's own. Each distinct label is fetched once, `concurrency` at
 * a time, and its bytes must be that label and that size, or the whole read is refused (self.integrity).
 */
export async function readSelf({ labelOf, base = SELF_INDEX, fetch: get = globalThis.fetch.bind(globalThis), concurrency = 16 }) {
  const started = Date.now();
  const response = await get(base, { cache: "no-cache" }).catch(() => null);
  if (!response?.ok) return null;
  const index = await response.json().catch(() => null);
  if (index?.schema !== SELF_SCHEMA || typeof index.files !== "object" || index.files === null) return null;
  const wanted = new Map(); // label -> size
  for (const [path, entry] of Object.entries(index.files)) {
    const [label, size] = Array.isArray(entry) ? entry : [];
    if (path.split("/").some((part) => part === "" || part === "." || part === "..") || !LABEL.test(label ?? "") || !Number.isSafeInteger(size) || !selfKeep(path, size)) refuse("self.index", `the site's index of Hologram's model names ${JSON.stringify(path)}, which is not a file of the model`);
    wanted.set(label, size);
  }
  const held = new Map();
  const labels = [...wanted.keys()];
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, labels.length)) }, async () => {
    while (next < labels.length) {
      const label = labels[next++];
      const answer = await get(new URL(`kappa/${label.slice("blake3:".length)}`, new URL(base, globalThis.location?.href ?? "http://localhost/")).href);
      if (!answer.ok) refuse("self.missing", `the site does not hold ${label} of Hologram's model (${answer.status})`);
      const bytes = new Uint8Array(await answer.arrayBuffer());
      if (bytes.length !== wanted.get(label) || labelOf(bytes) !== label) refuse("self.integrity", `bytes the site gave for ${label} are not that label`);
      held.set(label, bytes);
    }
  }));
  const files = Object.entries(index.files).map(([path, [label]]) => [path, held.get(label)]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return { commit: typeof index.commit === "string" ? index.commit : null, files, fetched: labels.length, distinct: labels.length, ms: Date.now() - started };
}
