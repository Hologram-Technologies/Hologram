# The publish service as holohub.io runs it (HK-57), beside the server's IPFS node.
# Built from the root of an exact commit of Hologram by services/holohub/deploy/publish/deploy.sh. It holds the service, the
# Sigstore verifier the hub's pages use, and the signing policy generated from the hub's model.
FROM docker.io/library/node:22-slim@sha256:e9f565d32859f0cbfb52125eafe8be39390f24dac302dc3cdf566e8ba3ab21ee
WORKDIR /app
COPY services/holohub/web/sigstore.mjs web/sigstore.mjs
COPY services/holohub/web/release.mjs services/holohub/web/pieces.mjs services/holohub/web/piece-hash.mjs services/holohub/web/piece-hash.wasm web/
COPY services/holohub/frame/panels.mjs frame/panels.mjs
COPY services/holohub/tools/blake3.mjs tools/blake3.mjs
# The containers rounds (HK-85, HK-86) check each block against its CID with the hub's own block code.
COPY services/holohub/web/containers.mjs web/containers.mjs
COPY services/holohub/web/kappa/ web/kappa/
# Buckets are read with shell's own block files, taken from hosts/web/ at the same commit: services/holohub/ keeps no copy of them.
COPY hosts/web/kappa-cid.mjs hosts/web/kappa-blocks.mjs hosts/web/kappa-tree.mjs hosts/web/kappa-bucket.mjs hosts/web/kappa-hf.mjs web/kappa/storage/
COPY services/holohub/deploy/publish/publish.mjs services/holohub/deploy/publish/ledger.mjs services/holohub/deploy/publish/containers.mjs services/holohub/deploy/publish/policy.json deploy/publish/
USER node
ENV PORT=8790
CMD ["node", "deploy/publish/publish.mjs"]
