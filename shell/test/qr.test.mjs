// The QR encoder (qr.mjs) is Prism ID's own, lifted so a page can encode an https address: same output, always.
import assert from "node:assert/strict";
import test from "node:test";
import { qr } from "../qr.mjs";

test("qr gives the same code as Prism ID's linkQr for a link, and encodes any address", async () => {
  const Prism = await import("../frame/source/identity/prism-id.mjs");
  const held = (await Prism.createRecovery(await Prism.createPrism({ deviceClass: "browser", protection: "software" }), { threshold: 1, guardians: [{ paper: true }] })).session;
  const { uri } = await Prism.createLinkOffer(held, { now: Date.now() });
  assert.deepEqual(qr(uri), Prism.linkQr(uri));
  const address = `https://gethologram.ai/?join=${encodeURIComponent(uri)}`;
  const code = qr(address);
  assert.ok(code.size >= 21 && code.size <= 177 && (code.size - 17) % 4 === 0, `a QR version's size: ${code.size}`);
  assert.equal(code.modules.length, code.size);
  assert.throws(() => qr("x".repeat(3000)), /too long/);
});
