// The relay held to what its clients need, through stitch's own relay bus (the one the browser runs), against a running
// relay: `wrangler dev` locally, or the deployed one.
//
//   RELAY=http://127.0.0.1:8787 node --experimental-eventsource --test deploy/relay-worker/test.mjs
//   RELAY=https://relay.gethologram.ai node --experimental-eventsource --test deploy/relay-worker/test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { sinceOf } from "./since.mjs";

const relay = (process.env.RELAY ?? "http://127.0.0.1:8787").replace(/\/+$/, "");
const Prism = await import(new URL("../../hosts/web/frame/source/identity/prism-id.mjs", import.meta.url).href);

// As the shell listens (account.mjs and panels.mjs RelayEvents): the /ws address read as server-sent events.
class RelayEvents {
  constructor(address) {
    this.onmessage = null;
    this.source = new EventSource(address.replace(/^ws/, "http").replace(/\/ws$/, "/sse"));
    this.source.onmessage = (event) => this.onmessage?.(event);
  }
  close() { this.source.close(); }
}
const bus = () => Prism.createRelayBus({ relay, WebSocket: RelayEvents, BroadcastChannel: null });
const topic = async () => Prism.rendezvousTopic(Prism.toBase64Url?.(crypto.getRandomValues(new Uint8Array(32))) ?? Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url"));
const until = (check, ms = 8000) => new Promise((done, fail) => {
  const start = Date.now();
  const tick = () => (check() ? done() : Date.now() - start > ms ? fail(new Error("timed out")) : setTimeout(tick, 50));
  tick();
});

test("health answers as ntfy's does", async () => {
  assert.deepEqual(await (await fetch(`${relay}/v1/health`)).json(), { healthy: true });
});

test("one bus publishes, another reads it back from what the relay kept", async () => {
  const name = await topic();
  const bytes = crypto.getRandomValues(new Uint8Array(9000)); // more than one frame: stitch splits it under 4096 bytes
  assert.equal(await bus().publish(name, bytes), true);
  const kept = await bus().retained(name);
  assert.equal(kept.length, 1);
  assert.deepEqual([...kept[0]], [...bytes]);
});

test("a listener hears a message published after it subscribed, by server-sent events", async () => {
  const name = await topic();
  const heard = [];
  const stop = bus().subscribe(name, (bytes) => heard.push(bytes));
  await new Promise((r) => setTimeout(r, 1500)); // the stream opens
  const bytes = crypto.getRandomValues(new Uint8Array(64));
  await bus().publish(name, bytes);
  await until(() => heard.length > 0);
  stop();
  assert.deepEqual([...heard[0]], [...bytes]);
});

test("a cross-site page may publish with stitch's Cache header: the preflight allows it", async () => {
  const answer = await fetch(`${relay}/prism-preflight`, { method: "OPTIONS", headers: { origin: "https://gethologram.ai", "access-control-request-method": "POST", "access-control-request-headers": "cache,content-type" } });
  assert.equal(answer.status, 204);
  assert.equal(answer.headers.get("access-control-allow-origin"), "*");
  assert.match(answer.headers.get("access-control-allow-headers"), /\*/);
});

test("what the relay refuses", async () => {
  assert.equal((await fetch(`${relay}/prism-big`, { method: "POST", body: "x".repeat(4097) })).status, 413);
  assert.equal((await fetch(`${relay}/bad.topic`, { method: "POST", body: "x" })).status, 404);
  assert.equal((await fetch(`${relay}/prism-x`)).status, 405);
  assert.equal((await fetch(`${relay}/prism-x/json?since=nonsense!`)).status, 400);
});

test("since: all, a duration, unix seconds, a message id", () => {
  const now = 1_800_000_000_000;
  assert.deepEqual(sinceOf("all", now), { time: 0 });
  assert.deepEqual(sinceOf("720m", now), { time: now - 720 * 60_000 });
  assert.deepEqual(sinceOf("1800000000", now), { time: 1_800_000_000_000 });
  assert.deepEqual(sinceOf("u7KDafO2bhUq", now), { after: "u7KDafO2bhUq" });
  assert.equal(sinceOf("../x", now), null);
});
