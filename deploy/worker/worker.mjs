// gethologram.ai/mcp (docs/AGENTS-MCP.md 8f): routes MCP requests to hologram-mcp, the server that holds each agent's
// tab, and nothing else. Every other path of gethologram.ai is GitHub Pages, as before; this Worker runs only on the
// route `gethologram.ai/mcp*`. It decides nothing and keeps nothing: the request goes to `HOLOGRAM_MCP_ORIGIN` with its
// path, method, body and headers, and the answer comes back as it is.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/mcp" && !url.pathname.startsWith("/mcp/")) return new Response("Not found", { status: 404 });
    const origin = env.HOLOGRAM_MCP_ORIGIN;
    if (!origin) return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32603, message: "Hologram's MCP server is not configured" } }, { status: 503 });
    const target = new URL(url.pathname + url.search, origin);
    const headers = new Headers(request.headers);
    headers.set("x-forwarded-host", url.host);
    return fetch(target, { method: request.method, headers, body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body, redirect: "manual" });
  },
};
