// Q's web rules with no model (mirror-q.mjs), and the consent rule against its LexLean model (MirrorConsent.lex.tex).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BUTTON, LIST, buttonKind, matchLinks, outlineOf, pressConsent } from "../mirror-q.mjs";

const model = readFileSync(new URL("../../../model/network/browser/app/src/MirrorConsent.lex.tex", import.meta.url), "utf8");
const bodyOf = (name) => model.match(new RegExp(`name: ${name},[\\s\\S]*?body: (.*),\\n`))?.[1];

test("the consent model's body is the one this list looks up", () => {
  assert.equal(bodyOf("pressConsent"), "(if ((on =? 1) && ((inBanner =? 1) && (kind =? 0))) then 1 else 0)");
});

test("the page's consent list is the proved file, byte for byte", () => {
  assert.equal(LIST, readFileSync(new URL("../mirror-consent.answers", import.meta.url), "utf8"));
});

test("what is not three whole numbers from 0 up still answers as it did", () => {
  for (const bad of [undefined, null, true, false, "1", "0", 1.5, NaN, Infinity, -1]) {
    assert.equal(pressConsent(bad, 1, 1), 0);
    assert.equal(pressConsent(0, bad, 1), 0);
    assert.equal(pressConsent(0, 1, bad), 0);
  }
  assert.equal(pressConsent(-0, 1, 1), 1);
});

test("the consent model's proved sentences hold", () => {
  for (let k = 0; k <= 8; k += 1) for (let on = 0; on <= 8; on += 1) for (let b = 0; b <= 8; b += 1) {
    const p = pressConsent(k, on, b);
    if (k === BUTTON.accept) assert.equal(p, 0, "accept is never pressed");
    if (p === 1) assert.equal(k, BUTTON.decline, "only a decline button is pressed");
    if (b === 0) assert.equal(p, 0, "nothing outside a consent banner is pressed");
    if (on === 0) assert.equal(p, 0, "nothing is pressed when switched off");
  }
});

test("banner buttons fall in the expected kinds", () => {
  for (const t of ["Reject all", "REJECT ALL", "Decline", "Refuse all", "Only necessary", "Accept only necessary", "Use necessary cookies only", "Necessary cookies only", "Continue without accepting", "Reject and close", "Allow essential cookies", "No, thanks"]) assert.equal(buttonKind(t), BUTTON.decline, t);
  for (const t of ["Accept all", "I agree", "Allow all cookies", "OK", "Got it", "Accept & close", "Agree and proceed"]) assert.equal(buttonKind(t), BUTTON.accept, t);
  for (const t of ["Manage settings", "Cookie preferences", "More options", "Customize"]) assert.equal(buttonKind(t), BUTTON.settings, t);
  assert.equal(buttonKind(""), BUTTON.other);
  assert.equal(buttonKind("Subscribe to our newsletter"), BUTTON.other);
});

test("a link is named by its words; ties between targets are said, not guessed", () => {
  const items = [{ text: "World", href: "/world" }, { text: "World news", href: "/world-news" }, { text: "Sport", href: "/sport" }, { text: "Sign in", href: "/login" }, { text: "sign  in", href: "/login" }];
  assert.deepEqual(matchLinks("world", items).pick, 0);
  assert.equal(matchLinks("world news", items).pick, 1);
  assert.equal(matchLinks("Sport!", items).pick, 2);
  assert.equal(matchLinks("sign in", items).pick, 3, "the same target twice is one");
  assert.ok(matchLinks("weather", items).none);
  assert.ok(matchLinks("", items).none);
  const tie = matchLinks("news", [{ text: "Local news", href: "/a" }, { text: "Business news", href: "/b" }]);
  assert.equal(tie.several.length, 2, "partial matches to different places are said, not guessed");
  const exact = matchLinks("World", [{ text: "World", href: "/footer-world", inView: false }, { text: "World", href: "/world", inView: true }]);
  assert.equal(exact.pick, 1, "the exact match on screen is pressed");
  assert.equal(exact.others, 1);
});

test("a page becomes parts with a brief of first sentences", () => {
  const o = outlineOf([{ heading: 1, text: "Holograms" }, { heading: 0, text: "A hologram records light. It is old." }, { heading: 2, text: "History" }, { heading: 0, text: "Gabor made the first one in 1947. Then lasers came." }]);
  assert.deepEqual(o.parts.map((p) => p.heading), ["Holograms", "History"]);
  assert.equal(o.parts[0].first, "A hologram records light.");
  assert.deepEqual(o.brief, ["Holograms: A hologram records light.", "History: Gabor made the first one in 1947."]);
  const long = outlineOf([{ heading: 2, text: "Long" }, { heading: 0, text: Array(1300).fill("word").join(" ") }], { most: 600 });
  assert.deepEqual(long.parts.map((p) => p.words), [600, 600, 100]);
});

test("a site's refusal of an automated browser is known by status or a title that is only a refusal", async () => {
  const { refusedHere } = await import("../mirror-q.mjs");
  assert.equal(refusedHere({ status: 403, title: "IMDb" }), true);
  assert.equal(refusedHere({ status: 429, title: "" }), true);
  assert.equal(refusedHere({ status: 200, title: "Pardon Our Interruption..." }), true);
  assert.equal(refusedHere({ status: 200, title: "Just a moment..." }), true);
  assert.equal(refusedHere({ status: 200, title: "Access denied: how a court ruled on data" }), false);
  assert.equal(refusedHere({ status: 200, title: "The Verge" }), false);
  assert.equal(refusedHere({ status: 200, title: "Bloomberg - Are you a robot?" }), true);
  assert.equal(refusedHere({ status: 200, title: "Robots - Are you a robot fan? | Blog" }), false);
});

import { publicOK } from "../mirror-q.mjs";
test("a public read reaches only public web addresses", () => {
  for (const ok of ["https://en.wikipedia.org/wiki/Linux", "http://example.com/", "https://1.1.1.1/"]) assert.ok(publicOK(ok), ok);
  for (const no of ["http://localhost:8782/", "http://127.0.0.1/", "http://10.0.0.5/", "http://192.168.1.1/", "http://172.20.0.1/", "http://169.254.169.254/latest/meta-data", "http://[::1]/", "http://printer.local/", "http://100.64.0.1/", "file:///etc/passwd", "https://user:pw@example.com/", "ftp://example.com/", "not a url"]) assert.ok(!publicOK(no), no);
});
