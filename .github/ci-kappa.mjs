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
import { blake3Hex } from "../shell/vendor/prism-code/src/blake3.mjs";

export const SCHEME = "holospace/ci-pass/1";

/** The κ of a run's inputs: `tree` a git tree id, `image` the runner image ("ubuntu24 20251130.1"). */
export const ciKappa = ({ tree, image }) => {
  if (!/^[0-9a-f]{40}([0-9a-f]{24})?$/.test(tree)) throw new Error(`${tree} is no git tree id`);
  return `blake3:${blake3Hex(new TextEncoder().encode(`${SCHEME}\ntree ${tree}\nimage ${image}\n`))}`;
};

export const SCOPED_SCHEME = "holospace/ci-pass-scoped/1";

/**
 * The κ of a job that reads only some paths: `scope` names the job, `entries` pairs each path with git's content address
 * of it at the commit (a tree or blob id, or "absent"), `image` the runner image. A change outside those paths leaves the
 * κ as it was, so a pull request that touches only docs/ or another kernel never rebuilds the desktop installers. The
 * paths are the workflow's own path filter: whatever the filter says can start the job is what the κ holds it to.
 */
export const scopedKappa = ({ scope, entries, image }) => {
  if (!/^[a-z0-9-]+$/.test(scope)) throw new Error(`${scope} is no scope name`);
  const lines = [...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([path, id]) => {
    if (id !== "absent" && !/^[0-9a-f]{40}([0-9a-f]{24})?$/.test(id)) throw new Error(`${id} is no git object id`);
    return `path ${path} ${id}\n`;
  });
  return `blake3:${blake3Hex(new TextEncoder().encode(`${SCOPED_SCHEME}\nscope ${scope}\nimage ${image}\n${lines.join("")}`))}`;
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
  const image = `${process.env.ImageOS ?? "local"} ${process.env.ImageVersion ?? "local"}`;
  //   node .github/ci-kappa.mjs --scope <name> <path>...   the κ of only those paths (files or directories) at HEAD
  if (process.argv[2] === "--scope") {
    const [scope, ...paths] = process.argv.slice(3);
    if (!scope || paths.length === 0) throw new Error("usage: ci-kappa.mjs --scope <name> <path>...");
    process.stdout.write(`${scopedKappa({ scope, entries: paths.map((p) => [p, objectId("HEAD", p)]), image })}\n`);
  } else {
    const tree = process.argv[2] ?? execFileSync("git", ["rev-parse", "HEAD^{tree}"], { encoding: "utf8" }).trim();
    process.stdout.write(`${ciKappa({ tree, image })}\n`);
  }
}
