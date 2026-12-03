// The page errors a browser test does not count (page-errors.mjs), in the shapes Playwright gives them.
import assert from "node:assert/strict";
import test from "node:test";
import { leftEarly, noting } from "./page-errors.mjs";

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
