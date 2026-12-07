// What a preview host answers (holospace-preview/1): the same few files at every address of its zone, whatever host
// serves them (worker/worker.mjs on Cloudflare, serve.mjs on any machine, an IPFS gateway). A path names one of the
// files, or is answered with the fallback page; nothing else is ever served, and nothing depends on the address.
// Any origin may read the files (CORS), so a Holospace tab can hold what a host serves to the pinned hashes
// (manifest.mjs) before it trusts the zone.
export const FILES = Object.freeze({
  "/__holospace-sw.js": { type: "text/javascript; charset=utf-8", cache: "no-cache" },
  "/__holospace/relay.html": { type: "text/html; charset=utf-8", cache: "public, max-age=600" },
  "/__holospace/relay.mjs": { type: "text/javascript; charset=utf-8", cache: "public, max-age=600" },
  "/__holospace/preview.mjs": { type: "text/javascript; charset=utf-8", cache: "public, max-age=600" },
  "/index.html": { type: "text/html; charset=utf-8", cache: "public, max-age=600" },
});

/** The answer for `pathname`: { file, status, headers }. */
export function route(pathname) {
  const file = Object.hasOwn(FILES, pathname) && pathname !== "/index.html" ? pathname : "/index.html";
  const { type, cache } = FILES[file];
  return {
    file,
    status: file === "/index.html" && pathname !== "/" && pathname !== "/index.html" ? 404 : 200,
    headers: {
      "content-type": type,
      "cache-control": cache,
      "access-control-allow-origin": "*",
      "cross-origin-resource-policy": "cross-origin",
      // So the relay may be framed by a cross-origin isolated project page (sw.js); it loads only its own files.
      "cross-origin-embedder-policy": "require-corp",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    },
  };
}
