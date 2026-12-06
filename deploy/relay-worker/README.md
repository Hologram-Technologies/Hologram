# Hologram's relay on Cloudflare

`relay.gethologram.ai` is where a person's devices meet: Prism ID link offers, device sync, the id's public log, sealed
shares and signalling for direct paths. It replaced `https://ntfy.sh` as the default. It sees topic hashes and sealed
text, never keys or plaintext.

`worker.mjs` is a Worker with one Durable Object per topic (SQLite storage), speaking the part of ntfy's API its
clients use: `POST /<topic>`, `GET /<topic>/json?poll=1&since=…`, `GET /<topic>/sse`, `GET /<topic>/ws` and
`GET /v1/health`. Messages are at most 4096 bytes (stitch frames under that), kept twelve hours, at most 1000 a topic.

## Deploy

    cd deploy/relay-worker
    npx wrangler@4 deploy

The custom domain in `wrangler.toml` creates the DNS record; nothing else in the zone changes.

## Test

Through stitch's own relay bus, against `wrangler dev` or the deployed relay:

    npx wrangler@4 dev --local --port 8787                                     # one terminal
    RELAY=http://127.0.0.1:8787 node --experimental-eventsource --test deploy/relay-worker/test.mjs
    RELAY=https://relay.gethologram.ai node --experimental-eventsource --test deploy/relay-worker/test.mjs

Planted defect: publishing without telling live listeners fails "a listener hears a message published after it
subscribed"; restored, 6 of 6 pass (2026-12-06, local and deployed).

## Vendor-free next step

Cloudflare still carries the relay. `deploy/relay` is the same relay as open-source ntfy, with a STUN server, on a host
of Hologram's own; moving there changes `relay.gethologram.ai`'s DNS record and, for STUN, `STUN_DEFAULT`.
