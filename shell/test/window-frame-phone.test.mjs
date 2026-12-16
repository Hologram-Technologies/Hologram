// The phone projection of the frame: which system's look a device gets, and that the model's view ends with its size
// class, read by the page. The look itself (iOS, Android) is held in a browser, not here: this file has no screen.
import assert from "node:assert/strict";
import test from "node:test";
import { FRAME_CODES } from "../ui-surfaces.mjs";
import { platformOf, readFrameAnswer } from "../window-frame.mjs";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const IPAD_AS_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const PIXEL = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

test("each device gets its own system's look, and a desktop gets none", () => {
  assert.equal(platformOf({ ua: IPHONE, touch: 5 }), "ios");
  assert.equal(platformOf({ ua: IPAD_AS_MAC, touch: 5 }), "ios", "an iPad that says it is a Mac is told by its touch points");
  assert.equal(platformOf({ ua: IPAD_AS_MAC, touch: 0 }), "", "a Mac is not a phone");
  assert.equal(platformOf({ ua: PIXEL, touch: 5 }), "android");
  assert.equal(platformOf({ ua: DESKTOP, touch: 0 }), "");
  assert.equal(platformOf({ ua: DESKTOP, asked: "android" }), "android", "?platform= asks for a look, for a preview");
  assert.equal(platformOf({ ua: PIXEL, asked: "windows" }), "android", "an unknown ask is ignored");
});

test("the size classes and back are the model's codes", () => {
  assert.deepEqual(FRAME_CODES.size, { compact: 1, narrow: 2, regular: 3 });
  assert.equal(FRAME_CODES.on.back, 22, "back is 22: 21 is the search box's listen switch, host side");
});

test("the page reads the size class after the view's lists, and a view without one reads as no size", () => {
  // Seventeen numbers, an empty entries list, an empty tabs list, the kinds list, then the size class.
  const head = "1 0 0 0 0 375 0 1 0 0 38 3 0 0";
  const sixteen = Array.from({ length: 17 }, () => 0);
  const withSize = readFrameAnswer(`${head} ${[...sixteen, 0, 0, 0, 1].join(" ")}`);
  const without = readFrameAnswer(`${head} ${[...sixteen, 0, 0, 0].join(" ")}`);
  assert.equal(typeof withSize.view.size, "number");
  assert.equal(without.view.size, 0);
});

test("on a phone the chat's box rides on the keyboard: the app ends above what the keyboard covers", async () => {
  const { readFile } = await import("node:fs/promises");
  const html = await readFile(new URL("../window-frame.html", import.meta.url), "utf8");
  const feel = await readFile(new URL("../window-frame-phone.mjs", import.meta.url), "utf8");
  assert.match(html, /<meta name="viewport" content="[^"]*interactive-widget=resizes-content/, "a browser that can shrink the page for the keyboard does");
  assert.match(html, /html\[data-size="1"\] #app \{[^}]*padding-bottom: max\(calc\(var\(--nav\) \+ var\(--safe-b\)\), var\(--kb, 0px\)\)/, "the app stops above the keyboard, the home indicator's room not added again");
  assert.match(feel, /visualViewport/, "where only the seen part shrinks (iOS), it is measured");
  assert.match(feel, /setProperty\("--kb"/, "and handed to the CSS");
});
