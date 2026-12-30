#!/bin/bash
# Build the pin check against a hologram-compute revision and run the kill and old-disk checks.
set -eu
root=$(cd "$(dirname "$0")/../../.." && pwd)
new=$(sed -n 's/.*hologram-hv = { git = "[^"]*", rev = "\([0-9a-f]*\)".*/\1/p' "$root/hosts/desktop/src-tauri/Cargo.toml" | head -1)
old=3fcff6f9df6cba3933bd4bb08609324bd7cda7f1
test -n "$new"
work=${RUNNER_TEMP:-/tmp}/pin-flush
rm -rf "$work"
mkdir -p "$work/image"
base=https://github.com/Hologram-Technologies/Hologram/releases/download/linux-image-1a0b8a37
curl -fsSL -o "$work/image/boot.tar" "$base/boot-1a0b8a375299b9b6bc3eb3ecc217d05a50aeec4881f46e2f47f8f0548d78af54.tar"
curl -fsSL -o "$work/image/disk.zst" "$base/disk-ae25c1a393be0c07376bd3af2a4047a54784019eed1af59adc7d7e7a80f1eafb.img.zst"
tar -xf "$work/image/boot.tar" -C "$work/image"
zstd -d -f "$work/image/disk.zst" -o "$work/image/disk.img"
export HV_VMLINUZ="$work/image/vmlinuz"
export HV_AGENT="$work/image/agent"
export HV_MODULES="$work/image/lib/modules/6.18.66-0-virt/kernel"

build() {
  local rev=$1 out=$2
  rm -rf "$work/src-$rev" "$work/crate-$rev"
  git clone -q --depth 1 https://github.com/Hologram-Technologies/hologram-compute "$work/src-$rev"
  git -C "$work/src-$rev" fetch -q --depth 1 origin "$rev"
  git -C "$work/src-$rev" checkout -q "$rev"
  mkdir -p "$work/crate-$rev/src"
  cat > "$work/crate-$rev/Cargo.toml" <<EOF
[package]
name = "pin-flush"
version = "0.0.0"
edition = "2021"
[dependencies]
hologram-hv = { path = "$work/src-$rev/crates/hologram-hv" }
EOF
  cp "$root/hosts/desktop/test/pin_flush.rs" "$work/crate-$rev/src/main.rs"
  cargo build --release --manifest-path "$work/crate-$rev/Cargo.toml"
  cp "$work/crate-$rev/target/release/pin-flush" "$out"
}

fresh() {
  local dir=$1
  rm -rf "$dir"
  mkdir -p "$dir/store" "$dir/disk" "$dir/scratch"
  cp "$work/image/disk.img" "$dir/disk.img"
}

build "$new" "$work/new"
build "$old" "$work/old"

for n in 1 2 3; do
  dir="$work/kill-$n"
  fresh "$dir"
  export HV_STORE="$dir/store" HV_DISK="$dir/disk.img" HV_DISK_DIR="$dir/disk" HV_SCRATCH="$dir/scratch"
  export HV_MARK="kill-$n"
  "$work/new" write-hold > "$dir/hold.log" 2>&1 &
  pid=$!
  for _ in $(seq 1 180); do
    grep -q "READY $HV_MARK" "$dir/hold.log" && break
    kill -0 "$pid" 2>/dev/null || break
    sleep 1
  done
  grep -q "READY $HV_MARK" "$dir/hold.log"
  kill -9 "$pid"
  wait "$pid" || true
  "$work/new" read | tee "$dir/read.log"
  grep -q "READ $HV_MARK" "$dir/read.log"
  echo "kill_repeat=$n ok"
done

# The same synced write on the old pin must fail, or the file must be gone after the kill.
dir="$work/old-control"
fresh "$dir"
export HV_STORE="$dir/store" HV_DISK="$dir/disk.img" HV_DISK_DIR="$dir/disk" HV_SCRATCH="$dir/scratch"
export HV_MARK="old-control"
set +e
"$work/old" write-hold > "$dir/hold.log" 2>&1 &
pid=$!
ready=0
for _ in $(seq 1 180); do
  if grep -q "READY $HV_MARK" "$dir/hold.log"; then
    ready=1
    break
  fi
  if ! kill -0 "$pid" 2>/dev/null; then
    break
  fi
  sleep 1
done
if [ "$ready" = 1 ]; then
  kill -9 "$pid"
  wait "$pid" || true
  "$work/old" absent | tee "$dir/read.log"
  grep -q "READ " "$dir/read.log"
  echo "old_pin_synced_write_lost ok"
else
  wait "$pid" || true
  grep -q "SYNC_FAILED" "$dir/hold.log"
  echo "old_pin_synced_write_failed ok"
fi
set -e

# The old pin cannot save while its default filter is on: guest sync fails with an I/O error.
# The old disk is therefore made by that same old pin with the filter off, then opened by the new pin.
dir="$work/old-disk"
fresh "$dir"
export HV_STORE="$dir/store" HV_DISK="$dir/disk.img" HV_DISK_DIR="$dir/disk" HV_SCRATCH="$dir/scratch"
export HV_MARK="old-pin"
HV_SECCOMP=off "$work/old" clean-sleep | tee "$dir/save.log"
grep -q "CLEAN_SLEEP $HV_MARK" "$dir/save.log"
unset HV_SECCOMP
"$work/new" read | tee "$dir/read.log"
grep -q "READ $HV_MARK" "$dir/read.log"
echo "old_disk_made_with_filter_off_opens ok"
