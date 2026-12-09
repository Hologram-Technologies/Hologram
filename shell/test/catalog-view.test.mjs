import test from "node:test";
import assert from "node:assert/strict";
import { SHELVES, addressOf, wordsQuery, questionOf, coverOf, runOf, countOf, rowsOf, slimOf, API } from "../catalog-view.mjs";

test("catalog: an address is owner/repo or a github.com repository address, and nothing else", () => {
  assert.equal(addressOf("gabrielecirulli/2048"), "gabrielecirulli/2048");
  assert.equal(addressOf(" https://github.com/hextris/hextris.git/ "), "hextris/hextris");
  for (const bad of ["2048", "a/b/c", "https://example.com/a/b", "../x", "a/..", "a b/c", "a/<script>"]) assert.equal(addressOf(bad), null, bad);
});

test("catalog: a question goes only to GitHub's repository search, with the page and order held in range", () => {
  const u = new URL(questionOf({ q: "topic:game", sort: "nonsense", page: 999 }));
  assert.equal(`${u.origin}${u.pathname}`, API); assert.equal(u.searchParams.get("q"), "topic:game"); assert.equal(u.searchParams.get("sort"), "stars"); assert.equal(u.searchParams.get("page"), "34"); assert.equal(u.searchParams.get("per_page"), "30");
  assert.equal(new URL(questionOf({})).searchParams.get("q"), SHELVES[0][1]);
  assert.equal(new URL(questionOf({ q: wordsQuery("chess & more") })).searchParams.get("q"), "chess & more in:name,description,topics");
});

test("catalog: a cover and a run address exist only for a repository name, and the run address is the shell's own page", () => {
  assert.equal(coverOf("a/b"), "https://opengraph.githubassets.com/1/a/b"); assert.equal(coverOf("a/b/../c"), ""); assert.equal(coverOf("javascript:alert(1)"), "");
  assert.equal(runOf("gabrielecirulli/2048"), "./project.html?github=gabrielecirulli%2F2048&embed=1&view=preview&hideNavigation=1"); assert.equal(runOf("https://evil.example/x"), null);
  assert.equal(runOf("a/b", ["localhost:8788", "x y", "<z>"]), "./project.html?github=a%2Fb&embed=1&view=preview&hideNavigation=1&zones=localhost%3A8788");
});

test("catalog: rows are plain text, a row that is not a repository is dropped, a picture only from GitHub's avatar host", () => {
  const got = rowsOf({ total_count: 5000, items: [
    { full_name: "a/b", description: "<img src=x onerror=1>".repeat(40), stargazers_count: 48211, language: "JavaScript", license: { spdx_id: "MIT" }, owner: { avatar_url: "https://avatars.githubusercontent.com/u/1?v=4" } },
    { full_name: "a/b/c", description: "dropped" }, { full_name: "x/y", stargazers_count: -3, license: { spdx_id: "NOASSERTION" }, owner: { avatar_url: "https://evil.example/p.png" } }, null] });
  assert.equal(got.found, 5000); assert.equal(got.total, 1000); assert.deepEqual(got.rows.map((r) => r.address), ["a/b", "x/y"]);
  assert.equal(got.rows[0].about.length, 220); assert.equal(got.rows[0].avatar, "https://avatars.githubusercontent.com/u/1?v=4&s=96"); assert.equal(got.rows[0].licence, "MIT");
  assert.equal(got.rows[1].avatar, ""); assert.equal(got.rows[1].stars, 0); assert.equal(got.rows[1].licence, "");
  assert.deepEqual(rowsOf(slimOf({ total_count: 5000, items: [{ full_name: "a/b", stargazers_count: 7, extra: "gone" }] })).rows.map((r) => [r.address, r.stars]), [["a/b", 7]]);
  assert.deepEqual(rowsOf(null), { found: 0, total: 0, rows: [] });
});

test("catalog: counts are short", () => { assert.deepEqual([999, 1234, 48211, 2400000].map(countOf), ["999", "1.2k", "48k", "2.4m"]); });

test("catalog: every shelf is a name and one question", () => { assert.ok(SHELVES.length >= 8); for (const [name, q] of SHELVES) { assert.match(name, /^[A-Z][a-z ]+$/); assert.ok(q.length > 5); } });
