// Where a guest's or a container's connection goes (net-reach.mjs; HK-87 reach, then HK-85 serve and HK-86 flow on the
// other device). Two links over a pipe in memory with the real net kernel: one device shares a port, the other's guest
// reaches it by the device's name. A public host is refused with the registered words, and nothing is sent for it.
import assert from "node:assert/strict";
import test from "node:test";
import { kappa, ready } from "../hash.mjs";
import { link } from "../link.mjs";
import { netKernel } from "../net-kernel.mjs";
import { sharePort } from "../port-share.mjs";
import { DEVICE_SUFFIX, REACH_REFUSAL, reachFor } from "../net-reach.mjs";
import { kernels } from "./helpers.mjs";

await ready;
const enc = new TextEncoder();
const dec = new TextDecoder();
const net = netKernel(kernels);
const device = `sha256:${"0a1b2c".padEnd(64, "0")}`;

function world() {
  const ends = [null, null];
  const sent = [];
  const pipe = (i) => ({ send(bytes) { const out = bytes.slice(); sent.push(out); queueMicrotask(() => ends[1 - i]?.heard(out)); }, buffered: () => 0, drained: async () => {}, close() {} });
  const ports = new Map();
  const admit = async (bytes, label) => kappa(bytes) === label;
  const here = link({ pipe: pipe(0), first: true, party: "device", net, object: async () => null, admit });
  const there = link({ pipe: pipe(1), first: false, party: "device", net, object: async () => null, admit, ports, shared: async (request) => ({ within: ports.has(request.port) ? "yes" : "no", privacy: "open", secret: "no", mode: "write" }) });
  ends[0] = here; ends[1] = there;
  // The other device runs a listener on 2222: it answers each line upper-cased.
  sharePort(ports, 2222, { fetchPort: async () => new Response("no"), connectPort: (port, to) => ({ write: (bytes) => to.data(enc.encode(dec.decode(bytes).toUpperCase())), end: () => to.end(), destroy() {} }) });
  const reach = reachFor({ net, devices: () => [{ device, path: "direct" }], linkTo: (d) => (d === device ? here : null), mirrors: (host, port) => host === "dl-cdn.alpinelinux.org" && port === 80 });
  return { reach, sent };
}

test("a guest reaches a port another device shared, by that device's name, as a stream", async () => {
  const { reach } = world();
  const heard = [];
  const out = await reach.connect({ host: `0a1b2c${DEVICE_SUFFIX}`, port: 2222 }, { data: (bytes) => heard.push(dec.decode(bytes)) });
  assert.deepEqual([out.answer, out.facts.to, out.facts.session], ["stream", "peer", "open"]);
  out.connection.write(enc.encode("ssh-2.0-holo"));
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(heard, ["SSH-2.0-HOLO"]);
  out.connection.end();
});

test("a port that device does not share, and a device that is not here, are refused", async () => {
  const { reach } = world();
  const closed = await reach.connect({ host: `0a1b2c${DEVICE_SUFFIX}`, port: 23 });
  assert.deepEqual([closed.answer, closed.refusal], ["refuse", "That device does not share port 23 (net.serve)."]);
  const absent = await reach.connect({ host: `ffffff${DEVICE_SUFFIX}`, port: 2222 });
  assert.deepEqual([absent.answer, absent.facts.to, absent.facts.session], ["refuse", "peer", "none"]);
});

test("the container itself and the pinned mirror are answered here", async () => {
  const { reach } = world();
  assert.equal((await reach.connect({ host: "localhost", port: 5173 })).answer, "local");
  assert.equal((await reach.connect({ host: "127.0.0.1", port: 80 })).answer, "local");
  assert.equal((await reach.connect({ host: "dl-cdn.alpinelinux.org", port: 80 })).answer, "mirror");
});

test("a public host is refused with the registered words, whatever it is, and nothing is sent for it", async () => {
  const { reach, sent } = world();
  for (const ask of [{ host: "github.com", port: 22 }, { host: "example.com", port: 443, tls: true }, { host: "dl-cdn.alpinelinux.org", port: 443, tls: true }, { host: "10.0.0.7", port: 22 }]) {
    const out = await reach.connect(ask);
    assert.deepEqual([out.answer, out.refusal, out.facts.exit], ["refuse", REACH_REFUSAL, "none"], ask.host);
  }
  // Even a host the person granted, over TLS: with no exit there is no way out, and this module never says there is one.
  const grantedReach = reachFor({ net, granted: () => true });
  assert.equal((await grantedReach.connect({ host: "example.com", port: 443, tls: true })).answer, "refuse");
  assert.deepEqual(sent, [], "no frame left this tab for any of them");
  const text = await (await import("node:fs/promises")).readFile(new URL("../net-reach.mjs", import.meta.url), "utf8");
  assert.equal(text.match(/exit: "[a-z]+"/g).join(), 'exit: "none"', "the body names no exit");
});
