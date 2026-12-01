// npm version ranges over the runtime kernel's `semver` word (HK-19): what an in-tab installer asks to choose a
// package's version. It reads a range's text (`||`, hyphen ranges, x-ranges and partial versions, ^ and ~, a leading
// `v` or `=`) into sets of comparisons, as npm's semver 7 reads them, and puts every comparison to the kernel:
// `semver <op> <version> <bound>`, op one of eq gt gte lt lte caret tilde, answered yes, no or invalid. Whether a
// version satisfies, and which of two candidates is greater, are always the kernel's answers. maxSatisfying only tries
// the candidates greatest first by their numbers and stops at the first the kernel admits: a search order, held to the
// kernel's order by test/semver.test.mjs, so a package with hundreds of versions costs a few questions, not hundreds.
//
// Prereleases: a release against a prerelease bound is exact (the bound is read as its release); a prerelease satisfies
// only a range that names a prerelease of its own version (npm's rule). Two prereleases of one version are ordered as
// semver 2.0 orders them (identifiers left to right; a numeric one below a text one; numbers by value, text by its
// characters' codes; more identifiers above fewer when the rest are equal), every comparison of two numbers (a value,
// a character's code, a count) put to the kernel as the order of two versions. A component over nine digits is refused by
// the kernel.

const failure = (code, message) => Object.assign(new Error(message), { code });
const NUMBER = /^(0|[1-9]\d{0,8})$/;
const WILD = /^(\*|x|X)$/;

/** A version's place in maxSatisfying's search: [major, minor, patch, 1 for a release or 0 for a prerelease], or null. */
function searchKey(version) {
  const m = typeof version === "string" ? /^v?(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})(-[0-9A-Za-z.-]+)?$/.exec(version) : null;
  return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : 0] : null;
}

/** A version written in a range: [major, minor, patch] with null for a wildcard or a missing part. */
function partial(text) {
  const bare = text.replace(/^[v=]+/, "");
  if (bare === "" || WILD.test(bare)) return [null, null, null];
  // A prerelease is taken only on a whole version (1.0.0-beta.2), as npm takes it; build metadata is ignored, as npm ignores it.
  const pre = /^(\d+\.\d+\.\d+)-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)(?:\+[0-9A-Za-z.-]+)?$/.exec(bare);
  if (pre) return Object.assign(partial(pre[1]), { pre: pre[2] });
  if (/^\d+\.\d+\.\d+\+[0-9A-Za-z.-]+$/.test(bare)) return partial(bare.slice(0, bare.indexOf("+")));
  if (/[-+]/.test(bare)) throw failure("semver.prerelease", `${text}: a prerelease is read only on a whole version`);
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
  if (p.pre !== undefined) {
    const ops = { "^": "caret", "~": "tilde", "~>": "tilde", ">": "gt", ">=": "gte", "<": "lt", "<=": "lte", "=": "eq", "": "eq" };
    return [[ops[op], v(p), p.pre]];
  }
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
      const out = low[0] === null ? [] : [low.pre !== undefined ? ["gte", v(low), low.pre] : ["gte", v(filled(low))]];
      if (high[0] !== null) out.push(high.pre !== undefined ? ["lte", v(high), high.pre] : high[2] !== null ? ["lte", v(high)] : ["lt", v(above(high))]);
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
  // A release against a prerelease bound: the bound read as its release, the operator moved where that changes it
  // (no release lies between A-pre and A, so >A-pre admits what >=A admits, <=A-pre what <A admits, and =A-pre none).
  const releaseHolds = async (bare, op, bound, pre) => {
    if (pre === undefined) return ask(op, bare, bound);
    if (op === "eq") return false;
    return ask(op === "gt" ? "gte" : op === "lte" ? "lt" : op, bare, bound);
  };
  // Two numbers ordered by the kernel, as the versions n.0.0 and m.0.0.
  const order = async (n, m) => ((await ask("gt", `${n}.0.0`, `${m}.0.0`)) ? 1 : (await ask("lt", `${n}.0.0`, `${m}.0.0`)) ? -1 : 0);
  const NUMERIC = /^(0|[1-9]\d*)$/;
  // Two prerelease identifier lists of one version, as semver 2.0 orders them: -1, 0 or 1.
  const comparePre = async (pa, pb) => {
    const a = pa.split("."), b = pb.split(".");
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
      if (a[i] === b[i]) continue;
      const na = NUMERIC.test(a[i]), nb = NUMERIC.test(b[i]);
      if (na && nb) return order(a[i], b[i]);
      if (na !== nb) return na ? -1 : 1;
      for (let k = 0; k < Math.min(a[i].length, b[i].length); k += 1) if (a[i][k] !== b[i][k]) return order(a[i].charCodeAt(k), b[i].charCodeAt(k));
      return order(a[i].length, b[i].length);
    }
    return order(a.length, b.length);
  };
  // A prerelease T-p: only in a set that names a prerelease of T itself (npm's rule); against a bound of another
  // version, T's order is the kernel's; against a prerelease of T, the two prereleases' order (comparePre).
  const prereleaseHolds = async (tuple, pre, op, bound, boundPre) => {
    if (bound !== tuple) return op === "eq" ? false : ask(op, tuple, bound);
    if (boundPre === undefined) return op === "lt" || op === "lte";
    const c = boundPre === pre ? 0 : await comparePre(pre, boundPre);
    return op === "eq" ? c === 0 : op === "gt" ? c > 0 : op === "lt" ? c < 0 : op === "lte" ? c <= 0 : c >= 0;
  };
  const satisfiesParsed = async (version, alternatives) => {
    if (typeof version !== "string") return false;
    const bare = version.replace(/^v/, "");
    const pre = /^(\d+\.\d+\.\d+)-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)$/.exec(bare);
    if (!release(version) && !pre) return false;
    for (const all of alternatives) {
      if (pre && !all.some(([, bound, boundPre]) => boundPre !== undefined && bound === pre[1])) continue;
      let ok = true;
      for (const [op, bound, boundPre] of all) {
        const holds = pre ? await prereleaseHolds(pre[1], pre[2], op, bound, boundPre) : await releaseHolds(bare, op, bound, boundPre);
        if (!holds) { ok = false; break; }
      }
      if (ok) return true;
    }
    return false;
  };
  const compareRelease = async (a, b) => ((await ask("gt", a, b)) ? 1 : (await ask("lt", a, b)) ? -1 : 0);
  // A prerelease sorts below its release; two prereleases of one version by comparePre.
  const compare = async (a, b) => {
    const [ta, pa] = a.split(/-(.*)/s), [tb, pb] = b.split(/-(.*)/s);
    const byTuple = await compareRelease(ta, tb);
    if (byTuple !== 0 || (pa === undefined && pb === undefined)) return byTuple;
    if (pa === undefined) return 1;
    if (pb === undefined) return -1;
    if (pa === pb) return 0;
    return comparePre(pa, pb);
  };
  return Object.freeze({
    satisfies: async (version, range) => satisfiesParsed(version, parseRange(range)),
    async maxSatisfying(versions, range) {
      const alternatives = parseRange(range);
      let best = null, bestTuple = null;
      const unknown = []; // prereleases whose satisfying cannot be answered: refused only if one could be the greatest
      const consider = async (version) => {
        let holds;
        try { holds = await satisfiesParsed(version, alternatives); } catch (error) { if (error.code !== "semver.prerelease") throw error; unknown.push(version); return; }
        if (!holds) return;
        if (best === null || (await compare(version.replace(/^v/, ""), best.replace(/^v/, ""))) > 0) best = version;
      };
      // Greatest first by number; a release before its own prereleases. Once one is admitted, no version of a smaller
      // release can be greater, so the search stops there.
      const numbered = [], other = [];
      for (const version of versions) { const key = searchKey(version); (key ? numbered : other).push([key, version]); }
      numbered.sort(([a], [b]) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2] || b[3] - a[3]);
      for (const [key, version] of numbered) {
        if (bestTuple !== null && (key[0] !== bestTuple[0] || key[1] !== bestTuple[1] || key[2] !== bestTuple[2])) break;
        await consider(version);
        if (best !== null && bestTuple === null) bestTuple = searchKey(best);
      }
      for (const [, version] of other) await consider(version);
      for (const version of unknown) {
        const tuple = version.replace(/^v/, "").split("-")[0];
        // A prerelease of T is below every version of a greater T and below T's release; only then is it known not to win.
        if (best === null || !(await compareRelease(best.replace(/^v/, "").split("-")[0], tuple) > 0 || (!/-/.test(best) && best.replace(/^v/, "") === tuple))) {
          throw failure("semver.prerelease", `${version} might be the greatest version for ${range}, and the order of two prereleases is not the kernel's to answer yet`);
        }
      }
      return best;
    },
    compare,
  });
}
