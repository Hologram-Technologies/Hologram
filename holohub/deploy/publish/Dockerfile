# The publish service as holohub.io runs it (HK-57), beside the server's IPFS node.
# Built from the root of an exact commit of Hologram by holohub/deploy/publish/deploy.sh. It holds the service, the
# Sigstore verifier the hub's pages use, and the signing policy generated from the hub's model.
FROM docker.io/library/node:22-slim@sha256:e9f565d32859f0cbfb52125eafe8be39390f24dac302dc3cdf566e8ba3ab21ee
WORKDIR /app
COPY holohub/web/sigstore.mjs web/sigstore.mjs
COPY holohub/web/release.mjs holohub/web/pieces.mjs holohub/web/piece-hash.mjs holohub/web/piece-hash.wasm web/
COPY holohub/frame/panels.mjs frame/panels.mjs
COPY holohub/tools/blake3.mjs tools/blake3.mjs
# The containers rounds (HK-85, HK-86) check each block against its CID with the hub's own block code.
COPY holohub/web/containers.mjs web/containers.mjs
COPY holohub/web/kappa/ web/kappa/
# Buckets are read with shell's own block files, taken from shell/ at the same commit: holohub/ keeps no copy of them.
COPY shell/kappa-cid.mjs shell/kappa-blocks.mjs shell/kappa-tree.mjs shell/kappa-bucket.mjs shell/kappa-hf.mjs web/kappa/storage/
COPY holohub/deploy/publish/publish.mjs holohub/deploy/publish/ledger.mjs holohub/deploy/publish/containers.mjs holohub/deploy/publish/policy.json deploy/publish/
USER node
ENV PORT=8790
CMD ["node", "deploy/publish/publish.mjs"]
