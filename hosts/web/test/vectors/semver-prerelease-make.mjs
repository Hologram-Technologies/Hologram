// Writes semver-prerelease-npm-7.7.3.json: npm's semver 7.7.3 answering satisfies() for versions and prereleases
// against ranges with prerelease bounds, the outside witness for semver.mjs's prerelease reading.
// Usage: node semver-prerelease-make.mjs <path to a folder where `npm install semver@7.7.3` was run>
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const semver = createRequire(`${process.argv[2]}/`)("semver");
if (semver.SEMVER_SPEC_VERSION !== "2.0.0" || createRequire(`${process.argv[2]}/`)("semver/package.json").version !== "7.7.3") throw new Error("not semver 7.7.3");
const versions = ["0.9.0", "1.0.0", "1.0.1", "1.2.3", "1.9.0", "2.0.0", "2.1.0", "7.0.0", "7.24.0", "8.0.0", "1.0.0-beta.2", "1.0.0-beta.1", "1.0.0-0", "2.0.0-0", "2.0.0-alpha", "7.0.0-0", "7.0.0-beta.3", "8.0.0-0", "1.2.3-rc.1", "1.2.4-rc.1"];
const ranges = ["^1.0.0-beta.2", "^7.0.0-0", ">=1.0.0-beta.2", ">1.0.0-beta.2", "<=2.0.0-0", "<2.0.0-0", "=1.0.0-beta.2", "1.0.0-beta.2", "~1.2.3-rc.1", ">=1.0.0-beta.2 <2.0.0", "^7.0.0-0 || ^8.0.0-0", "1.0.0-beta.2 - 2.0.0", "1.0.0 - 2.0.0-0", "^1.2.3-rc.1", ">=7.0.0-0 <8.0.0", "1.2.3-rc.1+build.5"];
const satisfies = [];
for (const range of ranges) for (const version of versions) satisfies.push([version, range, semver.satisfies(version, range)]);
writeFileSync(new URL("./semver-prerelease-npm-7.7.3.json", import.meta.url), JSON.stringify({ source: "npm semver 7.7.3: satisfies(version, range), prerelease bounds and versions", satisfies }) + "\n");
console.log(`${satisfies.length} cases`);
