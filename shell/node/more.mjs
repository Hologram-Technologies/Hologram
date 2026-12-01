// More of Node's core modules for the in-tab runtime, each as far as a tab can carry it and refusing the rest at the
// call (ERR_NOT_PROVIDED), never answering by a stand-in. Held to Node by test/node.test.mjs where they answer.
//   perf_hooks     the engine's own performance clock; observers and histograms that record what they are given
//   querystring    Node's parse, stringify, escape and unescape
//   dns            names this container has: localhost and the loopback addresses; any other name is not found here
//                  (ENOTFOUND), as no lookup leaves the tab yet
//   inspector      loadable; a debugger session is refused
//   worker_threads loadable, on the main thread (isMainThread true); a new Worker is refused until worker_threads lands
const notProvided = (what) => Object.assign(new Error(`${what} is not provided here`), { code: "ERR_NOT_PROVIDED" });

export function perfHooksModule({ EventEmitter }) {
  class PerformanceObserver {
    constructor(callback) { this.callback = callback; }
    observe() {}
    disconnect() {}
    takeRecords() { return []; }
    static supportedEntryTypes = Object.freeze(["mark", "measure"]);
  }
  // A histogram of what it is given (record), as createHistogram's; monitorEventLoopDelay's records nothing here.
  const histogram = () => {
    const values = [];
    const at = (p) => { if (!values.length) return 0; const sorted = [...values].sort((a, b) => a - b); return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]; };
    return {
      record(v) { values.push(Number(v)); }, recordDelta() {}, reset() { values.length = 0; }, enable() { return true; }, disable() { return true; },
      percentile: at, get min() { return values.length ? Math.min(...values) : 9223372036854776000; }, get max() { return values.length ? Math.max(...values) : 0; },
      get mean() { return values.length ? values.reduce((a, b) => a + b, 0) / values.length : NaN; }, get stddev() { return NaN; }, get count() { return values.length; }, get exceeds() { return 0; },
      get percentiles() { return new Map([[100, at(100)]]); },
    };
  };
  return {
    performance: globalThis.performance, PerformanceObserver, PerformanceEntry: globalThis.PerformanceEntry ?? class {}, PerformanceMark: globalThis.PerformanceMark ?? class {}, PerformanceMeasure: globalThis.PerformanceMeasure ?? class {},
    monitorEventLoopDelay: () => histogram(), createHistogram: () => histogram(),
    constants: { NODE_PERFORMANCE_GC_MAJOR: 4, NODE_PERFORMANCE_GC_MINOR: 1, NODE_PERFORMANCE_GC_INCREMENTAL: 8, NODE_PERFORMANCE_GC_WEAKCB: 16 },
    EventEmitter,
  };
}

export function querystringModule() {
  const escape = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const unescape = (s) => { try { return decodeURIComponent(s); } catch { return s.replace(/%([0-9a-f]{2})/gi, (m, h) => { try { return decodeURIComponent(m); } catch { return String.fromCharCode(parseInt(h, 16)); } }); } };
  const stringifyPrimitive = (v) => (typeof v === "string" ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : typeof v === "bigint" ? String(v) : typeof v === "boolean" ? (v ? "true" : "false") : "");
  function stringify(obj, sep = "&", eq = "=", options = {}) {
    const enc = options.encodeURIComponent ?? escape;
    if (obj === null || typeof obj !== "object") return "";
    return Object.keys(obj).map((k) => {
      const v = obj[k];
      const key = enc(stringifyPrimitive(k));
      return Array.isArray(v) ? v.map((x) => `${key}${eq}${enc(stringifyPrimitive(x))}`).join(sep) : `${key}${eq}${enc(stringifyPrimitive(v))}`;
    }).filter(Boolean).join(sep);
  }
  function parse(text, sep = "&", eq = "=", options = {}) {
    const out = Object.create(null);
    if (typeof text !== "string" || text.length === 0) return out;
    const dec = options.decodeURIComponent ?? unescape;
    const max = options.maxKeys ?? 1000;
    let parts = text.split(sep);
    if (max > 0) parts = parts.slice(0, max);
    for (const part of parts) {
      if (part === "") continue;
      const at = part.indexOf(eq);
      const k = dec((at >= 0 ? part.slice(0, at) : part).replace(/\+/g, " "));
      const v = at >= 0 ? dec(part.slice(at + eq.length).replace(/\+/g, " ")) : "";
      if (!(k in out)) out[k] = v; else if (Array.isArray(out[k])) out[k].push(v); else out[k] = [out[k], v];
    }
    return out;
  }
  return { parse, stringify, escape, unescape, decode: parse, encode: stringify };
}

export function dnsModule({ nextTick }) {
  const LOCAL = { localhost: [["127.0.0.1", 4], ["::1", 6]], "127.0.0.1": [["127.0.0.1", 4]], "::1": [["::1", 6]], "0.0.0.0": [["0.0.0.0", 4]], "::": [["::", 6]] };
  const notFound = (host) => Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: "ENOTFOUND", errno: -3008, syscall: "getaddrinfo", hostname: host });
  const answers = (host, options = {}) => {
    if (typeof options === "number") options = { family: options };
    const name = String(host).toLowerCase();
    const list = (LOCAL[name] ?? []).filter(([, family]) => !options.family || options.family === family);
    if (!list.length) throw notFound(host);
    return list.map(([address, family]) => ({ address, family }));
  };
  function lookup(host, options, cb) {
    if (typeof options === "function") [cb, options] = [options, {}];
    try { const list = answers(host, options); nextTick(() => (options?.all ? cb(null, list) : cb(null, list[0].address, list[0].family))); }
    catch (error) { nextTick(() => cb(error)); }
  }
  const refusedResolve = (name) => (_host, cb) => { const error = notProvided(`dns.${name} (no lookup leaves the tab yet)`); if (typeof cb === "function") nextTick(() => cb(error)); else return Promise.reject(error); return undefined; };
  let order = "verbatim";
  const promises = {
    lookup: async (host, options = {}) => { const list = answers(host, options); return options?.all ? list : list[0]; },
    resolve: refusedResolve("resolve"), resolve4: refusedResolve("resolve4"), resolve6: refusedResolve("resolve6"), reverse: refusedResolve("reverse"),
    getDefaultResultOrder: () => order, setDefaultResultOrder: (o) => { order = o; },
  };
  return {
    lookup, promises,
    resolve: refusedResolve("resolve"), resolve4: refusedResolve("resolve4"), resolve6: refusedResolve("resolve6"), reverse: refusedResolve("reverse"),
    getDefaultResultOrder: () => order, setDefaultResultOrder: (o) => { order = o; }, getServers: () => [], setServers() {},
    ADDRCONFIG: 1024, V4MAPPED: 2048, ALL: 256, NOTFOUND: "ENOTFOUND", NODATA: "ENODATA",
  };
}

export function inspectorModule() {
  class Session { connect() { throw notProvided("inspector.Session"); } connectToMainThread() { throw notProvided("inspector.Session"); } post() { throw notProvided("inspector.Session"); } disconnect() {} on() { return this; } once() { return this; } }
  return { Session, url: () => undefined, open: () => { throw notProvided("inspector.open"); }, close() {}, waitForDebugger: () => { throw notProvided("inspector.waitForDebugger"); }, console: globalThis.console };
}

export function workerThreadsModule() {
  class Worker { constructor() { throw notProvided("worker_threads.Worker (it arrives with worker_threads)"); } }
  return {
    isMainThread: true, parentPort: null, workerData: null, threadId: 0, resourceLimits: {}, SHARE_ENV: Symbol("nodejs.worker_threads.SHARE_ENV"),
    Worker, MessageChannel: globalThis.MessageChannel, MessagePort: globalThis.MessagePort, BroadcastChannel: globalThis.BroadcastChannel,
    receiveMessageOnPort: () => { throw notProvided("worker_threads.receiveMessageOnPort"); },
    markAsUntransferable() {}, isMarkedAsUntransferable: () => false, moveMessagePortToContext: () => { throw notProvided("worker_threads.moveMessagePortToContext"); },
    getEnvironmentData: () => undefined, setEnvironmentData() {},
  };
}

//   v8             heap figures as far as the engine tells a page (performance.memory where it exists, else zeros);
//                  serialize, deserialize, snapshots and flags are refused
export function v8Module() {
  const memory = () => globalThis.performance?.memory ?? {};
  return {
    getHeapStatistics: () => { const m = memory(); return { total_heap_size: m.totalJSHeapSize ?? 0, total_heap_size_executable: 0, total_physical_size: m.totalJSHeapSize ?? 0, total_available_size: Math.max(0, (m.jsHeapSizeLimit ?? 0) - (m.usedJSHeapSize ?? 0)), used_heap_size: m.usedJSHeapSize ?? 0, heap_size_limit: m.jsHeapSizeLimit ?? 0, malloced_memory: 0, peak_malloced_memory: 0, does_zap_garbage: 0, number_of_native_contexts: 1, number_of_detached_contexts: 0, total_global_handles_size: 0, used_global_handles_size: 0, external_memory: 0 }; },
    getHeapSpaceStatistics: () => [],
    getHeapCodeStatistics: () => ({ code_and_metadata_size: 0, bytecode_and_metadata_size: 0, external_script_source_size: 0, cpu_profiler_metadata_size: 0 }),
    cachedDataVersionTag: () => 0,
    setFlagsFromString: () => { throw notProvided("v8.setFlagsFromString"); },
    serialize: () => { throw notProvided("v8.serialize"); },
    deserialize: () => { throw notProvided("v8.deserialize"); },
    getHeapSnapshot: () => { throw notProvided("v8.getHeapSnapshot"); },
    writeHeapSnapshot: () => { throw notProvided("v8.writeHeapSnapshot"); },
    takeCoverage() {}, stopCoverage() {}, isStringOneByteRepresentation: (s) => !/[^\u0000-ÿ]/.test(String(s)),
  };
}

//   http2          loadable, with Node 22's constants (code reads them as it loads); a connection or a server is refused
const HTTP2_CONSTANTS = Object.freeze({"NGHTTP2_ERR_FRAME_SIZE_ERROR":-522,"NGHTTP2_SESSION_SERVER":0,"NGHTTP2_SESSION_CLIENT":1,"NGHTTP2_STREAM_STATE_IDLE":1,"NGHTTP2_STREAM_STATE_OPEN":2,"NGHTTP2_STREAM_STATE_RESERVED_LOCAL":3,"NGHTTP2_STREAM_STATE_RESERVED_REMOTE":4,"NGHTTP2_STREAM_STATE_HALF_CLOSED_LOCAL":5,"NGHTTP2_STREAM_STATE_HALF_CLOSED_REMOTE":6,"NGHTTP2_STREAM_STATE_CLOSED":7,"NGHTTP2_FLAG_NONE":0,"NGHTTP2_FLAG_END_STREAM":1,"NGHTTP2_FLAG_END_HEADERS":4,"NGHTTP2_FLAG_ACK":1,"NGHTTP2_FLAG_PADDED":8,"NGHTTP2_FLAG_PRIORITY":32,"DEFAULT_SETTINGS_HEADER_TABLE_SIZE":4096,"DEFAULT_SETTINGS_ENABLE_PUSH":1,"DEFAULT_SETTINGS_MAX_CONCURRENT_STREAMS":4294967295,"DEFAULT_SETTINGS_INITIAL_WINDOW_SIZE":65535,"DEFAULT_SETTINGS_MAX_FRAME_SIZE":16384,"DEFAULT_SETTINGS_MAX_HEADER_LIST_SIZE":65535,"DEFAULT_SETTINGS_ENABLE_CONNECT_PROTOCOL":0,"MAX_MAX_FRAME_SIZE":16777215,"MIN_MAX_FRAME_SIZE":16384,"MAX_INITIAL_WINDOW_SIZE":2147483647,"NGHTTP2_SETTINGS_HEADER_TABLE_SIZE":1,"NGHTTP2_SETTINGS_ENABLE_PUSH":2,"NGHTTP2_SETTINGS_MAX_CONCURRENT_STREAMS":3,"NGHTTP2_SETTINGS_INITIAL_WINDOW_SIZE":4,"NGHTTP2_SETTINGS_MAX_FRAME_SIZE":5,"NGHTTP2_SETTINGS_MAX_HEADER_LIST_SIZE":6,"NGHTTP2_SETTINGS_ENABLE_CONNECT_PROTOCOL":8,"PADDING_STRATEGY_NONE":0,"PADDING_STRATEGY_ALIGNED":1,"PADDING_STRATEGY_MAX":2,"PADDING_STRATEGY_CALLBACK":1,"NGHTTP2_NO_ERROR":0,"NGHTTP2_PROTOCOL_ERROR":1,"NGHTTP2_INTERNAL_ERROR":2,"NGHTTP2_FLOW_CONTROL_ERROR":3,"NGHTTP2_SETTINGS_TIMEOUT":4,"NGHTTP2_STREAM_CLOSED":5,"NGHTTP2_FRAME_SIZE_ERROR":6,"NGHTTP2_REFUSED_STREAM":7,"NGHTTP2_CANCEL":8,"NGHTTP2_COMPRESSION_ERROR":9,"NGHTTP2_CONNECT_ERROR":10,"NGHTTP2_ENHANCE_YOUR_CALM":11,"NGHTTP2_INADEQUATE_SECURITY":12,"NGHTTP2_HTTP_1_1_REQUIRED":13,"NGHTTP2_DEFAULT_WEIGHT":16,"HTTP2_HEADER_STATUS":":status","HTTP2_HEADER_METHOD":":method","HTTP2_HEADER_AUTHORITY":":authority","HTTP2_HEADER_SCHEME":":scheme","HTTP2_HEADER_PATH":":path","HTTP2_HEADER_PROTOCOL":":protocol","HTTP2_HEADER_ACCEPT_ENCODING":"accept-encoding","HTTP2_HEADER_ACCEPT_LANGUAGE":"accept-language","HTTP2_HEADER_ACCEPT_RANGES":"accept-ranges","HTTP2_HEADER_ACCEPT":"accept","HTTP2_HEADER_ACCESS_CONTROL_ALLOW_CREDENTIALS":"access-control-allow-credentials","HTTP2_HEADER_ACCESS_CONTROL_ALLOW_HEADERS":"access-control-allow-headers","HTTP2_HEADER_ACCESS_CONTROL_ALLOW_METHODS":"access-control-allow-methods","HTTP2_HEADER_ACCESS_CONTROL_ALLOW_ORIGIN":"access-control-allow-origin","HTTP2_HEADER_ACCESS_CONTROL_EXPOSE_HEADERS":"access-control-expose-headers","HTTP2_HEADER_ACCESS_CONTROL_REQUEST_HEADERS":"access-control-request-headers","HTTP2_HEADER_ACCESS_CONTROL_REQUEST_METHOD":"access-control-request-method","HTTP2_HEADER_AGE":"age","HTTP2_HEADER_AUTHORIZATION":"authorization","HTTP2_HEADER_CACHE_CONTROL":"cache-control","HTTP2_HEADER_CONNECTION":"connection","HTTP2_HEADER_CONTENT_DISPOSITION":"content-disposition","HTTP2_HEADER_CONTENT_ENCODING":"content-encoding","HTTP2_HEADER_CONTENT_LENGTH":"content-length","HTTP2_HEADER_CONTENT_TYPE":"content-type","HTTP2_HEADER_COOKIE":"cookie","HTTP2_HEADER_DATE":"date","HTTP2_HEADER_ETAG":"etag","HTTP2_HEADER_FORWARDED":"forwarded","HTTP2_HEADER_HOST":"host","HTTP2_HEADER_IF_MODIFIED_SINCE":"if-modified-since","HTTP2_HEADER_IF_NONE_MATCH":"if-none-match","HTTP2_HEADER_IF_RANGE":"if-range","HTTP2_HEADER_LAST_MODIFIED":"last-modified","HTTP2_HEADER_LINK":"link","HTTP2_HEADER_LOCATION":"location","HTTP2_HEADER_RANGE":"range","HTTP2_HEADER_REFERER":"referer","HTTP2_HEADER_SERVER":"server","HTTP2_HEADER_SET_COOKIE":"set-cookie","HTTP2_HEADER_STRICT_TRANSPORT_SECURITY":"strict-transport-security","HTTP2_HEADER_TRANSFER_ENCODING":"transfer-encoding","HTTP2_HEADER_TE":"te","HTTP2_HEADER_UPGRADE_INSECURE_REQUESTS":"upgrade-insecure-requests","HTTP2_HEADER_UPGRADE":"upgrade","HTTP2_HEADER_USER_AGENT":"user-agent","HTTP2_HEADER_VARY":"vary","HTTP2_HEADER_X_CONTENT_TYPE_OPTIONS":"x-content-type-options","HTTP2_HEADER_X_FRAME_OPTIONS":"x-frame-options","HTTP2_HEADER_KEEP_ALIVE":"keep-alive","HTTP2_HEADER_PROXY_CONNECTION":"proxy-connection","HTTP2_HEADER_X_XSS_PROTECTION":"x-xss-protection","HTTP2_HEADER_ALT_SVC":"alt-svc","HTTP2_HEADER_CONTENT_SECURITY_POLICY":"content-security-policy","HTTP2_HEADER_EARLY_DATA":"early-data","HTTP2_HEADER_EXPECT_CT":"expect-ct","HTTP2_HEADER_ORIGIN":"origin","HTTP2_HEADER_PURPOSE":"purpose","HTTP2_HEADER_TIMING_ALLOW_ORIGIN":"timing-allow-origin","HTTP2_HEADER_X_FORWARDED_FOR":"x-forwarded-for","HTTP2_HEADER_PRIORITY":"priority","HTTP2_HEADER_ACCEPT_CHARSET":"accept-charset","HTTP2_HEADER_ACCESS_CONTROL_MAX_AGE":"access-control-max-age","HTTP2_HEADER_ALLOW":"allow","HTTP2_HEADER_CONTENT_LANGUAGE":"content-language","HTTP2_HEADER_CONTENT_LOCATION":"content-location","HTTP2_HEADER_CONTENT_MD5":"content-md5","HTTP2_HEADER_CONTENT_RANGE":"content-range","HTTP2_HEADER_DNT":"dnt","HTTP2_HEADER_EXPECT":"expect","HTTP2_HEADER_EXPIRES":"expires","HTTP2_HEADER_FROM":"from","HTTP2_HEADER_IF_MATCH":"if-match","HTTP2_HEADER_IF_UNMODIFIED_SINCE":"if-unmodified-since","HTTP2_HEADER_MAX_FORWARDS":"max-forwards","HTTP2_HEADER_PREFER":"prefer","HTTP2_HEADER_PROXY_AUTHENTICATE":"proxy-authenticate","HTTP2_HEADER_PROXY_AUTHORIZATION":"proxy-authorization","HTTP2_HEADER_REFRESH":"refresh","HTTP2_HEADER_RETRY_AFTER":"retry-after","HTTP2_HEADER_TRAILER":"trailer","HTTP2_HEADER_TK":"tk","HTTP2_HEADER_VIA":"via","HTTP2_HEADER_WARNING":"warning","HTTP2_HEADER_WWW_AUTHENTICATE":"www-authenticate","HTTP2_HEADER_HTTP2_SETTINGS":"http2-settings","HTTP2_METHOD_ACL":"ACL","HTTP2_METHOD_BASELINE_CONTROL":"BASELINE-CONTROL","HTTP2_METHOD_BIND":"BIND","HTTP2_METHOD_CHECKIN":"CHECKIN","HTTP2_METHOD_CHECKOUT":"CHECKOUT","HTTP2_METHOD_CONNECT":"CONNECT","HTTP2_METHOD_COPY":"COPY","HTTP2_METHOD_DELETE":"DELETE","HTTP2_METHOD_GET":"GET","HTTP2_METHOD_HEAD":"HEAD","HTTP2_METHOD_LABEL":"LABEL","HTTP2_METHOD_LINK":"LINK","HTTP2_METHOD_LOCK":"LOCK","HTTP2_METHOD_MERGE":"MERGE","HTTP2_METHOD_MKACTIVITY":"MKACTIVITY","HTTP2_METHOD_MKCALENDAR":"MKCALENDAR","HTTP2_METHOD_MKCOL":"MKCOL","HTTP2_METHOD_MKREDIRECTREF":"MKREDIRECTREF","HTTP2_METHOD_MKWORKSPACE":"MKWORKSPACE","HTTP2_METHOD_MOVE":"MOVE","HTTP2_METHOD_OPTIONS":"OPTIONS","HTTP2_METHOD_ORDERPATCH":"ORDERPATCH","HTTP2_METHOD_PATCH":"PATCH","HTTP2_METHOD_POST":"POST","HTTP2_METHOD_PRI":"PRI","HTTP2_METHOD_PROPFIND":"PROPFIND","HTTP2_METHOD_PROPPATCH":"PROPPATCH","HTTP2_METHOD_PUT":"PUT","HTTP2_METHOD_REBIND":"REBIND","HTTP2_METHOD_REPORT":"REPORT","HTTP2_METHOD_SEARCH":"SEARCH","HTTP2_METHOD_TRACE":"TRACE","HTTP2_METHOD_UNBIND":"UNBIND","HTTP2_METHOD_UNCHECKOUT":"UNCHECKOUT","HTTP2_METHOD_UNLINK":"UNLINK","HTTP2_METHOD_UNLOCK":"UNLOCK","HTTP2_METHOD_UPDATE":"UPDATE","HTTP2_METHOD_UPDATEREDIRECTREF":"UPDATEREDIRECTREF","HTTP2_METHOD_VERSION_CONTROL":"VERSION-CONTROL","HTTP_STATUS_CONTINUE":100,"HTTP_STATUS_SWITCHING_PROTOCOLS":101,"HTTP_STATUS_PROCESSING":102,"HTTP_STATUS_EARLY_HINTS":103,"HTTP_STATUS_OK":200,"HTTP_STATUS_CREATED":201,"HTTP_STATUS_ACCEPTED":202,"HTTP_STATUS_NON_AUTHORITATIVE_INFORMATION":203,"HTTP_STATUS_NO_CONTENT":204,"HTTP_STATUS_RESET_CONTENT":205,"HTTP_STATUS_PARTIAL_CONTENT":206,"HTTP_STATUS_MULTI_STATUS":207,"HTTP_STATUS_ALREADY_REPORTED":208,"HTTP_STATUS_IM_USED":226,"HTTP_STATUS_MULTIPLE_CHOICES":300,"HTTP_STATUS_MOVED_PERMANENTLY":301,"HTTP_STATUS_FOUND":302,"HTTP_STATUS_SEE_OTHER":303,"HTTP_STATUS_NOT_MODIFIED":304,"HTTP_STATUS_USE_PROXY":305,"HTTP_STATUS_TEMPORARY_REDIRECT":307,"HTTP_STATUS_PERMANENT_REDIRECT":308,"HTTP_STATUS_BAD_REQUEST":400,"HTTP_STATUS_UNAUTHORIZED":401,"HTTP_STATUS_PAYMENT_REQUIRED":402,"HTTP_STATUS_FORBIDDEN":403,"HTTP_STATUS_NOT_FOUND":404,"HTTP_STATUS_METHOD_NOT_ALLOWED":405,"HTTP_STATUS_NOT_ACCEPTABLE":406,"HTTP_STATUS_PROXY_AUTHENTICATION_REQUIRED":407,"HTTP_STATUS_REQUEST_TIMEOUT":408,"HTTP_STATUS_CONFLICT":409,"HTTP_STATUS_GONE":410,"HTTP_STATUS_LENGTH_REQUIRED":411,"HTTP_STATUS_PRECONDITION_FAILED":412,"HTTP_STATUS_PAYLOAD_TOO_LARGE":413,"HTTP_STATUS_URI_TOO_LONG":414,"HTTP_STATUS_UNSUPPORTED_MEDIA_TYPE":415,"HTTP_STATUS_RANGE_NOT_SATISFIABLE":416,"HTTP_STATUS_EXPECTATION_FAILED":417,"HTTP_STATUS_TEAPOT":418,"HTTP_STATUS_MISDIRECTED_REQUEST":421,"HTTP_STATUS_UNPROCESSABLE_ENTITY":422,"HTTP_STATUS_LOCKED":423,"HTTP_STATUS_FAILED_DEPENDENCY":424,"HTTP_STATUS_TOO_EARLY":425,"HTTP_STATUS_UPGRADE_REQUIRED":426,"HTTP_STATUS_PRECONDITION_REQUIRED":428,"HTTP_STATUS_TOO_MANY_REQUESTS":429,"HTTP_STATUS_REQUEST_HEADER_FIELDS_TOO_LARGE":431,"HTTP_STATUS_UNAVAILABLE_FOR_LEGAL_REASONS":451,"HTTP_STATUS_INTERNAL_SERVER_ERROR":500,"HTTP_STATUS_NOT_IMPLEMENTED":501,"HTTP_STATUS_BAD_GATEWAY":502,"HTTP_STATUS_SERVICE_UNAVAILABLE":503,"HTTP_STATUS_GATEWAY_TIMEOUT":504,"HTTP_STATUS_HTTP_VERSION_NOT_SUPPORTED":505,"HTTP_STATUS_VARIANT_ALSO_NEGOTIATES":506,"HTTP_STATUS_INSUFFICIENT_STORAGE":507,"HTTP_STATUS_LOOP_DETECTED":508,"HTTP_STATUS_BANDWIDTH_LIMIT_EXCEEDED":509,"HTTP_STATUS_NOT_EXTENDED":510,"HTTP_STATUS_NETWORK_AUTHENTICATION_REQUIRED":511});
export function http2Module({ EventEmitter }) {
  const refuse = (what) => () => { throw notProvided(what + " (HTTP/2 is not provided here)"); };
  class Http2ServerRequest extends EventEmitter {}
  class Http2ServerResponse extends EventEmitter {}
  return { constants: HTTP2_CONSTANTS, connect: refuse("http2.connect"), createServer: refuse("http2.createServer"), createSecureServer: refuse("http2.createSecureServer"), getDefaultSettings: () => ({ headerTableSize: 4096, enablePush: true, initialWindowSize: 65535, maxFrameSize: 16384, maxConcurrentStreams: 4294967295, maxHeaderListSize: 65535, maxHeaderSize: 65535, enableConnectProtocol: false }), getPackedSettings: refuse("http2.getPackedSettings"), getUnpackedSettings: refuse("http2.getUnpackedSettings"), sensitiveHeaders: Symbol("nodejs.http2.sensitiveHeaders"), Http2ServerRequest, Http2ServerResponse };
}

//   diagnostics_channel  named channels to publish on and subscribe to, and tracing channels (start, end, asyncStart,
//                  asyncEnd, error) around a call, as Node's: a message reaches every subscriber at once
export function diagnosticsChannelModule() {
  const channels = new Map();
  class Channel {
    constructor(name) { this.name = name; this._subscribers = []; this._stores = new Map(); }
    get hasSubscribers() { return this._subscribers.length > 0 || this._stores.size > 0; }
    publish(message) { for (const fn of [...this._subscribers]) { try { fn(message, this.name); } catch (error) { queueMicrotask(() => { throw error; }); } } }
    subscribe(fn) { this._subscribers.push(fn); }
    unsubscribe(fn) { const i = this._subscribers.indexOf(fn); if (i < 0) return false; this._subscribers.splice(i, 1); return true; }
    bindStore(store, transform) { this._stores.set(store, transform); }
    unbindStore(store) { return this._stores.delete(store); }
    runStores(data, fn, thisArg, ...args) {
      let run = () => { this.publish(data); return fn.apply(thisArg, args); };
      for (const [store, transform] of this._stores) { const inner = run; run = () => store.run(transform ? transform(data) : data, inner); }
      return run();
    }
  }
  const channel = (name) => { if (!channels.has(name)) channels.set(name, new Channel(name)); return channels.get(name); };
  class TracingChannel {
    constructor(nameOrChannels) {
      const part = (p) => (typeof nameOrChannels === "string" ? channel(`tracing:${nameOrChannels}:${p}`) : nameOrChannels[p]);
      this.start = part("start"); this.end = part("end"); this.asyncStart = part("asyncStart"); this.asyncEnd = part("asyncEnd"); this.error = part("error");
    }
    get hasSubscribers() { return [this.start, this.end, this.asyncStart, this.asyncEnd, this.error].some((c) => c.hasSubscribers); }
    subscribe(handlers) { for (const [k, fn] of Object.entries(handlers)) this[k]?.subscribe(fn); }
    unsubscribe(handlers) { let all = true; for (const [k, fn] of Object.entries(handlers)) all = (this[k]?.unsubscribe(fn) ?? false) && all; return all; }
    traceSync(fn, context = {}, thisArg, ...args) {
      if (!this.hasSubscribers) return fn.apply(thisArg, args);
      return this.start.runStores(context, () => {
        try { context.result = fn.apply(thisArg, args); return context.result; }
        catch (error) { context.error = error; this.error.publish(context); throw error; }
        finally { this.end.publish(context); }
      });
    }
    tracePromise(fn, context = {}, thisArg, ...args) {
      if (!this.hasSubscribers) return fn.apply(thisArg, args);
      return this.start.runStores(context, () => {
        try {
          const promise = Promise.resolve(fn.apply(thisArg, args));
          return promise.then((result) => { context.result = result; this.asyncStart.publish(context); this.asyncEnd.publish(context); return result; },
            (error) => { context.error = error; this.error.publish(context); this.asyncStart.publish(context); this.asyncEnd.publish(context); throw error; });
        } catch (error) { context.error = error; this.error.publish(context); throw error; }
        finally { this.end.publish(context); }
      });
    }
    traceCallback(fn, position = -1, context = {}, thisArg, ...args) {
      if (!this.hasSubscribers) return fn.apply(thisArg, args);
      const at = position < 0 ? args.length + position : position;
      const cb = args[at];
      args[at] = (error, result) => { if (error) { context.error = error; this.error.publish(context); } else context.result = result; this.asyncStart.publish(context); try { return cb(error, result); } finally { this.asyncEnd.publish(context); } };
      return this.traceSync(fn, context, thisArg, ...args);
    }
  }
  return {
    channel, Channel,
    hasSubscribers: (name) => channels.get(name)?.hasSubscribers ?? false,
    subscribe: (name, fn) => channel(name).subscribe(fn),
    unsubscribe: (name, fn) => channel(name).unsubscribe(fn),
    tracingChannel: (name) => new TracingChannel(name),
  };
}
