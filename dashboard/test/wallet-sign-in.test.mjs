import { test } from "node:test";
import assert from "node:assert/strict";
import { signerOf, signAs, addressOfSecret, checksum, message4361 } from "../web/wallet-sign-in.mjs";

// A public test key from web3.js's documentation, and the address every Ethereum tool derives from it.
const KEY = "0x4c0883a69102937d6231471b5dbb6204fe5129617082792ae468d01a3f362318";
const ADDRESS = "0x2c7536E3605D9C16a7a3D7b1898e529396a65c23";

test("the address of a key is the one Ethereum tools give", () => {
  assert.equal(addressOfSecret(KEY), ADDRESS.toLowerCase());
  assert.equal(checksum(ADDRESS.toLowerCase()), ADDRESS);
});

test("web3.js's published personal_sign of 'Some data' recovers to its key", () => {
  const sig = "0xb91467e570a6466aa9e9876cbcd013baba02900b8979d43fe208a4a4f339f5fd6007e74cd82e037b800186422fc2da167c747ef045e5d18a5f5d4300f8e1a0291c";
  assert.equal(signerOf("Some data", sig), ADDRESS.toLowerCase());
});

test("a signed sign-in message recovers to its signer, and nothing else does", () => {
  const text = message4361({ host: "holohub.io", origin: "https://holohub.io", address: ADDRESS, chainId: 8453, nonce: "a1b2c3d4e5f60718", issuedAt: "2026-12-12T10:00:00Z" });
  const sig = signAs(KEY, text);
  assert.equal(signerOf(text, sig), ADDRESS.toLowerCase());
  assert.notEqual(signerOf(text.replace("holohub.io", "evil.example"), sig), ADDRESS.toLowerCase());
  assert.equal(signerOf(text, "0x1234"), "");
});
