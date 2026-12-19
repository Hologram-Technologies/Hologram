// Replaying a published bundle in the tab (docs/HOLO-BUILD-PLAN.md, step 3.3): `lexlean production verify-artifact`
// in the page's terminal is given the bundle's own files beside the model's, by the pinned check-only LexLean, with
// no source, Lean or network. The owner's answer to Q3: a replayed bundle is labelled intact, never projected.
// No published bundle is pinned here yet, so this holds that the bundle reaches LexLean: a made-up one is refused
// for its own content, from the project's root and from the model's folder, and one outside the model's folder is not
// reachable, as for LexLean anywhere.
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { memoryBacking, openHolospace } from "../holospace.mjs";
import { inProcessHost } from "../toolchain.mjs";
import { fillMirror, mirrored } from "./toolchain-mirror.mjs";

const enc = new TextEncoder(), dec = new TextDecoder();

test("a bundle laid in the model's folder reaches LexLean's verify-artifact, from the root and from the model; one outside does not", { timeout: 300_000 }, async () => {
  const scratch = await mkdtemp(join(tmpdir(), "replay-"));
  try {
    const h = await openHolospace({ base: new URL("../", import.meta.url), fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
    const tc = h.toolchain({ fetchBytes: mirrored, kernelFetch: async (url) => new Response(await readFile(fileURLToPath(url))), host: inProcessHost({ dir: scratch }) });
    await fillMirror(await tc.opened());
    const space = await h.blank({ id: randomBytes(32).toString("hex") });
    const sh = space.shell({ toolchain: tc });
    const run = async (line) => { const out = []; const told = (b) => out.push(dec.decode(b)); const r = await sh.run(line, { out: told, err: told }); return { status: r.status, text: out.join("") }; };
    assert.equal((await run("init . --name replay")).status, 0);
    await space.workspace.writeFile("app/bundle/result.json", enc.encode('{"spec":"not a result"}'));
    await space.workspace.writeFile("app/bundle/src/lib.rs", enc.encode("pub fn f() {}\n"));
    await space.workspace.writeFile("outside/result.json", enc.encode("{}"));
    const said = (text) => JSON.parse(text.trim()).diagnostics.map((d) => [d.code, d.message]);
    const fromRoot = await run("lexlean --diagnostic-format json production verify-artifact app/bundle");
    assert.deepEqual([fromRoot.status, said(fromRoot.text)], [1, [["LLV7102", "result.json: missing field `result_id` at line 1 column 23"]]], "LexLean read the bundle's own result.json");
    assert.equal((await run("cd app")).status, 0);
    const fromModel = await run("lexlean --diagnostic-format json production verify-artifact bundle");
    assert.deepEqual(said(fromModel.text), said(fromRoot.text), "the same bundle, named from the model's folder");
    const outside = await run("lexlean --diagnostic-format json production verify-artifact ../outside");
    assert.deepEqual([outside.status, said(outside.text)[0][0]], [3, "LLV7010"], "outside the model's folder: not reachable");
    // A line that replays nothing is given the model's files alone, as before.
    const version = await run("lexlean --version");
    assert.match(version.text, /variant check-only/);
  } finally { await rm(scratch, { recursive: true, force: true }); }
});
