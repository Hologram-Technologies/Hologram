# Preview zones

A server running in a Holospace tab is previewed at an origin of its own: `<id>--<port>.<zone>`, where `<id>` is a
random name for the container and `<zone>` is a preview zone. A preview zone is any host that serves the preview site
(`site/`) at every address of a wildcard name. Nothing runs on it: the tab answers every request of the preview's
pages through the origin's service worker (`site/__holospace-sw.js`) and its relay (`site/__holospace/relay.*`), which
the tab frames for each port.

## Why it is built this way

- **No one host is needed.** The site is a fixed set of files, pinned by SHA-256 and BLAKE3 in `manifest.mjs`. A
  Holospace tab fetches a zone's files and holds them to the pins before it uses the zone, and tries the zones it is
  given in order (`preview: { zones }` in `@holospace/api`, `preview/zones.mjs` by default), passing over one that is
  down or serves other bytes and saying why (the `error` event). Anyone can run a zone: a Cloudflare Worker, any server
  with a wildcard name, an IPFS gateway that serves a wildcard, or this machine.
- **What the check covers.** A host controls its own origin. The check catches a host that changed, broke or was
  misconfigured. It cannot catch a host that serves the check one thing and the preview frame another. Choose zone
  hosts as you would any host that sees your previews' traffic.
- **Low latency.** The Worker carries the files itself and fetches nothing. Each request goes from the preview's
  service worker to the tab over one transferred port and back. Bodies stream as the server writes them. Measured
  (Node 22.21.0 in the tab, a zone on this machine): a page with a stylesheet and a script loads in 21 to 123 ms in
  Chromium, Firefox and WebKit, and a stream's first part arrives as it is written.
- **Its own domain.** A preview runs whatever code its project holds. On a subdomain of a site's own domain it could
  set cookies for that site (cookie tossing). Put the zone on a domain of its own, as WebContainers does
  (`webcontainer-api.io`).

## Publish the files on IPFS

```
node preview/build.mjs --check
ipfs add -r --cid-version 1 preview/site
```

The CID that prints is the site's address on IPFS; pin it where the UOR site is pinned. It is the record of what every
zone serves. The tab checks the files against `manifest.mjs`, not the CID.

## Run a zone

**Cloudflare Worker** (recommended: on the edge, no fetch of its own). The zone's DNS needs a proxied wildcard record
`*.<zone>`. Then:

```
cd preview/worker
cp wrangler.toml.example wrangler.toml    # set the route to *.<zone>/*
npx wrangler deploy
```

**Any server** with a wildcard DNS name and certificate: `node preview/serve.mjs 8788` behind it, or serve `site/`
with the rule in `route.mjs` (a pinned file at its path, `index.html` with 404 anywhere else, CORS open).

**This machine**: `node preview/serve.mjs`, zone `localhost:8788`. Every `<name>.localhost` is its own origin in
Chromium, Firefox and WebKit.

Then name the zone in `preview/zones.mjs` (the default for every page), or pass it to `WebContainer.boot({ preview:
{ zones: ["<zone>"] } })`. A page that frames previews needs the zone in its `frame-src` and `connect-src`.

## WebSocket

A page's WebSocket to its own origin (a dev server's hot reload) goes to the tab: the preview script (injected into
every HTML page) hands it a port, which the service worker and the relay pass to the tab once; the tab opens a
WebSocket to the server and the page and the tab talk over that port directly. Any other WebSocket is the browser's.

## Not yet

A preview opened in a tab of its own (it is served while the Holospace tab that runs it is open, through that tab's
relay).
