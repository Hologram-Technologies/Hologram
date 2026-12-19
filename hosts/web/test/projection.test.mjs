// The live projection of surfaces (projection.mjs, docs/prompts/TAURI-GPUI-PROMPT.md step 1c), on the pinned LexLean
// the tab runs (toolchain.mjs, a kept instance): what is drawn is what LexLean checked, only what changed is drawn
// again, and an edit LexLean refuses leaves the last good surface on screen.
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { applyPatch, readSurface, writeSurface } from "../surface.mjs";
import { liveSurfaces, surfacesOf } from "../projection.mjs";
import { SURFACES } from "../ui-surfaces.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder();
const ui = new URL("../../../model/foundation/interface/app/src/", import.meta.url);

async function world(t) {
  const { openHolospace, memoryBacking: backing } = await import("../holospace.mjs");
  const { inProcessHost } = await import("../toolchain.mjs");
  const { mirrored } = await import("./toolchain-mirror.mjs");
  const disk = await mkdtemp(join(tmpdir(), "projection-"));
  t.after(() => rm(disk, { recursive: true, force: true }));
  const root = new URL("../", import.meta.url);
  const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: backing(), locks: null });
  const toolchain = h.toolchain({ fetchBytes: mirrored, kernelFetch: async (url) => new Response(await readFile(fileURLToPath(url))), host: await inProcessHost({ dir: join(disk, ".jobs"), keep: true }) });
  const p = await h.project({ files: { "prism.project": enc.encode(`id = "${"6a".repeat(32)}"\n`) } });
  assert.equal((await p.shell({ toolchain }).run("init . --name live", { out: () => {}, err: () => {} })).status, 0);
  // The model as it is: Hologram's own surface modules, laid over the project, and LexLean's snapshot of it, or null
  // when LexLean refuses it (no snapshot, as the tab gets none).
  const snapshot = async (files) => {
    const r = await toolchain.lexlean({ workspace: p.workspace, dir: "", args: ["snapshot", "--all"], overlay: files.map(([name, text]) => [`app/src/${name}`, enc.encode(text)]) });
    return r.code === 0 ? JSON.parse(typeof r.stdout === "string" ? r.stdout : dec.decode(r.stdout)) : null;
  };
  return { snapshot };
}

const hologramSurfaces = async () => {
  const names = (await readdir(ui)).filter((n) => n.endsWith("Surface.lex.tex")).sort();
  return Promise.all(names.map(async (n) => [n, await readFile(new URL(n, ui), "utf8")]));
};

test("Hologram's own surfaces, as LexLean checked them, are what ui-surfaces.mjs draws; an edit draws only its surface, warm; a refused edit keeps the last good", { timeout: 600_000 }, async (t) => {
  const { snapshot } = await world(t);
  const files = await hologramSurfaces();
  assert.equal(files.length, Object.keys(SURFACES).length);

  // Cold: every surface drawn once, each equal to the text's reading (surface.mjs) and the build's (ui-surfaces.mjs).
  const drawn = [];
  const live = liveSurfaces({ draw: (module, elements, how) => drawn.push({ module, elements, how }) });
  const first = live.update(await snapshot(files));
  assert.deepEqual(first.drawn.sort(), Object.keys(SURFACES).sort());
  for (const d of drawn) {
    assert.deepEqual(d.elements, [...SURFACES[d.module]], `${d.module}: LexLean's term is ui-surfaces.mjs's data`);
    assert.deepEqual(d.elements, readSurface(files.find(([n]) => n === `${d.module}.lex.tex`)[1]).elements);
    assert.equal(d.how.tier, "checked");
    assert.match(d.how.kappa, /^blake3:[0-9a-f]{64}$/);
  }

  // The same model again: nothing drawn.
  drawn.length = 0;
  assert.deepEqual(live.update(await snapshot(files)).drawn, []);

  // One edit, as Q or a person makes it (a patch, written back as LexLean): only that surface is drawn again.
  const times = [];
  let changes = readSurface(files.find(([n]) => n === "AgentsChangesSurface.lex.tex")[1]).elements;
  for (const [i, patch] of [{ set: "changes-undo", field: "text", value: "Undo every change" }, { set: "changes-keep", field: "variant", value: "outline" }].entries()) {
    changes = applyPatch(changes, patch);
    const edited = files.map(([n, text]) => [n, n === "AgentsChangesSurface.lex.tex" ? writeSurface({ module: "AgentsChangesSurface", elements: changes }) : text]);
    const t0 = performance.now();
    drawn.length = 0;
    const r = live.update(await snapshot(edited));
    times.push(Math.round(performance.now() - t0));
    assert.deepEqual(r.drawn, ["AgentsChangesSurface"], `edit ${i}: only the edited surface is drawn`);
    assert.equal(r.kept.length, files.length - 1);
    assert.deepEqual(drawn[0].elements, changes);
  }
  t.diagnostic(`edit to drawn, warm (LexLean snapshot of ${files.length} surfaces, then projection): ${times.join(", ")} ms`);

  // An edit LexLean refuses: no snapshot, nothing drawn, the last good surface stays.
  const broken = files.map(([n, text]) => [n, n === "AgentsChangesSurface.lex.tex" ? text.replace("(nil SurfaceElement)", "(nil SurfaceElemnt)") : text]);
  const refused = await snapshot(broken);
  assert.equal(refused, null, "LexLean refuses the broken module");
  drawn.length = 0;
  const kept = live.update(refused);
  assert.equal(kept.lastGood, true);
  assert.deepEqual(drawn, []);
  assert.deepEqual(Object.keys(live.showing()).sort(), Object.keys(SURFACES).sort());
});

test("a term that is not a list of string records is refused by name, never drawn (a planted defect)", () => {
  const snap = (body) => ({ modules: [{ name: "BadSurface", semantic: { declarations: [{ kind: "definition", name: "surface", result: { kind: "list", element: { kind: "named", member: { name: "SurfaceElement" } } }, body }] } }] });
  const record = (id, slot, text = { kind: "string", value: "" }) => ({ kind: "record", type: { name: "SurfaceElement" }, fields: [["id", { kind: "string", value: id }], ["parent", { kind: "string", value: "" }], ["slot", { kind: "string", value: slot }], ["text", text], ["variant", { kind: "string", value: "" }], ["action", { kind: "string", value: "" }]].map(([field, value]) => ({ field, value })) });
  assert.deepEqual(surfacesOf(snap({ kind: "cons", head: record("home", "page"), tail: { kind: "nil" } }))[0].elements, [{ id: "home", parent: "", slot: "page", text: "", variant: "", action: "" }]);
  assert.throws(() => surfacesOf(snap({ kind: "cons", head: record("home", "page", { kind: "call", name: "f" }), tail: { kind: "nil" } })), { code: "projection.term" });
  assert.throws(() => surfacesOf(snap({ kind: "call", name: "elsewhere" })), { code: "projection.term" });
  // The catalogue holds what is read, as it holds what is written: a slot it does not have is refused.
  assert.throws(() => surfacesOf(snap({ kind: "cons", head: record("home", "marquee"), tail: { kind: "nil" } })), { code: "surface.slot" });
});
