// The LexLean module identities of every pinned kernel (lexlean-labels.mjs): each holo kernel.json pins is read, held to
// its pin, and its snapshot's modules labelled. `node kernel-modules.mjs` writes kernel-modules.json,
// derived and never committed (.gitignore); test/lexlean-labels.test.mjs derives it twice and refuses a committed copy. Nothing here is
// loaded by a page, and it stays out of kernels/, which the service worker keeps whole: the labels are a record of
// the pinned kernels, not a step in opening one.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parseArchive } from "./vendor/prism-code/src/archive.mjs";
import { LINKED, MAPPING, labelsOf } from "./lexlean-labels.mjs";

const HERE = new URL("./", import.meta.url);

/** Every pinned kernel's modules and their labels: { mapping, linked, kernels: [{ name, holo, blake3, spec, modules }] }. */
export async function kernelModules(pins) {
  const entries = [{ name: "launch", ...pins }, ...(pins.onDemand ?? [])];
  const kernels = [];
  for (const pin of entries) {
    const parsed = parseArchive(await readFile(new URL(pin.holo, HERE)));
    if (parsed.kappa !== pin.blake3) throw new Error(`${pin.holo} is ${parsed.kappa}, and kernel.json pins ${pin.blake3}`);
    const section = parsed.sections.find((s) => s.kind === "snapshot");
    if (!section) throw new Error(`${pin.holo} carries no snapshot, so its modules cannot be labelled`);
    const snapshot = JSON.parse(new TextDecoder().decode(section.body));
    const specs = [...new Set(snapshot.modules.map((m) => m.semantic.spec))];
    kernels.push({ name: pin.name, holo: pin.holo, blake3: pin.blake3, spec: specs.join(" "), modules: labelsOf(snapshot) });
  }
  return { mapping: MAPPING, linked: LINKED, kernels };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const pins = JSON.parse(await readFile(new URL("kernels/kernel.json", HERE), "utf8"));
  const out = await kernelModules(pins);
  await writeFile(new URL("kernel-modules.json", HERE), `${JSON.stringify(out, null, 1)}\n`);
  console.log(out.kernels.map((k) => `${k.name}: ${k.modules.length} modules (${k.spec})`).join("\n"));
}
