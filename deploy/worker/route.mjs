// How gethologram.ai/mcp finds an agent's container (worker.mjs), apart from Cloudflare's own modules so a test can
// run it with stand-ins (route.test.mjs). It decides nothing about Hologram: it reads the token, names the agent's
// container by the token's SHA-256, and wakes only an agent whose profile is kept.
export const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const BODY_MOST = 4 << 20;
export const PROFILE = (hash) => `agents/${hash}.tar`;

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const hashOf = async (token) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
export const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const rpcError = (status, code, message, headers = {}) => Response.json({ jsonrpc: "2.0", id: null, error: { code, message } }, { status, headers: { "cache-control": "no-store", ...headers } });

/**
 * Answers one request to gethologram.ai/mcp*. `container(name)` is the named container's stub ({ fetch });
 * `env.PROFILES` the R2 bucket of profiles; `env.CREATES` the rate limiter of new accounts, if bound.
 * The route also takes the site's own files whose path only begins with mcp (mcp-bridge/hologram-core.json, which
 * agent.html loads). `site` fetches those from the zone's server, which answers them, its 404 and 405 included. Only
 * the address and the method are sent: no token, cookie or body of the caller's, and no container wakes.
 */
export async function route(request, env, container, site = (r) => fetch(r)) {
  const url = new URL(request.url);
  if (url.pathname !== "/mcp" && !url.pathname.startsWith("/services/mcp/")) return site(new Request(url, { method: request.method, redirect: "manual" }));
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length > 2) return rpcError(404, -32601, "MCP is at /mcp");
  // Defect: a caller speaking for the Worker. What only the Worker may tell a container is never taken from the request.
  const headers = new Headers(request.headers);
  for (const name of [...headers.keys()]) if (name.startsWith("x-hologram-")) headers.delete(name);
  headers.set("x-forwarded-host", url.host);
  const bearer = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;
  const token = bearer ?? parts[1] ?? null;

  if (token !== null) {
    if (!TOKEN.test(token)) return rpcError(401, -32001, "that is not a Hologram token", { "www-authenticate": "Bearer" });
    const hash = await hashOf(token);
    // Defect: a container started for a token no account has. Only an agent whose profile is kept is woken.
    if (!(await env.PROFILES.head(PROFILE(hash)))) return rpcError(401, -32001, "no Hologram has that token", { "www-authenticate": "Bearer" });
    headers.set("x-hologram-agent", hash);
    return container(hash).fetch(new Request(request, { headers }));
  }

  if (request.method !== "POST") return container("lobby").fetch(new Request(request, { headers }));
  const text = await request.text();
  if (text.length > BODY_MOST) return rpcError(413, -32600, "a message is at most 4 MiB");
  let message = null;
  try { message = JSON.parse(text); } catch { /* the lobby answers the parse error */ }
  // A new account: account create, or q (Q makes the Prism ID of an agent that has none, at its first call).
  const creating = message?.method === "tools/call" && ((message.params?.name === "account" && message.params?.arguments?.action === "create") || message.params?.name === "q");
  if (creating) {
    // Defect: accounts, and so containers, made without end by one caller.
    const { success } = env.CREATES ? await env.CREATES.limit({ key: request.headers.get("cf-connecting-ip") ?? "unknown" }) : { success: true };
    if (!success) return rpcError(429, -32000, "too many new accounts from this address; try again in a minute", { "retry-after": "60" });
    const made = newToken();
    const hash = await hashOf(made);
    headers.set("x-hologram-agent", hash);
    headers.set("x-hologram-issue", made);
    return container(hash).fetch(new Request(request.url, { method: "POST", headers, body: text }));
  }
  return container("lobby").fetch(new Request(request.url, { method: "POST", headers, body: text }));
}

/**
 * An agent's profile put back into its container when the container does not hold it. `ask(request)` reaches the
 * container; `profiles` is the R2 bucket. Asked of the container each time, never remembered beside it, since a
 * container can end and start again unseen. Gives "held", "restored" or "new" (no copy kept yet: an account being made).
 */
export async function restoreIfMissing(hash, ask, profiles) {
  const at = `http://container/_hologram/profile/${hash}`;
  if ((await ask(new Request(at, { method: "HEAD" }))).status === 200) return "held";
  const saved = await profiles.get(PROFILE(hash));
  if (!saved) return "new";
  const put = await ask(new Request(at, { method: "PUT", body: saved.body, duplex: "half" }));
  if (!put.ok) throw new Error(`the profile could not be restored (${put.status})`);
  return "restored";
}
