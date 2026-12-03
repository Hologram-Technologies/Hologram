// What is derived from the model, on save (docs/CURSOR-PARITY.md, Phase 4; HK-71 source). The toolchain's derive builds
// the project (remembered, as the page's builds ahead are) and writes, beside the model, its typed client in each
// language from that build's own holo: the files `generate` writes from it. An unchanged model writes nothing again; a
// changed model writes only what changed. The IDE (the person) cannot edit a derived file; it can edit the model.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { labelOf, memoryBacking, openHolospace, pinnedReprover } from "../holospace.mjs";
import { inProcessHost } from "../toolchain.mjs";
import { answer } from "../ide-bridge.mjs";
import { mirrored } from "./toolchain-mirror.mjs";
import { kernels } from "./helpers.mjs";

const skip = process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false;
const enc = new TextEncoder();
const dec = new TextDecoder();
const root = new URL("../", import.meta.url);

test("derive writes each language's client beside the model, again only what changed; the IDE edits the model, never these", { skip, timeout: 1_800_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "derive-"));
  try {
    const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
    const load = async (bytes) => { const file = join(disk, `loader-${Math.random()}.mjs`); await writeFile(file, bytes); return (await import(pathToFileURL(file).href)).default; };
    const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null, reprove: pinnedReprover({ base: new URL("lean-kernel/", root), fetch: kernelFetch, load }) });
    const project = await h.project({ files: { "prism.project": enc.encode(`id = "${"f6".repeat(32)}"\n`) } });
    const toolchain = h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs") }) });
    const shell = project.shell({ toolchain });
    const line = async (text) => { const out = [], err = []; const r = await shell.run(text, { out: (b) => out.push(dec.decode(b)), err: (b) => err.push(dec.decode(b)) }); return { status: r.status, out: out.join(""), err: err.join("") }; };
    const made = await line("init app --name echo");
    assert.equal(made.status, 0, made.err);
    const ws = project.workspace;

    const first = await toolchain.derive({ workspace: ws, dir: "app" });
    assert.equal(first.code, 0);
    const byLanguage = (lang) => first.written.filter((p) => p.includes(`/.prism/generate/${lang}/`));
    for (const lang of ["js", "rust", "python"]) assert.equal(byLanguage(lang).length, 5, `${lang}: four files of the client and prism-generate.json`);
    // The files derive wrote are the files generate writes from the same build.
    const built = JSON.parse((await line("cd app && build --json")).out).summary.artifact;
    const told = JSON.parse((await line(`cd / && generate app/${built} --lang rust --json --out /check/rust`)).out);
    for (const [name, label] of Object.entries(told.files)) {
      const derived = first.written.find((p) => p.endsWith(`/.prism/generate/rust/${name}`));
      assert.ok(derived, name);
      assert.equal(labelOf(await ws.readFile(derived)), label, `${name} is generate's bytes`);
    }

    const again = await toolchain.derive({ workspace: ws, dir: "app" });
    assert.deepEqual(again.written, [], "an unchanged model writes nothing");
    console.log(`# derive: ${first.written.length} files at first in ${first.ms} ms; unchanged, nothing written, in ${again.ms} ms`);

    // The IDE: the person's edit of a derived file is refused by the source word; the model is theirs to edit.
    const derivedPath = first.written[0];
    const space = { workspace: ws, storage: {} };
    await assert.rejects(answer({ kernels, walled: true, space, build: {} }, "workspace.writeFile", [derivedPath, enc.encode("edited by hand")]), (e) => e.code === "ide.refused" && /derived from the model/.test(e.message));
    await assert.rejects(answer({ kernels, walled: true, space, build: {} }, "workspace.delete", [derivedPath]), (e) => e.code === "ide.refused");
    assert.notEqual(dec.decode(await ws.readFile(derivedPath)), "edited by hand");
    const readme = "app/README.md";
    await answer({ kernels, walled: true, space, build: {} }, "workspace.writeFile", [readme, enc.encode("# echo\n")]);
    assert.equal(dec.decode(await ws.readFile(readme)), "# echo\n");
  } finally { await rm(disk, { recursive: true, force: true }); }
});
