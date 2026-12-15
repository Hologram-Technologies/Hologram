// The guest GPU device stays off in the app: this fails the build if hologram-hv's feature `gpu3d` could be on.
//
// Why. That feature links a renderer that reads a guest's commands inside the engine's own process, unconfined. It
// is off by default in hologram-compute; here it must stay off by a check, not by habit, until the renderer runs
// confined in a process of its own and the owner says the app may have it.
//
// What is checked, of the repository as it stands:
//   1. src-tauri/Cargo.toml names `gpu3d` nowhere outside a comment (not as a feature of hologram-hv, not forwarded
//      by a feature of the app's own);
//   2. no workflow that builds the app passes `--all-features` or names `gpu3d` outside a comment;
//   3. with --resolved: in the build cargo resolves (`cargo metadata`, the lockfile as it is), hologram-hv's
//      features do not include `gpu3d`. This is the one that sees a feature turned on by another crate.
// Run from anywhere: node hosts/desktop/gpu3d-off.mjs [--resolved]. Exit 1 and one line a finding when it fails.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FEATURE = "gpu3d";
// A line without its comment, and without this check's own file name, which a workflow names to run it.
const uncommented = (text) => text.split(/\r?\n/).map((line, i) => [i + 1, line.replace(/(^|\s)#.*$/, "").replaceAll("gpu3d-off", "")]);

/** Findings in a Cargo.toml's text: each line outside a comment that names the feature. */
export function inManifest(text, name = "Cargo.toml") {
  return uncommented(text).filter(([, line]) => line.includes(FEATURE)).map(([n]) => `${name}:${n} names ${FEATURE}`);
}

/** Findings in a workflow's text, for one that builds the app: `--all-features`, or the feature by name. */
export function inWorkflow(text, name) {
  if (!/cargo-tauri|desktop-tauri|hosts\/desktop|cargo tauri/.test(text)) return [];
  return uncommented(text).flatMap(([n, line]) => [
    ...(line.includes("--all-features") ? [`${name}:${n} builds with --all-features, which turns ${FEATURE} on`] : []),
    ...(line.includes(FEATURE) ? [`${name}:${n} names ${FEATURE}`] : []),
  ]);
}

/** Findings in `cargo metadata`'s answer: a resolved hologram-hv whose features include the feature. */
export function inResolved(metadata) {
  const ids = new Set((metadata.packages ?? []).filter((p) => p.name === "hologram-hv").map((p) => p.id));
  return (metadata.resolve?.nodes ?? []).filter((n) => ids.has(n.id) && (n.features ?? []).includes(FEATURE)).map((n) => `the resolved build has hologram-hv with ${FEATURE} on (${n.id})`);
}

function main() {
  const here = dirname(fileURLToPath(import.meta.url)), root = join(here, "..", "..");
  const manifest = join(here, "src-tauri", "Cargo.toml");
  const found = [...inManifest(readFileSync(manifest, "utf8"), "hosts/desktop/src-tauri/Cargo.toml")];
  const flows = join(root, ".github", "workflows");
  for (const file of readdirSync(flows).filter((f) => /\.ya?ml$/.test(f)).sort()) found.push(...inWorkflow(readFileSync(join(flows, file), "utf8"), `.github/workflows/${file}`));
  if (process.argv.includes("--resolved")) {
    const out = execFileSync("cargo", ["metadata", "--format-version", "1", "--locked", "--manifest-path", manifest], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
    const metadata = JSON.parse(out);
    if (!(metadata.packages ?? []).some((p) => p.name === "hologram-hv")) found.push("cargo metadata lists no hologram-hv: the check cannot see what it is for");
    found.push(...inResolved(metadata));
  }
  if (found.length) { for (const line of found) console.error(line); process.exit(1); }
  console.log(`${FEATURE} is off: not named in the app's manifest, not turned on by a workflow${process.argv.includes("--resolved") ? ", not in the resolved build" : ""}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
