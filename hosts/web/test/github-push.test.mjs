// A project pushed to the person's own repository and a pull request opened from it (docs/HOLO-BUILD-PLAN.md, step
// 2.5; the owner's answer to Q8): through GitHub's Git Data API, as github-push.mjs makes the calls, against a
// stand-in of that API that keeps real git blob ids. Each action is decided first by the vcs word's table (HK-81).
import assert from "node:assert/strict";
import test from "node:test";
import { committed, pushProject, repositoryOf, vcsTable } from "../github-push.mjs";
import { gitBlobId } from "../github.mjs";

const enc = new TextEncoder(), dec = new TextDecoder();

/** GitHub's Git Data API for one repository, in memory: what a token may do, every call recorded. */
function github({ canPush = true, lie = false, prExists = false } = {}) {
  const blobs = new Map(), trees = new Map(), commits = new Map(), refs = new Map(), calls = [];
  let n = 0;
  const mkTree = (entries) => { const sha = `t${JSON.stringify(entries.map((e) => [e.path, e.sha]).sort())}`.slice(0, 200); trees.set(sha, entries); return sha; };
  const root = mkTree([{ path: "README.md", sha: "seed", type: "blob" }]);
  commits.set("c0", { tree: root, parents: [] });
  refs.set("main", "c0");
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const send = async (url, init = {}) => {
    const u = new URL(url), method = init.method ?? "GET", body = init.body ? JSON.parse(init.body) : null;
    calls.push(`${method} ${u.pathname}`);
    const p = u.pathname.replace("/repos/me/app", "");
    if (method === "GET" && p === "") return json(200, { default_branch: "main", permissions: { push: canPush } });
    let m;
    if (method === "GET" && (m = /^\/git\/ref\/heads\/(.+)$/.exec(p))) { const sha = refs.get(decodeURIComponent(m[1])); return sha ? json(200, { object: { sha } }) : json(404, { message: "Not Found" }); }
    if (method === "GET" && (m = /^\/git\/commits\/(.+)$/.exec(p))) return json(200, { tree: { sha: commits.get(m[1]).tree } });
    if (method === "GET" && (m = /^\/git\/trees\/(.+)$/.exec(p))) return json(200, { tree: trees.get(decodeURIComponent(m[1])).map((e) => ({ ...e, type: "blob" })) });
    if (method === "POST" && p === "/git/blobs") { const bytes = Uint8Array.from(atob(body.content), (c) => c.charCodeAt(0)); const sha = lie ? "0".repeat(40) : await gitBlobId(bytes); blobs.set(sha, bytes); return json(201, { sha }); }
    if (method === "POST" && p === "/git/trees") { for (const e of body.tree) if (!blobs.has(e.sha) && ![...trees.values()].some((t) => t.some((x) => x.sha === e.sha))) return json(422, { message: `blob ${e.sha} not found` }); return json(201, { sha: mkTree(body.tree) }); }
    if (method === "POST" && p === "/git/commits") { const sha = `c${n += 1}`; commits.set(sha, { tree: body.tree, parents: body.parents, message: body.message }); return json(201, { sha }); }
    if (method === "POST" && p === "/git/refs") { refs.set(body.ref.replace("refs/heads/", ""), body.sha); return json(201, {}); }
    if (method === "PATCH" && (m = /^\/git\/refs\/heads\/(.+)$/.exec(p))) { assert.equal(body.force, false, "a branch is only ever moved forward"); refs.set(decodeURIComponent(m[1]), body.sha); return json(200, {}); }
    if (method === "POST" && p === "/pulls") return prExists ? json(422, { message: "Validation Failed", errors: [{ message: "A pull request already exists for me:hologram/work." }] }) : json(201, { number: 7, html_url: "https://github.com/me/app/pull/7" });
    return json(500, { message: `unexpected ${method} ${p}` });
  };
  const filesAt = (branch) => { const c = commits.get(refs.get(branch)); return new Map(trees.get(c.tree).map((e) => [e.path, blobs.get(e.sha) ? dec.decode(blobs.get(e.sha)) : e.sha])); };
  return { send, calls, refs, commits, filesAt };
}
const project = () => new Map([
  ["prism.toml", enc.encode('[app]\nname = "app"\n')],
  ["app/src/App.lex.tex", enc.encode("model\n")],
  ["app/.prism/build/app.holo", enc.encode("derived")],
  ["node_modules/x/index.js", enc.encode("never")],
]);
const yes = async () => true;

test("the vcs word's table holds its guarantees on every request", async () => {
  const fields = { action: ["commit", "push", "request", "comment"], principal: ["person", "agent", "review"], branch: ["own", "live"], remote: ["none", "granted", "other"], tree: ["verified", "failed", "unverified"], consent: ["yes", "no"] };
  const all = Object.entries(fields).reduce((acc, [name, values]) => acc.flatMap((a) => values.map((v) => ({ ...a, [name]: v }))), [{}]);
  assert.equal(all.length, 432);
  for (const r of all) {
    const said = await vcsTable(r);
    if (r.remote === "other") assert.equal(said, "refuse");
    if (r.principal === "review" && r.action !== "comment") assert.equal(said, "refuse");
    if (r.principal === "agent" && r.branch === "live") assert.equal(said, "refuse");
    if (r.principal === "agent" && r.tree === "failed" && (r.action === "push" || r.action === "request")) assert.notEqual(said, "do");
    if (r.consent === "no" && r.action !== "commit") assert.notEqual(said, "do");
    if (r.action === "commit" && r.principal === "person" && r.remote === "none") assert.equal(said, "do");
  }
});

test("a push makes the branch from the default one with exactly the project's committed files, and opens a pull request when asked and agreed", async () => {
  const gh = github();
  const asked = [];
  const out = await pushProject({ files: project(), repository: "me/app", branch: "hologram/work", message: "First", send: gh.send, consent: async (q) => { asked.push(q.action); return true; }, request: { title: "From Hologram", body: "The model." } });
  assert.deepEqual([out.outcome, out.branch, out.sent, out.kept, out.request], ["pushed", "hologram/work", 2, 0, { outcome: "opened", number: 7, url: "https://github.com/me/app/pull/7" }]);
  assert.deepEqual(asked, ["push", "request"], "each action asked for, in turn");
  assert.deepEqual(Object.fromEntries(gh.filesAt("hologram/work")), { "app/src/App.lex.tex": "model\n", "prism.toml": '[app]\nname = "app"\n' }, "nothing derived, nothing never committed; the default branch's README is not carried over");
  assert.equal(gh.refs.get("main"), "c0", "the default branch is not moved");
  assert.deepEqual(gh.commits.get(out.commit).parents, ["c0"]);
});

test("pushed again, only what changed is sent and the branch moves forward; with nothing changed nothing is committed", async () => {
  const gh = github();
  await pushProject({ files: project(), repository: "me/app", branch: "work", message: "1", send: gh.send, consent: yes });
  const next = project(); next.set("app/src/App.lex.tex", enc.encode("model, changed\n")); next.delete("prism.toml");
  const out = await pushProject({ files: next, repository: "me/app", branch: "work", message: "2", send: gh.send, consent: yes });
  assert.deepEqual([out.outcome, out.sent, out.kept], ["pushed", 1, 0]);
  assert.deepEqual([...gh.filesAt("work").keys()], ["app/src/App.lex.tex"], "a file removed here is removed there");
  const before = gh.calls.length;
  const same = await pushProject({ files: next, repository: "me/app", branch: "work", message: "3", send: gh.send, consent: yes });
  assert.deepEqual([same.outcome, same.sent, same.kept], ["unchanged", 0, 1]);
  assert.ok(!gh.calls.slice(before).some((c) => c.includes("/git/commits") && c.startsWith("POST")), "no commit for nothing");
});

test("nothing reaches GitHub when the word refuses or the person says no", async () => {
  for (const [given, why] of [[{ principal: "agent", own: false }, "an agent on the person's branch"], [{ principal: "agent", own: true, tree: "failed" }, "an agent's tree that failed its check"], [{ granted: false }, "a host the person did not grant"], [{ consent: async () => false }, "the person said no"], [{ consent: async () => "yes" }, "only a plain true is a yes"]]) {
    const gh = github();
    const out = await pushProject({ files: project(), repository: "me/app", branch: "work", message: "x", send: gh.send, consent: yes, ...given });
    assert.deepEqual([out.outcome, gh.calls], ["refused", []], why);
  }
  // An agent on its own branch with a verified tree is asked like the person.
  const gh = github();
  assert.equal((await pushProject({ files: project(), repository: "me/app", branch: "work", message: "x", send: gh.send, principal: "agent", own: true, tree: "verified", consent: yes })).outcome, "pushed");
});

test("what GitHub says that would make the push wrong stops it: no write right, a blob under another name; a pull request that exists is said to", async () => {
  await assert.rejects(() => pushProject({ files: project(), repository: "me/app", branch: "w", message: "x", send: github({ canPush: false }).send, consent: yes }), { code: "vcs.auth" });
  await assert.rejects(() => pushProject({ files: project(), repository: "me/app", branch: "w", message: "x", send: github({ lie: true }).send, consent: yes }), { code: "vcs.integrity" });
  const out = await pushProject({ files: project(), repository: "me/app", branch: "w", message: "x", send: github({ prExists: true }).send, consent: yes, request: { title: "t" } });
  assert.deepEqual(out.request, { outcome: "exists" });
  for (const bad of ["me", "me/app/x", "../app", "me/..", "-me/app"]) assert.throws(() => repositoryOf(bad), { code: "vcs.repository" }, bad);
  for (const bad of ["", "a..b", "/a", "a/", "a.lock", "a@{1}", "a b"]) await assert.rejects(() => pushProject({ files: project(), repository: "me/app", branch: bad, message: "x", send: github().send }), { code: "vcs.branch" }, bad);
  assert.deepEqual([...committed(project()).keys()], ["app/src/App.lex.tex", "prism.toml"]);
});
