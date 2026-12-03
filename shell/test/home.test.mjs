// The site's root (index.html, home.mjs): it opens Holospace on its start page, and carries a link as it was written.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { home } from "../home.mjs";

const text = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("the root with nothing named opens the start page: space.html with no app", () => {
  assert.equal(home({ search: "", hash: "" }), "./space.html");
  assert.equal(home(), "./space.html");
});

test("a link to an app is carried whole, query and fragment, to the page that reads it", () => {
  const label = `blake3:${"ab".repeat(32)}`;
  assert.equal(home({ search: "", hash: `#app=${label}&holo=./fixtures/Calculator.holo` }), `./space.html#app=${label}&holo=./fixtures/Calculator.holo`);
  assert.equal(home({ search: `?open=${"cd".repeat(32)}`, hash: "#welcome" }), `./space.html?open=${"cd".repeat(32)}#welcome`);
  assert.equal(home({ search: "", hash: `#holo://${label}` }), `./space.html#holo://${label}`);
});

test("a link written for the kernel console, which the root was before, still opens there", () => {
  const sha = `sha256:${"ef".repeat(32)}`;
  assert.equal(home({ search: "", hash: `#blake3:${"ab".repeat(32)}` }), `./console.html#blake3:${"ab".repeat(32)}`);
  assert.equal(home({ search: "", hash: `#${sha}@https://example.org/app.holo` }), `./console.html#${sha}@https://example.org/app.holo`);
  // Written percent-encoded, as a browser may copy it: read as console.html's openLink reads it.
  assert.equal(home({ search: "", hash: `#${sha}%40https://example.org/app.holo` }), `./console.html#${sha}%40https://example.org/app.holo`);
  // Not such a link, and not decodable: space.html's to refuse.
  assert.equal(home({ search: "", hash: "#blake3:short" }), "./space.html#blake3:short");
  assert.equal(home({ search: "", hash: "#%E0%A4%A" }), "./space.html#%E0%A4%A");
});

test("index.html runs home.mjs and nothing else, under a policy that allows only that, with a link for a browser that runs no script", async () => {
  const html = await text("index.html");
  const policy = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html)[1];
  const directives = Object.fromEntries(policy.split(";").map((part) => part.trim().split(/\s+/)).map(([name, ...sources]) => [name, sources]));
  assert.deepEqual(directives, { "default-src": ["'none'"], "script-src": ["'self'"], "form-action": ["'none'"], "base-uri": ["'none'"], "object-src": ["'none'"], "require-trusted-types-for": ["'script'"], "trusted-types": ["'none'"] });
  assert.deepEqual([...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].map(([, attributes, body]) => [attributes.trim(), body]), [['type="module" src="./home.mjs"', ""]]);
  assert.match(html, /<a href="\.\/space\.html">/);
  // The start page it opens is the one space.html shows when no app is named.
  assert.match(await text("space.mjs"), /if \(blank\) await welcome\(\); else await start\(\);/);
});
