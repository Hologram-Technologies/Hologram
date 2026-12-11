import assert from "node:assert/strict";
import test from "node:test";
import { blake3 } from "../hash.mjs";
import { base32 } from "../origin.mjs";
import { MESSENGER_KAPPA, MESSENGER_SANDBOX, messengerAt, fromMessenger, messengerTarget } from "../window-frame-messenger.mjs";

test("Messenger's κ is base32 of BLAKE3 of its name, so it cannot drift", () => {
  assert.equal(MESSENGER_KAPPA, base32(blake3(new TextEncoder().encode("hologram/page/messenger"))));
});

test("Messenger's page is at its own origin for each shell, and nowhere else", () => {
  const k = MESSENGER_KAPPA;
  assert.equal(messengerAt("hologram://localhost"), null, "off under the app's own scheme (macOS, Linux) until its storage is measured");
  assert.deepEqual(messengerAt("hologram://localhost", "dark", { appScheme: true }), { origin: `hologram://page.${k}.localhost`, src: `hologram://page.${k}.localhost/index.html?framed=rows&theme=dark` });
  assert.deepEqual(messengerAt("http://hologram.localhost", "light"), { origin: `http://hologram.page.${k}.localhost`, src: `http://hologram.page.${k}.localhost/index.html?framed=rows&theme=light` });
  assert.deepEqual(messengerAt("http://localhost:4173", "immersive"), { origin: `http://page.${k}.localhost:4173`, src: `http://page.${k}.localhost:4173/index.html?framed=rows&theme=immersive` });
  assert.equal(messengerAt("http://localhost:4173", "<b>").src.endsWith("&theme=dark"), true, "an unknown look is dark");
  assert.equal(messengerAt("https://gethologram.ai"), null);
  assert.equal(messengerAt("http://evil.localhost"), null);
});

test("a post is Messenger's only from the frame made for it, at its exact origin", () => {
  const win = {}, other = {};
  const frame = { contentWindow: win };
  const origin = `http://hologram.page.${MESSENGER_KAPPA}.localhost`;
  assert.equal(fromMessenger({ source: win, origin }, frame, origin), true, "right window, right origin");
  assert.equal(fromMessenger({ source: other, origin }, frame, origin), false, "right origin, wrong window");
  assert.equal(fromMessenger({ source: win, origin: "http://hologram.localhost" }, frame, origin), false, "right window, wrong origin");
  assert.equal(fromMessenger({ source: win, origin }, null, origin), false, "no frame made yet");
  assert.equal(fromMessenger({ source: null, origin }, { contentWindow: null }, origin), false, "no window");
});

test("under the app's scheme a page whose origin reads \"null\" is heard from its own window only; nowhere else is \"null\" heard", () => {
  const win = {}, other = {};
  const frame = { contentWindow: win };
  const app = `hologram://page.${MESSENGER_KAPPA}.localhost`, http = `http://hologram.page.${MESSENGER_KAPPA}.localhost`;
  assert.equal(fromMessenger({ source: win, origin: "null" }, frame, app), true, "null, its window, the app's scheme");
  assert.equal(fromMessenger({ source: other, origin: "null" }, frame, app), false, "null, wrong window");
  assert.equal(fromMessenger({ source: other, origin: app }, frame, app), false, "right origin, wrong window");
  assert.equal(fromMessenger({ source: win, origin: "null" }, frame, http), false, "null outside the app's scheme");
  assert.equal(fromMessenger({ source: other, origin: http }, frame, http), false, "http: right origin, wrong window");
  assert.equal(messengerTarget(app, false), app);
  assert.equal(messengerTarget(app, true), "*", "only once heard as null, under the app's scheme");
  assert.equal(messengerTarget(http, true), http, "never * outside the app's scheme");
});

test("the frame's sandbox keeps the page's own storage and workers, and gives it no way to the top", () => {
  const flags = MESSENGER_SANDBOX.split(" ");
  for (const f of ["allow-scripts", "allow-same-origin"]) assert.ok(flags.includes(f), f);
  assert.ok(!flags.some((f) => f.startsWith("allow-top-navigation")), "no top navigation");
  for (const f of ["allow-popups", "allow-popups-to-escape-sandbox"]) assert.ok(flags.includes(f), `${f}: a message's link opens in a new window, which the app hands to the person's browser`);
  assert.deepEqual(flags.filter((f) => !["allow-scripts", "allow-same-origin", "allow-forms", "allow-popups", "allow-popups-to-escape-sandbox"].includes(f)), [], "nothing more");
});
