// A repository's space (space-source.mjs): keyed by its source and the person, never by its files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sourceDefinition, sourceSpace, previewName, spaceName, freshOf, startClean } from "../space-source.mjs";
import { identityOf, ARCHITECTURES } from "../host.mjs";

const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

test("space: a source's definition is its source in lower case, the person when signed in, and fresh only once started clean", () => {
  assert.deepEqual(sourceDefinition({ source: "github:Owner/Repo" }), { source: "github:owner/repo" });
  assert.deepEqual(sourceDefinition({ source: "github:o/r", person: "sha256:ab" }), { source: "github:o/r", person: "sha256:ab" });
  assert.deepEqual(sourceDefinition({ source: "github:o/r", fresh: 2 }), { source: "github:o/r", fresh: 2 });
  for (const source of ["o/r", "gitlab:o/r", "github:o", "github:o/r/x", "github:-o/r"]) assert.throws(() => sourceDefinition({ source }), { code: "source.form" });
  assert.throws(() => sourceDefinition({ source: "github:o/r", person: "" }), { code: "source.person" });
  assert.throws(() => sourceDefinition({ source: "github:o/r", fresh: 1.5 }), { code: "source.fresh" });
});

test("space: the same source and person is the same space whatever the case; another person, a fork or a clean start is another", async () => {
  const a = await sourceSpace({ source: "github:o/r" });
  assert.equal(a.label, identityOf({ source: "github:o/r" }, ARCHITECTURES[0]));
  assert.match(a.name, /^[a-z2-7]{52}$/);
  assert.equal((await sourceSpace({ source: "github:O/R" })).label, a.label);
  const others = (await Promise.all([sourceSpace({ source: "github:o/r", person: "p1" }), sourceSpace({ source: "github:o/r", person: "p2" }), sourceSpace({ source: "github:fork/r" }), sourceSpace({ source: "github:o/r", fresh: 1 })])).map((s) => s.label);
  assert.equal(new Set([a.label, ...others]).size, 5);
});

test("space: a preview's name keeps every host label within 63 characters", async () => {
  const { name } = await sourceSpace({ source: "github:o/r" });
  for (const part of ["8080", "65535", "check"]) for (const label of previewName(name, part).split(".")) assert.ok(label.length <= 63, `${label} is ${label.length} characters`);
  assert.equal(previewName(name, 3000), `space--3000.${name}`);
  assert.equal(spaceName(name), `space.${name}`);
});

test("space: start clean counts per person and source on the device", () => {
  const s = memory();
  assert.equal(freshOf("github:o/r", null, s), 0);
  assert.equal(startClean("github:O/R", null, s), 1);
  assert.equal(freshOf("github:o/r", null, s), 1);
  assert.equal(freshOf("github:o/r", "p1", s), 0);
  assert.equal(startClean("github:o/r", null, s), 2);
});
