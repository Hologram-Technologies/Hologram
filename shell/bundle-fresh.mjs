// Whether a prebuilt bundle was made from the sources beside it. The bundles are gitignored, so a checkout keeps one
// built hours ago and a page would run it in place of the code as it now stands, with nothing to say so.
//
// Each bundle opens with its inputs (bundle.mjs writes them):
//   line 1  // holospace-inputs blake3:<hex>     the κ of line 2's listing, as bytes
//   line 2  // {"schema":"holospace/bundle-inputs/1","sources":[[path, label], ...]}
// each path relative to this folder, each label the BLAKE3 of that source's bytes. A bundle is fresh when every source
// it lists that is served here has the label it lists. One the server does not have is not judged: a built site carries
// no sources, and a source the graph no longer reaches was dropped by a change to one it still does, which is judged.
//
// Only a page served from this machine asks (servedFromCheckout, which each start file tests inline, so a published
// site neither loads this module nor fetches anything more): a site is published by a build that makes its bundles from
// the sources it ships with, and only a working checkout has bundles and sources that can part.
import { kappa } from "./hash.mjs";

export const HEADER = "// holospace-inputs ";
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

/** A bundle's listing of its inputs, from its first two lines; a string saying why when it has none that holds. */
export function inputsOf([first = "", second = ""]) {
  if (!first.startsWith(HEADER)) return "it names no inputs (built before bundles carried them)";
  const named = first.slice(HEADER.length).trim();
  if (!KAPPA.test(named) || !second.startsWith("// ")) return "its inputs line is not one this page reads";
  const listing = second.slice(3).replace(/\r$/, "");
  if (kappa(new TextEncoder().encode(listing)) !== named) return "its listing is not the one its κ names";
  let parsed;
  try { parsed = JSON.parse(listing); } catch { return "its listing is not JSON"; }
  if (parsed?.schema !== SCHEMA || !Array.isArray(parsed.sources)) return `its listing is not ${SCHEMA}`;
  if (!parsed.sources.every((entry) => Array.isArray(entry) && typeof entry[0] === "string" && KAPPA.test(entry[1]))) return "its listing holds an entry that is not [path, label]";
  return { kappa: named, sources: parsed.sources };
}

/**
 * Whether the bundle at `bundle` (relative to `base`) was made from the sources served beside it now:
 * { fresh: true } or { fresh: false, why }. A bundle that is not there is not fresh.
 */
export async function bundleIsFresh(bundle, base, { fetch = globalThis.fetch } = {}) {
  const at = new URL(bundle, base);
  let response;
  try { response = await fetch(at, { cache: "no-cache" }); } catch { return { fresh: false, why: "it could not be fetched" }; }
  if (!response.ok) return { fresh: false, why: `it is not there (${response.status})` };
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
