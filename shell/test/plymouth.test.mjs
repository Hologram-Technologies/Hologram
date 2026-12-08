// The site's Plymouth support (plymouth.mjs) and the Hologram theme (plymouth/hologram, built by plymouth/build.mjs):
// a theme is read as plymouthd reads it, and the theme's frames are what the builder makes, byte for byte.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { color, loadFrames, loadTheme, parseKeyFile, themeUrl } from "../plymouth.mjs";
import { FRAMES, SIZE, dots, png, pose, render } from "../plymouth/build.mjs";

const here = (path) => new URL(`../${path}`, import.meta.url);
const text = (path) => readFile(here(path), "utf8");

test("a theme's key file is read as Plymouth reads it: groups, keys, comments", () => {
  const file = parseKeyFile("# a comment\n[Plymouth Theme]\nName=Spinner\nModuleName = two-step\n\n[two-step]\n; another\nHorizontalAlignment=.5\nBackgroundStartColor=0x102030\n");
  assert.deepEqual(file, { "Plymouth Theme": { Name: "Spinner", ModuleName: "two-step" }, "two-step": { HorizontalAlignment: ".5", BackgroundStartColor: "0x102030" } });
  assert.deepEqual(color("0x102030"), [16, 32, 48]);
  assert.deepEqual(color(undefined, [1, 2, 3]), [1, 2, 3]);
});

/** A fetch over a set of names in one directory, counting what was asked. */
function served(names) {
  const asked = [];
  const fetch = async (url) => {
    const name = String(url).split("/").pop();
    asked.push(name);
    return names.has(name) ? new Response(new Blob([name])) : new Response(null, { status: 404 });
  };
  return { fetch, asked, decode: async (blob) => blob.text() };
}

test("frames are found as Plymouth's sorted directory read finds them, with the padding the first one uses", async () => {
  const two = served(new Set(["progress-00.png", "progress-01.png", "progress-02.png"]));
  assert.deepEqual([...await loadFrames("https://t.example/x/", "progress-", { ...two, batch: 2 })], ["progress-00.png", "progress-01.png", "progress-02.png"]);
  const one = served(new Set(["progress-1.png", "progress-2.png"]));
  assert.deepEqual([...await loadFrames("https://t.example/x/", "progress-", one)], ["progress-1.png", "progress-2.png"]);
  const none = served(new Set());
  assert.deepEqual([...await loadFrames("https://t.example/x/", "throbber-", none)], []);
});

test("a theme that declares its frames is asked for exactly those, and none is probed for", async () => {
  const names = new Set(Array.from({ length: 5 }, (_, i) => `progress-${String(i).padStart(4, "0")}.png`));
  const theme = served(names);
  const frames = await loadFrames("https://t.example/x/", "progress-", { ...theme, count: 5 });
  await frames.ready;
  assert.deepEqual([...frames], [...names]);
  assert.deepEqual(theme.asked.sort(), [...names].sort());
  const missing = served(new Set(["progress-0000.png"]));
  const short = await loadFrames("https://t.example/x/", "progress-", { ...missing, count: 3 });
  await assert.rejects(short.ready, /progress-0001\.png is missing/);
});

test("the Hologram theme is a two-step theme whose 60 progress frames are all there and declared", async () => {
  const file = parseKeyFile(await text("plymouth/hologram/hologram.plymouth"));
  assert.equal(file["Plymouth Theme"].ModuleName, "two-step");
  assert.equal(file["two-step"].ImageDir, "/usr/share/plymouth/themes/hologram");
  assert.equal(Number(file["two-step"]["X-Web-ProgressFrames"]), FRAMES);
  assert.equal(Number(file["two-step"]["X-Web-ThrobberFrames"]), 0);
  const frames = (await readdir(here("plymouth/hologram"))).filter((name) => name.endsWith(".png")).sort();
  assert.deepEqual(frames, Array.from({ length: FRAMES }, (_, i) => `progress-${String(i).padStart(4, "0")}.png`));
  // Read by the page's own loader, from the files as committed.
  const fetch = async (url) => new Response(await readFile(new URL(url)));
  const theme = await loadTheme(here("plymouth/hologram/hologram.plymouth"), { fetch, decode: async (blob) => (await blob.arrayBuffer()).byteLength });
  await theme.progress.ready;
  assert.equal(theme.progress.length, FRAMES);
  assert.equal(theme.throbber.length, 0);
  assert.equal(theme.scale, 4);
});

test("the committed frames are the builder's output, byte for byte, and the last is the whole mark", async () => {
  const marks = dots(await text("favicon.svg"));
  for (const f of [0, 29, FRAMES - 1]) {
    const built = png(render(marks, f / (FRAMES - 1)), SIZE);
    assert.ok(built.equals(await readFile(here(`plymouth/hologram/progress-${String(f).padStart(4, "0")}.png`))), `frame ${f}`);
  }
  for (const dot of marks) {
    const end = pose(dot, 1);
    assert.equal(end.scale, 1);
    assert.equal(end.alpha, dot.big ? 1 : 0.4);
  }
  assert.ok(marks.every((dot) => pose(dot, 0).alpha === 0 || !dot.big), "no H dot shows before the boot starts");
});

test("a library theme is read from the one commit the library names; any other name from beside the page", async () => {
  const library = JSON.parse(await readFile(new URL("../plymouth/themes.json", import.meta.url), "utf8"));
  const names = Object.values(library.packs).flat();
  assert.equal(names.length, 80);
  assert.equal(new Set(names).size, 80);
  assert.match(library.commit, /^[0-9a-f]{40}$/);
  assert.equal(library.base, `https://raw.githubusercontent.com/adi1090x/plymouth-themes/${library.commit}/`);
  assert.equal(library.licence, "GPL-3.0");
  const here = "https://gethologram.ai/index.html";
  assert.equal(themeUrl("abstract_ring", library, here).href, `${library.base}pack_1/abstract_ring/abstract_ring.plymouth`);
  assert.equal(themeUrl("unrap", library, here).href, `${library.base}pack_4/unrap/unrap.plymouth`);
  assert.equal(themeUrl("hologram", library, here).href, "https://gethologram.ai/plymouth/hologram/hologram.plymouth");
  assert.equal(themeUrl("hologram", null, here).href, "https://gethologram.ai/plymouth/hologram/hologram.plymouth");
  assert.equal(themeUrl("../x", library, here), null);
  assert.ok(!names.includes("hologram"));
});
