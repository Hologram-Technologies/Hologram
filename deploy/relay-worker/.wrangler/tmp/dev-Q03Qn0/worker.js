var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// worker.mjs
import { DurableObject } from "cloudflare:workers";

// since.mjs
function sinceOf(text, now = Date.now()) {
  const value = String(text ?? "all");
  if (value === "all") return { time: 0 };
  const span = /^(\d{1,9})([smhd])$/.exec(value);
  if (span) return { time: now - Number(span[1]) * { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[span[2]] };
  if (/^\d{9,11}$/.test(value)) return { time: Number(value) * 1e3 };
  if (/^[A-Za-z0-9]{1,24}$/.test(value)) return { after: value };
  return null;
}
__name(sinceOf, "sinceOf");

// worker.mjs
var TOPIC = /^[-_A-Za-z0-9]{1,64}$/;
var MESSAGE_BYTES = 4096;
var KEEP_MS = 12 * 60 * 60 * 1e3;
var KEEP_COUNT = 1e3;
var KEEPALIVE_MS = 45e3;
var CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "*",
  "access-control-expose-headers": "*"
};
var json = /* @__PURE__ */ __name((value, status = 200) => new Response(JSON.stringify(value), { status, headers: { ...CORS, "content-type": "application/json" } }), "json");
var refused = /* @__PURE__ */ __name((status, error) => json({ http: status, error }, status), "refused");
var worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...CORS, "access-control-max-age": "86400" } });
    if (url.pathname === "/v1/health") return json({ healthy: true });
    const [, topic, verb = "", extra] = url.pathname.split("/");
    if (extra !== void 0 || !TOPIC.test(topic ?? "") || !["", "json", "sse", "ws"].includes(verb)) return refused(404, "not found");
    if (verb === "" && request.method !== "POST") return refused(405, "publish with POST");
    if (verb !== "" && request.method !== "GET") return refused(405, "read with GET");
    return env.TOPICS.get(env.TOPICS.idFromName(topic)).fetch(request);
  }
};
var newId = /* @__PURE__ */ __name(() => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return [...crypto.getRandomValues(new Uint8Array(12))].map((b) => alphabet[b % 62]).join("");
}, "newId");
var Topic = class extends DurableObject {
  static {
    __name(this, "Topic");
  }
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS m (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, time INTEGER NOT NULL, body TEXT NOT NULL)");
    this.streams = /* @__PURE__ */ new Set();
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
    return { id: row.id, time: Math.floor(row.time / 1e3), expires: Math.floor((row.time + KEEP_MS) / 1e3), event: "message", topic, message: row.body };
  }
  async publish(topic, request) {
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length > MESSAGE_BYTES) return refused(413, `a message is at most ${MESSAGE_BYTES} bytes`);
    let body;
    try {
      body = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return refused(400, "a message is UTF-8 text");
    }
    const row = { id: newId(), time: Date.now(), body };
    const { seq } = this.sql.exec("INSERT INTO m (id, time, body) VALUES (?, ?, ?) RETURNING seq", row.id, row.time, row.body).one();
    this.sql.exec("DELETE FROM m WHERE seq <= ?", seq - KEEP_COUNT);
    const event = this.event(topic, row);
    const line = JSON.stringify(event);
    for (const write of this.streams) write(`id: ${row.id}
data: ${line}

`);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(line);
      } catch {
      }
    }
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(row.time + KEEP_MS);
    return json(event);
  }
  rowsSince(since) {
    if (since.after !== void 0) {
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
    const write = /* @__PURE__ */ __name((text) => writer.write(encoder.encode(text)).catch(() => stop()), "write");
    const stop = /* @__PURE__ */ __name(() => {
      this.streams.delete(write);
      clearInterval(beat);
      writer.close().catch(() => {
      });
    }, "stop");
    const beat = setInterval(() => write(`event: keepalive
data: ${JSON.stringify({ id: newId(), time: Math.floor(Date.now() / 1e3), event: "keepalive", topic })}

`), KEEPALIVE_MS);
    request.signal?.addEventListener?.("abort", stop);
    write(`retry: 2000
event: open
data: ${JSON.stringify({ id: newId(), time: Math.floor(Date.now() / 1e3), event: "open", topic })}

`);
    const last = request.headers.get("last-event-id");
    if (last && /^[A-Za-z0-9]{1,24}$/.test(last)) for (const row of this.rowsSince({ after: last })) write(`id: ${row.id}
data: ${JSON.stringify(this.event(topic, row))}

`);
    this.streams.add(write);
    return new Response(readable, { headers: { ...CORS, "content-type": "text/event-stream", "cache-control": "no-store", "x-accel-buffering": "no" } });
  }
  socket(topic, request) {
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return refused(426, "a WebSocket");
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.send(JSON.stringify({ id: newId(), time: Math.floor(Date.now() / 1e3), event: "open", topic }));
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage() {
  }
  webSocketClose(ws) {
    try {
      ws.close();
    } catch {
    }
  }
  prune() {
    this.sql.exec("DELETE FROM m WHERE time < ?", Date.now() - KEEP_MS);
  }
  async alarm() {
    this.prune();
    const next = this.sql.exec("SELECT MIN(time) AS t FROM m").one().t;
    if (next !== null) await this.ctx.storage.setAlarm(next + KEEP_MS);
    else if (this.streams.size === 0 && this.ctx.getWebSockets().length === 0) await this.ctx.storage.deleteAll();
  }
};

// ../../../../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../../../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-26HAHm/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// ../../../../../../AppData/Local/npm-cache/_npx/c943b712072b77c4/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-26HAHm/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  Topic,
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=worker.js.map
