import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the welcome page runs no script, takes nothing from outside itself, shows the front page's Earth, and its button enters the frame", () => {
  const html = readFileSync(new URL("../welcome.html", import.meta.url), "utf8");
  assert.match(html, /default-src 'none'; style-src 'self'; img-src 'self'; media-src 'self'; font-src 'self'/);
  assert.doesNotMatch(html, /<script|script-src/);
  assert.doesNotMatch(html, /https?:\/\//);
  assert.match(html, /<video class="earth" src="\.\/media\/earth\.mp4" poster="\.\/media\/earth-poster\.jpg" autoplay muted loop playsinline/);
  assert.match(html, /<a class="enter" id="enter" autofocus href="\.\/agents\.html\?frame">/);
  assert.match(html, /<h1>Welcome to Hologram<\/h1>\s*<p>Self-verifying agentic operating system\.<\/p>/);
});
