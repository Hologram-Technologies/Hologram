// The model is the one source (docs/CURSOR-PARITY.md, Phase 4): a verified app's typed client in JavaScript (with its
// TypeScript declarations), Rust and Python, generated in the tab by the pinned prism-code's own code model and writers,
// is what `npx prism-code@<pin> generate` writes, byte for byte, prism-generate.json included; each file also carries
// its BLAKE3 label. The logic stays in the one guest the model is built and proved into: every language calls it, none
// restates it. Needs npx (npm's cache keeps the release). PRISM_PARITY=0 skips it.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { TOOLCHAIN, labelOf, memoryBacking, openHolospace, pinnedReprover } from "../holospace.mjs";
import { inProcessHost } from "../toolchain.mjs";
import { mirrored } from "./toolchain-mirror.mjs";

const skip = process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false;
const enc = new TextEncoder();
const dec = new TextDecoder();
const root = new URL("../", import.meta.url);

test("generate in the tab writes npx's files, byte for byte, in JavaScript, Rust and Python, each by its BLAKE3 label", { skip, timeout: 1_800_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "generate-"));
  try {
    const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
    // The holospace judges as the page does: Lean's kernel, from its pins, re-proves an app before anything is derived.
    const load = async (bytes) => { const file = join(disk, `loader-${Math.random()}.mjs`); await writeFile(file, bytes); return (await import(pathToFileURL(file).href)).default; };
    const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null, reprove: pinnedReprover({ base: new URL("lean-kernel/", root), fetch: kernelFetch, load }) });
    const project = await h.project({ files: { "prism.project": enc.encode(`id = "${"e5".repeat(32)}"\n`) } });
    const shell = project.shell({ toolchain: h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs") }) }) });
    const line = async (text) => { const out = [], err = []; const r = await shell.run(text, { out: (b) => out.push(dec.decode(b)), err: (b) => err.push(dec.decode(b)) }); return { status: r.status, out: out.join(""), err: err.join("") }; };
    assert.equal((await line("init app --name echo")).status, 0);
    const built = await line("cd app && build --json");
    assert.equal(built.status, 0, built.err);
    const artifact = JSON.parse(built.out).summary.artifact;
    const holoPath = `app/${artifact}`;
    const holo = await project.workspace.readFile(holoPath);
    await mkdir(join(disk, "npx"), { recursive: true });
    await writeFile(join(disk, "npx", "app.holo"), holo);

    for (const language of ["js", "rust", "python"]) {
      const here = await line(`cd / && generate ${holoPath} --lang ${language} --json`);
      assert.equal(here.status, 0, here.err);
      const told = JSON.parse(here.out);
      const out = join(disk, "npx", language);
      execSync(`npx -y prism-code@${TOOLCHAIN.prismCode} generate app.holo --lang ${language} --out ${language}`, { cwd: join(disk, "npx"), stdio: "ignore", timeout: 600_000 });
      const theirs = (await readdir(out)).sort();
      assert.deepEqual(Object.keys(told.files).sort(), theirs, `${language}: the same files`);
      for (const name of theirs) {
        const mine = await project.workspace.readFile(`${told.out.slice(1)}/${name}`);
        const npx = new Uint8Array(await readFile(join(out, name)));
        assert.equal(dec.decode(mine), dec.decode(npx), `${language}/${name} is npx's, byte for byte`);
        assert.equal(told.files[name], labelOf(npx), `${language}/${name} is named by its BLAKE3 label`);
      }
      console.log(`# generate ${language}: ${theirs.length} files, each npx's bytes`);
    }

    // A holo whose bytes were altered is not generated from: the code model reads only what inspect accepts.
    const altered = holo.slice(); altered[altered.length - 40] ^= 1;
    await project.workspace.writeFile("bad.holo", altered);
    assert.notEqual((await line("cd / && generate bad.holo --lang js")).status, 0);
    // And there is no writer for a language prism-code does not write.
    assert.notEqual((await line(`cd / && generate ${holoPath} --lang java`)).status, 0);
  } finally { await rm(join(disk), { recursive: true, force: true }); }
});
