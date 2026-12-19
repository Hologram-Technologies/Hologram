// A bundle's inputs, by κ (bundle-inputs.mjs): every bundle names on its first line the κ of the modules it was made of,
// so derive builds again only a bundle whose modules changed, and a loader can tell a stale bundle from a current one.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { current, embeddedInputs, header, inputsText, kappaOfText, labelOf, namedDefines, textOf } from "../bundle-inputs.mjs";

const shell = new URL("../", import.meta.url);
const bundler = "esbuild@0.0.0 blake3:test";

test("the κ is of the sorted (path, label) pairs, the bundler, the entry and the defines the inputs name", () => {
  const a = ["a.mjs", labelOf(new TextEncoder().encode("a"))], b = ["b.mjs", labelOf(new TextEncoder().encode("b"))];
  const text = inputsText({ bundler, entry: "a.mjs", define: {}, inputs: [a, b] });
  assert.equal(text, `holospace/bundle-inputs/1\nbundler ${bundler}\nentry a.mjs\ndefine {}\na.mjs\t${a[1]}\nb.mjs\t${b[1]}\n`);
  assert.equal(inputsText({ bundler, entry: "a.mjs", define: {}, inputs: [b, a] }), text, "order does not matter");
  assert.deepEqual(namedDefines({ HOLOSPACE_BUILD: '"x"', OTHER: '"y"' }, ["const v = HOLOSPACE_BUILD;"]), { HOLOSPACE_BUILD: '"x"' }, "a define no input reads is not an input");
  const bundle = `${header(text)}var x = 1;\n`;
  assert.match(bundle.split("\n")[0], /^\/\/ inputs blake3:[0-9a-f]{64}$/);
  assert.deepEqual(embeddedInputs(bundle), { kappa: kappaOfText(text), text, paths: ["a.mjs", "b.mjs"] });
  assert.equal(embeddedInputs("var x = 1;\n"), null, "a bundle from before carries none");
  assert.equal(embeddedInputs(bundle.replace("a.mjs\\t", "c.mjs\\t")), null, "a listing its κ does not name is not believed");
});

test("a bundle is current while the modules it lists give its κ; one changed module makes only its importers stale", async () => {
  const dir = await mkdtemp(join(tmpdir(), "bundle-inputs-"));
  try {
    await writeFile(join(dir, "shared.mjs"), "export const s = 1;\n");
    await writeFile(join(dir, "only-a.mjs"), "export const a = 1;\n");
    await writeFile(join(dir, "a.mjs"), 'import "./shared.mjs"; import "./only-a.mjs";\n');
    await writeFile(join(dir, "b.mjs"), 'import "./shared.mjs"; const v = HOLOSPACE_BUILD;\n');
    const define = { HOLOSPACE_BUILD: '"blake3:1"' };
    const made = {};
    for (const [entry, out, paths] of [["a.mjs", "a.bundle.mjs", ["a.mjs", "only-a.mjs", "shared.mjs"]], ["b.mjs", "b.bundle.mjs", ["b.mjs", "shared.mjs"]]]) {
      await writeFile(join(dir, out), `${header(textOf(dir, { bundler, entry, define, paths }))}// built\n`);
      made[out] = { entry, out, define, bundler };
    }
    assert.ok(current(dir, made["a.bundle.mjs"]) && current(dir, made["b.bundle.mjs"]), "both current as built");
    assert.equal(current(dir, { ...made["a.bundle.mjs"], bundler: "esbuild@0.0.1 blake3:test" }), null, "another bundler: stale");
    await writeFile(join(dir, "only-a.mjs"), "export const a = 2;\n");
    assert.equal(current(dir, made["a.bundle.mjs"]), null, "a imports the changed module: stale");
    assert.ok(current(dir, made["b.bundle.mjs"]), "b does not: current, so it is not built again");
    assert.equal(current(dir, { ...made["b.bundle.mjs"], define: { HOLOSPACE_BUILD: '"blake3:2"' } }), null, "a define b reads is an input");
    await writeFile(join(dir, "only-a.mjs"), "export const a = 1;\n");
    assert.ok(current(dir, { ...made["a.bundle.mjs"], define: { HOLOSPACE_BUILD: '"blake3:2"' } }), "a define a never reads changes nothing");
    await rm(join(dir, "shared.mjs"));
    assert.equal(current(dir, made["b.bundle.mjs"]), null, "a module gone: stale");
  } finally { await rm(dir, { recursive: true, force: true }); }
});

// A bundle is built from its inputs wherever it is used (bundle.mjs, run by npm run precache in CI and before any page
// is served), never committed: two branches that each commit a bundle conflict on bytes no person should merge (owner
// decision, 2026-12-10).
test("the repository keeps no bundle", () => {
  const kept = execFileSync("git", ["ls-files", "*.bundle.mjs"], { cwd: shell, encoding: "utf8" }).split("\n").filter((p) => p && !p.includes("/"));
  assert.deepEqual(kept, [], `committed bundles: ${kept.join(", ")}; build them with node bundle.mjs and commit none`);
});
