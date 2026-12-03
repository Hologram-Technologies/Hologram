// A WebSocket server written for the tests, as a program for the in-tab runtime: http's 'upgrade', crypto's SHA-1 for
// the accept key, and frames read and written by hand (small, unfragmented ones: enough to answer a client in a test).
// On connect it says hello; it answers a text message with the same text upper-cased, a binary one with its bytes
// reversed, "push" with three messages, and a close with a close. It is not the `ws` package: that is held to the
// same client by test/ws.test.mjs with INSTALL_WITNESS=1.
export const WS_SERVER = String.raw`
const http = require("http");
const crypto = require("crypto");
const port = Number(process.argv[2] || 5180);
const frame = (opcode, payload) => {
  const n = payload.length;
  const head = n < 126 ? Buffer.from([0x80 | opcode, n]) : Buffer.from([0x80 | opcode, 126, n >> 8, n & 255]);
  return Buffer.concat([head, payload]);
};
const server = http.createServer((req, res) => { if (req.url === "/") { res.setHeader("content-type", "text/html"); return res.end("<!doctype html><html><head><title>sockets</title></head><body>sockets</body></html>"); } res.end("not a socket: " + req.url); });
server.on("upgrade", (req, socket) => {
  const accept = crypto.createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  const protocol = (req.headers["sec-websocket-protocol"] || "").split(",")[0].trim();
  socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n" + (protocol ? "Sec-WebSocket-Protocol: " + protocol + "\r\n" : "") + "\r\n");
  socket.write(frame(1, Buffer.from("hello " + req.url)));
  let buffered = Buffer.alloc(0);
  socket.on("data", (data) => {
    buffered = Buffer.concat([buffered, data]);
    while (buffered.length >= 2) {
      const opcode = buffered[0] & 15;
      let length = buffered[1] & 127, at = 2;
      if (length === 126) { length = buffered.readUInt16BE(2); at = 4; }
      if (buffered.length < at + 4 + length) return;
      const key = buffered.subarray(at, at + 4);
      const payload = Buffer.from(buffered.subarray(at + 4, at + 4 + length).map((b, i) => b ^ key[i % 4]));
      buffered = buffered.subarray(at + 4 + length);
      if (opcode === 8) { socket.end(frame(8, payload.subarray(0, 2))); return; }
      if (opcode === 1 && payload.toString() === "push") { for (const n of [1, 2, 3]) socket.write(frame(1, Buffer.from("update " + n))); continue; }
      if (opcode === 1) socket.write(frame(1, Buffer.from(payload.toString().toUpperCase())));
      if (opcode === 2) socket.write(frame(2, Buffer.from([...payload].reverse())));
    }
  });
});
server.listen(port, () => console.log("ws server up"));
`;
