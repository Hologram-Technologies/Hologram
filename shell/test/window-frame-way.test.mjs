// The ways between the front page and the window frame (window-frame-way.mjs): who is taken to the frame, who is not,
// and that the old desktop, which holds the account's own controls, can always be reached from it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { asksOld, enter, FRAME, handOver, keepName, kept, NEEDS, OLD_DESKTOP, opens, reachable, wayIn } from "../window-frame-way.mjs";
import { SURFACES } from "../ui-surfaces.mjs";
import { later, listed } from "../precache.mjs";

// What the front page loads itself, so a release that is whole always holds it.
const FRONT = ["favicon.svg", "account.mjs", "polite-locks.mjs", "login.mjs", "qr.mjs", "window-frame-way.mjs"];

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const site = () => false, app = () => true, there = () => true, away = () => false;

const can = async () => true, cannot = async () => false;

test("on the website someone already in is taken to the frame, and anyone else sees the front page", async () => {
  assert.equal(await wayIn(null, { search: "" }, { app: site, there, can }), FRAME);
  assert.equal(await wayIn(null, { search: "" }, { app: site, there: away, can }), null);
});

test("where the frame cannot open, someone already in stays on the front page, which is the old desktop for them", async () => {
  assert.equal(await wayIn(null, { search: "" }, { app: site, there, can: cannot }), null);
});

test("an address that names something goes where it went before", async () => {
  assert.equal(await wayIn("./space.html#x", { search: "" }, { app: site, there, can }), "./space.html#x");
});

test("inside the app nobody is taken to the frame", async () => {
  assert.equal(await wayIn(null, { search: "" }, { app, there, can }), null);
});

test("the old desktop asked for by name is shown, never turned back to the frame", async () => {
  const place = new URL(OLD_DESKTOP, "https://gethologram.ai/");
  assert.equal(asksOld(place), true);
  assert.equal(await wayIn(null, place, { app: site, there, can }), null);
});

// The service worker's caches, as sw.js leaves them: one per release, whole once it holds its ./__whole entry.
const held = (releases) => ({ keys: async () => Object.keys(releases), open: async (name) => ({ match: async (file) => (releases[name].includes(file) ? {} : undefined) }) });

test("the frame counts as kept only when the newest whole release holds all it needs", async () => {
  const whole = ["./__whole", ...NEEDS];
  assert.equal(await kept(held({ "holospace-shell-1": whole })), true);
  for (const file of NEEDS) assert.equal(await kept(held({ "holospace-shell-1": whole.filter((f) => f !== file) })), false, `without ${file}`);
  assert.equal(await kept(held({ "holospace-shell-1": NEEDS })), false, "a release still being kept is never used");
  assert.equal(await kept(held({ "holospace-shell-1": whole, "holospace-shell-2": ["./__whole"] })), false, "an older release's frame is not the one opened");
  assert.equal(await kept(held({ "holospace-ide": whole })), false);
  assert.equal(await kept(undefined), false, "no cache here");
});

test("the frame opens from this device with no network, else only when the site answers", async () => {
  const asked = [];
  const answers = (ok) => async (at, how) => { asked.push([at, how.method, how.cache]); return { ok }; };
  assert.equal(await opens(can, async () => assert.fail("the site is not asked when all of it is kept")), true);
  assert.equal(await reachable(answers(true), true), true);
  assert.equal(await reachable(answers(false), true), false);
  assert.equal(await reachable(async () => { throw new TypeError("Failed to fetch"); }, true), false);
  assert.deepEqual(asked[0], [FRAME, "HEAD", "no-store"]);
  assert.equal(await reachable(() => assert.fail("a device that says it is offline is not kept waiting"), false), false);
  assert.equal(await opens(cannot, cannot), false);
});

// Built by the site, so a checkout may lack them: later() names only the files that are there, and LATER names these.
const MADE = ["window-frame.bundle.mjs", "desk-worker.bundle.mjs", "ui-kernel/listing.json", "ui-kernel/hologram-ui.holo"];
test("the site publishes, and keeps for use with no network, all that the frame's page pulls in", async () => {
  const published = (await read("site-files.txt")).split("\n"), first = await listed(), inList = [...first, ...(await later())];
  const page = await read("window-frame.html");
  const pulled = new Set([...page.matchAll(/(?:src|href)="\.\/([^"]+\.(?:mjs|js|css|svg))"/g)].map((m) => m[1]));
  assert.ok(pulled.size >= 7);
  for (const file of pulled) if (file.endsWith(".mjs")) for (const m of (await read(file)).matchAll(/(?:\bfrom|\n\s*import)\s*["']\.\/([^"']+)["']/g)) pulled.add(m[1]);
  for (const file of NEEDS.map((f) => f.slice(2))) pulled.add(file);
  for (const file of pulled) {
    assert.ok(published.includes(file) || published.includes(file.split("/")[0]), `${file} is published`);
    assert.ok(inList.includes(file) || MADE.includes(file), `${file} is kept`);
    assert.ok(!first.includes(file) || FRONT.includes(file), `${file} is not fetched by a visit that never opens the frame`);
    assert.ok(NEEDS.includes(`./${file}`) || FRONT.includes(file), `${file} is waited for before the frame counts as kept`);
  }
  const lists = await read("precache.mjs");
  for (const file of MADE) assert.ok(lists.includes(`"${file}"`) || lists.includes(`"${file.split("/")[0]}"`), `${file} is named in LATER`);
});

test("a press that came in is settled before the desktop shows: the frame or the desktop, never one and then the other", async () => {
  const did = [], show = () => did.push("desktop"), go = (to) => did.push(to);
  let answer; const slow = () => new Promise((done) => { answer = done; });
  const pressed = enter(show, { app: site, can: slow, go });
  assert.deepEqual(did, [], "nothing shows or moves before the answer");
  answer(true); await pressed;
  assert.deepEqual(did.splice(0), [FRAME]);
  await enter(show, { app: site, can: cannot, go });
  assert.deepEqual(did.splice(0), ["desktop"]);
  await enter(show, { app, can: async () => assert.fail("not asked inside the app"), go });
  assert.deepEqual(did, ["desktop"]);
});

test("the sign-in page hands its desktop to the way in, and shows none of it first", async () => {
  const login = await read("login.mjs");
  assert.equal(login.match(/\benter\(shown\)/g)?.length, 2);
  assert.ok(login.includes("asGuest(); enter(menu);"));
  assert.doesNotMatch(login, /\benter\(\)/);
});

test("the old desktop is named as the service worker keeps it, and a frame that cannot be fetched leads there", async () => {
  assert.match(await read("precache.mjs"), /file === "index\.html" \? "\.\/" :/);
  assert.equal(new URL(OLD_DESKTOP, "https://gethologram.ai/").pathname, "/");
  assert.ok((await read("window-frame-start.mjs")).includes(`location.replace("${OLD_DESKTOP}")`));
});

test("the frame's column has the old desktop, opened in the same tab so the person is still in", async () => {
  const row = SURFACES.FrameColumnSurface.find((e) => e.text === "Old desktop");
  assert.equal(row?.action, "old-desktop");
  assert.ok((await read("window-frame.mjs")).includes(`"old-desktop": () => location.assign("${OLD_DESKTOP}")`));
});

// account.mjs loads the library's bundle, which bundle.mjs makes after the frame's: reaching it, the site cannot be built.
test("nothing the frame's bundle is made of reaches account.mjs", async () => {
  const shell = "https://shell/", reached = new Set(["window-frame-page.mjs", "desk-worker.mjs"]);
  for (const file of reached) {
    const source = await read(file).catch(() => ""); // prism-code's parts for Node, which the site has not
    for (const m of source.matchAll(/(?:\bfrom|\n\s*import|\bimport\()\s*["'](\.[^"']+\.mjs)["']/g)) reached.add(new URL(m[1], shell + file).href.slice(shell.length));
  }
  assert.ok(reached.size > 20);
  assert.ok(!reached.has("account.mjs"));
});

test("the page the entry opens holds the account's own controls", async () => {
  const page = await read("index.html");
  for (const id of ["me-add", "me-kit", "lock-btn"]) assert.ok(page.includes(`id="${id}"`), id);
  assert.match(page, /Link for your guardian/);
});

test("the app is offered on the old desktop to someone already in, and never to a press that came in", () => {
  const asked = (justIn, search, where) => { const got = []; handOver({ enter: (x) => got.push(x) }, justIn, { search }, where); return got; };
  assert.deepEqual(asked(false, "?desktop", site), [false]);
  assert.deepEqual(asked(true, "?desktop", site), [], "it would cancel the way to the frame");
  assert.deepEqual(asked(false, "", site), []);
  assert.deepEqual([asked(true, "", app), asked(false, "", app)], [[true], [false]], "inside the app as on main");
});

test("the account menu names the account's own controls and leads to the page that holds them", async () => {
  const rows = SURFACES.FrameAccountSurface.filter((e) => e.action);
  assert.deepEqual(rows.map((e) => [e.text, e.action]), [["Devices, recovery kit and Lock", "old-desktop"]]);
  assert.ok((await read("window-frame.mjs")).includes("SURFACES.FrameAccountSurface"));
});

test("a guest's typed name is kept trimmed and cut, and an empty one is not kept", () => {
  const kept = new Map(), store = { setItem: (k, v) => kept.set(k, v) };
  keepName("   ", store); assert.equal(kept.size, 0);
  keepName("  Ada   Lovelace " + "x".repeat(60), store);
  assert.equal(kept.get("holo.callme"), `Ada Lovelace ${"x".repeat(60)}`.slice(0, 40));
});
