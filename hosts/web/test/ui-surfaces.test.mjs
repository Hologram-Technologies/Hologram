// Hologram's own interface is a projection of its LexLean model (model/foundation/interface/app/src): ui-surfaces.mjs is exactly what
// ui-sync.mjs writes from the model as it is, and every surface in it keeps the catalogue's rules.
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { projection } from "../ui-sync.mjs";
import { SURFACES } from "../ui-surfaces.mjs";
import { checkSurface } from "../surface.mjs";

test("ui-surfaces.mjs is the projection of model/foundation/interface/app/src, never edited by hand", async () => {
  assert.equal(await readFile(new URL("../ui-surfaces.mjs", import.meta.url), "utf8"), await projection(), "run node ui-sync.mjs");
});

test("the AI settings screen is drawn from the model: its sections in Cursor's order, and a place for every live control", () => {
  const settings = SURFACES.AiSettingsSurface;
  assert.ok(settings && checkSurface(settings));
  assert.deepEqual(settings.filter((e) => e.slot === "heading").map((e) => e.text), ["Agents", "Models", "Customize", "Publishing"]);
  // The panel draws only what the model does not hold yet into these regions (agent-panel.mjs).
  const regions = settings.filter((e) => e.slot === "region").map((e) => e.id);
  for (const id of ["bridge", "key-list", "model-list", "model-suggest", "mcp-list", "web-list", "ipfs-now", "status"]) assert.ok(regions.includes(id), id);
  // Every form, field and choice is the model's; the panel answers them by these ids.
  const ids = new Set(settings.map((e) => e.id));
  for (const id of ["agent-limits", "agent-key-form", "agent-model-form", "agent-mcp-form", "agent-web-form", "agent-search-form", "agent-ipfs-form", "agent-github-form", "agent-key-provider", "agent-key-name", "agent-key-value", "agent-model-provider", "agent-model-id", "agent-model-key", "agent-model-class", "agent-allowed", "agent-run-mode", "agent-allowlist", "agent-privacy", "agent-budget", "agent-search-provider", "agent-search-key", "agent-ipfs-api", "agent-ipfs-clear", "agent-github-repo", "agent-github-token"]) assert.ok(ids.has(id), id);
  // The providers offered are exactly those the panel knows how to key (agent-panel.mjs PROVIDERS): one list, held to the other.
  const offered = (select) => settings.filter((e) => e.parent === select).map((e) => e.action);
  // A key is sealed for every provider but the model in the tab, which needs none and is granted as a model.
  return import("../agent-panel.mjs").then(({ PROVIDERS, KEYED }) => {
    assert.deepEqual(offered("agent-key-provider"), KEYED);
    assert.deepEqual(offered("agent-model-provider"), Object.keys(PROVIDERS));
    assert.ok(PROVIDERS.local?.local && !KEYED.includes("local"));
  });
});

// A key pasted while the form names another provider (found in the built-in browser: a Featherless key sealed as
// "anthropic") is told apart by its prefix, and not sealed there.
test("a key that is plainly another provider's is known by its prefix", async () => {
  const { keyOwner } = await import("../agent-panel.mjs");
  assert.equal(keyOwner("sk-ant-api03-abc"), "anthropic");
  assert.equal(keyOwner(`rc_${"0a".repeat(32)}`), "featherless");
  assert.equal(keyOwner("AIzaSyExample"), "gemini");
  assert.equal(keyOwner("sk-proj-abc"), "openai");
  assert.equal(keyOwner("sk-panel-test-not-real-0123456789"), null, "a key with no plain owner is the form's to name");
});
