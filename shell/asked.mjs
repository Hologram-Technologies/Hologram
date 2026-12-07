// A record of what this page asked of the web and what answered, kept as the web's own standard for such a record: OpenTelemetry
// spans, with W3C Trace Context ids, readable as OTLP/JSON.
//
// The record is only read. Watching an asking changes nothing about it: the same work runs and the same
// answer or failure comes back. Nothing here is sent anywhere: no trace header goes to a source (it would tell the
// source it is watched, and would change the request), and the record stays in this page's memory, the newest
// SPANS_MAXIMUM askings, until the page is closed.

/** The most askings kept; the oldest is dropped first. */
export const SPANS_MAXIMUM = 256;

const random = (bytes) => { const out = new Uint8Array(bytes); crypto.getRandomValues(out); return [...out].map((b) => b.toString(16).padStart(2, "0")).join(""); };
const value = (v) => typeof v === "boolean" ? { boolValue: v } : Number.isInteger(v) ? { intValue: String(v) } : typeof v === "number" ? { doubleValue: v } : { stringValue: String(v) };
/** Milliseconds since 1970 as OTLP writes a time: nanoseconds, in a string. */
const nanos = (ms) => `${Math.round(ms)}000000`;

/**
 * A record of askings. `watch(name, work, attributes, read)` runs `work` and returns what it returns (or throws what it
 * throws), recording one span: when it began and ended, whether it answered, the attributes given, and what `read`
 * says of the answer. `begin()` starts a new trace: one trace is one page asked for.
 */
export function record({ now = () => Date.now(), id = random, most = SPANS_MAXIMUM } = {}) {
  const spans = [];
  let trace = id(16);
  return {
    begin() { trace = id(16); return trace; },
    get trace() { return trace; },
    async watch(name, work, attributes = {}, read = () => ({})) {
      const span = { traceId: trace, spanId: id(8), name, start: now(), end: null, ok: null, attributes: { ...attributes } };
      spans.push(span);
      if (spans.length > most) spans.shift();
      try {
        const result = await work();
        span.ok = true;
        try { Object.assign(span.attributes, read(result)); } catch { /* what cannot be read of an answer is left unsaid */ }
        return result;
      } catch (error) {
        span.ok = false;
        span.attributes["error.type"] = typeof error?.name === "string" ? error.name : "Error";
        throw error;
      } finally { span.end = now(); }
    },
    /** The askings kept, oldest first; of one trace when a trace id is given. Copies: the record is not changed through them. */
    spans(traceId = null) { return spans.filter((span) => traceId === null || span.traceId === traceId).map((span) => ({ ...span, attributes: { ...span.attributes } })); },
    /** The same record as OTLP/JSON (opentelemetry-proto's JSON form): one resource, one scope, a client span an asking. */
    otlp(traceId = null) {
      return { resourceSpans: [{
        resource: { attributes: [{ key: "service.name", value: { stringValue: "hologram.names" } }] },
        scopeSpans: [{ scope: { name: "hologram.asked" }, spans: this.spans(traceId).filter((span) => span.end !== null).map((span) => ({
          traceId: span.traceId, spanId: span.spanId, name: span.name, kind: 3,
          startTimeUnixNano: nanos(span.start), endTimeUnixNano: nanos(span.end),
          attributes: Object.entries(span.attributes).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([key, v]) => ({ key, value: value(v) })),
          status: { code: span.ok ? 1 : 2 },
        })) }],
      }] };
    },
  };
}

/** A span's W3C Trace Context header value. Shown, never sent. */
export const traceparent = (span) => `00-${span.traceId}-${span.spanId}-01`;
