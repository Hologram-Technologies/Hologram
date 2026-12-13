// Vectors for reconciling holohub's copies of the Kappa modules (web/kappa) with the shell's, before any merge (Phase 1,
// step 1.2). Each answer is pinned as the shell gives it, since the shell's Kappa concern is the canonical one; the
// same inputs then go to holohub's copy. Where holohub's older copy answers differently today, its answer is pinned as
// a named difference (HK-119): the test fails the day the copy changes, and the difference is closed by holohub
// reading the shell's projection, at which point the pinned answer becomes the shell's.
// BLAKE3 digests are pinned from Python's blake3 package (blake3-reference.json), an implementation apart from both.
//   node --test tests/kappa/reconcile.test.mjs   (from holohub/)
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
// Where holohub's copy answers otherwise today: its answer, and why it differs.
const DIFFERS = {
  holohub: {
    "pointer: a vault-head pointer": ["pointer.value", "its copy predates hologram.vault-head/1"],
    "head: a head carrying its signer's log": ["the signed payload is not this head", "its copy predates the signed log field"],
    "head: a bucket not named namespace/name": ["upload.bucket", "its copy answers the code, not the storage rules app's reason"],
  },
};

for (const [side, at] of Object.entries(sides)) {
  const want = (name, shell) => DIFFERS[side]?.[name]?.[0] ?? shell;
  const title = (name) => (DIFFERS[side]?.[name] ? `${side}: ${name}, which differs from the shell: ${DIFFERS[side][name][1]}` : `${side}: ${name}`);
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
    test(title(`pointer: ${name}`), async () => {
      let got; try { const r = await P.checkPointer(record); got = ["index", "promotion", "record"].find((k) => k in r); } catch (e) { got = e.code; }
      assert.equal(got, want(`pointer: ${name}`, POINTER[name]));
    });
  }
  const U = await import(at.upload);
  for (const [name, [given, ctx]] of Object.entries(headCases())) {
    test(title(`head: ${name}`), async () => {
      assert.equal((await U.admit(given, ctx)).reason, want(`head: ${name}`, HEAD[name]));
    });
  }
}
