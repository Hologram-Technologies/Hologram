// A chosen boot splash is fetched checked and kept by κ (plymouth-themes.mjs): over a real manifest from the index
// (plymouth/themes/adi1090x-circle-hud.json) and a stand-in for the network that serves this repository's own copy
// of two of its files.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { gitBlobId, openTheme, sourceUrl, themeFile } from "../plymouth-themes.mjs";

const here = (path) => new URL(`../${path}`, import.meta.url);
const manifest = JSON.parse(await readFile(here("plymouth/themes/adi1090x-circle-hud.json"), "utf8"));
const script = new Uint8Array(await readFile(here("plymouth/circle_hud/circle_hud.script")));

test("a file's git blob id is git's own", async () => {
  assert.equal(await gitBlobId(new TextEncoder().encode("hello\n")), "ce013625030ba8dba906f756967f9e9ca394464a");
  // The script this repository carries is, byte for byte, the one the index recorded at the pinned commit.
  assert.equal(await gitBlobId(script), manifest.files["circle_hud.script"][0]);
});

test("a file comes from the pinned commit, and a file that differs is refused and not kept", async () => {
  assert.equal(sourceUrl(manifest, "progress-0.png"), `https://raw.githubusercontent.com/adi1090x/plymouth-themes/${manifest.commit}/pack_1/circle_hud/progress-0.png`);
  assert.throws(() => sourceUrl({ ...manifest, commit: "master" }, "a"), (e) => e.code === "theme.manifest");
  const store = new Map(), asked = [];
  const kept = { get: async (id) => store.get(id) ?? null, put: async (id, bytes, kappa) => { store.set(id, { bytes, kappa }); } };
  const good = async (url) => { asked.push(url); return new Response(script); };
  const first = await themeFile(manifest, "circle_hud.script", { fetch: good, kept });
  assert.equal(first.from, "network");
  assert.match(first.kappa, /^blake3:[0-9a-f]{64}$/);
  // Kept: the second time nothing is asked of the network.
  const second = await themeFile(manifest, "circle_hud.script", { fetch: async () => { throw new Error("no network"); }, kept });
  assert.deepEqual([second.from, second.kappa, asked.length], ["device", first.kappa, 1]);
  const bad = new Uint8Array(script); bad[10] ^= 1;
  const empty = new Map();
  await assert.rejects(themeFile(manifest, "circle_hud.script", { fetch: async () => new Response(bad), kept: { get: async () => null, put: async (id) => { empty.set(id, 1); } } }), (e) => e.code === "theme.changed");
  assert.equal(empty.size, 0);
  // A kept copy that has gone wrong is not trusted: the file is fetched again.
  store.set(manifest.files["circle_hud.script"][0], { bytes: bad, kappa: "blake3:" + "0".repeat(64) });
  assert.equal((await themeFile(manifest, "circle_hud.script", { fetch: good, kept })).from, "network");
  await assert.rejects(themeFile(manifest, "no-such.png", { fetch: good }), (e) => e.code === "theme.missing");
  await assert.rejects(themeFile(manifest, "circle_hud.script", { fetch: async () => new Response(null, { status: 503 }) }), (e) => e.code === "theme.unreachable");
});

test("a theme only Linux draws is not opened in the page", async () => {
  await assert.rejects(openTheme({ ...manifest, plays: "linux" }, { fetch: async () => new Response(null, { status: 404 }) }), (e) => e.code === "theme.linux");
});

test("the person's choice is a whole manifest kept on the device; anything else is no choice", async () => {
  const { choose, chosen, stillOf } = await import("../boot-themes.mjs");
  const held = new Map();
  const storage = { getItem: (k) => held.get(k) ?? null, setItem: (k, v) => { held.set(k, v); }, removeItem: (k) => { held.delete(k); } };
  assert.equal(chosen({ storage }), null);
  choose(manifest, { storage });
  assert.equal(chosen({ storage }).id, "adi1090x-circle-hud");
  held.set("holo.boot.theme", JSON.stringify({ ...manifest, plays: "linux" }));
  assert.equal(chosen({ storage }), null);
  held.set("holo.boot.theme", "not json");
  assert.equal(chosen({ storage }), null);
  choose(manifest, { storage }); choose(null, { storage });
  assert.equal(chosen({ storage }), null);
  // The still is a frame the theme has, two fifths of the way through its 156.
  assert.equal(stillOf(manifest), "progress-62.png");
});

test("the index lists only themes with a licence, each with a manifest pinned to a commit", async () => {
  const index = JSON.parse(await readFile(here("plymouth/themes.json"), "utf8"));
  assert.ok(index.themes.length >= 81);
  for (const t of index.themes) assert.ok(typeof t.licence === "string" && t.licence.length > 0, t.id);
  for (const s of index.sources) assert.ok(s.themes === 0 || (s.licence && /^[0-9a-f]{40}$/.test(s.commit)), s.repo);
  for (const t of index.themes.slice(0, 40)) {
    const m = JSON.parse(await readFile(here(`plymouth/themes/${t.id}.json`), "utf8"));
    assert.deepEqual([m.id, m.repo, /^[0-9a-f]{40}$/.test(m.commit), m.licence], [t.id, t.repo, true, t.licence]);
    for (const [id, size] of Object.values(m.files)) assert.ok(/^[0-9a-f]{40}$/.test(id) && Number.isInteger(size));
  }
});

test("Hologram's own H is a choice like any other, kept with no files to fetch", async () => {
  const { OWN, choose, chosen } = await import("../boot-themes.mjs");
  const held = new Map();
  const storage = { getItem: (k) => held.get(k) ?? null, setItem: (k, v) => { held.set(k, v); }, removeItem: (k) => { held.delete(k); } };
  assert.deepEqual([OWN[0].id, OWN[0].site, Object.keys(OWN[0].files).length], ["hologram", "hologram", 0]);
  choose(OWN[0], { storage });
  assert.equal(chosen({ storage }).site, "hologram");
  await readFile(here(`plymouth/hologram/${OWN[0].still}`));
  await readFile(here("plymouth/hologram/hologram.plymouth"));
});

test("the pulsing H is the app's start mark, number for number", async () => {
  const { dots, pulse, PULSE_FRAMES, PULSE_SECONDS } = await import("../plymouth/build.mjs");
  const { OWN } = await import("../boot-themes.mjs");
  const marks = dots(await readFile(here("favicon.svg"), "utf8"));
  // opacity .62 to 1 and back, ease-in-out, each dot ahead by half a turn times its distance from the centre.
  assert.equal(PULSE_SECONDS, 4.8); // the sketch drew 2.4 s; slowed by the owner's word
  for (let f = 0; f < PULSE_FRAMES; f += 1) for (const d of marks) { const p = pulse(d, f / PULSE_FRAMES); assert.ok(p.scale === 1 && p.glow === 0 && p.alpha >= 0.62 - 1e-9 && p.alpha <= 1 + 1e-9); assert.deepEqual(p.rgb, [244, 243, 238]); }
  const centre = { x: 0, y: 0, r: 7 }, rim = { x: 104, y: 0, r: 2 };
  assert.ok(Math.abs(pulse(centre, 0).alpha - 0.62) < 1e-6 && Math.abs(pulse(centre, 0.5).alpha - 1) < 1e-6 && Math.abs(pulse(centre, 0.25).alpha - 0.81) < 1e-6);
  assert.ok(Math.abs(pulse(rim, 0).alpha - 1) < 1e-6 && Math.abs(pulse(rim, 0.5).alpha - 0.62) < 1e-6);
  for (const d of marks) assert.ok(Math.abs(pulse(d, 0).alpha - pulse(d, 1).alpha) < 1e-9);
  const own = OWN.find((t) => t.id === "hologram_pulse");
  await readFile(here(`plymouth/hologram_pulse/${own.still}`));
  const theme = await readFile(here("plymouth/hologram_pulse/hologram_pulse.plymouth"), "utf8");
  assert.ok(theme.includes(`X-Web-ThrobberFrames=${PULSE_FRAMES}
`) && theme.includes(`X-Web-FramesPerSecond=${PULSE_FRAMES / PULSE_SECONDS}
`));
});
