// The κ of what a CI run tests: the BLAKE3 label of its exact inputs, so a run never tests twice what a run already
// passed. The inputs are the repository's whole tree (git's content address of every file, this script, the plan and
// the workflows among them) and the runner image the jobs run on; the browsers and Node.js are pinned by the workflow
// files, which are in the tree. Keyed on the whole tree and not on shell/ alone, since the shell's tests read files
// outside it (test/site.test.mjs reads .github/workflows/pages.yml).
//
//   node .github/ci-kappa.mjs [tree]   prints blake3:<64 hex>; the tree defaults to HEAD's
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { blake3Hex } from "../hosts/web/vendor/prism-code/src/blake3.mjs";

export const SCHEME = "holospace/ci-pass/1";

/** The record of a run's inputs: `tree` a git tree id, `image` the runner image ("ubuntu24 20251130.1"). */
export const ciRecord = ({ tree, image }) => {
  if (!/^[0-9a-f]{40}([0-9a-f]{24})?$/.test(tree)) throw new Error(`${tree} is no git tree id`);
  return new TextEncoder().encode(`${SCHEME}\ntree ${tree}\nimage ${image}\n`);
};

/** The κ of those inputs: the BLAKE3 of their record, the exact bytes a mark keeps. */
export const ciKappa = (inputs) => `blake3:${blake3Hex(ciRecord(inputs))}`;

export const SCOPED_SCHEME = "holospace/ci-pass-scoped/1";

/**
 * The κ of a job that reads only some paths: `scope` names the job, `entries` pairs each path with git's content address
 * of it at the commit (a tree or blob id, or "absent"), `image` the runner image. A change outside those paths leaves the
 * κ as it was, so a pull request that touches only docs/ or another kernel never rebuilds the desktop installers. The
 * paths are the workflow's own path filter: whatever the filter says can start the job is what the κ holds it to.
 */
export const scopedRecord = ({ scope, entries, image }) => {
  if (!/^[a-z0-9-]+$/.test(scope)) throw new Error(`${scope} is no scope name`);
  const lines = [...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([path, id]) => {
    if (id !== "absent" && !/^[0-9a-f]{40}([0-9a-f]{24})?$/.test(id)) throw new Error(`${id} is no git object id`);
    return `path ${path} ${id}\n`;
  });
  return new TextEncoder().encode(`${SCOPED_SCHEME}\nscope ${scope}\nimage ${image}\n${lines.join("")}`);
};

/** The κ of those inputs: the BLAKE3 of their record, the exact bytes a mark keeps. */
export const scopedKappa = (inputs) => `blake3:${blake3Hex(scopedRecord(inputs))}`;

/**
 * Hologram's root record at a commit: its tree, and one line per scope a workflow keeps passes for, the κ of a kept pass
 * whose record names that commit's inputs, or "none". A list of which passes exist for the tree, not a proof of anything.
 */
export const ROOT_SCHEME = "holospace/root/1";

/**
 * The paths a workflow's `pull_request` filter names, as the κ reads them: read from the workflow file itself, so the κ
 * and the filter cannot drift apart. A glob is cut to the directory before its first wildcard ("hosts/web/**" is shell,
 * "hosts/web/test/specs/app*.json" is hosts/web/test/specs), which holds the κ to at least what the filter can start on. A
 * negated entry is dropped, which only widens it. Reads the inline form (paths: ["a", "b"]) and the block form.
 */
export const filterPaths = (text) => {
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((l) => /^ {2}pull_request:\s*$/.test(l));
  if (at < 0) throw new Error("no pull_request trigger");
  const out = [];
  for (let i = at + 1; i < lines.length && !/^ {0,2}\S/.test(lines[i]); i++) {
    const inline = lines[i].match(/^ {4}paths:\s*\[(.*)\]\s*$/);
    if (inline) { out.push(...JSON.parse(`[${inline[1]}]`)); break; }
    if (/^ {4}paths:\s*$/.test(lines[i])) {
      for (let j = i + 1; j < lines.length && /^ {6}- /.test(lines[j]); j++) out.push(JSON.parse(lines[j].replace(/^ {6}- /, "").trim()));
      break;
    }
  }
  if (out.length === 0) throw new Error("the pull_request trigger names no paths");
  return [...new Set(out.filter((p) => !p.startsWith("!")).map((p) => {
    const cut = p.search(/[*?[{]/);
    return (cut < 0 ? p : p.slice(0, cut)).replace(/\/[^/]*$/, (m) => (cut < 0 ? m : "")).replace(/\/$/, "") || ".";
  }))];
};

/** git's content address of `path` at `rev`, or "absent" when the commit holds no such path. */
const objectId = (rev, path) => {
  try {
    return execFileSync("git", ["rev-parse", "--verify", "--quiet", `${rev}:${path}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "absent";
  }
};

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  // The runner image and the exact Node.js: "22" in a workflow is whichever 22 is newest that day.
  const image = `${process.env.ImageOS ?? "local"} ${process.env.ImageVersion ?? "local"} node ${process.version}`;
  //   node .github/ci-kappa.mjs --scope <name> <path>...   the κ of only those paths (files or directories) at HEAD
  //   node .github/ci-kappa.mjs --workflow <file> <scope> <record> [--without <path>...]
  //   the κ of the paths that workflow's pull_request filter names (less any --without), the workflow, this script and
  //   the kappa-pass action that judges a pass; <record> receives the exact bytes that κ is the BLAKE3 of
  //   node .github/ci-kappa.mjs --of <file>   the κ of a file's bytes: a kept record's must be its mark's name
  //   node .github/ci-kappa.mjs --record <out> <tree>   a tree's κ, its record written to <out>
  //   node .github/ci-kappa.mjs --root <out> <tree> "<scope> <κ|none>"...   Hologram's root record at a commit: its
  //   tree, and for each scope the κ of a kept pass that names this commit's inputs, or none; written to <out>
  //   node .github/ci-kappa.mjs [tree]        the whole tree's κ
  const { readFileSync, writeFileSync } = await import("node:fs");
  const [mode, ...args] = process.argv.slice(2);
  const scoped = (scope, paths) => scopedRecord({ scope, entries: paths.map((p) => [p, objectId("HEAD", p)]), image });
  const modes = {
    "--of": ([file]) => `blake3:${blake3Hex(readFileSync(file))}`,
    "--workflow": ([file, scope, out, ...rest]) => {
      const without = rest[0] === "--without" ? rest.slice(1) : [];
      const paths = [...new Set([...filterPaths(readFileSync(file, "utf8")), file, ".github/ci-kappa.mjs", ".github/actions/kappa-pass"])]
        .filter((p) => !without.includes(p));
      const record = scoped(scope, paths);
      writeFileSync(out, record);
      process.stderr.write(`κ paths: ${paths.join(" ")}\n`);
      return `blake3:${blake3Hex(record)}`;
    },
    "--record": ([out, tree]) => {
      const record = ciRecord({ tree, image });
      writeFileSync(out, record);
      return `blake3:${blake3Hex(record)}`;
    },
    "--root": ([out, tree, ...scopes]) => {
      const record = new TextEncoder().encode(`${ROOT_SCHEME}\ntree ${tree}\n${scopes.map((s) => `scope ${s}\n`).sort().join("")}`);
      writeFileSync(out, record);
      return `blake3:${blake3Hex(record)}`;
    },
    "--scope": ([scope, ...paths]) => {
      if (!scope || paths.length === 0) throw new Error("usage: ci-kappa.mjs --scope <name> <path>...");
      return `blake3:${blake3Hex(scoped(scope, paths))}`;
    },
  };
  const whole = () => ciKappa({ tree: mode ?? execFileSync("git", ["rev-parse", "HEAD^{tree}"], { encoding: "utf8" }).trim(), image });
  process.stdout.write(`${(modes[mode] ?? whole)(args)}\n`);
}
