// "Get the app" (get-app.mjs): each system gets its own installer from the desktop release; any other, the release page.
import assert from "node:assert/strict";
import test from "node:test";
import { appLink, nextStep, RELEASE_PAGE, stepsFor } from "../get-app.mjs";

const PREVIEW = "https://github.com/Hologram-Technologies/Hologram/releases/download/desktop-preview-v0.4.0-preview.2/Hologram-Preview-win-x64.exe";
const file = (name) => `https://github.com/Hologram-Technologies/Hologram/releases/download/desktop-latest/${name}`;

test("each desktop system gets its installer; a phone or a Chromebook the release page", () => {
  assert.equal(appLink({ platform: "Windows", arch: "x86" }).href, PREVIEW);
  assert.equal(appLink({ platform: "Windows", arch: "x86" }).label, "Get the app");
  assert.equal(appLink({ platform: "Windows", arch: "arm" }).href, file("Hologram-win-arm64.exe"));
  assert.equal(appLink({ platform: "macOS", arch: "arm" }).href, file("Hologram-mac-universal.dmg"));
  assert.equal(appLink({ ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" }).href, file("Hologram-mac-universal.dmg"));
  assert.equal(appLink({ platform: "Linux x86_64", ua: "X11; Linux x86_64" }).href, file("Hologram-linux-x86_64.AppImage"));
  assert.equal(appLink({ ua: "X11; Linux aarch64" }).href, file("Hologram-linux-arm64.AppImage"));
  assert.equal(appLink({ platform: "Android", ua: "Linux; Android 14" }).href, RELEASE_PAGE);
  assert.equal(appLink({ ua: "iPhone; CPU iPhone OS 18_0" }).href, RELEASE_PAGE);
  assert.equal(appLink({ ua: "X11; CrOS x86_64" }).href, RELEASE_PAGE);
  assert.equal(appLink({}).href, RELEASE_PAGE);
});

test("what to do next is said for the file it was made for", () => {
  assert.match(nextStep(file("Hologram-win-x64.exe")), /installs and opens by itself/);
  assert.match(nextStep(file("Hologram-mac-universal.dmg")), /drag Hologram into Applications/);
  assert.match(nextStep(file("Hologram-linux-x86_64.AppImage")), /executable/);
  assert.match(nextStep(RELEASE_PAGE), /release page/);
});

test("the steps name the file, and the unsigned warning only while the installers are unsigned", () => {
  const win = stepsFor(PREVIEW);
  assert.equal(win.length, 4);
  assert.match(win[0].text, /Open Hologram-Preview-win-x64\.exe/);
  assert.match(win[1].text, /More info, then Run anyway/);
  assert.match(win[2].text, /for you alone.*early version.*keep a copy/);
  assert.match(win[3].text, /Hypervisor Platform.*one restart/, "the installer's administrator prompt and restart are said before they happen");
  assert.ok(stepsFor(file("Hologram-win-arm64.exe")).every((s) => !/Hypervisor/.test(s.text)), "not on ARM, where the installer skips it");
  const signed = stepsFor(file("Hologram-win-x64.exe"), { signed: true });
  assert.equal(signed.length, 3);
  assert.ok(signed.every((s) => !/Run anyway/.test(s.text)));
  assert.equal(stepsFor(file("Hologram-mac-universal.dmg")).length, 3);
  assert.equal(stepsFor(file("Hologram-mac-universal.dmg"), { signed: true }).length, 2);
  assert.equal(stepsFor(file("Hologram-linux-x86_64.AppImage")).length, 2);
  assert.deepEqual(stepsFor(RELEASE_PAGE), [], "no installer for the system: no steps, the one sentence is said instead");
  for (const s of [...win, ...stepsFor(file("Hologram-mac-universal.dmg")), ...stepsFor(file("Hologram-linux-arm64.AppImage"))]) assert.ok(["file", "shield", "window"].includes(s.icon));
});
