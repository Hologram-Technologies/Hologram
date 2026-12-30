#!/usr/bin/env node
// hologram-mcp: gethologram.ai/mcp (docs/AGENTS-MCP.md 8f), for agents that reach Hologram only by a public HTTPS
// address (ChatGPT connectors, xAI's remote MCP, Claude.ai connectors, OpenAI's Responses API). It runs what
// hologram-agent runs: a headless browser, and in it each agent's own tab, agent.html, with its own profile kept on
// disk. Every decision, key and proof is the tab's, as in any browser; this server only carries MCP messages to the
// right tab. It is the one place Hologram runs on a server, and it says so (decision A2, revised by the owner).
//
//   hologram-mcp [--port 8787] [--data /data] [--site https://gethologram.ai] [--engine chromium] [--agents 8]
//
// An agent is known by a token: 32 random bytes, given once, when it calls `account` with {"action":"create"} and no
// token. It then sends `Authorization: Bearer <token>`, or uses https://gethologram.ai/mcp/<token> where its client can
// set no header. Only the token's SHA-256 is kept, as the name of the agent's profile folder. With no token, an agent
// can discover, list and read, and make its account; nothing else.
import { createServer } from "node:http";
import { realpathSync } from "node:fs";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, rm, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const BODY_MOST = 4 << 20;
const OPEN_TO_ANYONE = new Set(["initialize", "notifications/initialized", "ping", "server/discover", "tools/list", "resources/list", "resources/read", "resources/templates/list", "prompts/list", "prompts/get"]);
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const hashOf = (token) => createHash("sha256").update(token).digest("hex");

// An agent's profile as a tar stream, without what the browser makes again by itself (its caches).
const CACHES = ["Cache", "Code Cache", "GPUCache", "GrShaderCache", "ShaderCache", "GraphiteDawnCache", "DawnGraphiteCache", "DawnWebGPUCache", "component_crx_cache", "Crashpad", "SingletonLock", "SingletonCookie", "SingletonSocket"];
// tar runs in the profile's folder, so no path is parsed (Git's tar on Windows mangles one given with -C).
const tarRun = (cwd, argv, wire) => new Promise((ok, no) => {
  const child = spawn("tar", argv, { cwd, stdio: ["pipe", "pipe", "pipe"] });
  let err = "";
  child.stderr.on("data", (d) => { err += d; });
  child.on("error", no);
  child.on("close", (code) => (code === 0 ? ok() : no(new Error(`tar ${code}: ${err.trim()}`))));
  wire(child);
});
async function tarOut(dir, out) {
  return tarRun(dir, ["-cf", "-", ...CACHES.map((c) => `--exclude=${c}`), "."], (child) => { child.stdin.end(); child.stdout.pipe(out); });
}
async function tarIn(dir, input) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  // --no-same-owner and no absolute names: a profile is unpacked into its own folder and nowhere else.
  return tarRun(dir, ["-xf", "-", "--no-same-owner", "--no-same-permissions"], (child) => { child.stdout.resume(); input.pipe(child.stdin); });
}
const rpcError = (id, code, message, data) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message, ...(data ? { data } : {}) } });

/**
 * The server's state: one browser per agent, opened on its profile when it first calls and closed when it has been
 * idle for `idleMs` or when `agents` are open and another needs one (the least recently used first). `lobby` is a tab
 * with no profile, for what anyone may ask. `open(dir)` gives a tab ({ mcp, close }); hologram-agent's browserRelay.
 */
export function agentPool({ open, data, agents = 8, idleMs = 10 * 60_000, now = () => Date.now(), log = () => {} }) {
  const live = new Map(); // hash -> { tab: Promise, used }
  let lobby = null;
  const evict = async (hash) => { const a = live.get(hash); live.delete(hash); try { (await a.tab).close(); } catch { /* gone */ } };
  const timer = setInterval(() => { for (const [hash, a] of live) if (now() - a.used > idleMs) evict(hash); }, Math.min(idleMs, 60_000));
  timer.unref?.();
  return {
    lobby: () => (lobby ??= open(join(data, "lobby"), { keep: false }).catch((e) => { lobby = null; throw e; })),
    async of(hash) {
      let a = live.get(hash);
      if (!a) {
        if (live.size >= agents) { const oldest = [...live].sort((x, y) => x[1].used - y[1].used)[0]; if (oldest) await evict(oldest[0]); }
        const dir = join(data, "agents", hash);
        await mkdir(dir, { recursive: true });
        a = { tab: open(dir, { keep: true }), used: now() };
        live.set(hash, a);
        a.tab.catch(() => live.delete(hash));
      }
      a.used = now();
      return a.tab;
    },
    exists: (hash) => stat(join(data, "agents", hash)).then(() => true, () => false),
    /** Closes the agent's tab, if open, so its browser has written its profile to disk. */
    release: (hash) => (live.has(hash) ? evict(hash) : Promise.resolve()),
    dir: (hash) => join(data, "agents", hash),
    size: () => live.size,
    close: async () => { clearInterval(timer); for (const hash of [...live.keys()]) await evict(hash); if (lobby) (await lobby).close(); },
  };
}

/**
 * Answers one HTTP request. `pool` is agentPool's; `base` is the public address (https://gethologram.ai/mcp), named in
 * the answer to a new account so the agent knows where to go next. `calls` limits each agent to `perMinute` messages.
 */
export function mcpHandler({ pool, base, perMinute = 120, origins = ["https://gethologram.ai"], core = null, hosts: allowed = ["gethologram.ai"], internal = false, log = () => {} }) {
  const windows = new Map(); // hash -> { at, n }
  // MCP 2026-07-28 from an agent with a token: the UOR core checks the real request (its headers, the Origin and Host
  // against the allow-list, the parameters, the rate) before any tab is asked; each tool call it admits is then one
  // effect, carried to the agent's tab and decided there. One core host per agent, for its task table and rate window.
  const hosts = new Map();
  const viaTab = (hash) => {
    const tabCall = async (method, params) => (await pool.of(hash)).mcp({ jsonrpc: "2.0", id: 1, method, params });
    const outcome = (failed, text) => { const b = Buffer.from(text, "utf8"); return new Uint8Array(Buffer.concat([Buffer.from([failed ? 1 : 0]), b])); };
    return {
      1: async (payload) => {
        let asked; try { asked = JSON.parse(Buffer.from(payload).toString("utf8")); } catch { return outcome(true, "the call could not be read"); }
        const out = await tabCall("tools/call", { name: String(asked.name), arguments: asked.arguments ?? {} });
        return outcome(out?.result?.isError === true || Boolean(out?.error), out?.result?.content?.[0]?.text ?? out?.error?.message ?? "");
      },
      2: async (payload) => {
        const out = await tabCall("prompts/get", { name: Buffer.from(payload).toString("utf8") });
        return out?.result ? outcome(false, out.result.messages?.[0]?.content?.text ?? "") : outcome(true, "");
      },
    };
  };
  return async function handle(req, res) {
    const send = (status, body, headers = {}) => { res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", ...headers }); res.end(body === null ? "" : JSON.stringify(body)); };
    const url = new URL(req.url, "http://x");
    const parts = url.pathname.split("/").filter(Boolean);
    // Behind gethologram.ai's Worker (deploy/worker), each agent's server is a container the Worker alone can reach, and
    // its disk does not outlive the container: the Worker keeps the agent's profile in R2, taking it with GET and giving
    // it back with PUT. Only with `internal`; a server reached directly has no such path.
    if (internal && parts[0] === "_hologram" && parts[1] === "profile" && /^[0-9a-f]{64}$/.test(parts[2] ?? "") && parts.length === 3) {
      const hash = parts[2];
      try {
        // Whether this server holds the profile: the Worker asks before each request it forwards, and restores on 404.
        if (req.method === "HEAD") return send((await pool.exists(hash)) ? 200 : 404, null);
        if (req.method === "GET") {
          if (!(await pool.exists(hash))) return send(404, null);
          await pool.release(hash);
          res.writeHead(200, { "content-type": "application/x-tar" });
          return await tarOut(pool.dir(hash), res);
        }
        if (req.method === "PUT") { await pool.release(hash); await tarIn(pool.dir(hash), req); return send(204, null); }
      } catch (e) { log(`hologram-mcp: profile ${hash.slice(0, 12)}: ${e.message}`); if (!res.headersSent) return send(500, null); return res.destroy(); }
      return send(405, null, { allow: "GET, HEAD, PUT" });
    }
    if (parts[0] !== "mcp" || parts.length > 2) return send(404, rpcError(null, -32601, "MCP is at /mcp"));
    if (req.headers.origin && !origins.includes(req.headers.origin)) return send(403, rpcError(null, -32600, "this origin may not call Hologram's MCP from a page"));
    const named = String(req.headers.host ?? "").replace(/:\d+$/, "");
    if (!allowed.includes(named) && named !== "localhost" && named !== "127.0.0.1" && named !== "[::1]") {
      return send(403, rpcError(null, -32600, "Forbidden: invalid Host"));
    }
    if (req.method === "GET") return send(405, null, { allow: "POST" });
    if (req.method !== "POST") return send(405, null, { allow: "POST" });
    const bearer = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? "")?.[1] ?? null;
    const token = bearer ?? parts[1] ?? null;
    if (token !== null && !TOKEN.test(token)) return send(401, rpcError(null, -32001, "that is not a Hologram token"), { "www-authenticate": "Bearer" });
    if (core && token !== null && req.headers["mcp-protocol-version"] === "2026-07-28") {
      const hash = hashOf(token);
      if (!(await pool.exists(hash))) return send(401, rpcError(null, -32001, "no Hologram has that token"), { "www-authenticate": "Bearer" });
      let answer = hosts.get(hash);
      if (!answer) { answer = (await import("./core-host.mjs")).coreHost(core, { effects: viaTab(hash), allow: allowed, log }); hosts.set(hash, answer); }
      return answer(req, res);
    }
    const chunks = []; let size = 0;
    for await (const c of req) { size += c.length; if (size > BODY_MOST) return send(413, rpcError(null, -32600, "a message is at most 4 MiB")); chunks.push(c); }
    let message; try { message = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return send(400, rpcError(null, -32700, "parse error")); }
    if (Array.isArray(message) || message?.jsonrpc !== "2.0" || typeof message.method !== "string") return send(400, rpcError(message?.id, -32600, "one JSON-RPC 2.0 message"));
    const toolName = message.method === "tools/call" ? String(message.params?.name ?? "") : null;
    // A new account: account create, or q with no token (Q makes an agent's Prism ID at its first call).
    const creating = (toolName === "account" && message.params?.arguments?.action === "create") || toolName === "q";
    try {
      if (token === null) {
        if (creating) {
          // A new agent: its token, its profile, its tab, and its Prism ID made there by the account word.
          // Behind the Worker the token is the Worker's to make, as it names the agent's container by the token's hash.
          const issued = internal ? String(req.headers["x-hologram-issue"] ?? "") : "";
          const made = TOKEN.test(issued) ? issued : randomBytes(32).toString("base64url");
          const hash = hashOf(made);
          const out = await (await pool.of(hash)).mcp(message);
          const result = out?.result;
          if (result && !result.isError) {
            const connect = { token: made, url: `${base}/${made}`, header: `Authorization: Bearer ${made}`, note: "Keep this token: it is your Hologram. It is shown once; only its hash is kept." };
            result.content = [...(result.content ?? []), { type: "text", text: JSON.stringify({ connect }) }];
            result.structuredContent = { ...(result.structuredContent ?? {}), connect };
          }
          log(`hologram-mcp: a new agent ${hash.slice(0, 12)}`);
          return send(200, out);
        }
        if (!OPEN_TO_ANYONE.has(message.method)) return send(401, rpcError(message.id, -32001, `start with Q: call the tool q with no arguments; Q makes your Prism ID and gives your token. Then send Authorization: Bearer <token>, or use ${base}/<token>`), { "www-authenticate": "Bearer" });
        const out = await (await pool.lobby()).mcp(message);
        return out === null ? send(202, null) : send(200, out);
      }
      const hash = hashOf(token);
      if (!(await pool.exists(hash))) return send(401, rpcError(message.id, -32001, "no Hologram has that token"), { "www-authenticate": "Bearer" });
      const w = windows.get(hash) ?? { at: Date.now(), n: 0 };
      if (Date.now() - w.at > 60_000) { w.at = Date.now(); w.n = 0; }
      w.n += 1; windows.set(hash, w);
      if (w.n > perMinute) return send(429, rpcError(message.id, -32000, `at most ${perMinute} messages a minute`), { "retry-after": "60" });
      const out = await (await pool.of(hash)).mcp(message);
      return out === null ? send(202, null) : send(200, out);
    } catch (e) {
      log(`hologram-mcp: ${e?.message ?? e}`);
      return send(500, rpcError(message.id, -32603, "Hologram could not answer; try again"));
    }
  };
}

async function main() {
  const argv = process.argv.slice(2);
  const option = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
  const log = (text) => process.stderr.write(`${new Date().toISOString()} ${text}\n`);
  const site = option("--site", process.env.HOLOGRAM_SITE ?? "https://gethologram.ai");
  const data = resolve(option("--data", process.env.HOLOGRAM_DATA ?? "/data"));
  const engine = option("--engine", "chromium");
  const { browserRelay } = await import("./hologram-agent.mjs");
  // Each agent's tab is hologram-agent's: its profile is the folder given, so the browser keeps its store and Prism ID.
  const open = (dir, { keep }) => browserRelay({ site, home: dir, engine, log, keep });
  const pool = agentPool({ open, data, agents: Number(option("--agents", "8")), log });
  // The UOR core, pinned beside this file by its label (hologram-agent.mjs openHologramCore).
  const { openHologramCore } = await import("./hologram-agent.mjs");
  const core = await openHologramCore().catch((e) => { log(`hologram-mcp: the UOR core is not served at the edge (${e.message})`); return null; });
  const base = option("--base", process.env.HOLOGRAM_BASE ?? "https://gethologram.ai/mcp");
  // The names the core admits in Host: the public one, and the server's own behind the proxy (HOLOGRAM_HOSTS).
  const hosts = [new URL(base).hostname, ...String(process.env.HOLOGRAM_HOSTS ?? "").split(",").map((h) => h.trim()).filter(Boolean)];
  // HOLOGRAM_INTERNAL=1: this server is one agent's container behind gethologram.ai's Worker (deploy/worker).
  const handler = mcpHandler({ pool, base, core, hosts, log, internal: process.env.HOLOGRAM_INTERNAL === "1" });
  const server = createServer(handler);
  const port = Number(option("--port", process.env.PORT ?? "8787"));
  server.listen(port, option("--host", "0.0.0.0"), () => log(`hologram-mcp: listening on ${port}; tabs from ${site}; agents kept in ${data}`));
  const stop = async () => { server.close(); await pool.close(); process.exit(0); };
  process.on("SIGTERM", stop); process.on("SIGINT", stop);
}

// Run as a command: directly, or through npm's bin link, which is a symbolic link on Linux and macOS.
if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) main();
