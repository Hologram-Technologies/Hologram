// The boot splashes a person can choose from (plymouth/themes.json, built by plymouth/index.mjs), fetched so that
// nothing unchecked is ever shown or kept.
//
// A theme's manifest (plymouth/themes/<id>.json) names its repository, one commit, its licence, and every file by
// its git blob id. A file is fetched from that commit, its blob id is worked out from the bytes that arrived, and a
// file whose id differs is refused: what plays is exactly what the index recorded, whoever served it. A checked file
// is then kept under its κ (store.mjs labelOf, BLAKE3), so the next start reads it from this device with no network,
// and the same picture in two themes is kept once.
//
// Nothing here decides which theme a person may choose or draws anything: plymouth.mjs plays the theme this gives.
import { labelOf } from "./store.mjs";
import { loadTheme } from "./plymouth.mjs";

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** A file's git blob id: SHA-1 over "blob <length>\0" and the bytes, as git names it. */
export async function gitBlobId(bytes) {
  const head = new TextEncoder().encode(`blob ${bytes.length}\0`);
  const all = new Uint8Array(head.length + bytes.length);
  all.set(head); all.set(bytes, head.length);
  return hex(await crypto.subtle.digest("SHA-1", all));
}

/** Where a theme's file is at its pinned commit. Made here from the manifest's own fields, never taken from a page. */
export function sourceUrl(manifest, name) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(manifest.repo) || !/^[0-9a-f]{40}$/.test(manifest.commit)) throw Object.assign(new Error("this manifest names no repository at a commit"), { code: "theme.manifest" });
  const path = [...(manifest.dir ? manifest.dir.split("/") : []), name].map(encodeURIComponent).join("/");
  return `https://raw.githubusercontent.com/${manifest.repo}/${manifest.commit}/${path}`;
}

/**
 * One file of a theme, checked: from `kept` when this device has it, else from the theme's commit. `kept` is
 * { get(id) -> { bytes, kappa } | null, put(id, bytes, kappa) }, keyed by git blob id; left out, nothing is kept.
 * Gives { bytes, kappa, from: "device" | "network" }, or throws theme.missing / theme.changed / theme.unreachable.
 */
export async function themeFile(manifest, name, { fetch = globalThis.fetch, kept = null } = {}) {
  const entry = Object.hasOwn(manifest.files ?? {}, name) ? manifest.files[name] : null;
  if (!entry) throw Object.assign(new Error(`${manifest.id} has no ${name}`), { code: "theme.missing" });
  const [id] = entry;
  const have = await kept?.get(id);
  // What this device kept is checked again: a store can be wrong too.
  if (have && await gitBlobId(have.bytes) === id) return { bytes: have.bytes, kappa: have.kappa ?? labelOf(have.bytes), from: "device" };
  let answer;
  try { answer = await fetch(sourceUrl(manifest, name)); } catch (error) { throw Object.assign(new Error(`${name}: ${error.message}`), { code: "theme.unreachable" }); }
  if (!answer.ok) throw Object.assign(new Error(`${name} answered ${answer.status}`), { code: "theme.unreachable" });
  const bytes = new Uint8Array(await answer.arrayBuffer());
  if (await gitBlobId(bytes) !== id) throw Object.assign(new Error(`${name} is not the file the index recorded`), { code: "theme.changed" });
  const kappa = labelOf(bytes);
  await kept?.put(id, bytes, kappa);
  return { bytes, kappa, from: "network" };
}

/**
 * The theme a manifest names, ready for plymouth.mjs play(): every file it reads came through themeFile. Only a
 * theme the index says the page plays is opened. `decode` is plymouth.mjs's. Gives the theme, with `kappas` (file
 * name -> κ, in the order read) and `network` (how many files were not already on this device).
 */
export async function openTheme(manifest, { fetch = globalThis.fetch, kept = null, decode } = {}) {
  if (manifest.plays !== "page") throw Object.assign(new Error(`${manifest.id} is drawn by Linux's plymouthd only`), { code: "theme.linux" });
  const key = Object.keys(manifest.files).find((name) => name.endsWith(".plymouth"));
  if (!key) throw Object.assign(new Error(`${manifest.id} has no .plymouth file`), { code: "theme.missing" });
  const kappas = {};
  let network = 0;
  const base = `https://theme.invalid/${manifest.id}/`;
  // plymouth.mjs asks for files by URL beside the .plymouth file; a name the theme does not have answers 404.
  const checked = async (url) => {
    const name = decodeURIComponent(String(url).slice(base.length));
    if (!String(url).startsWith(base) || !Object.hasOwn(manifest.files, name)) return new Response(null, { status: 404 });
    const file = await themeFile(manifest, name, { fetch, kept });
    kappas[name] = file.kappa;
    if (file.from === "network") network += 1;
    return new Response(file.bytes, { headers: { "content-type": name.endsWith(".png") ? "image/png" : "text/plain" } });
  };
  const theme = await loadTheme(`${base}${encodeURIComponent(key)}`, { fetch: checked, ...(decode ? { decode } : {}) });
  await Promise.all([theme.progress.ready, theme.throbber.ready, theme.loop.ready].filter(Boolean));
  return Object.assign(theme, { id: manifest.id, licence: manifest.licence, repo: manifest.repo, kappas, get network() { return network; } });
}
