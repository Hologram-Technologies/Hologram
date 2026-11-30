// npm version ranges over the runtime kernel's `semver` word (HK-19): what an in-tab installer asks to choose a
// package's version. It reads a range's text (`||`, hyphen ranges, x-ranges and partial versions, ^ and ~, a leading
// `v` or `=`) into sets of comparisons, as npm's semver 7 reads them, and puts every comparison to the kernel:
// `semver <op> <version> <bound>`, op one of eq gt gte lt lte caret tilde, answered yes, no or invalid. It decides no
// order itself: which version is greater is always the kernel's answer.
//
// Release versions only. A prerelease or build-tagged version never satisfies a range here (npm's default for a range
// that names no prerelease), and a range that names one is refused (`semver.prerelease`). A component over nine
// digits is refused by the kernel.

const failure = (code, message) => Object.assign(new Error(message), { code });
const NUMBER = /^(0|[1-9]\d{0,8})$/;
const WILD = /^(\*|x|X)$/;

/** A version written in a range: [major, minor, patch] with null for a wildcard or a missing part. */
function partial(text) {
  const bare = text.replace(/^[v=]+/, "");
  if (bare === "" || WILD.test(bare)) return [null, null, null];
  if (/[-+]/.test(bare)) throw failure("semver.prerelease", `${text}: prerelease and build-tagged versions are not resolved here`);
  const parts = bare.split(".");
  if (parts.length > 3) throw failure("semver.range", `${text} is not a version`);
  const out = parts.map((p) => (WILD.test(p) ? null : NUMBER.test(p) ? Number(p) : (() => { throw failure("semver.range", `${text} is not a version`); })()));
  for (let i = 1; i < out.length; i += 1) if (out[i - 1] === null && out[i] !== null) throw failure("semver.range", `${text} is not a version`);
  while (out.length < 3) out.push(null);
  return out;
}
const v = ([a, b, c]) => `${a}.${b}.${c}`;
const filled = (p) => p.map((x) => x ?? 0);
/** The first version above every version a partial names: 1.2 -> 1.3.0, 1 -> 2.0.0. */
const above = ([a, b]) => (b === null ? [a + 1, 0, 0] : [a, b + 1, 0]);

/** One comparator (">=1.2", "^0.3", "1.x", "~1") as comparisons [op, version]. An empty list matches every version. */
function comparator(text) {
  const m = /^(\^|~>?|>=|<=|>|<|=)?\s*(.*)$/.exec(text);
  const op = m[1] ?? "";
  const p = partial(m[2]);
  const [a, b, c] = p;
  if (a === null) return op === "<" || op === ">" ? [["lt", "0.0.0"]] : [];
  const exact = c !== null;
  switch (op) {
    case "^":
      if (exact) return [["caret", v(p)]];
      if (a > 0 || b === null) return [["gte", v(filled(p))], ["lt", v([a + 1, 0, 0])]];
      return [["gte", v(filled(p))], ["lt", v([0, b + 1, 0])]];
    case "~": case "~>":
      if (exact) return [["tilde", v(p)]];
      return [["gte", v(filled(p))], ["lt", v(above(p))]];
    case ">": return exact ? [["gt", v(p)]] : [["gte", v(above(p))]];
    case ">=": return [["gte", v(filled(p))]];
    case "<": return [["lt", v(filled(p))]];
    case "<=": return exact ? [["lte", v(p)]] : [["lt", v(above(p))]];
    default: return exact ? [["eq", v(p)]] : [["gte", v(filled(p))], ["lt", v(above(p))]];
  }
}

/** A range's text as a list of alternatives, each a list of comparisons that must all hold. */
export function parseRange(range) {
  if (typeof range !== "string" || range.length > 1024) throw failure("semver.range", "a range is text of at most 1024 characters");
  return range.split("||").map((alternative) => {
    const text = alternative.trim().replace(/(\^|~>?|>=|<=|>|<|=)\s+/g, "$1");
    const hyphen = /^(\S+)\s+-\s+(\S+)$/.exec(text);
    if (hyphen) {
      const low = partial(hyphen[1]);
      const high = partial(hyphen[2]);
      const out = low[0] === null ? [] : [["gte", v(filled(low))]];
      if (high[0] !== null) out.push(high[2] !== null ? ["lte", v(high)] : ["lt", v(above(high))]);
      return out;
    }
    return text === "" ? [] : text.split(/\s+/).flatMap(comparator);
  });
}

/** Whether a version is one the kernel can be asked about: a release version, three components. */
const release = (version) => typeof version === "string" && /^\d+\.\d+\.\d+$/.test(version.replace(/^v/, ""));

/**
 * The range resolver over `decide`, the runtime kernel's word (kernels.semver.decide). Gives:
 *   satisfies(version, range)          true or false; a prerelease or malformed version is false
 *   maxSatisfying(versions, range)     the greatest version that satisfies, or null
 *   compare(a, b)                      -1, 0 or 1, by the kernel
 */
export function semverResolver(decide) {
  if (typeof decide !== "function") throw failure("semver.decide", "a resolver needs the runtime kernel's semver word");
  const ask = async (op, a, b) => {
    const answer = String(await decide(`${op} ${a} ${b}`)).trim();
    if (answer === "yes") return true;
    if (answer === "no") return false;
    throw failure("semver.invalid", `the kernel answered ${answer} to "${op} ${a} ${b}"`);
  };
  const satisfiesParsed = async (version, alternatives) => {
    if (!release(version)) return false;
    const bare = version.replace(/^v/, "");
    for (const all of alternatives) {
      let ok = true;
      for (const [op, bound] of all) if (!(await ask(op, bare, bound))) { ok = false; break; }
      if (ok) return true;
    }
    return false;
  };
  const compare = async (a, b) => ((await ask("gt", a, b)) ? 1 : (await ask("lt", a, b)) ? -1 : 0);
  return Object.freeze({
    satisfies: async (version, range) => satisfiesParsed(version, parseRange(range)),
    async maxSatisfying(versions, range) {
      const alternatives = parseRange(range);
      let best = null;
      for (const version of versions) {
        if (!(await satisfiesParsed(version, alternatives))) continue;
        const bare = version.replace(/^v/, "");
        if (best === null || (await compare(bare, best.replace(/^v/, ""))) > 0) best = version;
      }
      return best;
    },
    compare,
  });
}
