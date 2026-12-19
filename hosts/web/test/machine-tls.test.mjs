// The guest's HTTPS, ended in the page (machine-net.mjs with machine-tls.mjs and machine-ca.mjs): a TLS client that
// trusts only the holospace's authority reaches "example.com" on port 443, or through the proxy on the gateway, and
// each request it makes is fetched out with its method, headers and body.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Duplex } from "node:stream";
import test from "node:test";
import * as tls from "node:tls";
import { X509Certificate } from "node:crypto";
import { machineNet } from "../machine-net.mjs";
import { guestTls } from "../machine-tls.mjs";
import { makeAuthority, pemOf } from "../machine-ca.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder();
const frame = (op, id, data = new Uint8Array(0)) => {
  const f = new Uint8Array(5 + data.length);
  f[0] = op;
  new DataView(f.buffer).setUint32(1, id);
  f.set(data, 5);
  return f;
};
const openHost = (id, host, port) => {
  const name = enc.encode(host);
  const f = new Uint8Array(7 + name.length);
  f[0] = 0x04;
  new DataView(f.buffer).setUint32(1, id);
  f[5] = port >> 8;
  f[6] = port & 255;
  f.set(name, 7);
  return f;
};
const openAddress = (id, [a, b, c, d], port) => frame(0x01, id, Uint8Array.of(a, b, c, d, port >> 8, port & 255));

const authority = await makeAuthority();
const ca = pemOf(authority.cert);
const server = await guestTls(await readFile(new URL("../machine-tls.wasm", import.meta.url)), authority);

function harness() {
  const asked = [];
  const listeners = new Map();
  const frames = [];
  const fetchOut = async (url, { method, headers, body }) => {
    asked.push({ url, method, headers, body: body ? dec.decode(body) : "" });
    return { status: 200, statusText: "OK", headers: [["content-type", "text/html"], ["content-encoding", "gzip"], ["set-cookie", "a=1"]], body: enc.encode(`<p>${method} ${url}</p>`) };
  };
  const net = machineNet({ send: (f) => { frames.push(f); listeners.get(new DataView(f.buffer, f.byteOffset).getUint32(1))?.(f); }, object: async () => { throw new Error("no mirror"); }, fetchOut, tls: server, authority: ca });
  // A socket for connection `id`, as the guest's TCP would carry it.
  const socket = (id) => {
    const s = new Duplex({ read() {}, write(chunk, _, done) { net.frame(frame(0x02, id, new Uint8Array(chunk))); done(); } });
    listeners.set(id, (f) => { if (f[0] === 0x12) s.push(Buffer.from(f.subarray(5))); else if (f[0] === 0x13) s.push(null); });
    return s;
  };
  const text = (id) => dec.decode(Buffer.concat(frames.filter((f) => f[0] === 0x12 && new DataView(f.buffer, f.byteOffset).getUint32(1) === id).map((f) => f.subarray(5))));
  return { net, asked, socket, frames, text };
}
const request = (socket, opts, wire) => new Promise((resolve, reject) => {
  const conn = tls.connect({ socket, ca, ...opts }, () => conn.write(wire));
  let got = "";
  conn.on("data", (d) => { got += d; if (/\r\n\r\n/.test(got) && got.length >= got.indexOf("\r\n\r\n") + 4 + Number(/content-length: (\d+)/i.exec(got)?.[1] ?? 0)) { resolve({ got, conn }); } });
  conn.on("error", reject);
});

test("HTTPS on port 443: the page answers as the name, with its authority's certificate, and fetches the request out", async () => {
  const { net, asked, socket } = harness();
  net.frame(openHost(1, "example.com", 443));
  const { got, conn } = await request(socket(1), { servername: "example.com" }, "POST /form?x=1 HTTP/1.1\r\nHost: example.com\r\nUser-Agent: curl/8\r\nAccept-Encoding: gzip\r\nTransfer-Encoding: chunked\r\n\r\n5\r\nhello\r\n6\r\n world\r\n0\r\n\r\n");
  const cert = new X509Certificate(conn.getPeerCertificate().raw);
  assert.equal(cert.subjectAltName, "DNS:example.com");
  assert.ok(cert.checkIssued(new X509Certificate(authority.cert)));
  assert.ok(new Date(cert.validTo) - Date.now() <= 48 * 3600_000, "a short-lived certificate");
  assert.equal(conn.getProtocol(), "TLSv1.3");
  assert.match(got, /^HTTP\/1\.1 200 OK\r\n/);
  assert.match(got, /\r\ncontent-type: text\/html\r\n/);
  assert.match(got, /\r\nset-cookie: a=1\r\n/);
  assert.doesNotMatch(got, /content-encoding/i, "the page's fetch decoded the body");
  assert.match(got, /\r\n\r\n<p>POST https:\/\/example\.com\/form\?x=1<\/p>$/);
  assert.deepEqual(asked.map(({ url, method, body }) => [url, method, body]), [["https://example.com/form?x=1", "POST", "hello world"]]);
  assert.deepEqual(asked[0].headers, [["User-Agent", "curl/8"]], "connection headers, Host and Accept-Encoding are the page's own");
  conn.destroy();
});

test("TLS 1.2 is spoken too, with ECDHE-ECDSA", async () => {
  const { net, socket } = harness();
  net.frame(openHost(2, "deb.debian.org", 443));
  const { got, conn } = await request(socket(2), { servername: "deb.debian.org", maxVersion: "TLSv1.2" }, "GET /debian/ HTTP/1.1\r\nHost: deb.debian.org\r\n\r\n");
  assert.equal(conn.getProtocol(), "TLSv1.2");
  assert.match(conn.getCipher().name, /^ECDHE-ECDSA-/);
  assert.match(got, /<p>GET https:\/\/deb\.debian\.org\/debian\/<\/p>$/);
  conn.destroy();
});

test("the proxy on the gateway: CONNECT is answered 200 and the tunnel is HTTPS as on port 443; GET http:// is fetched", async () => {
  const { net, asked, socket, text } = harness();
  net.frame(openAddress(3, [10, 0, 2, 2], 3128));
  net.frame(frame(0x02, 3, enc.encode("GET http://deb.debian.org/debian/dists/trixie/Release HTTP/1.1\r\nHost: deb.debian.org\r\n\r\n")));
  await new Promise((done) => setTimeout(done, 10));
  assert.match(text(3), /^HTTP\/1\.1 200 OK\r\n[\s\S]*<p>GET https:\/\/deb\.debian\.org\/debian\/dists\/trixie\/Release<\/p>$/);
  net.frame(openAddress(4, [10, 0, 2, 2], 3128));
  net.frame(frame(0x02, 4, enc.encode("CONNECT example.org:443 HTTP/1.1\r\nHost: example.org:443\r\n\r\n")));
  assert.equal(text(4), "HTTP/1.1 200 Connection established\r\n\r\n");
  const { got, conn } = await request(socket(4), { servername: "example.org" }, "GET / HTTP/1.1\r\nHost: example.org\r\n\r\n");
  assert.match(got, /<p>GET https:\/\/example\.org\/<\/p>$/);
  assert.equal(asked.length, 2);
  conn.destroy();
});

test("the gateway serves the authority's certificate; the visitor's own network is not reached; other ports fail", async () => {
  const { net, asked, socket, text, frames } = harness();
  net.frame(openAddress(5, [10, 0, 2, 2], 80));
  net.frame(frame(0x02, 5, enc.encode("GET /holospace/ca.pem HTTP/1.1\r\nHost: 10.0.2.2\r\nConnection: close\r\n\r\n")));
  await new Promise((done) => setTimeout(done, 10));
  assert.ok(text(5).endsWith(ca), "the authority's certificate, as PEM");
  net.frame(openHost(6, "router.local", 443));
  const { got, conn } = await request(socket(6), { servername: "router.local" }, "GET / HTTP/1.1\r\nHost: router.local\r\n\r\n");
  assert.match(got, /^HTTP\/1\.1 403 Forbidden\r\n/);
  assert.equal(asked.length, 0);
  conn.destroy();
  net.frame(openHost(7, "example.com", 22));
  assert.equal(frames.at(-1)[0], 0x14);
});
