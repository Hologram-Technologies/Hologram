// Hologram's own interface is a projection of its LexLean model (ui/app/src): ui-surfaces.mjs is exactly what
// ui-sync.mjs writes from the model as it is, and every surface in it keeps the catalogue's rules.
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { projection } from "../ui-sync.mjs";
import { SURFACES } from "../ui-surfaces.mjs";
import { checkSurface } from "../surface.mjs";

test("ui-surfaces.mjs is the projection of ui/app/src, never edited by hand", async () => {
  assert.equal(await readFile(new URL("../ui-surfaces.mjs", import.meta.url), "utf8"), await projection(), "run node ui-sync.mjs");
});

test("the AI settings screen is drawn from the model: its sections in Cursor's order, and a place for every live control", () => {
  const settings = SURFACES.AiSettingsSurface;
  assert.ok(settings && checkSurface(settings));
  assert.deepEqual(settings.filter((e) => e.slot === "heading").map((e) => e.text), ["Agents", "Models", "Customize", "Publishing"]);
  // The panel mounts its live controls into these regions (agent-panel.mjs); a region the panel needs must be there.
  const regions = settings.filter((e) => e.slot === "region").map((e) => e.id);
  for (const id of ["limits", "bridge", "key-form", "key-list", "model-form", "model-list", "mcp-form", "mcp-list", "web-form", "web-list", "search-form", "ipfs-now", "ipfs-form", "github-form", "status"]) assert.ok(regions.includes(id), id);
});
