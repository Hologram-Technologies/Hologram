// GitHub import: a repository's files at one commit, read from the browser with nothing in between. git's own
// transport cannot be reached from a page (github.com's smart HTTP sends no CORS header, and codeload.github.com,
// where tarballs are served, allows only GitHub's own origin), so the files come from what does allow it: the REST API
// (api.github.com) names the commit and lists its tree, and raw.githubusercontent.com serves each file at that
// commit. Two or three API calls per import (an unauthenticated client has 60 an hour); the files themselves are not
// counted against that.
//
// Nothing is taken on GitHub's word: every file's bytes must hash to the git blob id the tree names (SHA-1 of
// "blob <size>\0" and the bytes), or the import is refused (github.integrity) before anything is written. With a
// store, each file is kept by its BLAKE3 label under its git blob id, so importing again fetches only what changed.
// What the tree holds is admitted by the runtime kernel's tree word (HK-21) when it is mounted (@holospace/api).
// Submodules are not followed (reported as skipped); Git LFS files arrive as their pointers.
const enc = new TextEncoder();
const dec = new TextDecoder();
export const API = "https://api.github.com";
export const RAW = "https://raw.githubusercontent.com";
/** Where a repository is read from when GitHub's API refuses for its hourly limit: jsDelivr's listing of its paths. */
export const MIRROR = Object.freeze({ data: "https://data.jsdelivr.com/v1/packages/gh" });
/** At most this many files, and this many bytes, in one import. */
export const LIMITS = Object.freeze({ files: 20000, bytes: 512 * 1024 * 1024 });

const refuse = (code, message, more = {}) => { throw Object.assign(new Error(message), { code, ...more }); };
const NAME = /^[A-Za-z0-9_.-]{1,100}$/;

/**
 * Where to import from: "owner/repo", "owner/repo#ref", "github.com/owner/repo", or a github.com URL, with
 * /tree/<ref>/<path> read as the ref's first segment and the path after it. Gives { owner, repo, ref, path }.
 */
export function parseSource(source) {
  let text = String(source).trim();
  let ref = null;
  const hash = text.indexOf("#");
  if (hash >= 0) { ref = decodeURIComponent(text.slice(hash + 1)) || null; text = text.slice(0, hash); }
  text = text.replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, "").replace(/^git@github\.com:/i, "");
  const parts = text.split("/").filter(Boolean);
  if (parts.length < 2) refuse("github.source", `${source} names no repository (owner/repo)`);
  const [owner, rawRepo, kind, at, ...rest] = parts;
  const repo = rawRepo.replace(/\.git$/, "");
  if (!NAME.test(owner) || !NAME.test(repo) || owner.startsWith(".") || repo.startsWith(".")) refuse("github.source", `${owner}/${repo} is not a repository name`);
  let path = "";
  if (kind === "tree" || kind === "blob") { if (at) ref ??= decodeURIComponent(at); path = rest.map(decodeURIComponent).join("/"); }
  else if (kind !== undefined) refuse("github.source", `${source}: only a repository, or its /tree/<ref>/<path>, is imported`);
  return { owner, repo, ref, path };
}

/** git's id for a blob: SHA-1 of "blob <size>\0" and the bytes, in hex. */
export async function gitBlobId(bytes) {
  const head = enc.encode(`blob ${bytes.length}\0`);
  const all = new Uint8Array(head.length + bytes.length);
  all.set(head); all.set(bytes, head.length);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-1", all))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Reads a repository's files at a commit. `source` as parseSource takes it; `ref` and `path` override what it names;
 * `token` (optional, never kept) is sent to GitHub for a private repository or a higher rate limit; `store` (optional)
 * caches files by their git ids. Gives { owner, repo, ref, commit, files: [[path, bytes, mode]], links: [[path,
 * target]], skipped: [{ path, reason }], fetched, fromStore, bytes, ms }; paths are relative to `path`.
 */
export async function readRepository(source, { ref, path, token = null, store = null, fetch: f = globalThis.fetch.bind(globalThis), api = API, raw = RAW, concurrency = 16, limits = LIMITS, keep = null, mirror = MIRROR } = {}) {
  const started = Date.now();
  const named = parseSource(source);
  const where = { ...named, ref: ref ?? named.ref, path: String(path ?? named.path).replace(/^\/+|\/+$/g, "") };
  if (where.path.split("/").some((p) => p === ".." || p === ".")) refuse("github.source", `${where.path} is not a folder of the repository`);
  const headers = { accept: "application/vnd.github+json", ...(token ? { authorization: `Bearer ${token}` } : {}) };
  const get = async (url, how = "json", extra = {}) => {
    const response = await f(url, { headers: { ...headers, ...extra } });
    if (response.status === 404) refuse("github.notfound", `${where.owner}/${where.repo}${where.ref ? `@${where.ref}` : ""}: GitHub answered 404 (no such repository, ref or path, or it is private${token ? "" : " and no token was given"})`);
    if (response.status === 403 || response.status === 429) refuse("github.limited", `GitHub answered ${response.status}${response.headers.get("x-ratelimit-remaining") === "0" ? ": the hourly rate limit for this address is used up; give a token, or wait" : ""}`);
    if (!response.ok) refuse("github.http", `GitHub answered ${response.status} for ${url}`);
    return how === "json" ? response.json() : how === "text" ? response.text() : new Uint8Array(await response.arrayBuffer());
  };
  const repoUrl = `${api}/repos/${where.owner}/${where.repo}`;
  // The ref, then the one commit it names now: every file is read at that commit, so the import is one snapshot.
  let branch, commit, tree;
  try {
  branch = where.ref ?? (await get(repoUrl)).default_branch;
  commit = String(await get(`${repoUrl}/commits/${encodeURIComponent(branch)}`, "text", { accept: "application/vnd.github.sha" })).trim();
  if (!/^[0-9a-f]{40}$/.test(commit)) refuse("github.http", `GitHub named no commit for ${branch}`);
  tree = await get(`${repoUrl}/git/trees/${commit}?recursive=1`);
  } catch (error) {
    // GitHub's hourly limit for this address is used up and no token was given: the same repository from jsDelivr.
    if (error?.code !== "github.limited" || token || !mirror) throw error;
    return readMirror(where, { f, raw, store, concurrency, limits, keep, started, mirror });
  }
  if (tree.truncated) refuse("github.large", `${where.owner}/${where.repo} has more entries than GitHub lists in one tree; import a folder of it (path)`);
  const prefix = where.path ? `${where.path}/` : "";
  const files = [], links = [], skipped = [];
  let total = 0;
  for (const entry of tree.tree) {
    if (prefix && !entry.path.startsWith(prefix)) continue;
    const at = entry.path.slice(prefix.length);
    if (entry.type === "commit") { skipped.push({ path: at, reason: "a submodule: not followed" }); continue; }
    if (entry.type !== "blob") continue;
    // `keep(path, size)`: a part of the tree chosen by the caller (a repository's model, without its built files).
    if (keep && !keep(at, entry.size ?? 0)) continue;
    total += entry.size ?? 0;
    files.push({ at, full: entry.path, sha: entry.sha, mode: entry.mode, size: entry.size ?? 0 });
  }
  if (prefix && files.length === 0 && skipped.length === 0) refuse("github.notfound", `${where.path} is not a folder of ${where.owner}/${where.repo} at ${branch}`);
  if (files.length > limits.files) refuse("github.large", `${files.length} files is more than ${limits.files} in one import`);
  if (total > limits.bytes) refuse("github.large", `${total} bytes is more than ${limits.bytes} in one import`);
  // Each file: from the store by its git id, else fetched at the commit; either way its bytes must be that id.
  let fetched = 0, fromStore = 0;
  const one = async (file) => {
    let bytes = null;
    if (store) { try { const label = await store.getTag("github/blob", file.sha); if (label) bytes = await store.getBlob(label); } catch { bytes = null; } }
    if (bytes && (await gitBlobId(bytes)) === file.sha) fromStore += 1;
    else {
      bytes = await get(`${raw}/${where.owner}/${where.repo}/${commit}/${file.full.split("/").map(encodeURIComponent).join("/")}`, "bytes", { accept: "*/*" });
      const id = await gitBlobId(bytes);
      if (id !== file.sha) refuse("github.integrity", `${file.full}: its bytes hash to ${id}, not the ${file.sha} the tree names`);
      fetched += 1;
      if (store) { try { const { label } = await store.putBlob(bytes); await store.setTag("github/blob", file.sha, label); } catch { /* the cache is best kept */ } }
    }
    if (file.mode === "120000") links.push([file.at, dec.decode(bytes)]);
    else files.push([file.at, bytes, file.mode === "100755" ? 0o755 : 0o644]);
  };
  const queue = files.splice(0);
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, queue.length)) }, async () => { while (next < queue.length) await one(queue[next++]); }));
  files.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  links.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return { owner: where.owner, repo: where.repo, ref: branch, path: where.path, commit, files, links, skipped, fetched, fromStore, bytes: total, ms: Date.now() - started };
}

/**
 * The same read from jsDelivr (MIRROR), used only when GitHub's API answered that its limit is used up. jsDelivr lists a
 * repository's files at a ref with the SHA-256 of each, and names no commit and no git ids. Only the list of paths is
 * taken from it: each file's bytes come from GitHub itself (raw.githubusercontent.com, at the same ref), since
 * jsDelivr's listing of a branch was measured to lag the branch. So the bytes are GitHub's, read over TLS and held to
 * no id; a file whose bytes do hash to the SHA-256 listed is kept in the store under it, one that changed since is
 * used and not kept, and one listed but gone is skipped. The result says `via: "jsdelivr"` with the ref in
 * place of a commit. File modes and links are not told: every file is a plain file.
 */
async function readMirror(where, { f, raw, store, concurrency, limits, keep, started, mirror }) {
  const ref = where.ref ?? "HEAD", name = `${where.owner}/${where.repo}`;
  const listed = await f(`${mirror.data}/${name}@${encodeURIComponent(ref)}?structure=flat`, { cache: "no-cache" });
  if (listed.status === 404) refuse("github.notfound", `${name}@${ref}: GitHub's limit is used up and jsDelivr answered 404 (no such repository or ref, or it is private)`);
  if (!listed.ok) refuse("github.limited", `GitHub's hourly limit for this address is used up, and jsDelivr answered ${listed.status} for ${name}; give a token, or wait`);
  const prefix = where.path ? `${where.path}/` : "";
  const queue = [];
  let total = 0;
  for (const entry of (await listed.json()).files ?? []) {
    const full = String(entry.name).replace(/^\/+/, "");
    if (prefix && !full.startsWith(prefix)) continue;
    const at = full.slice(prefix.length);
    if (at.split("/").some((p) => p === "" || p === "." || p === "..")) refuse("github.tree", `${full} is not a path`);
    if (keep && !keep(at, entry.size ?? 0)) continue;
    total += entry.size ?? 0;
    queue.push({ at, full, hash: String(entry.hash), size: entry.size ?? 0 });
  }
  if (queue.length === 0) refuse("github.notfound", `${where.path || name} holds no file at ${ref} on jsDelivr`);
  if (queue.length > limits.files) refuse("github.large", `${queue.length} files is more than ${limits.files} in one import`);
  if (total > limits.bytes) refuse("github.large", `${total} bytes is more than ${limits.bytes} in one import`);
  const sha256 = async (bytes) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))));
  const files = [], skipped = [];
  let fetched = 0, fromStore = 0, next = 0;
  const one = async (file) => {
    let bytes = null;
    if (store) { try { const label = await store.getTag("jsdelivr/sha256", file.hash); if (label) bytes = await store.getBlob(label); } catch { bytes = null; } }
    if (bytes && (await sha256(bytes)) === file.hash) fromStore += 1;
    else {
      const response = await f(`${raw}/${name}/${encodeURIComponent(ref)}/${file.full.split("/").map(encodeURIComponent).join("/")}`);
      if (response.status === 404) { skipped.push({ path: file.at, reason: "listed by jsDelivr, not in the repository now" }); return; }
      if (!response.ok) refuse("github.http", `GitHub answered ${response.status} for ${file.full}`);
      bytes = new Uint8Array(await response.arrayBuffer());
      fetched += 1;
      if (store && (await sha256(bytes)) === file.hash) { try { const { label } = await store.putBlob(bytes); await store.setTag("jsdelivr/sha256", file.hash, label); } catch { /* the cache is best kept */ } }
    }
    files.push([file.at, bytes, 0o644]);
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, queue.length)) }, async () => { while (next < queue.length) await one(queue[next++]); }));
  files.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return { owner: where.owner, repo: where.repo, ref, path: where.path, commit: ref, via: "jsdelivr", files, links: [], skipped, fetched, fromStore, bytes: total, ms: Date.now() - started };
}

/** The files and links read as a FileSystemTree, as @holospace/api's mount takes it. */
export function toFileSystemTree({ files, links }) {
  const root = {};
  const dirOf = (path) => {
    let at = root;
    const parts = path.split("/");
    for (const part of parts.slice(0, -1)) { at[part] ??= { directory: {} }; if (!at[part].directory) refuse("github.tree", `${path}: ${part} is a file and a folder`); at = at[part].directory; }
    return [at, parts.at(-1)];
  };
  for (const [path, bytes] of files) { const [dir, name] = dirOf(path); dir[name] = { file: { contents: bytes } }; }
  for (const [path, target] of links) { const [dir, name] = dirOf(path); dir[name] = { file: { symlink: target } }; }
  return root;
}
