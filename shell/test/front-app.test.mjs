// The front door's hand-over to the app (front-app.mjs): what is done for someone who has come in.
import assert from "node:assert/strict";
import test from "node:test";
import { APP_LINK, frontPlan, inApp, inAppOrigin } from "../front-app.mjs";
import { appLink } from "../get-app.mjs";

const windows = appLink({ platform: "Windows", arch: "x86" });
const phone = appLink({ platform: "Android", ua: "Linux; Android 14" });

test("inside the app nothing is asked; in a browser the app is asked to open on a press, else the prompt is shown", () => {
  assert.equal(frontPlan({ inApp: true, installer: windows, gesture: true, later: false }), "nothing");
  assert.equal(frontPlan({ inApp: false, installer: windows, gesture: true, later: false }), "open");
  assert.equal(frontPlan({ inApp: false, installer: windows, gesture: false, later: false }), "prompt");
});

test("a system with no app is told so, and Not now is kept for the tab", () => {
  assert.equal(frontPlan({ inApp: false, installer: phone, gesture: true, later: false }), "none");
  assert.equal(frontPlan({ inApp: false, installer: windows, gesture: true, later: true }), "nothing");
  assert.equal(frontPlan({ inApp: false, installer: phone, gesture: false, later: true }), "nothing");
});

test("the app is known by its own origin on every system, phones included, and no website has it", () => {
  // Windows and Android (Tauri's http://<scheme>.localhost), macOS, Linux and iOS (its own scheme).
  assert.equal(inAppOrigin("http://hologram.localhost"), true);
  assert.equal(inAppOrigin("hologram://localhost"), true);
  for (const site of ["https://gethologram.ai", "http://localhost:4173", "https://hologram.localhost", "http://hologram.localhost:8080", "http://evil.hologram.localhost", "null", ""]) {
    assert.equal(inAppOrigin(site), false, site);
  }
  // In the phone app a guest is asked nothing: the proved door word decides what follows (PR 238 saw "none" here).
  assert.equal(frontPlan({ inApp: inApp({ origin: "http://hologram.localhost", bridge: undefined }), installer: phone, gesture: true, later: false }), "nothing");
});

test("in the app is the bridge, or exactly the app's origin: the one answer the front door and Get Hologram share", () => {
  assert.equal(inApp({ origin: "https://gethologram.ai", bridge: {} }), true, "the desktop's bridge");
  assert.equal(inApp({ origin: "http://hologram.localhost", bridge: undefined }), true, "Android and Windows, no bridge");
  assert.equal(inApp({ origin: "hologram://localhost", bridge: undefined }), true, "iOS, macOS and Linux, no bridge");
  assert.equal(inApp({ origin: "https://gethologram.ai", bridge: undefined }), false, "the site in a phone's browser");
  assert.equal(inApp({ origin: "http://some-port.localhost:5173", bridge: undefined }), false, "a developer's page");
});

test("the link is one the app maps to a page of its own release", () => {
  const link = new URL(APP_LINK);
  assert.equal(link.protocol, "hologram:");
  assert.equal(link.host, "open");
  assert.equal(link.pathname, "/index.html");
  assert.equal(link.search + link.hash, "", "it carries no secret, only the page");
});
