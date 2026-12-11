// The link (link.mjs), its self-verifying streams (kappa-stream.mjs) and the net kernel's words as they are asked
// (net-kernel.mjs; HK-83 peer, HK-84 carry, HK-85 serve, HK-86 flow). Two links over a pipe in memory, each with the
// real net kernel (the pinned holo, opened as a page opens it) and the real admission kernel. That the holo agrees
// with each word's rule table on every request is kernels.test.mjs's.
import assert from "node:assert/strict";
import test from "node:test";
import { blake3, kappa, ready } from "../hash.mjs";
import { HEAD_BYTES, STREAM_LIMITS, streamHead, streamId, streamReader, streamWriter } from "../kappa-stream.mjs";
import { link } from "../link.mjs";
import { FIELDS, lineOf, netKernel } from "../net-kernel.mjs";
import { kernels } from "./helpers.mjs";

await ready;
const enc = new TextEncoder();
const dec = new TextDecoder();
const net = netKernel(kernels);
const flow = { decide: (facts) => net.ask("flow", facts), known: (facts) => net.known("flow", facts) };
const admit = async (bytes, label) => (await kernels.admission.decide(`${kappa(bytes) === label ? "matches" : "differs"} blake3 import none`)) === "accept";
const random = (n) => { const out = new Uint8Array(n); for (let at = 0; at < n; at += 65536) crypto.getRandomValues(out.subarray(at, Math.min(n, at + 65536))); return out; };
const join = (parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const refusal = async (work) => { try { await work(); } catch (error) { return error; } return assert.fail("was not refused"); };

/** Two ends of a pipe in memory. `meddle(bytes, from)` may change, drop (null) or pass each message. */
function pipes(meddle = (bytes) => bytes) {
  const ends = [null, null];
  const make = (i) => ({
    send(bytes) { const out = meddle(bytes.slice(), i); if (out) queueMicrotask(() => ends[1 - i]?.heard(out)); },
    buffered: () => 0,
    drained: async () => {},
    close() {},
  });
  return { a: make(0), b: make(1), join: (a, b) => { ends[0] = a; ends[1] = b; } };
}

/** Two linked tabs: `a` asks, `b` holds `objects` (label -> bytes) and has shared `root` (a set of labels) with `party`. */
function pair({ party = "device", objects = new Map(), within = () => true, facts = () => ({}), ports = new Map(), meddle } = {}) {
  const p = pipes(meddle);
  const shared = async (request) => ({ within: within(request) ? "yes" : "no", privacy: "open", secret: "no", mode: "read", ...facts(request) });
  const a = link({ pipe: p.a, first: true, party: "device", net, object: async () => null, admit });
  const b = link({ pipe: p.b, first: false, party, net, object: async (label) => objects.get(label) ?? null, admit, shared, ports });
  p.join(a, b);
  return { a, b };
}

test("the asker puts facts in the kernel's order, keeps an answer once had, and reads a kernel that cannot be asked as invalid", async () => {
  assert.equal(lineOf("flow", { stream: "open", origin: "session", body: "matches", chain: "next", budget: "within" }), "open session matches next within");
  assert.equal(lineOf("peer", { party: "device" }), "device ? ? ? ? ?");
  assert.throws(() => lineOf("nonsense", {}), { code: "net.word" });
  const fresh = netKernel(kernels);
  const facts = { path: "store", sealed: "yes", stun: "on", store: "on", tried: "yes", pack: "open" };
  assert.equal(fresh.known("carry", facts), undefined);
  assert.equal(await fresh.ask("carry", facts), "relayed");
  assert.equal(fresh.known("carry", facts), "relayed");
  await fresh.ask("carry", facts);
  assert.equal(fresh.asked, 1);
  assert.equal(await fresh.ask("peer", { party: "device" }), "invalid");
  await assert.rejects(fresh.demand("peer", { party: "stranger", proof: "valid", invite: "none", fresh: "yes", privacy: "open", asker: "person" }), { code: "net.peer", answer: "refuse" });
  assert.equal(await netKernel({}).ask("flow", {}), "invalid");
  assert.deepEqual(Object.keys(FIELDS), ["peer", "carry", "serve", "flow", "reach", "machine"]);
});

test("a stream is read back byte for byte, each frame used only after the kernel said so", async () => {
  const id = streamId("a stream");
  const bytes = random(200_000);
  const writer = streamWriter(id);
  const frames = [...writer.write(bytes), writer.end()];
  assert.equal(frames.length, Math.ceil(bytes.length / STREAM_LIMITS.body) + 1);
  const reader = streamReader(id, flow);
  const got = [];
  let ended = false;
  for (const frame of frames) { const out = await reader.take(frame); got.push(...out.use); ended = out.ended; }
  assert.ok(ended);
  assert.deepEqual(join(got), bytes);
  assert.equal(reader.head(), writer.head());
  assert.equal(JSON.parse(streamHead(id, writer)).head, writer.head());
  assert.equal(JSON.parse(streamHead(id, reader)).bytes, bytes.length);
});

test("a frame that is not its label, off the chain, used before, from elsewhere, or past the budget is refused and closes the stream", async () => {
  const id = streamId("another stream");
  const frames = (() => { const w = streamWriter(id); return [...w.write(random(150_000)), w.end()]; })();
  const reading = () => streamReader(id, flow);

  // One byte of a body changed.
  let reader = reading();
  await reader.take(frames[0]);
  const altered = frames[1].slice();
  altered[HEAD_BYTES + 7] ^= 1;
  let error = await refusal(() => reader.take(altered));
  assert.equal(error.code, "net.flow");
  assert.deepEqual([error.answer, error.facts.body], ["refuse", "differs"]);
  // The stream is closed after a refusal: the true frame is refused too.
  error = await refusal(() => reader.take(frames[1]));
  assert.equal(error.facts.stream, "closed");

  // A frame with a true body whose head names another stream's chain.
  const other = streamWriter(streamId("not this stream")).write(random(1000))[0];
  error = await refusal(() => reading().take(other));
  assert.equal(error.facts.chain, "broken");

  // A frame used once is not used again.
  reader = reading();
  await reader.take(frames[0]);
  error = await refusal(() => reader.take(frames[0]));
  assert.equal(error.facts.chain, "seen");

  // A true frame that did not come on the party's session.
  error = await refusal(() => reading().take(frames[0], "relay of someone else"));
  assert.equal(error.facts.origin, "other");

  // Past the bytes the stream was opened for.
  error = await refusal(() => streamReader(id, { ...flow, bytes: 1000 }).take(frames[0]));
  assert.equal(error.facts.budget, "over");

  // Not a frame at all.
  error = await refusal(() => reading().take(new Uint8Array(12)));
  assert.equal(error.facts.body, "differs");
});

test("a frame ahead of its turn waits for the one before it, and comes out in order", async () => {
  const id = streamId("out of order");
  const bytes = random(STREAM_LIMITS.body * 3 + 10);
  const writer = streamWriter(id);
  const frames = [...writer.write(bytes), writer.end()];
  const reader = streamReader(id, flow);
  assert.deepEqual((await reader.take(frames[2])).use, []);
  assert.deepEqual((await reader.take(frames[1])).use, []);
  const out = await reader.take(frames[0]);
  assert.equal(out.use.length, 3);
  const rest = await reader.take(frames[3]);
  const last = await reader.take(frames[4]);
  assert.ok(last.ended);
  assert.deepEqual(join([...out.use, ...rest.use]), bytes);
  // A held frame whose predecessor turns out to be another chain's is refused when its turn comes.
  const second = streamReader(id, flow);
  const forged = frames[1].slice();
  forged[20] ^= 1; // its "head before" no longer names frame 0
  await second.take(forged);
  const error = await refusal(() => second.take(frames[0]));
  assert.equal(error.facts.chain, "broken");
});

test("an object asked for by its label arrives verified, and only what was shared is given", async () => {
  const bytes = random(1_000_000);
  const label = kappa(bytes);
  const hidden = enc.encode("not shared");
  const objects = new Map([[label, bytes], [kappa(hidden), hidden]]);
  const { a, b } = pair({ objects, within: (request) => request.label === label });
  const served = [];
  b.on("served", (event) => served.push(event));
  assert.deepEqual(await a.want(label), bytes);
  assert.equal(served.length, 1);
  assert.match(served[0].head, /^blake3:[0-9a-f]{64}$/);
  // A label the other tab holds but did not share: its kernel refuses, and says so.
  const refusedThere = [];
  b.on("refused", (event) => refusedThere.push(event));
  await assert.rejects(a.want(kappa(hidden)), { code: "net.serve" });
  assert.deepEqual([refusedThere[0].code, refusedThere[0].answer], ["net.serve", "refuse"]);
  // A label it does not hold.
  const absent = kappa(enc.encode("nowhere"));
  await assert.rejects(pair({ objects }).a.want(absent), { code: "link.missing" });
  assert.throws(() => a.want("sha256:" + "0".repeat(64)), { code: "link.label" });
});

test("a secret, a local object, and a guest's reach beyond the share are each refused by the serve word", async () => {
  const bytes = enc.encode("a file of the project");
  const label = kappa(bytes);
  const objects = new Map([[label, bytes]]);
  await assert.rejects(pair({ objects, facts: () => ({ secret: "yes" }) }).a.want(label), { code: "net.serve" });
  await assert.rejects(pair({ objects, facts: () => ({ privacy: "local" }) }).a.want(label), { code: "net.serve" });
  await assert.rejects(pair({ objects, party: "guest", facts: () => ({ privacy: "private" }) }).a.want(label), { code: "net.serve" });
  await assert.rejects(pair({ objects, party: "guest", within: () => false }).a.want(label), { code: "net.serve" });
  assert.deepEqual(await pair({ objects, party: "guest" }).a.want(label), bytes);
  // A party the peer word never admitted is not a value the kernel knows: invalid, which is a refusal.
  await assert.rejects(pair({ objects, party: "stranger" }).a.want(label), { code: "net.serve" });
});

test("bytes changed on the way are refused at the frame they are in, before any of them is used", async () => {
  const bytes = random(500_000);
  const label = kappa(bytes);
  let seen = 0;
  // The fourth frame from the holder has one byte of its body changed.
  const meddle = (message, from) => { if (from === 1 && message[0] === 5 && ++seen === 4) message[5 + HEAD_BYTES + 3] ^= 1; return message; };
  const { a } = pair({ objects: new Map([[label, bytes]]), meddle });
  const refused = [];
  a.on("refused", (event) => refused.push(event));
  await assert.rejects(a.want(label), { code: "net.flow" });
  assert.deepEqual([refused[0].answer, refused[0].facts.body], ["refuse", "differs"]);
});

test("an object whose frames are all true but which is not the label asked for is refused by admission", async () => {
  const wrong = random(10_000);
  const label = kappa(enc.encode("what was asked for"));
  const { a } = pair({ objects: new Map([[label, wrong]]) });
  await assert.rejects(a.want(label), { code: "net.admission" });
});

test("a stream to a shared port carries bytes both ways, each verified; a port not shared is refused", async () => {
  const ports = new Map([["preview-5173", (duplex) => {
    // An echo, upper-cased: what a server behind the port would do with a request.
    duplex.ondata = (chunk) => duplex.write(enc.encode(dec.decode(chunk).toUpperCase()));
    duplex.onend = () => duplex.end();
  }]]);
  const { a } = pair({ ports, within: (request) => request.port === "preview-5173", facts: () => ({ mode: "write" }) });
  const duplex = await a.open("preview-5173");
  const heard = [];
  const ended = new Promise((done) => { duplex.onend = done; });
  duplex.ondata = (chunk) => heard.push(dec.decode(chunk));
  await duplex.write(enc.encode("get /index.html"));
  await duplex.write(enc.encode(" and more"));
  await duplex.end();
  assert.equal(await ended, null);
  assert.equal(heard.join(""), "GET /INDEX.HTML AND MORE");
  assert.notEqual(duplex.heads().sent, duplex.heads().received);
  // A port that exists but was not shared with this party, and a port that does not exist.
  await assert.rejects(pair({ ports, within: () => false }).a.open("preview-5173"), { code: "net.serve" });
  await assert.rejects(pair({ ports }).a.open("preview-8080"), { code: "net.serve" });
  // A guest may read a port shared for reading, and is refused one that takes writes.
  await assert.rejects(pair({ ports, party: "guest", facts: () => ({ mode: "write" }) }).a.open("preview-5173"), { code: "net.serve" });
  assert.equal((await pair({ ports, party: "guest", facts: () => ({ mode: "read" }) }).a.open("preview-5173")).port, "preview-5173");
});

test("a frame forged into a live stream ends it with the kernel's refusal, and nothing of it is handed on", async () => {
  let forge = false;
  const meddle = (message, from) => {
    if (from === 1 && message[0] === 5 && forge) { message[message.length - 1] ^= 1; forge = false; }
    return message;
  };
  const ports = new Map([["live", (duplex) => { duplex.ondata = (chunk) => duplex.write(chunk); }]]);
  const { a } = pair({ ports, meddle, facts: () => ({ mode: "write" }) });
  const duplex = await a.open("live");
  const heard = [];
  const ended = new Promise((done) => { duplex.onend = done; });
  duplex.ondata = (chunk) => heard.push(dec.decode(chunk));
  await duplex.write(enc.encode("one"));
  await new Promise((r) => setTimeout(r, 20));
  forge = true;
  await duplex.write(enc.encode("two"));
  const error = await ended;
  assert.equal(error.code, "net.flow");
  assert.deepEqual(heard, ["one"]);
});

// Measured, not asserted beyond a floor: what verifying every frame costs. The pipe is memory, so this is the cost
// of the hashing, the chain and the kernel's kept answers, not of a network.
test("throughput: frames written, sent, and verified by the reader", async () => {
  const id = streamId("throughput");
  const bytes = random(64 * 1024 * 1024);
  const started = performance.now();
  const writer = streamWriter(id);
  const frames = [...writer.write(bytes), writer.end()];
  const written = performance.now();
  const reader = streamReader(id, flow);
  const before = net.asked;
  let got = 0;
  for (const frame of frames) for (const body of (await reader.take(frame)).use) got += body.length;
  const read = performance.now();
  assert.equal(got, bytes.length);
  const mb = bytes.length / 1048576;
  console.log(`# stream: write ${(mb / ((written - started) / 1000)).toFixed(0)} MB/s, verify ${(mb / ((read - written) / 1000)).toFixed(0)} MB/s, ${frames.length} frames of ${STREAM_LIMITS.body} bytes, ${net.asked - before} new kernel asks`);
  const hashed = performance.now();
  blake3(bytes);
  console.log(`# for comparison, BLAKE3 of the same ${mb} MB in one call: ${(mb / ((performance.now() - hashed) / 1000)).toFixed(0)} MB/s`);
  assert.equal(net.asked - before, 0, "every frame was judged from an answer the kernel gave before");
  assert.ok(mb / ((read - written) / 1000) > 20, "verifying is not slower than 20 MB/s");
});
