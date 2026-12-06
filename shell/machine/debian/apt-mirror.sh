#!/bin/sh
# The Debian machine's apt mirror: what apt in the guest asks of snapshot.debian.org (which sends no CORS headers, so
# a page cannot fetch from it) for the packages PACKAGES names, gathered here so the page can serve it from the
# machine's own published files (machine-net.mjs, port 80). For each suite of the root's sources.list: its signed
# InRelease, and each index apt fetches (Packages, Translation-en), compressed and under its by-hash name; and every
# .deb apt would fetch to install PACKAGES into this root (apt's own --print-uris, so the set is exactly the
# packages and dependencies the root lacks, at the snapshot's versions). apt checks Debian's own signatures on all of
# it, as from any mirror. A package outside the set is answered 404 and apt says it could not fetch it.
#
#   sh machine/debian/apt-mirror.sh <root.sh's out folder> <mirror folder>
#
# writes <mirror folder>/files/ (each file under a number) and <mirror folder>/paths.txt ("<number> <path>", the path
# as the guest asks it, from "archive/" on); machine/debian/apt-mirror.mjs then names them by BLAKE3.
set -eu
from="$1"; out="$2"
packages=${PACKAGES:-nodejs npm golang rustc cargo default-jdk-headless postgresql-client redis-tools nginx python3-dev python3-numpy python3-requests sqlite3 build-essential cmake pkg-config autoconf automake libtool gdb strace lsof tmux screen rsync openssh-client gnupg dnsutils netcat-openbsd tree ripgrep fd-find zstd xz-utils bzip2 ruby php-cli clang}
root=$(mktemp -d)
tar -xf "$from/root.tar" -C "$root" ./etc/apt ./var/lib/dpkg ./var/lib/apt
mkdir -p "$root/var/cache/apt/archives/partial" "$root/var/lib/apt/lists/partial" "$out/files"
apt() {
  apt-get -o Dir="$root" -o Dir::State::status="$root/var/lib/dpkg/status" -o Dir::Bin::dpkg=/usr/bin/dpkg \
    -o APT::Architecture=amd64 -o APT::Architectures::=amd64 -o Debug::NoLocking=1 -o Acquire::Check-Valid-Until=false \
    -o Acquire::Languages=en "$@"
}
apt update -qq
: > "$out/paths.txt"
n=0
take() { # <url> [sha256] [fetched from, when not the url]
  n=$((n + 1))
  curl --silent --show-error --fail --location --retry 5 --retry-delay 5 -o "$out/files/$n" "${3:-$1}"
  if [ -n "${2:-}" ]; then echo "$2  $out/files/$n" | sha256sum -c --quiet - || { echo "${3:-$1} is not its SHA-256"; exit 1; }; fi
  echo "$n ${1#http://snapshot.debian.org/}" >> "$out/paths.txt"
}
# Each suite's InRelease, and each index apt fetches from it, by name and by hash.
apt indextargets --format '$(BASE_URI) $(METAKEY)' | sort -u > "$root/targets"
cut -d' ' -f1 "$root/targets" | sort -u > "$root/bases"
# The InRelease apt verified here, not fetched again: the indexes below are the ones it names.
while read -r base; do
  n=$((n + 1)); cp "$root/var/lib/apt/lists/$(echo "${base#http://}" | tr / _)InRelease" "$out/files/$n"
  echo "$n ${base#http://snapshot.debian.org/}InRelease" >> "$out/paths.txt"
done < "$root/bases"
while read -r base key; do
  release="$root/var/lib/apt/lists/$(echo "${base#http://}" | tr / _)InRelease"
  # The compressed form apt asks for first (.xz), else .gz, else the file itself.
  for ext in .xz .gz .bz2 ""; do
    sha=$(awk -v k="$key$ext" '/^SHA256:/{s=1;next} /^[A-Za-z]/{s=0} s && $3==k {print $1; exit}' "$release")
    [ -n "$sha" ] || continue
    # Fetched by its hash (the archive may serve a newer file under the plain name), kept under both names.
    take "$base$key$ext" "$sha" "$base$(dirname "$key")/by-hash/SHA256/$sha"
    n=$((n + 1)); cp "$out/files/$((n - 1))" "$out/files/$n"
    echo "$n ${base#http://snapshot.debian.org/}$(dirname "$key")/by-hash/SHA256/$sha" >> "$out/paths.txt"
    break
  done
done < "$root/targets"
# The packages and their dependencies the root lacks, as apt would fetch them.
# shellcheck disable=SC2086
apt install --print-uris -y $packages > "$root/uris"
# Each line: 'url' file size <hash type>:<hash>; the hash is checked when it is SHA-256 (what Debian's indexes give).
sed -n "s/^'\([^']*\.deb\)' [^ ]* [0-9]* \([A-Za-z0-9]*\):\([0-9a-f]*\)$/\1 \2 \3/p" "$root/uris" > "$root/debs"
[ -s "$root/debs" ] || { echo "apt would fetch no package:"; head -40 "$root/uris"; exit 1; }
while read -r url kind sha; do if [ "$kind" = SHA256 ]; then take "$url" "$sha"; else take "$url"; fi; done < "$root/debs"
echo "apt mirror: $(wc -l < "$root/debs") packages, $(du -sm "$out/files" | cut -f1) MB, for: $packages"
rm -rf "$root"
