// HTTP/1.1 on the wire: the parser node/http.mjs reads requests and responses with, and a fetch over one connection
// that the page and a process use to reach a server in the container (network.mjs). Bytes in, messages out: a head
// (request or status line and headers), its body however it is framed (Content-Length, chunked, or until the
// connection ends), and its end. Nothing here depends on Node or on a browser.
const enc = new TextEncoder();
const latin1 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return s; };
const HEAD_LIMIT = 16384 * 5; // Node's default --max-http-header-size is 16 KiB; a head past five times that is refused.

const fail = (code, message) => Object.assign(new Error(message), { code });
const indexOf = (bytes, pattern, from = 0) => {
  outer: for (let i = from; i <= bytes.length - pattern.length; i += 1) {
    for (let j = 0; j < pattern.length; j += 1) if (bytes[i + j] !== pattern[j]) continue outer;
    return i;
  }
  return -1;
};
const CRLF = [13, 10];
const CRLFCRLF = [13, 10, 13, 10];

/**
 * Reads `kind` ("request" or "response") messages from bytes given to feed(). `head(message)` hears each head:
 * { method, url, statusCode, statusMessage, versionMajor, versionMinor, rawHeaders, upgrade, keepAlive }, and may
 * answer "stop" (the rest of the bytes are no longer HTTP: an upgrade), then `body(bytes)` its body, then `end()`.
 * finish() is the connection's end (a body read until then ends with it). noBody() says the next response has no body
 * (the answer to HEAD). Gives { feed, finish, noBody, rest }.
 */
export function httpParser(kind, { head, body, end }) {
  let buffer = new Uint8Array(0);
  let state = "head";
  let remaining = 0;
  let stopped = false;
  const silent = [];
  const take = (n) => { const out = buffer.subarray(0, n); buffer = buffer.subarray(n); return out; };
  const done = () => { state = "head"; end(); };
  function readHead() {
    const at = indexOf(buffer, CRLFCRLF);
    if (at < 0) { if (buffer.length > HEAD_LIMIT) throw fail("HPE_HEADER_OVERFLOW", "Header overflow"); return false; }
    const lines = latin1(take(at + 4).subarray(0, at)).split("\r\n");
    const first = lines.shift();
    const message = { rawHeaders: [] };
    if (kind === "request") {
      const m = /^([A-Z!#$%&'*+.^_`|~0-9-]+) (\S+) HTTP\/(\d)\.(\d)$/.exec(first);
      if (!m) throw fail("HPE_INVALID_METHOD", "Invalid method encountered");
      [, message.method, message.url] = m; message.versionMajor = Number(m[3]); message.versionMinor = Number(m[4]);
    } else {
      const m = /^HTTP\/(\d)\.(\d) (\d{3})(?: (.*))?$/.exec(first);
      if (!m) throw fail("HPE_INVALID_CONSTANT", "Expected HTTP/");
      message.versionMajor = Number(m[1]); message.versionMinor = Number(m[2]); message.statusCode = Number(m[3]); message.statusMessage = m[4] ?? "";
    }
    let length = null, chunked = false, connection = "", upgrade = false;
    for (const line of lines) {
      const colon = line.indexOf(":");
      if (colon <= 0) throw fail("HPE_INVALID_HEADER_TOKEN", "Invalid header token");
      const name = line.slice(0, colon).trim(), value = line.slice(colon + 1).trim();
      message.rawHeaders.push(name, value);
      const lower = name.toLowerCase();
      if (lower === "content-length") { if (!/^\d+$/.test(value)) throw fail("HPE_INVALID_CONTENT_LENGTH", "Invalid character in Content-Length"); length = Number(value); }
      else if (lower === "transfer-encoding") chunked = /(^|,)\s*chunked\s*$/i.test(value);
      else if (lower === "connection") connection = value.toLowerCase();
      else if (lower === "upgrade") upgrade = true;
    }
    const v11 = message.versionMajor === 1 && message.versionMinor >= 1;
    message.keepAlive = connection.includes("close") ? false : v11 || connection.includes("keep-alive");
    message.upgrade = upgrade && connection.includes("upgrade") && (kind === "request" || message.statusCode === 101);
    if (kind === "response" && message.statusCode >= 100 && message.statusCode < 200 && message.statusCode !== 101) return true; // 100 Continue and the like: not the answer
    const quiet = kind === "response" && (silent.shift() || message.statusCode === 204 || message.statusCode === 304);
    if (head(message) === "stop") { stopped = true; return false; }
    if (quiet) done();
    else if (chunked) state = "size";
    else if (length !== null) { remaining = length; if (length === 0) done(); else state = "length"; }
    else if (kind === "request") done();
    else state = "close";
    return true;
  }
  function step() {
    switch (state) {
      case "head": return buffer.length > 0 && readHead();
      case "length": { if (!buffer.length) return false; const part = take(Math.min(remaining, buffer.length)); remaining -= part.length; body(part); if (remaining === 0) done(); return true; }
      case "size": {
        const at = indexOf(buffer, CRLF);
        if (at < 0) { if (buffer.length > 1024) throw fail("HPE_INVALID_CHUNK_SIZE", "Invalid character in chunk size"); return false; }
        const text = latin1(take(at + 2).subarray(0, at)).split(";")[0].trim();
        if (!/^[0-9a-fA-F]+$/.test(text)) throw fail("HPE_INVALID_CHUNK_SIZE", "Invalid character in chunk size");
        remaining = parseInt(text, 16);
        state = remaining === 0 ? "trailer" : "data";
        return true;
      }
      case "data": { if (!buffer.length) return false; const part = take(Math.min(remaining, buffer.length)); remaining -= part.length; body(part); if (remaining === 0) state = "crlf"; return true; }
      case "crlf": { if (buffer.length < 2) return false; if (buffer[0] !== 13 || buffer[1] !== 10) throw fail("HPE_STRICT", "Expected CRLF after chunk"); take(2); state = "size"; return true; }
      case "trailer": { const at = indexOf(buffer, CRLF); if (at < 0) return false; take(at + 2); if (at === 0) done(); return true; }
      case "close": { if (!buffer.length) return false; body(take(buffer.length)); return true; }
      default: return false;
    }
  }
  return {
    feed(bytes) {
      if (stopped) return;
      if (buffer.length === 0) buffer = bytes;
      else { const joined = new Uint8Array(buffer.length + bytes.length); joined.set(buffer); joined.set(bytes, buffer.length); buffer = joined; }
      while (!stopped && step()) { /* read on */ }
    },
    finish() {
      if (stopped) return;
      if (state === "close") done();
      else if (state !== "head" || buffer.length) throw fail("HPE_INVALID_EOF_STATE", "Parse Error: Invalid EOF state");
    },
    noBody() { silent.push(true); },
    /** What came after the head when reading stopped (an upgrade's first bytes). */
    rest() { const out = buffer; buffer = new Uint8Array(0); return out; },
  };
}

/** The head of a request or response as bytes: a first line, then [name, value] pairs. */
export function headBytes(first, headers) {
  let text = `${first}\r\n`;
  for (const [name, value] of headers) text += `${name}: ${value}\r\n`;
  return enc.encode(`${text}\r\n`);
}

/**
 * Sends `request` (a fetch Request) over one connection that `open(handlers)` makes, and gives the Response.
 * `open({ data, end, close, refused })` gives { write(bytes), end(), destroy() }. The request is sent with
 * Content-Length (its body read whole first) and Connection: close; the connection is closed when the answer has come.
 */
export async function wireFetch(open, request) {
  const url = new URL(request.url);
  // By its method, not by request.body, which Firefox does not have.
  const bytes = request.method === "GET" || request.method === "HEAD" ? null : new Uint8Array(await request.arrayBuffer());
  const body = bytes?.length ? bytes : null;
  const headers = [["Host", url.host]];
  for (const [name, value] of request.headers) if (!["host", "connection", "content-length", "transfer-encoding"].includes(name)) headers.push([name, value]);
  if (body || !["GET", "HEAD"].includes(request.method)) headers.push(["Content-Length", String(body?.length ?? 0)]);
  headers.push(["Connection", "close"]);
  return new Promise((resolve, reject) => {
    let controller = null, answered = false, finished = false, conn = null;
    const failed = (error) => { if (finished) return; finished = true; if (!answered) reject(error); else try { controller.error(error); } catch { /* closed */ } conn?.destroy(); };
    const parser = httpParser("response", {
      head(message) {
        answered = true;
        const nullBody = request.method === "HEAD" || [101, 103, 204, 205, 304].includes(message.statusCode);
        const stream = nullBody ? null : new ReadableStream({ start: (c) => { controller = c; }, cancel: () => conn?.destroy() });
        const h = new Headers();
        for (let i = 0; i < message.rawHeaders.length; i += 2) { try { h.append(message.rawHeaders[i], message.rawHeaders[i + 1]); } catch { /* a header a Response may not carry */ } }
        resolve(new Response(stream, { status: message.statusCode === 101 ? 200 : message.statusCode, statusText: message.statusMessage, headers: h }));
      },
      body(bytes) { controller?.enqueue(bytes.slice()); },
      end() { if (finished) return; finished = true; try { controller?.close(); } catch { /* closed */ } conn?.end(); },
    });
    if (request.method === "HEAD") parser.noBody();
    conn = open({
      data: (bytes) => { try { parser.feed(bytes); } catch (error) { failed(error); } },
      end: () => { try { parser.finish(); } catch (error) { failed(error); } if (!finished) failed(fail("ECONNRESET", "socket hang up")); },
      close: () => failed(fail("ECONNRESET", "socket hang up")),
      refused: (code) => failed(fail(code, `connect ${code} ${url.host}`)),
    });
    conn.write(headBytes(`${request.method} ${url.pathname}${url.search} HTTP/1.1`, headers));
    if (body?.length) conn.write(body);
  });
}
