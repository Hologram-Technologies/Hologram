// The Windows installer (desktop-tauri/src-tauri/windows/): Tauri's own NSIS template with two changes, so opening the
// file shows one window, asks nothing, and starts the app. This holds the template to the Tauri version CI builds
// with, and the two changes and the hook's part in them to being there. It does not run an installer.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const at = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const template = at("desktop-tauri/src-tauri/windows/installer.nsi");
const hooks = at("desktop-tauri/src-tauri/windows/hooks.nsh");
const conf = JSON.parse(at("desktop-tauri/src-tauri/tauri.conf.json"));
const workflow = at(".github/workflows/desktop-tauri.yml");

test("the template is the one for the Tauri command line CI builds with", () => {
  const pinned = workflow.match(/TAURI_CLI:\s*([\d.]+)/)?.[1];
  assert.ok(pinned, "desktop-tauri.yml names TAURI_CLI");
  assert.equal(template.match(/at tag tauri-cli-v([\d.]+)/)?.[1], pinned, "take the new template when TAURI_CLI moves");
});

test("the app's settings name the template and keep the hook, for the person alone", () => {
  const nsis = conf.bundle.windows.nsis;
  assert.equal(nsis.template, "windows/installer.nsi");
  assert.equal(nsis.installerHooks, "windows/hooks.nsh");
  assert.equal(nsis.installMode, "currentUser");
});

test("a person's start is passive, a silent one is left alone", () => {
  const init = template.slice(template.indexOf("Function .onInit"), template.indexOf("FunctionEnd", template.indexOf("Function .onInit")));
  assert.match(init, /\$\{IfNot\} \$\{Silent\}\s+StrCpy \$PassiveMode 1\s+\$\{EndIf\}/);
});

test("the app starts after a person's install, but not on an update and not when Windows must restart first", () => {
  const done = template.slice(template.indexOf("Function .onInstSuccess"), template.indexOf("FunctionEnd", template.indexOf("Function .onInstSuccess")));
  assert.match(done, /\$\{ElseIfNot\} \$\{Silent\}\s+\$\{AndIf\} \$UpdateMode <> 1\s+\$\{AndIfNot\} \$\{RebootFlag\}\s+nsis_tauri_utils::RunAsUser/);
  const restart = hooks.slice(hooks.indexOf("hologram_whp_restart:"));
  assert.ok(restart.indexOf("SetRebootFlag true") > 0 && restart.indexOf("SetRebootFlag true") < restart.indexOf("MessageBox"), "the hook flags the restart before it asks");
  assert.equal((template.match(/HOLOGRAM:/g) ?? []).length, 3, "two changes and the header's mention, no more");
});
