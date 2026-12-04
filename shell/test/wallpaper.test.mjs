// The desktop's wallpaper (wallpaper.mjs): what it takes from the Unsplash proxy, and the addresses it asks.
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";
import { FEATURED, PROXY, localOf, photoOf, search, sized } from "../wallpaper.mjs";

const unsplash = { id: "abc_DEF-1", image: "https://images.unsplash.com/photo-1?ixid=x", color: "#0c2659", alt: "A lake", name: "Ann", user: "ann", page: "https://unsplash.com/photos/a-lake-abc" };

test("a photo is kept only as the proxy shapes it, from Unsplash's own image host", () => {
  assert.deepEqual(photoOf(unsplash), unsplash);
  assert.equal(photoOf({ ...unsplash, image: "https://evil.example/x.jpg" }), null);
  assert.equal(photoOf({ ...unsplash, image: "http://images.unsplash.com/x" }), null);
  assert.equal(photoOf({ ...unsplash, id: "../x" }), null);
  assert.equal(photoOf(null), null);
  assert.equal(photoOf({ ...unsplash, color: "red" }).color, "#262626");
  assert.equal(photoOf({ ...unsplash, page: "javascript:alert(1)" }).page, "https://unsplash.com/");
});

test("a photo is asked of the proxy at this screen's pixels, never past 5120", () => {
  const url = new URL(sized(unsplash, 2560 * 2));
  assert.equal(url.origin + "/", PROXY);
  assert.equal(url.pathname, "/image");
  assert.equal(url.searchParams.get("src"), unsplash.image);
  assert.equal(url.searchParams.get("w"), "5120");
  assert.equal(url.searchParams.get("fm"), "webp");
  assert.equal(new URL(sized(unsplash, 360, 225)).searchParams.get("h"), "225");
});

test("search asks the proxy for nine photos and keeps only well-formed ones", async () => {
  const asked = [];
  const fetch = async (url) => { asked.push(String(url)); return new Response(JSON.stringify({ more: true, photos: [unsplash, { ...unsplash, image: "https://evil.example/x" }] })); };
  const found = await search("  mountain lake ", 2, { fetch });
  assert.deepEqual(found, { photos: [unsplash], more: true });
  assert.equal(asked[0], `${PROXY}search?q=mountain+lake&page=2`);
  await assert.rejects(search("x", 1, { fetch: async () => new Response("", { status: 429 }) }), /resting/);
});

// The site serves frame/published/backdrops, which frame/build.mjs copies from frame/source/frame/backdrops.
test("every featured photo is served from this site, with its thumbnail, and is one of the frame's own", async () => {
  assert.equal(FEATURED.length, 9);
  const panels = await readFile(new URL("../frame/source/frame/panels.mjs", import.meta.url), "utf8");
  for (const photo of FEATURED) {
    assert.deepEqual(photoOf(photo), photo);
    assert.ok(panels.includes(`id: "${photo.id}"`) && panels.includes(photo.image), `${photo.id} is a backdrop of the frame`);
    for (const thumb of [false, true]) {
      assert.match(localOf(photo, thumb), new RegExp(`^\./frame/published/backdrops/${photo.id}${thumb ? "-thumb" : ""}\.jpg$`));
      await access(new URL(`../frame/source/frame/backdrops/${photo.id}${thumb ? "-thumb" : ""}.jpg`, import.meta.url));
    }
  }
  assert.equal(localOf(unsplash), null);
});

test("a first session's wallpaper is a well-formed Unsplash photo, credited", async () => {
  const { DEFAULT } = await import("../wallpaper.mjs");
  assert.deepEqual(photoOf(DEFAULT), DEFAULT);
  assert.equal(DEFAULT.name, "Benjamin Voros");
});
