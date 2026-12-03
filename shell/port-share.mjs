// A port on one device, used from another (Phase 2 of holo-build-verdant-networking-prompt.md).
//
// A preview host (preview-host.mjs) needs two things of a port: an answer to a request (`fetchPort`) and a connection
// (`connectPort`, for a page's WebSocket: hot reload). On the device that runs the server those are the container's
// own. Here they are carried over the link (link.mjs): `sharePort` puts a port's two faces among the streams this
// tab answers, and `remotePorts` gives another tab the same two functions, each call a stream to the first. So a
// preview on the other device is the same origin, the same pinned preview site and the same service worker; only who
// answers changed. Every byte either way is a frame of a self-verifying stream, judged by the net kernel's flow word.
//
// Nothing here decides. Whether a stream to a port is answered at all is the serve word's (HK-85), asked by the link
// with the fact that the person shared it: a port is shared while it is in the map, and not a moment longer.
//
// One request is one stream, `http.<port>`:
//   asker   4 bytes, the head's length; the head, JSON { method, path, headers }; the body; the stream's end
//   holder  4 bytes, the head's length; the head, JSON { status, statusText, headers }; the body as the server
//           writes it; the stream's end
// A connection is one stream, `tcp.<port>`: bytes both ways until either end closes.
const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
/** head: the largest head; body: the largest request body, as the preview's bridge carries one whole (http.mjs's limit). */
export const PORT_LIMITS = Object.freeze({ head: 65_536, body: 16_777_216 });
const validPort = (port) => Number.isInteger(port) && port > 0 && port < 65536;
export const httpName = (port) => `http.${port}`;
export const tcpName = (port) => `tcp.${port}`;

const framed = (head) => {
  const text = enc.encode(JSON.stringify(head));
  const out = new Uint8Array(4 + text.length);
  new DataView(out.buffer).setUint32(0, text.length);
  out.set(text, 4);
  return out;
};

/**
 * Reads a head and then a body from a duplex: `onHead(head)` once, `onBody(chunk)` for each chunk after it, `onEnd(error)`
 * once. A head that is too long or is not JSON ends it with `port.head`.
 */
function reading(duplex, { onHead, onBody, onEnd }) {
  let buffer = new Uint8Array(0);
  let headed = false;
  let over = false;
  const finish = (error) => { if (over) return; over = true; onEnd(error ?? null); };
  duplex.ondata = (chunk) => {
    if (over) return;
    if (headed) return onBody(chunk);
    const joined = new Uint8Array(buffer.length + chunk.length);
    joined.set(buffer); joined.set(chunk, buffer.length);
    buffer = joined;
    if (buffer.length < 4) return undefined;
    const length = new DataView(buffer.buffer, buffer.byteOffset, 4).getUint32(0);
    if (length > PORT_LIMITS.head) return finish(Object.assign(new Error("the head is too long"), { code: "port.head" }));
    if (buffer.length < 4 + length) return undefined;
    let head;
    try { head = JSON.parse(dec.decode(buffer.subarray(4, 4 + length))); } catch { return finish(Object.assign(new Error("the head is not JSON"), { code: "port.head" })); }
    headed = true;
    const rest = buffer.subarray(4 + length);
    buffer = null;
    onHead(head);
    if (rest.length > 0) onBody(rest);
    return undefined;
  };
  duplex.onend = (error) => finish(error);
}

/**
 * Share `port` with the other devices: adds its two faces to `ports` (the map a link answers streams from). `fetchPort`
 * and `connectPort` are the container's (api.mjs `portAccess()`). Gives a function that ends the share.
 */
export function sharePort(ports, port, { fetchPort, connectPort = null }) {
  if (!validPort(port)) refuse("port.number", `${port} is not a port`);
  ports.set(httpName(port), (duplex) => {
    const chunks = [];
    let size = 0;
    let request = null;
    reading(duplex, {
      onHead: (head) => { request = head; },
      onBody: (chunk) => { size += chunk.length; if (size <= PORT_LIMITS.body) chunks.push(chunk.slice()); },
      onEnd: async (error) => {
        if (error || request === null) return;
        try {
          if (size > PORT_LIMITS.body) { await duplex.write(framed({ status: 413, statusText: "Payload Too Large", headers: [] })); return void (await duplex.end()); }
          const method = String(request.method ?? "GET").toUpperCase();
          const body = new Uint8Array(size);
          let at = 0;
          for (const chunk of chunks) { body.set(chunk, at); at += chunk.length; }
          const response = await fetchPort(port, String(request.path ?? "/"), { method, headers: Array.isArray(request.headers) ? request.headers : [], body: method === "GET" || method === "HEAD" || size === 0 ? undefined : body });
          await duplex.write(framed({ status: response.status, statusText: response.statusText, headers: [...response.headers] }));
          if (response.body) {
            const reader = response.body.getReader();
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              await duplex.write(value);
            }
          }
          await duplex.end();
        } catch (failed) {
          // The server could not answer: said as a response, so the page that asked sees why.
          await duplex.write(framed({ status: 502, statusText: "Bad Gateway", headers: [["content-type", "text/plain"]] })).catch(() => {});
          await duplex.write(enc.encode(`port ${port}: ${failed?.message ?? failed}`)).catch(() => {});
          await duplex.end().catch(() => {});
        }
      },
    });
  });
  if (connectPort) {
    ports.set(tcpName(port), (duplex) => {
      const early = [];
      let peer = null;
      let closed = false;
      duplex.ondata = (chunk) => { if (peer) peer.write(chunk.slice()); else early.push(chunk.slice()); };
      duplex.onend = () => { closed = true; peer?.end(); };
      peer = connectPort(port, {
        data: (bytes) => { if (!closed) duplex.write(bytes).catch(() => {}); },
        end: () => { duplex.end().catch(() => {}); },
        close: () => { duplex.end().catch(() => {}); },
      });
      if (!peer) { duplex.end().catch(() => {}); return; }
      for (const chunk of early.splice(0)) peer.write(chunk);
      if (closed) peer.end();
    });
  }
  return () => { ports.delete(httpName(port)); ports.delete(tcpName(port)); };
}

/**
 * The other device's ports, over `link` (link.mjs, or anything with `open(name)` that gives a duplex): the same
 * `fetchPort` and `connectPort` a preview host takes. A port not shared is refused by the other tab's kernel: fetchPort
 * then answers 503 with the reason, and connectPort's connection closes at once.
 */
export function remotePorts(link) {
  return {
    async fetchPort(port, path, init = {}) {
      let duplex;
      try { duplex = await link.open(httpName(port)); } catch (error) {
        return new Response(`This port is not shared with this device (${error?.code ?? "link.refused"}).`, { status: 503, statusText: "Service Unavailable", headers: { "content-type": "text/plain", "x-holospace-link": String(error?.code ?? "link.refused") } });
      }
      const headers = init.headers instanceof Headers ? [...init.headers] : Array.isArray(init.headers) ? init.headers : Object.entries(init.headers ?? {});
      const response = new Promise((resolve, reject) => {
        let controller = null;
        let answered = false;
        const body = new ReadableStream({ start(c) { controller = c; } });
        reading(duplex, {
          onHead: (head) => {
            answered = true;
            const status = Number.isInteger(head.status) && head.status >= 200 && head.status <= 599 ? head.status : 502;
            const bodiless = status === 204 || status === 205 || status === 304 || String(init.method ?? "GET").toUpperCase() === "HEAD";
            resolve(new Response(bodiless ? null : body, { status, statusText: String(head.statusText ?? ""), headers: Array.isArray(head.headers) ? head.headers : [] }));
          },
          onBody: (chunk) => { try { controller.enqueue(chunk.slice()); } catch { /* the reader went away */ } },
          onEnd: (error) => {
            if (!answered) return reject(error ?? Object.assign(new Error("the other device ended the stream before it answered"), { code: "port.ended" }));
            try { if (error) controller.error(error); else controller.close(); } catch { /* closed */ }
            return undefined;
          },
        });
      });
      await duplex.write(framed({ method: String(init.method ?? "GET"), path: String(path), headers }));
      if (init.body !== undefined && init.body !== null) await duplex.write(init.body instanceof Uint8Array ? init.body : new Uint8Array(init.body instanceof ArrayBuffer ? init.body : enc.encode(String(init.body))));
      await duplex.end();
      return response;
    },
    connectPort(port, handlers) {
      let duplex = null;
      let closed = false;
      const early = [];
      let ending = false;
      link.open(tcpName(port)).then((made) => {
        duplex = made;
        made.ondata = (chunk) => handlers.data?.(chunk.slice());
        made.onend = (error) => { if (closed) return; closed = true; if (error) handlers.close?.(); else handlers.end?.(); };
        for (const chunk of early.splice(0)) made.write(chunk).catch(() => {});
        if (ending) made.end().catch(() => {});
      }, () => { closed = true; handlers.close?.(); });
      return {
        write: (bytes) => { if (closed) return; if (duplex) duplex.write(bytes).catch(() => {}); else early.push(bytes.slice()); },
        end: () => { ending = true; duplex?.end().catch(() => {}); },
        destroy: () => { closed = true; ending = true; duplex?.end().catch(() => {}); },
      };
    },
  };
}
