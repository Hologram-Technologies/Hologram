// A Tauri app's capabilities as the one Grant (hosts/web/app/tauri-grant.mjs), decided by the same app words as an
// Electron app's block (hosts/web/electron/decide.mjs): deny before allow, channels per window, and the native-only
// features refused by name.
import assert from "node:assert/strict";
import test from "node:test";
import { grantOfTauri, rootOf } from "../app/tauri-grant.mjs";
import { factsOf, wordLineOf, APIS, REASONS } from "../electron/decide.mjs";

const CAPS = [
  { identifier: "main-capability", windows: ["main"], permissions: [
    "core:window:default", "dialog:allow-open", "opener:default", "allow-greet",
    { identifier: "fs:allow-read-text-file", allow: [{ path: "$DOCUMENT/**" }], deny: [{ path: "$DOCUMENT/secret/**" }] },
    { identifier: "http:default", allow: [{ url: "https://api.example.org/*" }] },
  ] },
  { identifier: "settings-capability", windows: ["settings"], permissions: ["allow-save-settings"] },
];

test("Tauri's capabilities read as the one Grant", () => {
  const g = grantOfTauri(CAPS);
  assert.deepEqual(g.roots, ["/files/Documents"]);
  assert.deepEqual(g.denyRoots, ["/files/Documents/secret"]);
  assert.deepEqual(g.origins, ["app://self", "https://api.example.org"]);
  assert.equal(g.dialogs, true);
  assert.equal(g.external, true);
  assert.equal(g.windows, 2);
  assert.ok(g.channels.includes("cmd:greet") && g.channels.includes("cmd:save_settings"));
  assert.deepEqual(g.windowChannels.settings, ["cmd:save_settings"]);
  assert.ok(g.windowChannels.main.includes("cmd:greet"));
});

test("deny before allow: a path under a denied scope is labelled denied, not root", () => {
  const g = grantOfTauri(CAPS);
  const facts = (path) => factsOf(g, [], 0, { kind: "fsRead", path });
  assert.equal(facts("/files/Documents/notes.txt").path, "root");
  assert.equal(facts("/files/Documents/secret/key.txt").path, "denied");
  assert.deepEqual(wordLineOf(facts("/files/Documents/secret/key.txt")), ["appfile", "read denied"]);
});

test("a channel granted to another window is labelled otherWindow; the app's own window has its own", () => {
  const g = grantOfTauri(CAPS);
  assert.equal(factsOf(g, [], 0, { kind: "ipc", channel: "cmd:greet", window: "main" }).channel, "declared");
  assert.equal(factsOf(g, [], 0, { kind: "ipc", channel: "cmd:save_settings", window: "main" }).channel, "otherWindow");
  assert.equal(factsOf(g, [], 0, { kind: "ipc", channel: "cmd:save_settings", window: "settings" }).channel, "declared");
  assert.equal(factsOf(g, [], 0, { kind: "ipc", channel: "cmd:nope", window: "main" }).channel, "undeclared");
});

test("Tauri's native-only features are refused by name, with their reasons in words", () => {
  for (const api of ["remoteInvoke", "nativeCommand", "sidecar", "sql", "autostart", "deepLink", "positioner"]) {
    assert.ok(Object.hasOwn(APIS, api), api);
    assert.ok(Object.hasOwn(REASONS, `notSupported(${api})`), api);
  }
  assert.ok(Object.hasOwn(REASONS, "deniedRoot") && Object.hasOwn(REASONS, "notGrantedToWindow"));
});

test("what this reader cannot read is refused, never guessed", () => {
  assert.throws(() => grantOfTauri([]), { code: "ERR_HOLOSPACE_GRANT" });
  assert.throws(() => rootOf("$NOWHERE/x"), { code: "ERR_HOLOSPACE_GRANT" });
  assert.throws(() => rootOf("relative/path"), { code: "ERR_HOLOSPACE_GRANT" });
  assert.throws(() => rootOf("$HOME/a*b/c"), { code: "ERR_HOLOSPACE_GRANT" });
  assert.equal(rootOf("$HOME/**"), "/files");
});
