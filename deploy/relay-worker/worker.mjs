// Hologram's relay on Cloudflare: relay.gethologram.ai. It speaks the part of ntfy's API that stitch's Prism ID bus and
// the shell use (hosts/web/frame/source/identity/prism-id.mjs createRelayBus, hosts/web/account.mjs and panels.mjs
// RelayEvents, share-link.mjs relayTransport), and nothing more:
//
//   POST /<topic>                       keep one message (at most 4096 bytes: stitch frames every message under that)
//   GET  /<topic>/json?poll=1&since=…   the messages kept, one JSON object a line, oldest first
//   GET  /<topic>/sse                   server-sent events: what arrives from now (or after Last-Event-ID)
//   GET  /<topic>/ws                    the same as a WebSocket, for a client that listens that way
//   GET  /v1/health                     {"healthy":true}
//
// One Durable Object per topic holds its messages in its own SQLite store for twelve hours (ntfy.sh's cache, so
// nothing that worked there stops here) and hands each new one to every listener. It sees topics (hashes) and sealed
// text, never keys or plaintext. deploy/relay is the same relay as open-source ntfy on a host of Hologram's own.
import { DurableObject } from "cloudflare:workers";
import { sinceOf } from "./since.mjs";

const TOPIC = /^[-_A-Za-z0-9]{1,64}$/;
const MESSAGE_BYTES = 4096;
const KEEP_MS = 12 * 60 * 60 * 1000;
const KEEP_COUNT = 1000; // per topic; the oldest go first
const KEEPALIVE_MS = 45_000;

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "*",
  "access-control-expose-headers": "*",
};
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { ...CORS, "content-type": "application/json" } });
const refused = (status, error) => json({ http: status, error }, status);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...CORS, "access-control-max-age": "86400" } });
    if (url.pathname === "/v1/health") return json({ healthy: true });
    const [, topic, verb = "", extra] = url.pathname.split("/");
    if (extra !== undefined || !TOPIC.test(topic ?? "") || !["", "json", "sse", "ws"].includes(verb)) return refused(404, "not found");
    if (verb === "" && request.method !== "POST") return refused(405, "publish with POST");
    if (verb !== "" && request.method !== "GET") return refused(405, "read with GET");
    return env.TOPICS.get(env.TOPICS.idFromName(topic)).fetch(request);
  },
};

const newId = () => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return [...crypto.getRandomValues(new Uint8Array(12))].map((b) => alphabet[b % 62]).join("");
};

export class Topic extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS m (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, time INTEGER NOT NULL, body TEXT NOT NULL)");
    this.streams = new Set(); // server-sent event writers, live in this instance only
  }

  async fetch(request) {
    const url = new URL(request.url);
    const [, topic, verb = ""] = url.pathname.split("/");
    this.prune();
    if (verb === "") return this.publish(topic, request);
    if (verb === "json") return this.poll(topic, url);
    if (verb === "sse") return this.listen(topic, request);
    return this.socket(topic, request);
  }

  event(topic, row) {
    return { id: row.id, time: Math.floor(row.time / 1000), expires: Math.floor((row.time + KEEP_MS) / 1000), event: "message", topic, message: row.body };
  }

  async publish(topic, request) {
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length > MESSAGE_BYTES) return refused(413, `a message is at most ${MESSAGE_BYTES} bytes`);
    let body;
    try { body = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return refused(400, "a message is UTF-8 text"); }
    const row = { id: newId(), time: Date.now(), body };
    const { seq } = this.sql.exec("INSERT INTO m (id, time, body) VALUES (?, ?, ?) RETURNING seq", row.id, row.time, row.body).one();
    this.sql.exec("DELETE FROM m WHERE seq <= ?", seq - KEEP_COUNT);
    const event = this.event(topic, row);
    const line = JSON.stringify(event);
    for (const write of this.streams) write(`id: ${row.id}\ndata: ${line}\n\n`);
    for (const ws of this.ctx.getWebSockets()) { try { ws.send(line); } catch { /* gone */ } }
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(row.time + KEEP_MS);
    return json(event);
  }

  rowsSince(since) {
    if (since.after !== undefined) {
      const at = this.sql.exec("SELECT seq FROM m WHERE id = ?", since.after).toArray()[0];
      return at ? this.sql.exec("SELECT id, time, body FROM m WHERE seq > ? ORDER BY seq", at.seq).toArray() : [];
    }
    return this.sql.exec("SELECT id, time, body FROM m WHERE time >= ? ORDER BY seq", since.time).toArray();
  }

  poll(topic, url) {
    const since = sinceOf(url.searchParams.get("since") ?? (url.searchParams.has("poll") ? "all" : null));
    if (!since) return refused(400, "since is all, a duration, unix seconds or a message id");
    const body = this.rowsSince(since).map((row) => JSON.stringify(this.event(topic, row)) + "\n").join("");
    return new Response(body, { headers: { ...CORS, "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
  }

  listen(topic, request) {
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    const encoder = new TextEncoder();
    const write = (text) => writer.write(encoder.encode(text)).catch(() => stop());
    const stop = () => { this.streams.delete(write); clearInterval(beat); writer.close().catch(() => {}); };
    const beat = setInterval(() => write(`event: keepalive\ndata: ${JSON.stringify({ id: newId(), time: Math.floor(Date.now() / 1000), event: "keepalive", topic })}\n\n`), KEEPALIVE_MS);
    request.signal?.addEventListener?.("abort", stop);
    write(`retry: 2000\nevent: open\ndata: ${JSON.stringify({ id: newId(), time: Math.floor(Date.now() / 1000), event: "open", topic })}\n\n`);
    // A browser that reconnects says the last event it had: it is given what came after it, so nothing is lost.
    const last = request.headers.get("last-event-id");
    if (last && /^[A-Za-z0-9]{1,24}$/.test(last)) for (const row of this.rowsSince({ after: last })) write(`id: ${row.id}\ndata: ${JSON.stringify(this.event(topic, row))}\n\n`);
    this.streams.add(write);
    return new Response(readable, { headers: { ...CORS, "content-type": "text/event-stream", "cache-control": "no-store", "x-accel-buffering": "no" } });
  }

  socket(topic, request) {
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return refused(426, "a WebSocket");
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.send(JSON.stringify({ id: newId(), time: Math.floor(Date.now() / 1000), event: "open", topic }));
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage() { /* listeners only listen */ }
  webSocketClose(ws) { try { ws.close(); } catch { /* closed */ } }

  prune() { this.sql.exec("DELETE FROM m WHERE time < ?", Date.now() - KEEP_MS); }

  async alarm() {
    this.prune();
    const next = this.sql.exec("SELECT MIN(time) AS t FROM m").one().t;
    if (next !== null) await this.ctx.storage.setAlarm(next + KEEP_MS);
    else if (this.streams.size === 0 && this.ctx.getWebSockets().length === 0) await this.ctx.storage.deleteAll();
  }
}
