// Accounts (account.mjs): a passkey's PRF secret gives the same keys on every device, a name travels in the passkey,
// and the device's unlock is called by its own name. The ceremonies themselves need a browser's authenticator.
import assert from "node:assert/strict";
import test from "node:test";
import { b64u, hueOf, initials, keysOf, nameOfHandle, unb64u, unlockName, userHandle } from "../account.mjs";
import { reasonOf } from "../login.mjs";

test("the same PRF secret gives the same account key, and another secret another", async () => {
  const secret = new Uint8Array(32).fill(7);
  const a = await keysOf(secret);
  const b = await keysOf(secret.slice());
  const c = await keysOf(new Uint8Array(32).fill(8));
  assert.deepEqual(a.publicKey, b.publicKey);
  assert.notDeepEqual(a.publicKey, c.publicKey);
  assert.equal(a.publicKey.length, 32);
  // The key signs, and what it signs is verified by the public key alone.
  const data = new TextEncoder().encode("hello");
  const signature = await crypto.subtle.sign("Ed25519", a.privateKey, data);
  const verifier = await crypto.subtle.importKey("raw", b.publicKey, "Ed25519", false, ["verify"]);
  assert.ok(await crypto.subtle.verify("Ed25519", verifier, signature, data));
  // The private key cannot be read out, and the sealing key opens what it sealed on another device.
  await assert.rejects(crypto.subtle.exportKey("pkcs8", a.privateKey));
  const iv = new Uint8Array(12);
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, a.sealing, data);
  assert.deepEqual(new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, b.sealing, sealed)), data);
  await assert.rejects(crypto.subtle.decrypt({ name: "AES-GCM", iv }, c.sealing, sealed));
});

test("a name travels in the passkey's user handle, cut whole, within 64 bytes", () => {
  const random = new Uint8Array(16).fill(1);
  assert.equal(nameOfHandle(userHandle("Ada Lovelace", random)), "Ada Lovelace");
  const long = "Ж".repeat(40); // 80 bytes: cut to whole characters
  const handle = userHandle(long, random);
  assert.ok(handle.length <= 64);
  assert.equal(nameOfHandle(handle), "Ж".repeat(24));
  assert.equal(nameOfHandle(new Uint8Array(16)), "Account");
});

test("the device's unlock is called by its own name", () => {
  assert.equal(unlockName("Win32", "Mozilla/5.0 (Windows NT 10.0)"), "Windows Hello");
  assert.equal(unlockName("MacIntel", "Mozilla/5.0 (Macintosh)"), "Touch ID");
  assert.equal(unlockName("iPhone", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)"), "Face ID");
  assert.equal(unlockName("Linux armv8l", "Mozilla/5.0 (Linux; Android 15)"), "your fingerprint");
  assert.equal(unlockName("Linux x86_64", "Mozilla/5.0 (X11; Linux x86_64)"), "your device");
});

test("a failed ceremony is said in words a person can act on", () => {
  assert.match(reasonOf(Object.assign(new Error("x"), { name: "NotAllowedError" })), /Try again/);
  assert.match(reasonOf(Object.assign(new Error("x"), { name: "InvalidStateError" })), /already has an account/);
  assert.match(reasonOf(Object.assign(new Error("Type your name."), { code: "account.name" })), /Type your name/);
  assert.match(reasonOf(new Error("odd")), /guest/);
});

test("avatars and encodings", () => {
  assert.equal(initials("ada  lovelace"), "AL");
  assert.equal(initials(""), "·");
  assert.equal(hueOf(new Uint8Array([128])), 180);
  const bytes = crypto.getRandomValues(new Uint8Array(33));
  assert.deepEqual(unb64u(b64u(bytes)), bytes);
});
