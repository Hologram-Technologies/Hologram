// Publish a holo to a public GitHub repository from this page (docs/CURSOR-PARITY.md 3.11): what `prism-code push
// <app.holo> github:<owner>/<repo>` does (push-github.mjs), with no Node. The holo is one file named by the hex of its
// BLAKE3 label, written through GitHub's contents API, read by anyone from raw.githubusercontent.com: a Prism store.
// A label already there is not written again (the same bytes are the same file). The repository must be public, so a
// browser that is not the person's can read it, and the token must be able to write to it.
//
// The token never enters this page: `send(url, init)` is the vault's send for the secret the person named (the secret
// worker attaches it, and only to api.github.com, as its grant says; HK-24). The holo is read back from where the link
// reads it and held to its label before the link is given.
import { labelOf } from "./store.mjs";

const API = "https://api.github.com";
const RAW = "https://raw.githubusercontent.com";
export const MAX_GITHUB_BYTES = 100 * 1024 * 1024;
const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO = /^[A-Za-z0-9._-]{1,100}$/;
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const base64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };

/** `owner/repo[@branch]` (or `github:` before it) as { owner, repo, branch }, else a refusal. */
export function githubTarget(text) {
  const m = /^(?:github:)?([^/@]+)\/([^/@]+)(?:@(.+))?$/.exec(String(text ?? ""));
  if (!m || !NAME.test(m[1]) || !REPO.test(m[2]) || m[2] === "." || m[2] === ".." || (m[3] !== undefined && !/^[A-Za-z0-9._/-]{1,200}$/.test(m[3]))) refuse("publish.github", `${text} is not owner/repository[@branch]`);
  return { owner: m[1], repo: m[2], branch: m[3] ?? null };
}

/**
 * A publisher for the Prism shell's `share` (prism.publish): `put(bytes)` writes the holo to `target` through `send`
 * (the vault's send, the token attached by the secret worker) and reads it back with `read` (plain fetch).
 * Resolves { label, store: "github:<owner>/<repo>[@<branch>]", url, written }.
 */
export function githubPublisher({ target, send, read = globalThis.fetch, wait = 60_000 }) {
  const t = typeof target === "string" ? githubTarget(target) : target;
  const headers = { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" };
  const api = async (method, path, body) => {
    const response = await send(`${API}${path}`, { method, headers: body ? { ...headers, "content-type": "application/json" } : headers, body: body ? JSON.stringify(body) : undefined })
      .catch((error) => refuse("publish.github", `GitHub could not be reached (${error?.message ?? error}); nothing was published`));
    return { status: response.status, body: await response.json().catch(() => null) };
  };
  return Object.freeze({
    store: `github:${t.owner}/${t.repo}${t.branch ? `@${t.branch}` : ""}`,
    async put(bytes) {
      if (bytes.byteLength > MAX_GITHUB_BYTES) refuse("publish.too-large", `the holo is ${bytes.byteLength} bytes; GitHub takes files up to ${MAX_GITHUB_BYTES}`);
      const label = labelOf(bytes), name = label.slice(7), where = `${t.owner}/${t.repo}`;
      const repo = await api("GET", `/repos/${where}`);
      if (repo.status === 404) refuse("publish.github-repo", `there is no repository ${where} this token can see`);
      if (repo.status !== 200) refuse("publish.github", `GitHub answered ${repo.status} for ${where}`);
      if (repo.body.private || repo.body.visibility !== "public") refuse("publish.github-private", `${where} is not public, so a browser that is not yours cannot read it`);
      if (repo.body.permissions && !repo.body.permissions.push) refuse("publish.github-auth", `this token cannot write to ${where}`);
      const branch = t.branch ?? repo.body.default_branch;
      const held = await api("GET", `/repos/${where}/contents/${name}?ref=${encodeURIComponent(branch)}`);
      let written = false;
      if (held.status === 404) {
        const put = await api("PUT", `/repos/${where}/contents/${name}`, { message: `holospace share ${label}`, content: base64(bytes), branch });
        if (put.status !== 201 && put.status !== 200 && put.status !== 422) refuse("publish.github", `GitHub refused the write (${put.status}): ${put.body?.message ?? ""}`.trim());
        written = put.status !== 422;
      } else if (held.status !== 200) refuse("publish.github", `GitHub answered ${held.status} for ${where}/${name}`);
      const url = `${RAW}/${t.owner}/${t.repo}/${branch}/${name}`;
      for (const end = Date.now() + wait; ; await new Promise((r) => setTimeout(r, 2000))) {
        const back = await read(url, { cache: "no-store" }).catch(() => null);
        if (back?.ok && labelOf(new Uint8Array(await back.arrayBuffer())) === label) break;
        if (Date.now() >= end) refuse("publish.unconfirmed", `${url} does not give ${label} yet; the link opens once it does`);
      }
      return { label, store: this.store, url, written };
    },
  });
}
