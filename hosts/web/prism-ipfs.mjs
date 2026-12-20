// Publish a holo on IPFS from this page (docs/CURSOR-PARITY.md 3.11, D10: Prism's IPFS by label, no IPNS): what
// `prism-code push <app.holo> ipfs` does, with no Node. The holo goes into the person's own IPFS node, through its RPC
// API, as a Prism store: one directory (CIDv1, raw leaves) holding the holo named by the hex of its BLAKE3 label, the
// same files and the same request push-ipfs.mjs makes, so the same holo gives the same directory CID either way.
// The directory's CID is where the app is kept; its label is what it is: holo://blake3:<hex>?from=ipfs:<cid>.
//
// Nothing else is sent anywhere. The node is the person's: they name its API (a loopback http origin, or an https
// one) and allow this page's origin there (kubo: API.HTTPHeaders.Access-Control-Allow-Origin). `fetch` is the page's
// egress, which the egress word judges like any other request.
import { labelOf } from "./store.mjs";
import { ask, settle } from "./agent-kernel.mjs";

export const CID = /^b[a-z2-7]{58,}$/;
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };

/** The node's RPC origin: a loopback http origin, or an https one; anything else is refused (prism-code's rule). */
export function ipfsApi(text = "http://127.0.0.1:5001") {
  let u; try { u = new URL(text); } catch { refuse("publish.api", `${text} is not an origin`); }
  const loopback = u.hostname === "127.0.0.1" || u.hostname === "localhost" || u.hostname === "[::1]";
  if (!(u.protocol === "https:" || (u.protocol === "http:" && loopback)) || (u.pathname !== "/" && u.pathname !== "")) refuse("publish.api", `${text} is not an origin: http://127.0.0.1:<port>, or https://<host>`);
  return u.origin;
}

/** The files of the store, path to bytes: the holo by its label's hex, and the model's proofs beside it when given. */
export function storeFiles(bytes, proofs = null) {
  const files = new Map([[labelOf(bytes).slice(7), bytes]]);
  if (proofs) {
    const bundle = labelOf(proofs.bytes);
    files.set(bundle.slice(7), proofs.bytes);
    files.set(`derived/${proofs.key.slice(7)}`, new TextEncoder().encode(`${bundle}\n`));
  }
  return files;
}

/** Add `files` to the node at `api` as one directory, pinned there; resolves the directory's CID. */
export async function addDirectory(files, { api, fetch: f = globalThis.fetch }) {
  const form = new FormData();
  const dirs = new Set();
  for (const path of files.keys()) { const parts = path.split("/"); for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join("/")); }
  for (const dir of [...dirs].sort()) form.append("file", new Blob([], { type: "application/x-directory" }), encodeURIComponent(dir));
  for (const [path, bytes] of [...files].sort(([a], [b]) => a.localeCompare(b))) form.append("file", new Blob([bytes], { type: "application/octet-stream" }), encodeURIComponent(path));
  const query = new URLSearchParams({ "cid-version": "1", "raw-leaves": "true", "wrap-with-directory": "true", pin: "true", quieter: "false" });
  const response = await f(`${api}/api/v0/add?${query}`, { method: "POST", body: form })
    .catch((error) => refuse("publish.ipfs", `the IPFS node at ${api} could not be reached (${error?.message ?? error}): start one, and allow this page's origin in its API headers. Nothing was shared`));
  const text = await response.text();
  if (!response.ok) refuse("publish.ipfs", `the IPFS node at ${api} refused the add (${response.status}): ${text.slice(0, 200)}`);
  const dir = text.split("\n").filter(Boolean).map((line) => JSON.parse(line)).find((e) => e.Name === "")?.Hash;
  if (!CID.test(dir ?? "")) refuse("publish.ipfs", `the IPFS node at ${api} named no directory for the store`);
  return dir;
}

/**
 * `fetch` with each request judged first by the egress word (HK-23): the node the person named in their settings is
 * granted, or this machine's loopback; nothing of the person's pack rides on it (the holo is what they share). A
 * request the word does not answer "direct" is refused before it leaves.
 */
export function egressFetch(kernels, f = globalThis.fetch, granted = new Set()) {
  return async (url, init) => {
    const u = new URL(url);
    const loopback = u.hostname === "127.0.0.1" || u.hostname === "localhost" || u.hostname === "[::1]";
    const said = await ask(kernels, "egress", { host: loopback ? "loopback" : granted.has(u.host) ? "granted" : "ungranted", scheme: u.protocol === "https:" ? "https" : "http", cors: "yes", relay: "none", pack: "none" });
    await settle(said, ["direct"], () => ["publish.egress", `the egress word answered ${said} for ${u.host}`]);
    return f(url, init);
  };
}

/**
 * The publisher the person's settings name, read when share runs (so a node named after the shell opened is used):
 * `settings()` gives the agent settings (agent-grants.mjs readSettings) or null. Null when no node is named, and share
 * then hands the holo over as a file.
 */
export function publisherOf({ kernels, settings, fetch: f = globalThis.fetch, send = null }) {
  return async () => {
    const publish = (await settings().catch(() => null))?.publish;
    if (publish?.github && send) {
      const { githubPublisher } = await import("./prism-github.mjs");
      // The token is the vault's, attached in the secret worker to api.github.com alone; the read back is a plain GET of a
      // public file, judged by the egress word as a granted host.
      return githubPublisher({ target: publish.github, send: async (url, init) => (await send(publish.secret, url, init)).response, read: egressFetch(kernels, f, new Set(["raw.githubusercontent.com"])) });
    }
    if (!publish?.ipfs) return null;
    return ipfsPublisher({ api: publish.ipfs, fetch: egressFetch(kernels, f, new Set([new URL(publish.ipfs).host])) });
  };
}

/**
 * A publisher for the Prism shell's `share` (prism.publish): `put(bytes)` adds the holo to the node at `api` and reads
 * it back through the node's own gateway path (`/api/v0/cat`), keeping the store only if the bytes are its label.
 * Resolves { label, cid, store: "ipfs:<cid>" }.
 */
export function ipfsPublisher({ api = "http://127.0.0.1:5001", fetch: f = globalThis.fetch, proofs = null } = {}) {
  const origin = ipfsApi(api);
  return Object.freeze({
    store: "ipfs:",
    async put(bytes) {
      const label = labelOf(bytes);
      const cid = await addDirectory(storeFiles(bytes, proofs?.(bytes) ?? null), { api: origin, fetch: f });
      const back = await f(`${origin}/api/v0/cat?arg=${encodeURIComponent(`${cid}/${label.slice(7)}`)}`, { method: "POST" });
      const read = back.ok ? new Uint8Array(await back.arrayBuffer()) : null;
      if (!read || labelOf(read) !== label) refuse("publish.unconfirmed", `the IPFS node at ${origin} does not give ${label} back under ${cid}`);
      return { label, cid, store: `ipfs:${cid}` };
    },
  });
}
