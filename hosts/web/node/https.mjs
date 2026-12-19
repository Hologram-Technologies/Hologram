// node:https and node:tls for the in-tab runtime: loadable, so a package that requires them at its top (`ws`, and the
// dev servers that carry it) loads, and every call that would make or take a TLS connection refused (ERR_NOT_PROVIDED),
// never answered by a stand-in: there is no TLS to a loopback server here, and a connection out of the tab is the
// network's egress to decide, which this runtime does not make yet. The classes are there to be named and extended.
export function tlsModule({ net, EventEmitter }) {
  const refuse = (what) => { throw Object.assign(new Error(`${what}: TLS is not provided here (no TLS to this container's own servers, and no connection out of the tab yet)`), { code: "ERR_NOT_PROVIDED" }); };
  class TLSSocket extends net.Socket { constructor() { super(); this.encrypted = true; this.authorized = false; } getPeerCertificate() { return {}; } getProtocol() { return null; } }
  class Server extends net.Server { constructor() { super(); refuse("tls.createServer"); } }
  class SecureContext {}
  return {
    TLSSocket, Server, SecureContext,
    connect: () => refuse("tls.connect"),
    createServer: () => refuse("tls.createServer"),
    createSecureContext: () => refuse("tls.createSecureContext"),
    checkServerIdentity: () => undefined,
    getCiphers: () => [],
    rootCertificates: Object.freeze([]),
    DEFAULT_ECDH_CURVE: "auto", DEFAULT_MIN_VERSION: "TLSv1.2", DEFAULT_MAX_VERSION: "TLSv1.3", DEFAULT_CIPHERS: "",
    CLIENT_RENEG_LIMIT: 3, CLIENT_RENEG_WINDOW: 600,
    EventEmitter,
  };
}

export function httpsModule({ http }) {
  const refuse = (what) => { throw Object.assign(new Error(`${what}: HTTPS is not provided here (no TLS to this container's own servers, and no connection out of the tab yet); fetch() reaches HTTPS hosts`), { code: "ERR_NOT_PROVIDED" }); };
  class Agent extends http.Agent { constructor(options = {}) { super(options); this.defaultPort = 443; this.protocol = "https:"; } }
  class Server extends http.Server { constructor() { super(); refuse("https.createServer"); } }
  return {
    Agent, Server,
    globalAgent: new Agent({ keepAlive: true }),
    request: () => refuse("https.request"),
    get: () => refuse("https.get"),
    createServer: () => refuse("https.createServer"),
  };
}
