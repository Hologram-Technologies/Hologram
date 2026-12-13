// Whether a prebuilt bundle was made from the sources beside it. The bundles are gitignored, so a checkout keeps one
// built hours ago and a page would run it in place of the code as it now stands, with nothing to say so.
//
// Each bundle opens with the κ of its inputs (bundle.mjs writes them, by bundle-inputs.mjs):
//   line 1  // inputs blake3:<hex>          the BLAKE3 of the text line 2 carries
//   line 2  // "<that text, as a JSON string>"
// The text is "holospace/bundle-inputs/1", then "bundler <esbuild> <label of bundle.mjs>", "entry <module>",
// "define <JSON>", then one "<path>\t<label>" line per input, each path relative to this folder; every line ends in
// "\n". A bundle is fresh when every input it lists, bundle.mjs among them, that is served here has the label it lists.
// One the server does not have is not judged: a built site carries no sources, and a source the graph no longer
// reaches was dropped by a change to one it still does, which is judged.
//
// Only a page served from this machine asks (servedFromCheckout, which each start file tests inline, so a published
// site neither loads this module nor fetches anything more): a site is published by a build that makes its bundles from
// the sources it ships with, and only a working checkout has bundles and sources that can part.
import { kappa } from "./hash.mjs";

export const HEADER = "// inputs ";
export const SCHEMA = "holospace/bundle-inputs/1";
const KAPPA = /^blake3:[0-9a-f]{64}$/;

/** Whether `url` is a page served from this machine over plain http: a checkout, not a published site or the app. */
export const servedFromCheckout = (url) => {
  const { protocol, hostname } = new URL(url);
  return protocol === "http:" && (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]");
};

/** The first two lines of a response's body, read only as far as they go. */
async function firstLines(response, count = 2) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  try {
    while (text.split("\n").length <= count) {
      const { value, done } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  return text.split("\n").slice(0, count);
}

/** A bundle's inputs, from its first two lines: { kappa, sources: [[path, label], ...] }; a string saying why when it has none that holds. */
export function inputsOf([first = "", second = ""]) {
  if (!first.startsWith(HEADER)) return "it names no inputs (built before bundles carried them)";
  const named = first.slice(HEADER.length).replace(/\r$/, "");
  if (!KAPPA.test(named) || !second.startsWith("// ")) return "its inputs lines are not ones this page reads";
  let text;
  try { text = JSON.parse(second.slice(3).replace(/\r$/, "")); } catch { return "its inputs line is not JSON"; }
  if (typeof text !== "string" || kappa(new TextEncoder().encode(text)) !== named) return "its inputs are not the ones its κ names";
  const lines = text.split("\n");
  if (lines[0] !== SCHEMA || lines.at(-1) !== "") return `its inputs are not ${SCHEMA}`;
  const bundler = lines[1]?.match(/^bundler \S+ (blake3:[0-9a-f]{64})$/);
  if (!bundler || !lines[2]?.startsWith("entry ") || !lines[3]?.startsWith("define ")) return "its inputs do not name their bundler, entry and defines";
  const sources = [["bundle.mjs", bundler[1]]];
  for (const line of lines.slice(4, -1)) {
    const [path, label, more] = line.split("\t");
    if (!path || !KAPPA.test(label ?? "") || more !== undefined) return "its inputs hold a line that is not <path>\\t<label>";
    sources.push([path, label]);
  }
  return { kappa: named, sources };
}

/**
 * Whether the bundle at `bundle` (relative to `base`) was made from the sources served beside it now:
 * { fresh: true } or { fresh: false, why }. A bundle the server says is not there is not fresh; one that could not be
 * fetched at all is not judged, and is taken as fresh with why.
 */
export async function bundleIsFresh(bundle, base, { fetch = globalThis.fetch, controlled = Boolean(globalThis.navigator?.serviceWorker?.controller) } = {}) {
  const at = new URL(bundle, base);
  const notJudged = { fresh: true, why: "it could not be fetched, so it was not judged" };
  // A page the service worker controls is served the release it kept (sw.js), not the checkout's files, so a stale
  // gitignored bundle cannot reach it. Asking that worker for every source would also keep files the release never
  // listed and, with the server down, give a network error for each, which WebKit reports as the page's own error.
  if (controlled) return { fresh: true, why: "the service worker serves its kept release, so it was not judged" };
  // Offline, the service worker answers from what it kept: the bundle is, the sources are not, so nothing can be judged
  // and the bundle is run as before. Running the modules instead would fail, since they were never kept.
  if (globalThis.navigator?.onLine === false) return notJudged;
  let response;
  // Not fetched at all: nothing is judged, and the bundle is run as before; its import says if it is not there.
  try { response = await fetch(at, { cache: "no-cache" }); } catch { return notJudged; }
  // Only the server's own 404 says the bundle is not there; any other failure (a service worker's error answer, a 5xx)
  // judges nothing.
  if (response.status === 404) return { fresh: false, why: "it is not there (404)" };
  if (!response.ok) return notJudged;
  const inputs = inputsOf(await firstLines(response));
  if (typeof inputs === "string") return { fresh: false, why: inputs };
  const changed = await Promise.all(inputs.sources.map(async ([path, label]) => {
    let source;
    try { source = await fetch(new URL(path, at), { cache: "no-cache" }); } catch { return null; }
    if (!source.ok) return null;
    return kappa(new Uint8Array(await source.arrayBuffer())) === label ? null : path;
  }));
  const differ = changed.filter(Boolean);
  if (differ.length) return { fresh: false, why: `${differ.length} of its sources changed since it was built (${differ.slice(0, 3).join(", ")}${differ.length > 3 ? ", …" : ""})` };
  return { fresh: true };
}

/** The module a start file runs: the bundle when it is fresh, else the modules, saying why in the console. */
export async function freshOrModules(bundle, base, options) {
  const verdict = await bundleIsFresh(bundle, base, options);
  if (!verdict.fresh) console.info(`${bundle} is not run: ${verdict.why}. Running the modules instead; \`node bundle.mjs\` builds it again.`);
  return verdict.fresh;
}
