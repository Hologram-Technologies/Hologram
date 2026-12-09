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
