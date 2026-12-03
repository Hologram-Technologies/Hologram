// Share (share-link.mjs; HK-83 peer, HK-85 serve, HK-86 flow, the admission kernel). A sharer and a guest, each with a
// store of its own, the real kernels, a transport in memory and a stand-in for WebRTC joined in memory. The guest has
// no Prism ID: a key made for the one session. Held here: the project is seen read only, one file fetched of many; a
// link opened twice, expired, or carrying a field that would steer is refused; a guest gets nothing outside the tree
// and writes nothing; a private holospace makes no link; revoking ends it; a change is followed.
import assert from "node:assert/strict";
import test from "node:test";
import { labelOf, memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { canonical } from "../agent-context.mjs";
import { netKernel } from "../net-kernel.mjs";
import { SHARE, makeInvite, openShare, readInvite, shareProject } from "../share-link.mjs";
import { ORIGIN, loop, until } from "./devices-kit.mjs";
import { kernels } from "./helpers.mjs";

const net = netKernel(kernels);
const enc = new TextEncoder();
const dec = new TextDecoder();
const b64u = (text) => Buffer.from(text).toString("base64url");

/** A relay in memory: what one end sends, every other end hears. `seen` is everything it was handed. */
function relay() {
  const ends = new Set();
  const seen = [];
  return { seen, transport: async (listen) => { const me = { listen }; ends.add(me); return { send: async (text) => { seen.push(text); for (const end of ends) if (end !== me) setTimeout(() => end.listen(text)); }, stop: () => ends.delete(me) }; } };
}
function project(files = 30) {
  const live = createVfs();
  live.fs.mkdir("/workspace/app/src", { recursive: true });
  for (let i = 0; i < files; i++) live.fs.writeFile(`/workspace/app/src/Module${i}.lex.tex`, enc.encode(`module ${i};`.repeat(40)));
  live.fs.writeFile("/workspace/prism.toml", enc.encode("name = 'demo'"));
  return live;
}
// One stand-in for WebRTC for every end: two connections join only when they were made by the same one.
const RTC = loop();
const ends = (options = {}) => ({ kernels, net, origin: ORIGIN, RTC, ...options });

test("an invite holds a tree, a name, a secret and an expiry, and nothing that says where to go", async () => {
  const tree = labelOf(enc.encode("{}"));
  const { invite, fragment } = makeInvite({ tree, name: "demo", now: 1000, ttl: 5000 });
  assert.deepEqual(Object.keys(invite).sort(), ["expires", "name", "secret", "tree", "v"]);
  assert.deepEqual(readInvite(`#${fragment}`, { now: 2000 }), invite);
  assert.throws(() => readInvite(fragment, { now: 6000 }), { code: "share.expired" });
  // The same invite with a relay, a host or a room added: refused, and the field named.
  for (const field of ["relay", "host", "topic", "from"]) {
    const steered = `share=${b64u(canonical({ ...invite, [field]: "https://elsewhere.example" }))}`;
    assert.throws(() => readInvite(steered, { now: 2000 }), (e) => e.code === "share.steer" && e.fields[0] === field);
  }
  for (const bad of ["", "share=", "share=bm90IGpzb24", `share=${b64u(JSON.stringify({ ...invite, v: "other" }))}`, `share=${b64u(JSON.stringify({ ...invite, secret: "short" }))}`, `share=${b64u(JSON.stringify(invite, null, 1))}`]) assert.throws(() => readInvite(bad, { now: 2000 }), { code: "share.shape" }, bad);
  assert.equal(invite.v, SHARE);
});

test("a guest with no account opens the link, sees the project, and one file is fetched when it is read", async () => {
  const bus = relay();
  const live = project();
  const hostStore = openStore(memoryBacking(), kernels);
  const share = await shareProject({ ...ends(), store: hostStore, live, name: "demo", transport: bus.transport });
  const began = performance.now();
  const guestStore = openStore(memoryBacking(), kernels);
  const guest = await openShare({ ...ends(), fragment: share.fragment, store: guestStore, transport: bus.transport });
  assert.deepEqual([guest.name, guest.paths.length], ["demo", 31]);
  assert.deepEqual(await guest.read("prism.toml"), live.fs.readFile("/workspace/prism.toml"));
  console.log(`# share (in memory, one process): link opened to first file ${(performance.now() - began).toFixed(0)} ms`);
  assert.equal(guest.fetched(), 1, "one file was fetched, not thirty-one");
  assert.ok(await until(() => guest.path() === "direct"));
  assert.deepEqual(share.guests().map((g) => g.path), ["direct"]);
  // What the relay was handed is sealed: it names neither the project nor a file.
  assert.ok(bus.seen.length > 0 && bus.seen.every((text) => !text.includes("demo") && !text.includes("blake3:") && !text.includes("prism.toml")));
  await assert.rejects(guest.read("no/such/file"), { code: "share.path" });
  guest.close(); share.revoke();
});

test("a guest writes nothing, and is given nothing outside the shared tree", async () => {
  const bus = relay();
  const hostStore = openStore(memoryBacking(), kernels);
  const other = await hostStore.putBlob(enc.encode("another project's file, in the same store"));
  const share = await shareProject({ ...ends(), store: hostStore, live: project(3), transport: bus.transport });
  const refused = [];
  share.on("refused", (event) => refused.push([event.code, event.answer]));
  const guestStore = openStore(memoryBacking(), kernels);
  const guest = await openShare({ ...ends({ wait: 300 }), fragment: share.fragment, store: guestStore, transport: bus.transport });
  assert.ok(await until(() => guest.path() === "direct"));
  // A label the sharer holds, valid and present, but not of this project.
  await assert.rejects(openShareWant(guest, other.label), (e) => e.code === "sync.unreachable");
  assert.ok(refused.some(([code, answer]) => code === "net.serve" && answer === "refuse"), JSON.stringify(refused));
  // A push from the guest: the sharer's serve word refuses it, and its store does not hold it.
  const pushed = enc.encode("written by the guest");
  refused.length = 0;
  await guest.push(pushed);
  assert.ok(await until(() => refused.some(([code]) => code === "net.serve")), "the push was refused");
  assert.equal(await hostStore.getBlob(labelOf(pushed)), null);
  guest.close(); share.revoke();
});
// A guest asking for a label by itself, as a guest's page could: through the same session.
const openShareWant = (guest, label) => guest.wantRaw(label);

test("an invite opens one session: a second holder of the link is refused, by the peer word", async () => {
  const bus = relay();
  const share = await shareProject({ ...ends(), store: openStore(memoryBacking(), kernels), live: project(2), transport: bus.transport });
  const refused = [];
  share.on("refused", (event) => refused.push([event.code, event.answer]));
  const first = await openShare({ ...ends(), fragment: share.fragment, store: openStore(memoryBacking(), kernels), transport: bus.transport });
  assert.equal(first.paths.length, 3);
  await assert.rejects(openShare({ ...ends({ wait: 300 }), fragment: share.fragment, store: openStore(memoryBacking(), kernels), transport: bus.transport }), { code: "share.unreachable" });
  assert.ok(refused.some(([code, answer]) => code === "net.peer" && answer === "refuse"), JSON.stringify(refused));
  assert.equal(share.guests().length, 1);
  first.close(); share.revoke();
});

test("a private or local holospace makes no link; an expired link contacts no one", async () => {
  for (const privacy of ["private", "local"]) {
    const bus = relay();
    await assert.rejects(shareProject({ ...ends(), store: openStore(memoryBacking(), kernels), live: project(1), transport: bus.transport, privacy }), { code: "net.peer" });
    assert.deepEqual(bus.seen, []);
  }
  const bus = relay();
  let clock = 1000;
  const share = await shareProject({ ...ends(), store: openStore(memoryBacking(), kernels), live: project(1), transport: bus.transport, ttl: 500, now: () => clock });
  const before = bus.seen.length;
  clock = 2000;
  await assert.rejects(openShare({ ...ends(), fragment: share.fragment, store: openStore(memoryBacking(), kernels), transport: bus.transport, now: () => clock }), { code: "share.expired" });
  assert.equal(bus.seen.length, before, "nothing was sent for an expired link");
  share.revoke();
});

test("revoking ends it: the next file asked for is not given", async () => {
  const bus = relay();
  const live = project(4);
  const share = await shareProject({ ...ends(), store: openStore(memoryBacking(), kernels), live, transport: bus.transport });
  const guest = await openShare({ ...ends({ wait: 300 }), fragment: share.fragment, store: openStore(memoryBacking(), kernels), transport: bus.transport });
  assert.ok(await until(() => guest.path() === "direct"));
  assert.equal((await guest.read("app/src/Module0.lex.tex")).length, 360);
  share.revoke();
  await assert.rejects(guest.read("app/src/Module1.lex.tex"), { code: "sync.unreachable" });
  await assert.rejects(share.update(live), { code: "share.revoked" });
  guest.close();
});

test("a change on the sharer's side is followed: the guest hears the new tree and reads what changed", async () => {
  const bus = relay();
  const live = project(3);
  const share = await shareProject({ ...ends(), store: openStore(memoryBacking(), kernels), live, transport: bus.transport });
  const guest = await openShare({ ...ends(), fragment: share.fragment, store: openStore(memoryBacking(), kernels), transport: bus.transport });
  assert.ok(await until(() => guest.path() === "direct"));
  const heard = [];
  await guest.follow((change) => heard.push(change));
  live.fs.writeFile("/workspace/app/src/Module1.lex.tex", enc.encode("edited by the sharer"));
  live.fs.writeFile("/workspace/app/src/New.lex.tex", enc.encode("a new module"));
  const began = performance.now();
  const head = await share.update(live);
  assert.ok(await until(() => heard.length === 1));
  console.log(`# share (in memory): a change at the sharer to the guest's view ${(performance.now() - began).toFixed(0)} ms`);
  assert.equal(heard[0].tree, head.tree);
  assert.deepEqual(heard[0].changed.sort(), ["app/src/Module1.lex.tex", "app/src/New.lex.tex"]);
  assert.equal(dec.decode(await guest.read("app/src/Module1.lex.tex")), "edited by the sharer");
  assert.equal(guest.tree, head.tree);
  guest.close(); share.revoke();
});

test("with no direct path the project still opens, relayed and sealed, and says so", async () => {
  const bus = relay();
  const live = project(2);
  const share = await shareProject({ ...ends({ RTC: null }), store: openStore(memoryBacking(), kernels), live, transport: bus.transport });
  const guest = await openShare({ ...ends({ RTC: null }), fragment: share.fragment, store: openStore(memoryBacking(), kernels), transport: bus.transport });
  assert.deepEqual(await guest.read("prism.toml"), live.fs.readFile("/workspace/prism.toml"));
  assert.equal(guest.path(), "relayed");
  await assert.rejects(guest.follow(() => {}), { code: "share.relayed" });
  assert.ok(bus.seen.every((text) => !text.includes("blake3:")));
  guest.close(); share.revoke();
});
