#!/bin/sh
# The node variant's own files, put into the root mmdebstrap made ($1): upstream k3s and its air-gap images, each
# used only with the SHA-256 pinned in SHA256SUMS beside this file ($2 is the folder that holds them), the network
# file that leaves containers' interfaces alone, the modules a node loads, and k3s's unit (not enabled).
#
# k3s is upstream's release binary, unmodified. Its images are upstream's own archive for that release; k3s imports
# them from /var/lib/rancher/k3s/agent/images when it first starts, so a node needs no registry to run its system
# Pods. Podman is Debian's package, added by root.sh.
set -eu
root=${1:?root}
files=${2:?the folder with k3s and its images}
here=$(cd "$(dirname "$0")" && pwd)
( cd "$files" && sha256sum -c "$here/SHA256SUMS" ) || { echo "node: k3s or its images are missing from $files or are not the pinned bytes; SHA256SUMS names where each is published"; exit 66; }
install -D -m 755 "$files/k3s" "$root/usr/local/bin/k3s"
install -D -m 644 "$files/k3s-airgap-images-amd64.tar.zst" "$root/var/lib/rancher/k3s/agent/images/k3s-airgap-images-amd64.tar.zst"
install -D -m 644 "$here/05-containers.network" "$root/etc/systemd/network/05-containers.network"
install -D -m 644 "$here/k8s.conf" "$root/etc/modules-load.d/k8s.conf"
install -D -m 644 "$here/k3s.service" "$root/etc/systemd/system/k3s.service"
install -D -m 644 "$here/k3s.default" "$root/etc/default/k3s"
ln -sf k3s "$root/usr/local/bin/kubectl"
ln -sf k3s "$root/usr/local/bin/crictl"
ln -sf k3s "$root/usr/local/bin/ctr"
install -d -m 755 "$root/root/.kube"
ln -sf /etc/rancher/k3s/k3s.yaml "$root/root/.kube/config"
