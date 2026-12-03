# HTTPS for the guest, carried by the page

The Debian guest in a browser tab reaches the real web over HTTPS with no server: the page is its network.

## Flow

1. The guest looks up a name. The emulator's NAT answers with a stand-in address and remembers the name.
2. The guest opens TCP to that address on port 443. The page gets `OPEN_HOST(name, 443)` (`shell/machine-net.mjs`).
3. The guest's ClientHello arrives. The page reads its SNI (else the looked-up name), mints a certificate for it signed by the holospace's authority (`shell/machine-ca.mjs`), and answers the handshake with rustls (`shell/machine-tls.mjs`, `shell/machine-tls.wasm`).
4. Each HTTP/1.1 request inside (keep-alive, pipelined, chunked or sized bodies, `Expect: 100-continue`) is performed as `fetchOut("https://<name><path>", { method, headers, body })` and the answer is written back over the same TLS. Connection headers are dropped both ways; the body arrives decoded, so `Content-Encoding` is dropped and `Content-Length` is the decoded length; `Alt-Svc` is dropped; redirects are passed to the guest, not followed.
5. A fetch that fails or is refused becomes an HTTP error with a one-line reason (`502`, or `403` for the visitor's own network).

The guest trusts the authority at resume: the gateway serves its certificate at `http://10.0.2.2/holospace/ca.pem`, and `/usr/local/sbin/holospace-trust` (from `net/`) puts it in `/usr/local/share/ca-certificates/` and appends it to `/etc/ssl/certs/ca-certificates.crt`. It skips `update-ca-certificates`, which costs about two minutes of emulated time. Firefox ESR installs the same file through `/etc/firefox/policies/policies.json` (`desktop/policies.json`), which also turns off DNS over HTTPS so names stay on the machine's DNS.

## Interception rather than a proxy

The first design used an HTTP proxy that every client is configured for. Once the code was clear, that was the wrong default. The NAT already tells the page each connection's name, and the ClientHello repeats it. So port 443 is intercepted directly, and the only guest-side setting is the authority. Every client then works unchanged, including ones that ignore `https_proxy` or read it their own way (Go, Rust, Node, git, pip).

The proxy still exists, for clients that want one: `10.0.2.2:3128` answers `GET http://…` as port 80 does, and `CONNECT host:port` with `200`, after which the tunnel is handled exactly like port 443. Pointing a client at it is optional:

    export http_proxy=http://10.0.2.2:3128 https_proxy=http://10.0.2.2:3128 no_proxy=localhost,127.0.0.1
    apt-get -o Acquire::http::Proxy=http://10.0.2.2:3128 -o Acquire::https::Proxy=http://10.0.2.2:3128 update

## TLS server

The server is rustls 0.23 with the RustCrypto provider (`rustls-rustcrypto`), compiled to wasm32-wasip1. Its source is Hologram's `spaces/holospaces-guest-tls`. The page loads it with no glue code: it has two imports for time and randomness, plus five WASI stubs.

- **Why not ring:** ring needs clang for wasm32. On wasm32-unknown-unknown, its randomness also needs wasm-bindgen glue.
- **Why WASI:** on wasm32-unknown-unknown, rustls's `std` gets a clock only through pki-types' `web` feature. That adds wasm-bindgen and a megabyte of exports.
- **Why no JS TLS library:** none serves TLS 1.2 and 1.3 with ECDHE-ECDSA and AES-GCM or ChaCha20 well enough for current curl and Firefox. node-forge, for example, stops at TLS 1.1-era cipher suites.
- **Why this crypto is enough:** the hop it protects runs from wasm memory to wasm memory inside one tab. No network adversary sits on it. What it needs is a correct handshake and a memory-safe parser, which rustls gives.

Versions are TLS 1.3 and 1.2. Key exchange is X25519 or P-256. Suites are AES-GCM or ChaCha20-Poly1305 with ECDSA P-256 certificates. ALPN is `http/1.1`.

The module is 851 KB, 285 KB gzipped. A provider limited to the suites above would shrink it; that is not done yet.

## Security model

The authority is made in the page with WebCrypto as a non-extractable ECDSA P-256 key. It signs certificates in the page and goes nowhere else: not to the guest, not to the TLS module, not to any server. Its certificate is public.

There is one authority per holospace, kept as a `CryptoKey` in the page's own storage. Only that guest trusts it, never the visitor's browser. Site certificates last 48 hours and are minted again after 24. The authority's own certificate lasts a year (`pathLen 0`).

A site certificate's key lives in the page and the TLS module. It protects nothing beyond the guest's view of itself.

An attacker who controls the guest:

- can make the page fetch any public HTTPS URL, with any method, headers and body. The page's way out allows this for any page client; the guest is just another client.
- can trust anything it likes in its own store, which affects only itself.
- cannot get the authority's key, so it cannot get a certificate that anything outside this guest trusts. The visitor's browser never trusts the authority, and other holospaces have their own.
- cannot weaken the real connection: the page's fetch checks the site's real certificate, and a failure reaches the guest as a 502. `curl -k` in the guest does not change what the page accepts.
- cannot reach the visitor's own network by name or address. `localhost`, `.local`, `.internal`, private, loopback, link-local, CGNAT and IPv6 literals are refused with 403. One gap remains: a public name that resolves to a private address is resolved by the browser and is not checked here.
- cannot use the visitor's cookies or credentials, provided the browser's fetch is made with `credentials: "omit"`; see below.

The page sees the guest's HTTPS in plaintext. That is inherent: the page is the guest's network and already runs the guest. If the page itself is compromised, the guest is too, whether or not this feature exists.

## Measured

The run: `https-check.mjs`, in Node, on the Debian snapshot with `JIT_HEAT=64`. apt's sources were switched to https first, so `apt-get update` fetched fresh indices over HTTPS and curl was installed over HTTPS.

Guest-visible times are on the guest's own clock, about 19 million emulated instructions per guest second. The page's own fetch time does not count, because the guest waits idle while the page fetches.

| | connect | TLS done | first byte | total |
|---|---|---|---|---|
| curl https://deb.debian.org/debian/, TLS 1.3 | 0.035 s | 4.09 s | 4.12 s | 4.18 s |
| the same, TLS 1.2 | | 4.00 s | | 4.07 s |
| the same, `--cacert` the holospace CA only | 0.036 s | 1.03 s | 1.06 s | 1.11 s |
| curl http://deb.debian.org/debian/ (port 80) | 0.035 s | | 0.045 s | 0.049 s |

- **What the handshake costs:** about 3 s of the 4 is curl's OpenSSL parsing Debian's 150-authority bundle; the last second is the guest's own handshake crypto. A request on an open connection takes 0.03 s.
- **Page side**, measured in Node: a handshake costs 1.6 ms (TLS 1.3) or 1.3 ms (TLS 1.2). A new name's certificate, minted and loaded, adds about 4 ms. Each fetch out took 30 to 250 ms.
- **A possible follow-up:** every HTTPS connection the guest can make ends at the page, so the guest needs no authority but the holospace's. A bundle holding only it (for example `SSL_CERT_FILE` and `CURL_CA_BUNDLE`) would make every handshake about 4 times faster. It is not done yet.

## Done (prototype, Node)

- `machine-ca.mjs`: the authority and site certificates, verified with OpenSSL `-x509_strict` and Node's `X509Certificate`.
- `machine-tls.mjs` and `machine-tls.wasm`: the TLS server.
- `machine-net.mjs`: port 443, the proxy on `10.0.2.2:3128`, the authority at the gateway, full requests and answers, and refusal of private hosts.
- `test/machine-tls.test.mjs`: Node's TLS client against the page, covering TLS 1.3 and 1.2, CONNECT, chunked bodies and header handling.
- `https-check.mjs`: resumes a snapshot on this network and runs the acceptance from the guest.
- `probe.mjs`: `NET=1 HTTPS=1` does the same after a boot. It has not been run, because no root built yet holds `holospace-trust`.
- `root.sh`: installs `holospace-trust`, plus Firefox's policies in the desktop variant.

## Left for the browser

- **The extension's fetch:** today `routerFetch(id, url, headers)` gives only status and body. It needs method and body, response headers and status text, `redirect: "manual"`, and `credentials: "omit"` (required, so the visitor's cookies never ride along). It should also refuse private addresses after resolution.
  - The browser hides `Set-Cookie` from fetch, so sites that log in through cookies will not keep a session in the guest.
  - Large answers should stream instead of being buffered.
- **The worker:** the machine worker's `fetch-out` message carries only a URL. It needs to carry `{ method, headers, body }` and return headers.
- **The worker's network wiring:** the worker loads `machine-tls.wasm` and passes `tls` and `authority` to `machineNet`. `machine-ca.mjs`, `machine-tls.mjs` and `machine-tls.wasm` must join `precache.mjs`'s files.
- **The authority per holospace:** call `makeAuthority()` once per holospace. Keep `{ privateKey, cert, subject, keyId, notAfter }` in IndexedDB under the holospace; it is structured-clonable, and the key stays non-extractable. Make a new one when `notAfter` is near.
- **At resume:** the worker types `holospace-trust` with its `date -s`.
- **The published root and snapshot:** rebuild them with `holospace-trust` and the policies. The current Debian snapshot also resumes with `eth0` down and networkd not managing it; it has no `10-holospace.network`, so the acceptance run configured the address by hand.
- **Not yet supported or checked:**
  - Firefox ESR in the guest has not been tried; its startup alone is tens of billions of emulated instructions.
  - HTTP/2, WebSockets (`Upgrade`) and QUIC are not offered.
