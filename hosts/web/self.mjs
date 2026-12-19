// Publishes Hologram's own model by content (self-source.mjs): self/index.json and self/kappa/<hex>, from the files
// git holds at HEAD, so what is published is what the commit is, whatever the checkout's line endings are.
//
//   node self.mjs           write self/
//   node self.mjs --check   exit 1 when self/ is not what HEAD's model gives
//
// Derived: never edited, not committed (hosts/web/.gitignore). Where there is no git (an unpacked archive), nothing is
// written and the page reads the model from the repository instead.
import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { labelOf } from "./store.mjs";
import { SELF_SCHEMA, selfKeep } from "./self-source.mjs";

const repo = fileURLToPath(new URL("../", import.meta.url));
const out = new URL("./self/", import.meta.url);
const git = (args, options = {}) => execFileSync("git", args, { cwd: repo, maxBuffer: 1 << 28, ...options });

/** { index, blobs: Map(hex -> bytes) } of HEAD's model, or null where this is not a git checkout. */
export function selfOf() {
  let commit, listing;
  try { commit = git(["rev-parse", "HEAD"], { encoding: "utf8" }).trim(); listing = git(["ls-tree", "-r", "-l", "-z", "HEAD"], { encoding: "utf8" }); } catch { return null; }
  const files = {}, blobs = new Map(), byId = new Map();
  const kept = listing.split("\0").filter(Boolean).map((line) => { const [meta, path] = line.split("\t"); const [mode, type, id, size] = meta.split(/\s+/); return { path, mode, type, id, size: Number(size) }; })
    .filter((entry) => entry.type === "blob" && entry.mode !== "120000" && selfKeep(entry.path, entry.size));
  // Every distinct object in one run of git: "<id> blob <size>", a line end, its bytes, a line end.
  const ids = [...new Set(kept.map((entry) => entry.id))];
  const batch = git(["cat-file", "--batch"], { input: `${ids.join("\n")}\n` });
  let at = 0;
  for (const id of ids) {
    const end = batch.indexOf(10, at);
    const [named, type, size] = batch.subarray(at, end).toString("latin1").split(" ");
    if (named !== id || type !== "blob") throw new Error(`git did not give ${id}`);
    const bytes = new Uint8Array(batch.subarray(end + 1, end + 1 + Number(size)));
    at = end + 1 + Number(size) + 1;
    const label = labelOf(bytes);
    byId.set(id, label);
    blobs.set(label.slice("blake3:".length), bytes);
  }
  for (const entry of kept) files[entry.path] = [byId.get(entry.id), entry.size];
  return { index: { schema: SELF_SCHEMA, commit, files: Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1))) }, blobs };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const made = selfOf();
  if (made === null) { console.log("self/: not a git checkout, so Hologram's model is not published by this build"); process.exit(0); }
  const text = `${JSON.stringify(made.index)}\n`;
  if (process.argv.includes("--check")) {
    const have = await readFile(new URL("index.json", out), "utf8").catch(() => "");
    const held = new Set(await readdir(new URL("kappa/", out)).catch(() => []));
    if (have !== text || [...made.blobs.keys()].some((hex) => !held.has(hex))) { console.error("self/ is not HEAD's model: run node self.mjs"); process.exit(1); }
    console.log("self/ is HEAD's model");
  } else {
    await rm(out, { recursive: true, force: true });
    await mkdir(new URL("kappa/", out), { recursive: true });
    for (const [hex, bytes] of made.blobs) await writeFile(new URL(`kappa/${hex}`, out), bytes);
    await writeFile(new URL("index.json", out), text);
    const bytes = [...made.blobs.values()].reduce((n, b) => n + b.length, 0);
    console.log(`self/: ${Object.keys(made.index.files).length} files of Hologram's model at ${made.index.commit.slice(0, 7)}, ${made.blobs.size} distinct, ${bytes} bytes`);
  }
}
