// prism-code's verbs on an agent's branch (docs/CURSOR-PARITY.md 1.16, 6.7).
//
// The Prism shell (prism-shell.mjs) runs prism-code's own verbs, from its npm release pinned file by file
// (toolchain-pin.mjs), in a holospace's workspace. An agent's files are on its branch, so each line runs in a project
// holospace that holds the branch's files: before a line, the branch's files are written there (one change); after
// it, what the verb wrote (init's template, build's holo and CONFORMANCE.md, a re-locked lexlean.lock) comes back to
// the branch as the agent's writes, through the apply word. The live tree is never touched here.
import { filesOf } from "./agent-branch.mjs";

const dec = new TextDecoder();

/** Every file of a project's workspace, path relative to its root -> bytes. */
async function workspaceFiles(workspace, dir = "") {
  const out = new Map();
  const visit = async (at) => {
    for (const entry of await workspace.readDirectory(at)) {
      const path = at ? `${at}/${entry.name}` : entry.name;
      if (entry.dir) await visit(path); else out.set(path, await workspace.readFile(path));
    }
  };
  await visit(dir);
  return out;
}
const same = (a, b) => a && b && a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * `project` is a holospace project (holospace.project()) and `shell` its Prism shell with the toolchain attached.
 * Gives exec(line) -> { status, out, err } for agentTools.
 */
export function prismExec({ project, shell, branch, root = "/workspace" }) {
  return async function exec(line) {
    const mine = filesOf(branch.vfs, root);
    const theirs = await workspaceFiles(project.workspace);
    const changed = [...mine].filter(([path, bytes]) => !same(theirs.get(path), bytes));
    if (changed.length) await project.workspace.writeFiles(changed);
    const out = [], err = [];
    const result = await shell.run(line, { out: (b) => out.push(dec.decode(b)), err: (b) => err.push(dec.decode(b)) });
    const after = await workspaceFiles(project.workspace);
    // A project's prism.toml first: the files of a project init just made are the model of that project (HK-71).
    const order = [...after].sort(([a], [b]) => (b === "prism.toml" || b.endsWith("/prism.toml")) - (a === "prism.toml" || a.endsWith("/prism.toml")));
    for (const [path, bytes] of order) {
      if (path.split("/").some((p) => p === ".prism" || p === ".lexlean" || p === ".lake")) continue; // build output stays in the project
      // What the verb wrote is the toolchain's: init's template among it (agent-branch.mjs lets it create a new
      // project's bound files, and nothing more).
      if (!same(mine.get(path), bytes)) await branch.write(path, bytes, { by: "toolchain" });
    }
    return { status: result.status, out: out.join(""), err: err.join("") };
  };
}
