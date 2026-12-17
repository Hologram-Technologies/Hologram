// The pinned toolchain's files for the tests, kept in test/.toolchain/kappa/<hex of each label>: fetched once from the
// IDE's κ folder by label, then read from disk. What the shell keeps itself (toolchain/listing.json, toolchain/kappa/)
// is read where it is. Nothing here is trusted: openToolchain holds every file to its label as it would the site's,
// so a file changed on disk is refused there.
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { TOOLCHAIN } from "../toolchain-pin.mjs";
import { labelOf } from "../store.mjs";

export const MIRROR = new URL("./.toolchain/", import.meta.url);
const hexOf = (url) => /([0-9a-f]{64})$/.exec(String(url))?.[1] ?? null;

// Test files run side by side and share this folder, so a file is written under a name of its own and then renamed: one
// that can be read here is whole. A rename refused because another test is reading the same file leaves that file.
async function keep(file, bytes) {
  const part = new URL(`${file.href}.${randomUUID()}.part`);
  await mkdir(new URL("./", file), { recursive: true });
  await writeFile(part, bytes);
  await rename(part, file).catch(() => rm(part, { force: true }));
}

// The source's bytes, asked for again after 1 s and then 3 s when it cannot answer (a 5xx, no answer, or an empty one where
// the empty file was not asked for). Any other answer stands.
async function asked(source, hex) {
  for (const wait of [1000, 3000, null]) {
    let why;
    try {
      const response = await fetch(source), bytes = new Uint8Array(await response.arrayBuffer());
      if (response.ok && (bytes.length > 0 || labelOf(bytes) === `blake3:${hex}`)) return bytes;
      why = Object.assign(new Error(`${source} answered ${response.status}${response.ok ? " with no bytes" : ""}`), { code: "toolchain.fetch" });
      if (!response.ok && response.status < 500) throw Object.assign(why, { stands: true });
    } catch (error) { why = error; }
    if (wait === null || why.stands) throw why;
    await new Promise((done) => setTimeout(done, wait));
  }
}

/** (url) -> bytes: a file beside the shell as it is; a file of the κ folder from the mirror, else from the source, kept once it is its label. */
export async function mirrored(url) {
  if (String(url).startsWith("file:")) return new Uint8Array(await readFile(new URL(String(url))));
  const hex = hexOf(url);
  if (hex === null) throw Object.assign(new Error(`${url} names no label`), { code: "toolchain.fetch" });
  const file = new URL(`kappa/${hex}`, MIRROR);
  try { return new Uint8Array(await readFile(file)); } catch { /* not kept yet */ }
  const source = `${TOOLCHAIN.source}${TOOLCHAIN.store}${hex}`;
  const bytes = await asked(source, hex);
  if (labelOf(bytes) === `blake3:${hex}`) await keep(file, bytes);
  return bytes;
}

/** Every file a job takes, in the mirror: for a page that serves the mirror as the source. Gives its folder. */
export async function fillMirror(toolchain) {
  await toolchain.job("check", { project: { files: [], model: "" } });
  // init writes the template's files, each an object the index names by its label: taken here too, since a page
  // served from the mirror finds nothing there that was not asked for from Node first.
  const template = await toolchain.template();
  const labels = new Set(JSON.stringify(template.index.files).match(/blake3:[0-9a-f]{64}/g) ?? []);
  if (labels.size === 0) throw new Error("the template's index names no object");
  for (const label of labels) await template.object(label);
  return fileURLToPath(MIRROR);
}
