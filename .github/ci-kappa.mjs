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

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  const tree = process.argv[2] ?? execFileSync("git", ["rev-parse", "HEAD^{tree}"], { encoding: "utf8" }).trim();
  const image = `${process.env.ImageOS ?? "local"} ${process.env.ImageVersion ?? "local"}`;
  process.stdout.write(`${ciKappa({ tree, image })}\n`);
}
