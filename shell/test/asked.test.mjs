// The record of what a page asked (asked.mjs): watching an asking changes nothing about it, and the record reads as OTLP/JSON.
import assert from "node:assert/strict";
import test from "node:test";
import { SPANS_MAXIMUM, record, traceparent } from "../asked.mjs";

const counted = () => { let n = 0; return (bytes) => (++n).toString(16).padStart(bytes * 2, "0"); };

test("watching returns what the work returns and throws what it throws: observing changes nothing", async () => {
  const watch = record({ id: counted() });
  const answer = { kappa: "blake3:aa" };
  assert.equal(await watch.watch("ask a", async () => answer), answer);
  const failure = new TypeError("no");
  await assert.rejects(watch.watch("ask b", async () => { throw failure; }), (error) => error === failure);
  // A reading of the answer that fails is left unsaid; the answer still comes back.
  assert.equal(await watch.watch("ask c", async () => 7, {}, () => { throw new Error("unreadable"); }), 7);
  assert.deepEqual(watch.spans().map((span) => [span.name, span.ok, span.attributes["error.type"]]), [["ask a", true, undefined], ["ask b", false, "TypeError"], ["ask c", true, undefined]]);
});

test("one trace is one page; ids are W3C Trace Context; the record is OTLP/JSON, bounded, and not changed through a copy", async () => {
  let clock = 1000;
  const watch = record({ now: () => clock, id: counted(), most: 3 });
  const first = watch.trace;
  assert.match(first, /^[0-9a-f]{32}$/);
  await watch.watch("ask wikipedia", async () => { clock += 250; return { kappa: "blake3:aa", from: "network" }; }, { "server.address": "en.wikipedia.org", "http.request.method": "GET" }, (result) => ({ "hologram.kappa": result.kappa, n: 3, ok: true, empty: "" }));
  const second = watch.begin();
  assert.notEqual(second, first);
  await watch.watch("ask nasa", async () => 1);
  assert.deepEqual(watch.spans(first).map((span) => span.name), ["ask wikipedia"]);
  const span = watch.otlp(first).resourceSpans[0].scopeSpans[0].spans[0];
  assert.deepEqual(span, {
    traceId: first, spanId: span.spanId, name: "ask wikipedia", kind: 3, startTimeUnixNano: "1000000000", endTimeUnixNano: "1250000000",
    attributes: [{ key: "server.address", value: { stringValue: "en.wikipedia.org" } }, { key: "http.request.method", value: { stringValue: "GET" } }, { key: "hologram.kappa", value: { stringValue: "blake3:aa" } }, { key: "n", value: { intValue: "3" } }, { key: "ok", value: { boolValue: true } }],
    status: { code: 1 },
  });
  assert.match(span.spanId, /^[0-9a-f]{16}$/);
  assert.equal(traceparent(span), `00-${first}-${span.spanId}-01`);
  watch.spans()[0].attributes["server.address"] = "changed";
  assert.equal(watch.spans()[0].attributes["server.address"], "en.wikipedia.org");
  for (let i = 0; i < 5; i++) await watch.watch(`ask ${i}`, async () => i);
  assert.deepEqual(watch.spans().map((one) => one.name), ["ask 2", "ask 3", "ask 4"]);
  assert.equal(SPANS_MAXIMUM, 256);
});
