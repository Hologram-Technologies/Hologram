// Version ranges (semver.mjs) over the runtime kernel's semver word (HK-19), held to npm's own semver 7.7.3: every
// comparison the kernel answers against test/vectors/semver-npm-7.7.3.json, and every range case against
// test/vectors/semver-ranges-npm-7.7.3.json, read through the pinned kernel. npm's package is the outside witness:
// it shares no code with the kernel or with semver.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import { parseRange, semverResolver } from "../semver.mjs";
import { json, kernels } from "./helpers.mjs";

const comparisons = await json("./vectors/semver-npm-7.7.3.json");
const ranges = await json("./vectors/semver-ranges-npm-7.7.3.json");
const decide = (line) => kernels.semver.decide(line);

test(`the kernel answers all ${comparisons.vectors.length} comparisons as npm's semver does, and refuses what it does not resolve`, async () => {
  const wrong = [];
  for (const [request, response] of comparisons.vectors) {
    const answer = await decide(request.slice("semver ".length));
    if (answer !== response) wrong.push(`${request}: ${answer}, npm ${response}`);
  }
  assert.deepEqual(wrong, []);
});

test(`every one of ${ranges.satisfies.length} range cases is answered as npm's semver answers it`, async () => {
  const resolver = semverResolver(decide);
  const wrong = [];
  for (const [version, range, expected] of ranges.satisfies) {
    const got = await resolver.satisfies(version, range);
    if (got !== expected) wrong.push(`${version} in "${range}": ${got}, npm ${expected}`);
  }
  assert.deepEqual(wrong, []);
});

test("maxSatisfying picks npm's version for every range", async () => {
  const resolver = semverResolver(decide);
  const versions = [...new Set(ranges.satisfies.map(([v]) => v))].filter((v) => !v.includes("-"));
  for (const [range, expected] of ranges.maxSatisfying) assert.equal(await resolver.maxSatisfying(versions, range), expected, range);
});

test("ranges it does not resolve are refused with a code, never guessed", () => {
  assert.throws(() => parseRange(">=1.2.3-beta.1"), { code: "semver.prerelease" });
  assert.throws(() => parseRange("1.2.3.4"), { code: "semver.range" });
  assert.throws(() => parseRange("x.2"), { code: "semver.range" });
  assert.throws(() => parseRange("01.2.3"), { code: "semver.range" });
  assert.throws(() => semverResolver(null), { code: "semver.decide" });
});
