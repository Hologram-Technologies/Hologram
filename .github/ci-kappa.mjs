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

export const BROWSERS_SCHEME = "holospace/ci-pass-browsers/1";

/** The folders no browser test reads (the owner's decisions are in ci-plan.sh, whose hub_only names the same). */
export const UNREAD = Object.freeze(["hub/", "holohub/", "dashboard/", "payments/", "tools/hub/", "engine/", "kernels-trial/", "deploy/releases/"]);
/** The files under .github/ the browser tests' run is made of; no browser test opens another from there. */
export const OWN = Object.freeze([".github/ci-plan.sh", ".github/ci-kappa.mjs", ".github/workflows/shell-test.yml"]);

/** Whether the browser tests may read `path`: everything but what is named above, so a new folder counts until it is named. */
export const browsersRead = (path) => OWN.includes(path) || !(path.startsWith(".github/") || UNREAD.some((dir) => path.startsWith(dir)));

/**
 * The κ of what the browser tests read: `files` are git's [mode, object id, path] of the tree, less those browsersRead
 * refuses, and the runner image. A change outside them leaves the κ as it was, so a browser pass outlives it.
 */
export const browsersKappa = ({ files, image }) => {
  const read = files.filter(([, , path]) => browsersRead(path));
  if (read.length === 0) throw new Error("the tree holds no file the browser tests read");
  const lines = read.map(([mode, id, path]) => {
    if (!/^[0-9]{6}$/.test(mode) || !/^[0-9a-f]{40}([0-9a-f]{24})?$/.test(id)) throw new Error(`${path}: no git mode and object id`);
    return `${mode} ${id} ${JSON.stringify(path)}\n`;
  }).sort();
  return `blake3:${blake3Hex(new TextEncoder().encode(`${BROWSERS_SCHEME}\nimage ${image}\n${lines.join("")}`))}`;
};

/** Every file of `rev`, as browsersKappa takes them. */
const filesOf = (rev) => execFileSync("git", ["ls-tree", "-r", "-z", "--full-tree", rev], { encoding: "utf8", maxBuffer: 1 << 28 })
  .split("\0").filter(Boolean).map((line) => { const at = line.indexOf("\t"); const [mode, , id] = line.slice(0, at).split(" "); return [mode, id, line.slice(at + 1)]; });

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

/**
 * The paths a workflow's `pull_request` filter names, as the κ reads them: read from the workflow file itself, so the κ
 * and the filter cannot drift apart. A glob is cut to the directory before its first wildcard ("shell/**" is shell,
 * "shell/test/specs/app*.json" is shell/test/specs), which holds the κ to at least what the filter can start on. A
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
  const image = `${process.env.ImageOS ?? "local"} ${process.env.ImageVersion ?? "local"}`;
  //   node .github/ci-kappa.mjs --scope <name> <path>...   the κ of only those paths (files or directories) at HEAD
  //   node .github/ci-kappa.mjs --workflow <file> <scope> [--without <path>...]
  //   the κ of the paths that workflow's pull_request filter names (less any --without), the workflow, this script and
  //   the kappa-pass action that judges a pass
  //   node .github/ci-kappa.mjs --browsers   the κ of what the browser tests read at HEAD
  //   node .github/ci-kappa.mjs --take-away   removes from the checkout every file that κ leaves out: a browser job runs
  //   this first, so a test that comes to read one fails there, and the κ is never held to less than what is read
  if (process.argv[2] === "--take-away") {
    const { rmSync } = await import("node:fs");
    const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
    const gone = filesOf("HEAD").map(([, , path]) => path).filter((path) => !browsersRead(path));
    for (const path of gone) rmSync(resolve(root, path), { force: true });
    process.stdout.write(`${gone.length} files the browsers' κ leaves out are taken away\n`);
  } else if (process.argv[2] === "--browsers") {
    process.stdout.write(`${browsersKappa({ files: filesOf("HEAD"), image })}\n`);
  } else if (process.argv[2] === "--workflow") {
    const [file, scope, ...rest] = process.argv.slice(3);
    const without = rest[0] === "--without" ? rest.slice(1) : [];
    const { readFileSync } = await import("node:fs");
    const paths = [...new Set([...filterPaths(readFileSync(file, "utf8")), file, ".github/ci-kappa.mjs", ".github/actions/kappa-pass"])]
      .filter((p) => !without.includes(p));
    process.stdout.write(`${scopedKappa({ scope, entries: paths.map((p) => [p, objectId("HEAD", p)]), image })}\n`);
    process.stderr.write(`κ paths: ${paths.join(" ")}\n`);
  } else if (process.argv[2] === "--scope") {
    const [scope, ...paths] = process.argv.slice(3);
    if (!scope || paths.length === 0) throw new Error("usage: ci-kappa.mjs --scope <name> <path>...");
    process.stdout.write(`${scopedKappa({ scope, entries: paths.map((p) => [p, objectId("HEAD", p)]), image })}\n`);
  } else {
    const tree = process.argv[2] ?? execFileSync("git", ["rev-parse", "HEAD^{tree}"], { encoding: "utf8" }).trim();
    process.stdout.write(`${ciKappa({ tree, image })}\n`);
  }
}
