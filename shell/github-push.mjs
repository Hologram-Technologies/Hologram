// A project pushed to the person's own GitHub repository from this page, and a pull request opened from it (docs/
// HOLO-BUILD-PLAN.md, step 2.5; the owner's answer to Q8: no git engine in the tab, the code host's own API with the
// person's token). Step 3.2 builds on it: certification runs in GitHub Actions on that repository.
//
// What is pushed is the project's tree as the holospace's store holds it, through GitHub's Git Data API: a blob for
// each file GitHub does not already have (named by its git blob id, so an unchanged file is not sent again), one tree
// that is exactly the project's files (a file removed here is removed there), one commit on the branch's head, and the
// branch moved to it only forward (never forced). What the toolchain derives from the model (.prism/) is not pushed,
// nor anything a project never commits (node_modules, .git, target).
//
// Each action is decided first, by `decide({ action, principal, branch, remote, tree, consent })`: the `vcs` word's
// answer (HK-81, provisional; `vcsTable` below is its rule table as written, until it is placed in the agent kernel).
// The token never enters this page: `send(url, init)` is the vault's send for the secret the person named (the secret
// worker attaches it, and only to api.github.com, as its grant says; HK-24).
import { gitBlobId } from "./github.mjs";

const API = "https://api.github.com";
const enc = new TextEncoder();
const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO = /^[A-Za-z0-9._-]{1,100}$/;
const BRANCH = /^(?!\/|.*(?:\.\.|\/\/|@\{|\.lock$|\/$))[A-Za-z0-9._/-]{1,200}$/;
const SKIP = new Set([".prism", ".git", "node_modules", "target"]);
const refuse = (code, message, more = {}) => { throw Object.assign(new Error(message), { code, ...more }); };
const base64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };

/** The vcs word's rule table as written (HK-81, provisional): eight rules in order, otherwise do. */
export const vcsTable = async ({ action, principal, branch, remote, tree, consent }) => {
  if (remote === "other") return "refuse";
  if (principal === "review" && (action === "commit" || action === "push" || action === "request")) return "refuse";
  if (principal === "agent" && branch === "live") return "refuse";
  if (action === "commit") return "do";
  if (principal === "agent" && tree === "failed") return "refuse";
  if (consent === "no") return "ask";
  return "do";
};

/** `owner/repo` as { owner, repo }, else a refusal. */
export function repositoryOf(text) {
  const m = /^(?:github:)?([^/\s]+)\/([^/\s]+)$/.exec(String(text ?? "").trim());
  if (!m || !NAME.test(m[1]) || !REPO.test(m[2]) || m[2] === "." || m[2] === "..") refuse("vcs.repository", `${text} is not owner/repository`);
  return { owner: m[1], repo: m[2] };
}

/** The files of a project a commit carries: every one but what the toolchain derives and what is never committed. */
export const committed = (files) => new Map([...files].filter(([path]) => !String(path).split("/").some((part) => SKIP.has(part))).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

/**
 * `files`: Map of path (relative to the project's root) to bytes. `repository`: "owner/repo". `branch`: the branch to
 * move (made from the default branch if it does not exist). `principal`: "person" or "agent"; `own`: whether the
 * work is the agent's own branch (true) or the person's (false). `tree`: the claim word's answer for the files
 * ("verified", "failed", "unverified"). `consent(question)`: the person's yes for this push, asked only when the word
 * answers ask. `request`: { title, body } to open a pull request into the default branch as well (asked the same way).
 * Gives { outcome, commit, branch, url, sent, kept, request? }: `sent` blobs GitHub did not have, `kept` it had.
 */
export async function pushProject({ files, repository, branch, message, send, principal = "person", own = false, tree = "unverified", granted = true, consent = async () => false, request = null, decide = vcsTable }) {
  const { owner, repo } = repositoryOf(repository);
  if (!BRANCH.test(String(branch ?? ""))) refuse("vcs.branch", `${branch} is not a branch name`);
  const facts = { principal, branch: own ? "own" : "live", remote: granted ? "granted" : "other", tree };
  const allowed = async (action, question) => {
    const said = await decide({ action, ...facts, consent: "no" });
    if (said === "do") return true;
    if (said !== "ask") return false;
    if ((await consent(question)) !== true) return false;
    return (await decide({ action, ...facts, consent: "yes" })) === "do";
  };
  const where = `${owner}/${repo}`;
  if (!(await allowed("push", { action: "push", repository: where, branch, files: files.size }))) return { outcome: "refused", action: "push" };

  const headers = { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" };
  const api = async (method, path, body) => {
    const response = await send(`${API}${path}`, { method, headers: body ? { ...headers, "content-type": "application/json" } : headers, body: body ? JSON.stringify(body) : undefined })
      .catch((error) => refuse("vcs.unreachable", `GitHub could not be reached (${error?.message ?? error}); nothing was pushed`));
    return { status: response.status, body: await response.json().catch(() => null) };
  };
  const must = (r, ok, what) => { if (!ok.includes(r.status)) refuse("vcs.github", `GitHub answered ${r.status} to ${what}: ${r.body?.message ?? ""}`.trim(), { status: r.status }); return r.body; };

  const about = await api("GET", `/repos/${where}`);
  if (about.status === 404) refuse("vcs.repository", `there is no repository ${where} this token can see`);
  must(about, [200], "the repository");
  if (about.body.permissions && !about.body.permissions.push) refuse("vcs.auth", `this token cannot write to ${where}`);
  const main = about.body.default_branch;
  // Where the branch is now, or the default branch's head to start it from; and the files GitHub already holds there.
  const head = await api("GET", `/repos/${where}/git/ref/heads/${branch.split("/").map(encodeURIComponent).join("/")}`);
  const exists = head.status === 200;
  const from = exists ? head.body.object.sha : must(await api("GET", `/repos/${where}/git/ref/heads/${encodeURIComponent(main)}`), [200], "the default branch").object.sha;
  const parentTree = must(await api("GET", `/repos/${where}/git/commits/${from}`), [200], "its commit").tree.sha;
  const held = new Set((must(await api("GET", `/repos/${where}/git/trees/${parentTree}?recursive=1`), [200], "its tree").tree ?? []).filter((e) => e.type === "blob").map((e) => e.sha));

  const wanted = committed(files);
  const entries = [];
  let sent = 0, kept = 0;
  for (const [path, bytes] of wanted) {
    const id = await gitBlobId(bytes);
    if (held.has(id)) kept += 1;
    else {
      const blob = must(await api("POST", `/repos/${where}/git/blobs`, { content: base64(bytes), encoding: "base64" }), [201], `the blob of ${path}`);
      if (blob.sha !== id) refuse("vcs.integrity", `GitHub named ${path} ${blob.sha}, not ${id}`);
      sent += 1;
    }
    entries.push({ path, mode: "100644", type: "blob", sha: id });
  }
  const treeSha = must(await api("POST", `/repos/${where}/git/trees`, { tree: entries }), [201], "the tree").sha;
  if (treeSha === parentTree) return { outcome: "unchanged", commit: from, branch, url: `https://github.com/${where}/tree/${branch}`, sent, kept };
  const commit = must(await api("POST", `/repos/${where}/git/commits`, { message: String(message ?? "Update from Hologram").slice(0, 1000), tree: treeSha, parents: [from] }), [201], "the commit").sha;
  if (exists) must(await api("PATCH", `/repos/${where}/git/refs/heads/${branch.split("/").map(encodeURIComponent).join("/")}`, { sha: commit, force: false }), [200], "moving the branch");
  else must(await api("POST", `/repos/${where}/git/refs`, { ref: `refs/heads/${branch}`, sha: commit }), [201], "making the branch");
  const out = { outcome: "pushed", commit, branch, url: `https://github.com/${where}/tree/${branch}`, sent, kept };
  if (request && branch !== main && (await allowed("request", { action: "request", repository: where, branch, into: main, title: request.title }))) {
    const pr = await api("POST", `/repos/${where}/pulls`, { title: String(request.title ?? branch).slice(0, 256), body: String(request.body ?? "").slice(0, 60000), head: branch, base: main });
    if (pr.status === 422 && /already exists/i.test(JSON.stringify(pr.body ?? {}))) out.request = { outcome: "exists" };
    else out.request = { outcome: "opened", number: must(pr, [201], "the pull request").number, url: pr.body.html_url };
  }
  return out;
}
