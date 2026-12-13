// Vectors for reconciling holohub's copies of the Kappa modules (web/kappa) with the shell's, before any merge (Phase 1,
// step 1.2). Each answer is pinned as the shell gives it, since the shell's Kappa concern is the canonical one; the
// same inputs then go to holohub's copy. Where holohub's older copy answers differently today the case is a todo that
// names the difference, and it becomes a plain test once holohub reads the one projection instead of a copy.
// BLAKE3 digests are pinned from Python's blake3 package (blake3-reference.json), an implementation apart from both.
//   node --test holohub/tests/kappa/reconcile.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pointerCases, headCases, bytesOf } from "./cases.mjs";

const ref = JSON.parse(await readFile(new URL("./blake3-reference.json", import.meta.url), "utf8"));
const sides = {
  shell: { hash: "../../../shell/hash.mjs", pointer: "../../../shell/kappa-pointer.mjs", upload: "../../../shell/kappa-upload.mjs" },
  holohub: { hash: "../../web/kappa/hash.mjs", pointer: "../../web/kappa/storage/kappa-pointer.mjs", upload: "../../web/kappa/storage/kappa-upload.mjs" },
};
const toHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

const POINTER = {
  "a skills-index pointer": "index",
  "a channel pointer": "promotion",
  "a vault-head pointer": "record",
  "a key of the wrong length": "pointer.key",
  "a signature of the wrong length": "pointer.sig",
  "a value over 1000 bytes": "pointer.size",
  "a value of no known form": "pointer.value",
  "a signature by another key": "pointer.signature",
  "a sequence number other than the one signed": "pointer.signature",
};
const HEAD = {
  "a first head": "ok",
  "a head following the current one": "ok",
  "a head carrying its signer's log": "ok",
  "a bucket not named namespace/name": "the head is not well formed",
  "a signed action that is not a bucket head": "not a bucket head action",
  "a payload other than the head": "the signed payload is not this head",
  "a bucket in someone else's namespace": "the bucket is not the signer's own",
  "a signer Prism ID refuses": "Prism ID: replayed",
  "a head that skips the current one": "the head does not follow the bucket's current head",
  "a version no holder can read": "the version cannot be read from any holder",
  "a count that is not the version's own": "count or size is not the version's own",
};
// Where holohub's copy answers otherwise today, and why: each closes when holohub reads the shell's projection.
const TODO = {
  holohub: {
    "pointer: a vault-head pointer": "holohub's copy predates hologram.vault-head/1 and refuses it as pointer.value",
    "head: a head carrying its signer's log": "holohub's copy predates the signed log field and refuses the payload",
    "head: a bucket not named namespace/name": "holohub's copy answers the code upload.bucket, not the rules app's reason",
  },
};

for (const [side, at] of Object.entries(sides)) {
  const todo = (name) => TODO[side]?.[name] ?? false;
  test(`${side}: BLAKE3-256 matches the reference at every length, across chunk and block edges`, async () => {
    const { blake3 } = await import(at.hash);
    for (const [n, want] of Object.entries(ref.blake3)) assert.equal(toHex(blake3(bytesOf(Number(n)))), want, `length ${n}`);
  });
  test(`${side}: SHA-256 (sync, as bucket objects ask) matches the reference`, async () => {
    const { sha256HexSync } = await import(at.hash);
    for (const [n, want] of Object.entries(ref.sha256)) assert.equal(await sha256HexSync(bytesOf(Number(n))), want, `length ${n}`);
  });
  const P = await import(at.pointer);
  const pc = await pointerCases(P);
  for (const [name, record] of Object.entries(pc)) {
    test(`${side}: pointer: ${name}`, { todo: todo(`pointer: ${name}`) }, async () => {
      let got; try { const r = await P.checkPointer(record); got = ["index", "promotion", "record"].find((k) => k in r); } catch (e) { got = e.code; }
      assert.equal(got, POINTER[name]);
    });
  }
  const U = await import(at.upload);
  for (const [name, [given, ctx]] of Object.entries(headCases())) {
    test(`${side}: head: ${name}`, { todo: todo(`head: ${name}`) }, async () => {
      assert.equal((await U.admit(given, ctx)).reason, HEAD[name]);
    });
  }
}
