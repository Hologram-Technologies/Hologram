// The check that keeps the guest GPU device off in the app (desktop-tauri/gpu3d-off.mjs): it passes on the repository
// as it is, and each way the feature could come on is a finding.
import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { inManifest, inResolved, inWorkflow } from "../../desktop-tauri/gpu3d-off.mjs";

test("the repository as it is passes", () => {
  const out = execFileSync(process.execPath, [fileURLToPath(new URL("../../desktop-tauri/gpu3d-off.mjs", import.meta.url))], { encoding: "utf8" });
  assert.match(out, /gpu3d is off/);
});

test("the feature named in the manifest is a finding, in a comment it is not", () => {
  assert.deepEqual(inManifest('hologram-hv = { git = "x", rev = "y" }\n# gpu3d stays off\n'), []);
  assert.equal(inManifest('hologram-hv = { git = "x", rev = "y", features = ["gpu3d"] }\n').length, 1);
  assert.equal(inManifest('[features]\nfast = ["hologram-hv/gpu3d"]\n').length, 1);
});

test("a workflow that builds the app with every feature, or names the feature, is a finding", () => {
  const build = "run: ~/.tauri-cli/bin/cargo-tauri build -- --locked\n";
  assert.deepEqual(inWorkflow(build, "a.yml"), []);
  assert.equal(inWorkflow(`${build}run: cargo test --all-features\n`, "a.yml").length, 1);
  assert.equal(inWorkflow(`${build}run: cargo build --features gpu3d\n`, "a.yml").length, 1);
  assert.deepEqual(inWorkflow(`${build}# never --all-features, never gpu3d\n`, "a.yml"), []);
  assert.deepEqual(inWorkflow(`${build}run: node ../gpu3d-off.mjs --resolved\n`, "a.yml"), [], "the step that runs this check");
  assert.deepEqual(inWorkflow("run: cargo test --all-features\n", "other.yml"), [], "a workflow that does not build the app is not this check's");
});

test("the feature on in the resolved build is a finding, whoever turned it on", () => {
  const packages = [{ name: "hologram-hv", id: "hv 0.1" }, { name: "other", id: "o 1" }];
  assert.deepEqual(inResolved({ packages, resolve: { nodes: [{ id: "hv 0.1", features: ["default"] }, { id: "o 1", features: ["gpu3d"] }] } }), []);
  assert.equal(inResolved({ packages, resolve: { nodes: [{ id: "hv 0.1", features: ["default", "gpu3d"] }] } }).length, 1);
});
