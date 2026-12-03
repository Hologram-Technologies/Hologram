// The preview host as a Cloudflare Worker on a wildcard route (*.<zone>/*): the preview site's bytes are carried in
// the Worker (files.mjs, written by preview/build.mjs from the same site/ that is published to IPFS), so it answers
// from the edge with no fetch of its own and nothing to keep. Every address of the zone gets the same files; a
// Holospace tab holds them to the pinned hashes before it uses the zone. See preview/README.md to deploy it.
import { BODIES } from "./files.mjs";
import { route } from "../route.mjs";

export default {
  async fetch(request) {
    if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
    const answer = route(new URL(request.url).pathname);
    return new Response(request.method === "HEAD" ? null : BODIES[answer.file], { status: answer.status, headers: answer.headers });
  },
};
