// The page errors a browser test does not count (page-errors.mjs), in the shapes Playwright gives them.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { IDE_LOCK_KAPPA, leftEarly, noting } from "./page-errors.mjs";

test("the worker's script cut short is not counted, in the shape Playwright gives it from WebKit", () => {
  // Playwright parses "Cannot load http://…" as an error named "Cannot load http" with the message "//…".
  const parsed = Object.assign(new Error("/127.0.0.1:46029/sw.js due to access control checks."), { name: "Cannot load http" });
  assert.equal(String(parsed), "Cannot load http: /127.0.0.1:46029/sw.js due to access control checks.");
  assert.ok(leftEarly(parsed));
  assert.ok(leftEarly(new Error("Cannot load http: /127.0.0.1:40045/sw.js due to access control checks.")));
  assert.ok(leftEarly("Cannot load http://127.0.0.1/sw.js due to access control checks."));
});

test("every other error is counted", () => {
  const errors = [];
  const note = noting(errors);
  note(new TypeError("plain"));
  note(Object.assign(new Error("/127.0.0.1/app.js due to access control checks."), { name: "Cannot load http" }));
  note(Object.assign(new Error("/127.0.0.1:46029/sw.js due to access control checks."), { name: "Cannot load http" }));
  assert.deepEqual(errors, ["TypeError: plain", "Cannot load http: /127.0.0.1/app.js due to access control checks."]);
});

test("a public gateway refusing one part of a machine is not counted; another refused fetch is", () => {
  const errors = [];
  const note = noting(errors);
  // As Playwright gives it from WebKit: "Fetch API cannot load https://…" parsed as a name and a message.
  note(Object.assign(new Error("/ipfs.filebase.io/ipfs/bafybeihqnpytu6daigcokhh74xi4teajigjz3vj6rcjbaocwcpwcszw2ni/32270a0344a1392adf9b091b4794522257191ae03fbeb7130107fefd00ef9619 due to access control checks."), { name: "Fetch API cannot load https" }));
  note("Fetch API cannot load https://gateway.pinata.cloud/ipfs/bafy/32 due to access control checks.");
  note(Object.assign(new Error("/example.org/data.json due to access control checks."), { name: "Fetch API cannot load https" }));
  assert.deepEqual(errors, ["Fetch API cannot load https: /example.org/data.json due to access control checks."]);
});

const LOCK = "InvalidStateError: Failed to execute 'lock' on 'Keyboard': lock() must be called from a primary top-level browsing context.";
const lockFrom = (kappa) => Object.assign(new DOMException("Failed to execute 'lock' on 'Keyboard': lock() must be called from a primary top-level browsing context.", "InvalidStateError"),
  { stack: `${LOCK}\n    at RMe.lockKeyCodes (https://uor-foundation.github.io/prismpm/b/${kappa}/edit/ide/assets/model-CxR1Ooh_.js:1621:3778)` });

test("the pinned IDE's refused keyboard lock is not counted; the same text from anywhere else is", () => {
  const errors = [];
  const note = noting(errors);
  note(lockFrom(IDE_LOCK_KAPPA));
  note(lockFrom("0".repeat(64)));
  note(Object.assign(new DOMException("Failed to execute 'lock' on 'Keyboard': lock() must be called from a primary top-level browsing context.", "InvalidStateError"), { stack: `${LOCK}\n    at space.mjs:1:1` }));
  note(Object.assign(new Error("other"), { stack: `Error: other\n    at https://uor-foundation.github.io/prismpm/b/${IDE_LOCK_KAPPA}/edit/ide/assets/model.js:1:1` }));
  assert.deepEqual(errors, [LOCK, LOCK, "Error: other"]);
});

test("the IDE lock exception lasts only while ide.json pins the build it was made for", () => {
  const pin = JSON.parse(readFileSync(new URL("../ide.json", import.meta.url), "utf8")).label;
  assert.equal(pin, `blake3:${IDE_LOCK_KAPPA}`,
    "hosts/web/ide.json pins another IDE build: remove ideLockRefused and IDE_LOCK_KAPPA from page-errors.mjs, and this test");
});
