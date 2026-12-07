// The project object and its list (projects.mjs): what a record must be, how it is named, and that opening a project
// brings its windows back through the real window manager (wm.mjs).
import assert from "node:assert/strict";
import test from "node:test";
import { checkStructure } from "../structure.mjs";
import { KIND_BYTES, KIND_STRUCTURE, LIST_KEY, PROJECT_SCHEMA, WINDOWS_KEY, makeProject, openProjects, projectKappa, sound } from "../projects.mjs";

const enc = new TextEncoder();
const memory = () => { const m = new Map(); return { map: m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } }; };
const refused = (reason) => (error) => error.code === `project.${reason}`;
const APPS = ["assistant", "editor", "projects", "console"];

test("a project record has one shape, and each rule of it is refused by name", () => {
  const project = makeProject({ name: "  Site  ", capabilities: [{ id: "editor" }, { id: "console" }], windows: [{ id: "editor", x: 10.4, y: 20, w: 800, h: 500, max: true, extra: 1 }], grants: [{ capability: "editor", allows: "files" }] });
  assert.deepEqual(project, {
    schema: PROJECT_SCHEMA, name: "Site", files: null,
    capabilities: [{ id: "editor", kappa: null }, { id: "console", kappa: null }],
    windows: [{ id: "editor", x: 10, y: 20, w: 800, h: 500, max: true, min: false, snap: null }],
    grants: [{ capability: "editor", allows: "files" }], record: [], replaces: null,
  });
  const base = { name: "Site", capabilities: [{ id: "editor" }] };
  assert.throws(() => makeProject({ ...base, name: " " }), refused("name"));
  assert.throws(() => makeProject({ ...base, name: "x".repeat(81) }), refused("name"));
  assert.throws(() => makeProject({ ...base, files: { kind: KIND_STRUCTURE, value: "ab" } }), refused("files"));
  assert.throws(() => makeProject({ ...base, capabilities: [{ id: "editor" }, { id: "editor" }] }), refused("capabilities"));
  assert.throws(() => makeProject({ ...base, capabilities: [{ id: "editor", kappa: { value: "ab" } }] }), refused("capabilities"));
  assert.throws(() => makeProject({ ...base, windows: [{ id: "console" }] }), refused("windows"), "a window of a capability the project does not hold");
  assert.throws(() => makeProject({ ...base, windows: [{ id: "editor" }, { id: "editor" }] }), refused("windows"));
  assert.throws(() => makeProject({ ...base, grants: [{ capability: "console", allows: "network" }] }), refused("grants"), "a grant outside the project");
  assert.throws(() => makeProject({ ...base, record: [{ kind: KIND_BYTES, value: "blake3:ab" }] }), refused("record"));
  assert.throws(() => sound({ ...makeProject(base), schema: "other" }), refused("schema"));
});

test("a project's κ is the structural address of its record, with the kind written; any change is another κ", async () => {
  const project = makeProject({ name: "Site", capabilities: [{ id: "editor" }], files: { kind: KIND_BYTES, value: "blake3:ab" } });
  const kappa = await projectKappa(project);
  assert.equal(kappa.kind, KIND_STRUCTURE);
  assert.equal(await checkStructure(enc.encode(JSON.stringify(project)), { profile: kappa.profile, sha256: kappa.value }), "match");
  // The same record written with its members in another order is the same project.
  const reordered = Object.fromEntries(Object.entries(project).reverse());
  assert.equal((await projectKappa(reordered)).value, kappa.value);
  const moved = makeProject({ ...project, windows: [{ id: "editor", x: 1, y: 2, w: 3, h: 4 }] });
  assert.notEqual((await projectKappa(moved)).value, kappa.value);
});

test("the list keeps each project under its κ, and refuses a record that is not the one its κ names", async () => {
  const storage = memory();
  const projects = openProjects({ storage, apps: APPS });
  const first = await projects.create("Site");
  await projects.create("Notes");
  assert.deepEqual(projects.list().map((p) => p.name), ["Site", "Notes"]);
  assert.deepEqual(projects.list()[0].kappa, first);
  await assert.rejects(projects.create("Site"), refused("taken"));
  await assert.rejects(projects.get("Absent"), refused("absent"));
  const { project } = await projects.get("Site");
  assert.deepEqual(project.capabilities.map((c) => c.id), APPS);
  // One byte of the kept record changed: the name still resolves, the record is refused.
  storage.setItem(`${LIST_KEY}:${first.value}`, JSON.stringify({ ...project, grants: [{ capability: "editor", allows: "everything" }] }));
  await assert.rejects(projects.get("Site"), refused("mismatch"));
  storage.setItem(`${LIST_KEY}:${first.value}`, "{");
  await assert.rejects(projects.get("Site"), refused("absent"));
  assert.equal(await projects.remove("Notes"), true);
  assert.deepEqual(projects.list().map((p) => p.name), ["Site"]);
});

test("opening a project restores its windows through the window manager, and each project keeps its own", async () => {
  const storage = memory();
  globalThis.localStorage = storage;
  globalThis.innerWidth = 1440; globalThis.innerHeight = 900;
  globalThis.addEventListener = () => {};
  const fakeEl = () => ({ style: {}, dataset: {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, setAttribute() {}, append() {}, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, remove() {}, focus() {}, contentWindow: null });
  globalThis.document = { createElement: fakeEl, body: { append() {} }, activeElement: null };
  const { startWindows } = await import("../wm.mjs");
  const windows = startWindows({ layer: fakeEl(), dock: fakeEl(), key: () => WINDOWS_KEY });
  const projects = openProjects({ storage, windows, apps: APPS });
  const open = () => windows.list().map((w) => w.id).sort();

  const siteAtFirst = await projects.create("Site");
  await projects.create("Notes");

  // Site: two windows, kept.
  await projects.open("Site");
  assert.deepEqual(open(), []);
  windows.launch("editor"); windows.launch("console");
  const siteKept = await projects.keepWindows();
  assert.notEqual(siteKept.value, siteAtFirst.value, "a project with other windows is another κ");
  assert.deepEqual((await projects.get("Site")).project.replaces, { kind: siteAtFirst.kind, value: siteAtFirst.value });
  assert.equal(storage.getItem(`${LIST_KEY}:${siteAtFirst.value}`), null, "the record it replaced is not kept");
  assert.deepEqual((await projects.keepWindows()), siteKept, "the same windows keep the same κ");

  // Notes: opening it closes Site's windows; it has one of its own.
  await projects.open("Notes");
  assert.deepEqual(open(), []);
  windows.launch("assistant");
  await projects.keepWindows();

  // Back to Site: its two windows return, and Notes' does not.
  const { project } = await projects.open("Site");
  assert.deepEqual(open(), ["console", "editor"]);
  assert.deepEqual(project.windows.map((w) => w.id).sort(), ["console", "editor"]);
  assert.deepEqual((await projects.get("Site")).kappa, siteKept, "opening changes nothing about the project");
  await projects.open("Notes");
  assert.deepEqual(open(), ["assistant"]);

  // A window the project has no capability for is not restored into it, and is not kept in it.
  storage.setItem(WINDOWS_KEY, JSON.stringify([{ id: "assistant", x: 0, y: 0, w: 400, h: 300 }, { id: "not-an-app", x: 0, y: 0, w: 400, h: 300 }]));
  await projects.keepWindows();
  assert.deepEqual((await projects.get("Notes")).project.windows.map((w) => w.id), ["assistant"]);

  // With no project open, nothing is kept anywhere.
  await projects.remove("Notes");
  assert.equal(projects.current, null);
  assert.equal(await projects.keepWindows(), null);
});
