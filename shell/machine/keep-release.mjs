// Copies the released machines a test runs into this site's machine/dist/kappa/, the last place the page asks for a
// machine's objects (after machine/sources.json's gateways). Each object is kept in machine/release-kept/ too, which
// CI keeps between runs (actions/cache, keyed by machine/sources.json), so a gateway that throttles costs the page a
// wait, not the machine.
//
//   node machine/keep-release.mjs [id ...]      (every machine the catalog offers when none is named)
//
// The catalog is machine/sources.json's release; each id's record and every object it names are fetched (any
// gateway the sources list, retried; build-x64.mjs's fetchPinned) and each is held to its BLAKE3 label.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { blake3Hex } from "../vendor/prism-code/src/blake3.mjs";
import { fetchPinned } from "./build-x64.mjs";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const LABEL = /blake3:[0-9a-f]{64}/g;
const sources = JSON.parse(await readFile(at("./sources.json"), "utf8"));
const source = sources.sources[0];
await mkdir(at("./dist/kappa"), { recursive: true });
// KEPT=0: no second copy (a local run, where machine/dist/kappa is enough).
const second = process.env.KEPT !== "0";
if (second) await mkdir(at("./release-kept"), { recursive: true });

/** An object by its label: kept already (and checked again), or fetched and checked; then in both folders. */
async function object(label) {
  const hex = label.slice(7);
  const holds = (bytes) => bytes && `blake3:${blake3Hex(new Uint8Array(bytes))}` === label;
  let bytes = second ? await readFile(at(`./release-kept/${hex}`)).catch(() => null) : null;
  if (!holds(bytes)) bytes = await readFile(at(`./dist/kappa/${hex}`)).catch(() => null);
  if (!holds(bytes)) {
    bytes = await fetchPinned(new URL(hex, source).href);
    if (!holds(bytes)) throw new Error(`${label} came back as other bytes`);
  }
  if (second) await writeFile(at(`./release-kept/${hex}`), bytes);
  await writeFile(at(`./dist/kappa/${hex}`), bytes);
  return bytes;
}

const catalog = JSON.parse((await object(sources.release.catalog)).toString("utf8"));
let total = 0;
// Every machine the catalog offers when no id is named.
const ids = process.argv.slice(2).length ? process.argv.slice(2) : catalog.machines.map((m) => m.id);
for (const id of ids) {
  const entry = catalog.machines.find((m) => m.id === id);
  if (!entry) throw new Error(`the release's catalog offers no ${id}`);
  const record = (await object(entry.machine)).toString("utf8");
  // The compiled code's `wasm` and `indexRaw` are the labels of its parts unpacked: only their gzipped forms
  // (`module`, `index`) are published, and the page holds what it unpacks to these.
  // The whole packed snapshot (`snapshot.packed`) is left out of a release (release.mjs): a page resumes the
  // machine by name instead. The mirror's packages are kept too, for the test's `apk add`.
  const { compiled, snapshot, mirror } = JSON.parse(record);
  const unpacked = new Set([compiled?.wasm, compiled?.indexRaw, snapshot?.packed].filter(Boolean));
  const labels = [...new Set(record.match(LABEL))].filter((label) => !unpacked.has(label));
  if (mirror) labels.push(...new Set((await object(mirror)).toString("utf8").match(LABEL)));
  for (const label of new Set(labels)) total += (await object(label)).length;
  console.log(`${id}: its record and ${labels.length} objects kept in machine/dist/kappa`);
}
console.log(`${(total / 1e6).toFixed(1)} MB in all`);
