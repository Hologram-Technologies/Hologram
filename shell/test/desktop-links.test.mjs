// What a hologram:// link opens in the desktop app (desktop/links.cjs): a page of Hologram's own origin, nothing else.
import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const { pageOf } = createRequire(import.meta.url)("../../desktop/links.cjs");
const O = "https://gethologram.ai";

test("a hologram:// link opens Hologram's page, its home when it names none, and nothing outside Hologram", () => {
  assert.equal(pageOf("hologram://open", O), `${O}/agents.html`);
  assert.equal(pageOf("hologram://open/", O), `${O}/agents.html`);
  assert.equal(pageOf("hologram://open/agents.html?project=abc#x", O), `${O}/agents.html?project=abc#x`);
  assert.equal(pageOf("hologram://space.html", O), `${O}/space.html`);
  assert.equal(pageOf("hologram://open//evil.example/x", O), `${O}/evil.example/x`, "a doubled slash stays a path of Hologram's");
  assert.equal(pageOf("https://evil.example/", O), null);
  assert.equal(pageOf("javascript:alert(1)", O), null);
  assert.equal(pageOf("not a link", O), null);
});
