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
  assert.throws(() => parseRange(">=1.2-beta.1"), { code: "semver.prerelease" }, "a prerelease on a partial version");
  assert.throws(() => parseRange("1.2.3.4"), { code: "semver.range" });
  assert.throws(() => parseRange("x.2"), { code: "semver.range" });
  assert.throws(() => parseRange("01.2.3"), { code: "semver.range" });
  assert.throws(() => semverResolver(null), { code: "semver.decide" });
});

// Prerelease bounds and versions, held to npm's semver 7.7.3 (test/vectors/semver-prerelease-make.mjs wrote the cases).
// Every case is npm's answer, or refused (semver.prerelease) where it needs an order between two prereleases of one
// version, which the kernel does not answer; a release version is never refused.
test("prerelease bounds and versions are answered as npm answers them, or refused, never guessed", async () => {
  const { satisfies } = await json("./vectors/semver-prerelease-npm-7.7.3.json");
  const resolver = semverResolver((line) => kernels.semver.decide(line));
  let answered = 0, refused = 0;
  for (const [version, range, expected] of satisfies) {
    let got;
    try { got = await resolver.satisfies(version, range); } catch (error) {
      assert.equal(error.code, "semver.prerelease", `${version} ${range}`);
      assert.match(version, /-/, `a release version is never refused: ${version} ${range}`);
      refused += 1; continue;
    }
    assert.equal(got, expected, `${version} satisfies ${range}`);
    answered += 1;
  }
  assert.deepEqual([answered, refused], [satisfies.length, 0], "every case answered as npm answers it");
  // gensync publishes only prereleases; Babel names it ^1.0.0-beta.2, and npm takes its latest, 1.0.0-beta.2.
  assert.equal(await resolver.maxSatisfying(["1.0.0-beta.2"], "^1.0.0-beta.2"), "1.0.0-beta.2");
  assert.equal(await resolver.maxSatisfying(["7.24.0", "7.0.0-beta.3", "8.0.0"], "^7.0.0-0"), "7.24.0");
});

// maxSatisfying tries versions greatest first by their numbers and stops at the first the kernel admits. Held here to
// the exhaustive search it replaced (every version asked, the greatest kept by the kernel's order) and that search order
// to the kernel's own, over random version lists and ranges, so the shortcut chooses exactly what the kernel would.
test("maxSatisfying's greatest-first search chooses what asking every version would, and its order is the kernel's", async () => {
  const semver = semverResolver(decide);
  let seed = 7;
  const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const version = () => `${rand(3)}.${rand(4)}.${rand(5)}${rand(5) === 0 ? `-beta.${rand(3)}` : ""}`;
  const exhaustive = async (versions, range) => {
    let best = null;
    for (const v of versions) {
      let holds;
      try { holds = await semver.satisfies(v, range); } catch (error) { if (error.code === "semver.prerelease") continue; throw error; }
      if (holds && (best === null || (await semver.compare(v, best)) > 0)) best = v;
    }
    return best;
  };
  const ranges = ["*", "^1.0.0", "~1.2.0", ">=1.1.0 <2.0.0", "1.x", "^0.2.0", "2.1.3", "<1.0.0 || >=2.2.0", "^1.1.0-beta.0"];
  let compared = 0;
  for (let round = 0; round < 40; round += 1) {
    const versions = [...new Set(Array.from({ length: 2 + rand(14) }, version))];
    for (const range of ranges) {
      let fast, slow;
      try { fast = await semver.maxSatisfying(versions, range); } catch (error) { fast = error.code; }
      try { slow = await exhaustive(versions, range); } catch (error) { slow = error.code; }
      if (fast === "semver.prerelease") continue; // refused: two prereleases of one version, which neither search may order
      assert.equal(fast, slow, `${range} over ${versions.join(" ")}`);
      compared += 1;
    }
    const releases = versions.filter((v) => !v.includes("-"));
    for (const a of releases) for (const b of releases) {
      const byNumber = Math.sign(a.split(".").map(Number).reduce((d, n, i) => d || n - b.split(".").map(Number)[i], 0));
      assert.equal(await semver.compare(a, b), byNumber, `${a} against ${b}`);
    }
  }
  assert.ok(compared > 300, `${compared} searches compared`);
});

// semver.org 2.0 §11's own example: each version below the next.
test("two prereleases of one version are ordered as semver 2.0 orders them, every comparison the kernel's", async () => {
  const semver = semverResolver(decide);
  const chain = ["1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta", "1.0.0-beta.2", "1.0.0-beta.11", "1.0.0-rc.1", "1.0.0"];
  for (let i = 0; i < chain.length; i += 1) for (let j = 0; j < chain.length; j += 1) assert.equal(await semver.compare(chain[i], chain[j]), Math.sign(i - j), `${chain[i]} against ${chain[j]}`);
  assert.equal(await semver.maxSatisfying(["1.0.0-next.0", "1.0.0-next.24", "1.0.0-next.3", "0.9.0"], "^1.0.0-next.3"), "1.0.0-next.24");
  assert.equal(await semver.satisfies("1.0.0-next.0", "^1.0.0-next.24"), false);
});
