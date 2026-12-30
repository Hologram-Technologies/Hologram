// Collects the compatibility corpus: every app in the Prism registry's index.
// The index is the one corpus.json pins by SHA-256, so a run's corpus is in its tree and a registry change cannot
// change what a pull request tests; moving the pin is a pull request. Each name, the index and every holo the index
// names, is fetched through the admission kernel from corpus.json's sources in order, then a holo's own URL: bytes
// that do not re-derive to the name are skipped and named, never kept, and a source that does not hold a name is
// passed over. The first source is the kept copy (corpus/, which CI restores), so a run does not depend on one host
// being up; each name's trail says which source answered what. Writes the index under its path in corpus/,
// corpus/holos/<sha256>.holo and corpus/manifest.json.
// The corpus is other people's published bytes: it is data, never imported.
//
//   node collect.mjs [corpus.json]   the corpus beside that file; corpus.json beside this script by default
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openKernels } from "./kernel.mjs";
import { fetchByName } from "./open.mjs";

const at = (path) => fileURLToPath(new URL(path, import.meta.url)); if (+process.versions.node.split(".")[0] < 22) { console.error(`Node.js 22 or later is needed to collect the corpus; this is Node.js ${process.versions.node}.`); process.exit(1); }
const [, , file = at("./corpus.json")] = process.argv;
const here = (path) => resolve(dirname(resolve(file)), path);
const get = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
};
// A source is a URL, fetched, or a path beside corpus.json, read.
const fetchBytes = async (source) => (/^https:\/\//.test(source) ? get(source) : new Uint8Array(await readFile(here(source))));
const said = ({ trail = [] }) => trail.map((t) => `${t.source} ${t.answer}`).join(", ");

const corpus = JSON.parse(await readFile(resolve(file), "utf8"));
const pinned = JSON.parse(await readFile(at("./kernels/kernel.json"), "utf8"));
const kernels = await openKernels({ holoBytes: new Uint8Array(await readFile(at(`./${pinned.holo}`))), pin: pinned.blake3, sha256: pinned.sha256 ?? null });
const sources = (key, ...own) => [...corpus.sources.map((s) => s + key), ...own];
// Which source served a name: the trail has one answer per source asked, in order, and the last is the one taken.
const servedBy = ({ trail }) => [...corpus.sources, "its own URL"][trail.length - 1];

const index = await fetchByName(`sha256:${corpus.index.sha256}`, sources(corpus.index.path), kernels, { stage: "import", fetchBytes }).catch((error) => { console.error(`${error.message}. Next: pin in corpus.json an index the registry still serves (keep the SHA-256 check), or restore corpus/${corpus.index.path} from a copy that holds those bytes. Trail: ${said(error)}`); process.exit(1); });
console.log(`index ${corpus.index.sha256.slice(0, 12)}: ${said(index)}`);
await mkdir(dirname(here(`corpus/${corpus.index.path}`)), { recursive: true });
await writeFile(here(`corpus/${corpus.index.path}`), index.bytes);
const served = [servedBy(index)];

await mkdir(here("corpus/holos"), { recursive: true });
const apps = [];
for (const app of JSON.parse(new TextDecoder().decode(index.bytes)).apps) {
  const entry = { name: app.name, live: app.live, repository: app.repository, url: app.holo?.url ?? null, sha256: app.holo?.sha256 ?? null, bytes: app.holo?.bytes ?? null, fingerprint: app.fingerprint ?? null, examples: app.examples ?? null, key: null, collected: false, reason: null };
  try {
    if (!/^[0-9a-f]{64}$/.test(entry.sha256 ?? "") || !/^https:\/\//.test(entry.url ?? "")) throw Object.assign(new Error("the index gives no holo URL and SHA-256"), { code: "index.entry" });
    const admitted = await fetchByName(`sha256:${entry.sha256}`, sources(`holos/${entry.sha256}.holo`, entry.url), kernels, { stage: "import", fetchBytes });
    await writeFile(here(`corpus/holos/${entry.sha256}.holo`), admitted.bytes);
    Object.assign(entry, { key: admitted.key, collected: true, bytes: admitted.bytes.length });
    served.push(servedBy(admitted));
    console.log(`kept    ${entry.name}: ${said(admitted)}`);
  } catch (error) {
    entry.reason = error.code ?? error.message;
    console.log(`skipped ${entry.name}: ${entry.reason}; ${said(error)}`);
  }
  apps.push(entry);
}
await writeFile(here("corpus/manifest.json"), JSON.stringify({ registry: corpus.sources, index: corpus.index.sha256, collected: new Date().toISOString().slice(0, 10), apps }, null, 1) + "\n");
const by = Object.entries(Object.groupBy(served, (s) => s)).map(([s, n]) => `${s} ${n.length}`).join(", ");
console.log(`${apps.filter((a) => a.collected).length} of ${apps.length} kept, index ${corpus.index.sha256.slice(0, 12)}; served by ${by}`);
