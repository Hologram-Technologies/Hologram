// A workspace kept in the store: the files an editor works on when no machine is running.
//
// A workspace is a tag that names an OCI manifest. Each file is a blob under its κ-label, and the
// manifest lists the files as layers, each with its path as the layer's title; a folder with nothing
// in it is a layer over the empty blob. So a workspace is content like everything else in the store:
// two workspaces that hold the same file hold one blob, any version is named by one label, and the
// layout is the kappa-registry's own. Saving writes the changed file's blob and a new manifest, then
// moves the tag only if it still names the manifest this change was made from; a second tab that got
// there first is a refused save (fs.conflict), never a lost one.
//
// `storeFolder` answers the same requests the machine's worker answers for /workspace, so the same
// provider (workspace.mjs) and the same rules sit on both.
import { MANIFEST_TYPE, CONFIG_TYPE, afresh } from "./store.mjs";

export const WORKSPACE_TYPE = "application/vnd.holospace.workspace.v1";
export const FILE_TYPE = "application/vnd.holospace.file.v1";
export const FOLDER_TYPE = "application/vnd.holospace.folder.v1";
const TITLE = "org.opencontainers.image.title";
const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const repositoryOf = (name) => {
  if (!/^[a-z0-9][a-z0-9._-]{0,62}$/.test(name)) refuse("fs.workspace", `${JSON.stringify(name)} is not a workspace name`);
  return `workspace/${name}`;
};

/**
 * The folder of workspace `name` in `store`, as a `call(kind, payload)` for workspaceProvider.
 * Also: label() gives the manifest the workspace is at now, null for one never saved.
 */
export function storeFolder(store, name) {
  const repository = repositoryOf(name);
  // path -> { label, size } for a file, null for a folder. Loaded once, then kept in step with the tag.
  let nodes = null;
  let at = null;
  // The sentence for the person when this workspace was found damaged, kept aside and begun again (KN-53); else null.
  let kept = null;
  // One change at a time: each reads the folder, writes a manifest and moves the tag.
  let queue = Promise.resolve();
  const inTurn = (work) => { const next = queue.then(work, work); queue = next.catch(() => {}); return next; };

  // The files a manifest lists. Nothing of what this tab holds changes while they are read.
  async function read(label) {
    const found = new Map();
    if (label === null) return found;
    const bytes = await store.getBlob(label);
    if (bytes === null) refuse("store.missing", `${repository} names ${label}, which is not in the store`);
    const manifest = JSON.parse(dec.decode(bytes));
    if (manifest?.schemaVersion !== 2 || manifest.artifactType !== WORKSPACE_TYPE || !Array.isArray(manifest.layers)) refuse("fs.workspace", `${repository} does not name a workspace`);
    for (const layer of manifest.layers) {
      const path = layer.annotations?.[TITLE];
      if (typeof path !== "string" || path === "") refuse("fs.workspace", "a workspace entry has no path");
      found.set(path, layer.mediaType === FOLDER_TYPE ? null : { label: layer.digest, size: layer.size });
    }
    return found;
  }
  async function load() {
    // A read that fails now is refused and changes nothing: nothing is taken for empty. The files are read whole before
    // this tab holds them. A workspace found damaged or gone is kept aside under its own name and read back, its old
    // name taken away, and only then is it begun again (KN-53).
    let label;
    try {
      label = await store.getTag(repository, "current");
      if (nodes !== null && label === at) return;
      nodes = await read(label);
      at = label;
    } catch (error) {
      kept = await afresh(store, repository, "current", error, label);
      nodes = new Map();
      at = null;
    }
  }
  async function save() {
    try {
      const empty = await store.putBlob(new Uint8Array());
      const config = await store.putBlob(enc.encode("{}"));
      const layers = [...nodes.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([path, node]) =>
        node === null ? { mediaType: FOLDER_TYPE, digest: empty.label, size: 0, annotations: { [TITLE]: path } } : { mediaType: FILE_TYPE, digest: node.label, size: node.size, annotations: { [TITLE]: path } });
      const manifest = enc.encode(JSON.stringify({ schemaVersion: 2, mediaType: MANIFEST_TYPE, artifactType: WORKSPACE_TYPE, config: { mediaType: CONFIG_TYPE, digest: config.label, size: 2 }, layers }));
      const { label } = await store.putBlob(manifest);
      await store.setTag(repository, "current", label, { expect: at });
      at = label;
    } catch (error) {
      nodes = null; // what this tab believed was not saved, or is stale; the next request reads the folder again
      if (error?.code === "store.conflict") refuse("fs.conflict", "the workspace was changed elsewhere since it was read; nothing was saved");
      throw error;
    }
  }
  const isFolder = (path) => path === "" || nodes.get(path) === null || [...nodes.keys()].some((key) => key.startsWith(`${path}/`));
  const under = (path) => [...nodes.keys()].filter((key) => key === path || key.startsWith(`${path}/`));
  const parents = (path) => path.split("/").slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join("/"));

  const call = (kind, { op, path, to, data, files, gone = [], expect }) => inTurn(async () => {
    if (kind !== "fs") refuse("fs.request", `unknown request ${kind}`);
    await load();
    // A change made from one version is saved over that one only: the tag was read just now, in this request's own turn, and moves only from there.
    if (expect !== undefined && at !== expect) refuse("fs.conflict", "the workspace was changed since it was read; nothing was saved");
    if (op === "stat") return nodes.get(path) ? { dir: false, size: nodes.get(path).size, label: nodes.get(path).label } : isFolder(path) ? { dir: true, size: 0 } : null;
    if (op === "readAll") {
      // Many files in one request: the tag is read once for all of them, where a read of each alone reads it each
      // time (8 ms in Firefox, 15 ms in WebKit: docs/SELF-EDIT-STRESS.md), and files with the same bytes, which have
      // one label, are read from the store once. Each is still re-derived from its bytes by the store. A path that is
      // not a file is answered null.
      const asked = Array.isArray(files) ? files : [];
      const labels = [...new Set(asked.map((at) => nodes.get(at)?.label).filter(Boolean))];
      const held = new Map();
      let next = 0;
      await Promise.all(Array.from({ length: Math.min(16, labels.length) }, async () => { while (next < labels.length) { const label = labels[next++]; held.set(label, await store.getBlob(label)); } }));
      return asked.map((at) => { const node = nodes.get(at); return [at, node ? held.get(node.label).slice().buffer : null]; });
    }
    if (op === "list") {
      if (!isFolder(path)) return null;
      const prefix = path === "" ? "" : `${path}/`;
      const names = new Map();
      for (const [key, node] of nodes) {
        if (!key.startsWith(prefix)) continue;
        const rest = key.slice(prefix.length);
        const name = rest.split("/")[0];
        const nested = rest.includes("/");
        if (nested || node === null) names.set(name, { name, dir: true, size: 0 });
        else names.set(name, { name, dir: false, size: node.size, label: node.label });
      }
      return [...names.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    }
    if (op === "tree") {
      // Everything under a folder in one answer, in the order a folder-by-folder walk gives it (each folder's
      // entries in name order, a folder followed by what is in it): a walk is one request, not one per folder.
      if (!isFolder(path)) return null;
      const prefix = path === "" ? "" : `${path}/`;
      const found = new Map();
      for (const [key, node] of nodes) {
        if (!key.startsWith(prefix)) continue;
        const parts = key.slice(prefix.length).split("/");
        for (let i = 1; i < parts.length; i += 1) found.set(prefix + parts.slice(0, i).join("/"), { dir: true, size: 0 });
        found.set(key, node === null ? { dir: true, size: 0 } : { dir: false, size: node.size, label: node.label });
      }
      const order = (a, b) => {
        const x = a.slice(prefix.length).split("/");
        const y = b.slice(prefix.length).split("/");
        for (let i = 0; i < Math.min(x.length, y.length); i += 1) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
        return x.length - y.length;
      };
      return [...found.keys()].sort(order).map((key) => ({ path: key, ...found.get(key) }));
    }
    if (op === "read") {
      const node = nodes.get(path);
      // The store re-derives the label from the bytes it returns; bytes that fail are never handed out.
      return node ? { bytes: (await store.getBlob(node.label)).slice().buffer } : null;
    }
    if (op === "mkdir") {
      if (nodes.get(path)) refuse("fs.exists", `${path} is a file`);
      for (const parent of parents(path)) if (nodes.get(parent)) refuse("fs.exists", `${parent} is a file`);
      if (isFolder(path)) return true;
      nodes.set(path, null);
    } else if (op === "write") {
      for (const parent of parents(path)) if (nodes.get(parent)) refuse("fs.exists", `${parent} is a file`);
      const bytes = new Uint8Array(data);
      const put = await store.putBlob(bytes);
      nodes.set(path, { label: put.label, size: bytes.length });
    } else if (op === "writeAll") {
      // Many files, one manifest and one move of the tag: all of them are saved, or none is.
      const next = new Map(nodes);
      const pending = [];
      // `gone`: files that go, never a folder that now stands under one's name. They go first, so that what was a file may become a folder.
      for (const path of gone) {
        if (!next.get(path) && isFolder(path)) refuse("fs.is-folder", `${path} is a folder`);
        next.delete(path);
      }
      for (const [at, content] of files) {
        for (const parent of parents(at)) if (next.get(parent)) refuse("fs.exists", `${parent} is a file`);
        if ([...next.keys()].some((key) => key.startsWith(`${at}/`))) refuse("fs.is-folder", `${at} is a folder`);
        const bytes = new Uint8Array(content);
        const node = { label: null, size: bytes.length };
        next.set(at, node);
        pending.push([node, bytes]);
      }
      // Every path is judged first, in order; then the files are put in the store sixteen at a time, not one after
      // another (a request to the store is 15 ms in WebKit whether it waits alone or beside fifteen others). If one
      // is refused, nothing of the change is kept: the folder is as it was.
      let at = 0;
      await Promise.all(Array.from({ length: Math.min(16, pending.length) }, async () => { while (at < pending.length) { const [node, bytes] = pending[at++]; node.label = (await store.putBlob(bytes)).label; } }));
      nodes = next;
    } else if (op === "delete") {
      const found = under(path);
      if (found.length === 0) return false;
      for (const key of found) nodes.delete(key);
    } else if (op === "rename") {
      const found = under(path);
      if (found.length === 0) return false;
      if (to === path || to.startsWith(`${path}/`)) refuse("fs.path", "a folder is not moved into itself");
      for (const key of under(to)) nodes.delete(key);
      for (const key of found) { nodes.set(to + key.slice(path.length), nodes.get(key)); nodes.delete(key); }
    } else {
      refuse("fs.request", `unknown file request ${op}`);
    }
    // A folder that holds something is implied by its contents and is not listed on its own.
    for (const key of [...nodes.keys()]) if (nodes.get(key) === null && [...nodes.keys()].some((other) => other.startsWith(`${key}/`))) nodes.delete(key);
    await save();
    return { label: at }; // the version the folder is at now
  });
  call.label = async () => { await inTurn(load); return at; };
  /** The sentence for the person when the workspace was found damaged and begun again, its old version kept aside; else null. */
  call.kept = () => kept;
  return call;
}
