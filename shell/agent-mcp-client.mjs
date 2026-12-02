// The tab as an MCP client of remote servers (docs/CURSOR-PARITY.md 1.11; HK-23, HK-24, HK-27).
//
// A remote MCP server over Streamable HTTP is reached only through the vault, so the egress word decides its host and
// the secret word any token sent to it (a bearer token or an OAuth access token the person granted). Each of its tools
// is offered to the agent as `mcp.<server>.<tool>` with the effect class the person gave it; a tool the person gave no
// class is class 3, which no grant allows. What a server answers is someone else's content: reading it taints the
// session (HK-31's rule, kept by agent-tools.mjs), so the agent then reaches the network only with the person's yes.
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };
const VERSION = "2025-11-25";

/** Reads one JSON-RPC answer from a Streamable HTTP response: a JSON body, or the first answer of an event stream. */
async function answerOf(response, id) {
  const type = response.headers.get("content-type") ?? "";
  if (type.includes("application/json")) return response.json();
  if (type.includes("text/event-stream")) {
    const { sse } = await import("./agent-providers.mjs");
    for await (const { data } of sse(response.body)) {
      let m; try { m = JSON.parse(data); } catch { continue; }
      if (m.id === id) return m;
    }
  }
  refuse("mcp.answer", `the server answered ${response.status} ${type || "with no type"}`);
}

/**
 * `server`: { name, url, grant (the vault's name for its host or token), classes: { tool: "read" | "write" |
 * "network" } }. `vault`: agent-vault's (or the secret worker's) send. Gives { name, connect, tools, call }.
 */
export function remoteMcp({ vault, server }) {
  if (!/^[a-z0-9][a-z0-9-]{0,30}$/.test(server?.name ?? "")) refuse("mcp.server", `${JSON.stringify(server?.name)} is not a server's name`);
  let session = null, version = null, next = 0, listed = [];
  async function rpc(method, params, notification = false) {
    const id = notification ? undefined : ++next;
    const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" };
    if (session) headers["mcp-session-id"] = session;
    if (version) headers["mcp-protocol-version"] = version;
    const body = JSON.stringify({ jsonrpc: "2.0", ...(notification ? {} : { id }), method, ...(params ? { params } : {}) });
    const { response } = await vault.send(server.grant, server.url, { method: "POST", headers, body: new TextEncoder().encode(body) }, { principal: "worker", pack: "none" });
    if (notification) return null;
    if (!response.ok) refuse("mcp.status", `${server.name} answered ${response.status}`, { status: response.status });
    if (method === "initialize") session = response.headers.get("mcp-session-id");
    const answer = await answerOf(response, id);
    if (answer?.error) refuse("mcp.error", `${server.name}: ${answer.error.message}`, { error: answer.error });
    return answer?.result;
  }
  async function connect() {
    const init = await rpc("initialize", { protocolVersion: VERSION, capabilities: {}, clientInfo: { name: "holospace", version: "0.1.0" } });
    version = init?.protocolVersion ?? VERSION;
    await rpc("notifications/initialized", null, true);
    const { tools = [] } = (await rpc("tools/list", {})) ?? {};
    listed = tools.filter((t) => typeof t?.name === "string" && /^[A-Za-z0-9_.-]{1,64}$/.test(t.name));
    return listed.length;
  }
  /** The server's tools as the agent's: name, description, schema, effect (the person's class for it, else "other"). */
  const tools = () => listed.map((t) => ({ name: `mcp.${server.name}.${t.name}`, description: String(t.description ?? "").slice(0, 2000), schema: t.inputSchema ?? { type: "object" }, effect: server.classes?.[t.name] ?? "other" }));
  async function call(name, args) {
    const tool = name.slice(`mcp.${server.name}.`.length);
    const result = await rpc("tools/call", { name: tool, arguments: args ?? {} });
    return { isError: Boolean(result?.isError), content: (result?.content ?? []).map((c) => (c.type === "text" ? { type: "text", text: String(c.text).slice(0, 65536) } : { type: c.type })) };
  }
  return Object.freeze({ name: server.name, connect, tools, call });
}
