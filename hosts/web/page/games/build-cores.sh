#!/usr/bin/env bash
# Builds one libretro core from source into the two files this folder's engine takes: fetched/<name>.wasm and
# fetched/<name>.mjs, in the same shape as the five from hologram-apps (an ES module whose default export makes the
# module; the retro_* functions, malloc and free exported; cwrap, addFunction, getValue, setValue, FS, HEAPU8 as
# runtime methods; a function table that can grow). Written 2026-12-08; NOT RUN YET when written (memory was short).
#
# usage, in WSL, one core at a time, only when Windows has 6 GB of memory free:
#   flock ~/lexlean-heavy.lock systemd-run --user --scope -q -p MemoryMax=4G -p MemorySwapMax=0 \
#     bash build-cores.sh <name>
# Needs ~/emsdk installed and activated (emsdk install latest; emsdk activate latest).
set -euo pipefail
name="${1:?core name}"
extra=""  # further link flags a core needs
# name | repository | make directory | makefile | licence as its repository states it
case "$name" in
  pce)       repo=https://github.com/libretro/beetle-pce-fast-libretro; dir=.; mk=Makefile ;;          # PC Engine, GPL-2.0
  stella)    repo=https://github.com/libretro/stella2014-libretro;     dir=.; mk=Makefile ;;          # Atari 2600, GPL-2.0
  prosystem) repo=https://github.com/libretro/prosystem-libretro;      dir=.; mk=Makefile ;;          # Atari 7800, GPL-2.0
  handy)     repo=https://github.com/libretro/libretro-handy;          dir=.; mk=Makefile ;;          # Atari Lynx, Zlib
  wswan)     repo=https://github.com/libretro/beetle-wswan-libretro;   dir=.; mk=Makefile ;;          # WonderSwan, GPL-2.0
  ngp)       repo=https://github.com/libretro/beetle-ngp-libretro;     dir=.; mk=Makefile ;;          # Neo Geo Pocket, GPL-2.0
  vb)        repo=https://github.com/libretro/beetle-vb-libretro;      dir=.; mk=Makefile ;;          # Virtual Boy, GPL-2.0
  pcsx)      repo=https://github.com/libretro/pcsx_rearmed;            dir=.; mk=Makefile.libretro; extra=-sUSE_ZLIB=1 ;; # PlayStation 1, GPL-2.0
  fbneo)     repo=https://github.com/libretro/FBNeo; dir=src/burner/libretro; mk=Makefile ;;           # arcade, non-commercial licence
  *) echo "unknown core: $name" >&2; exit 2 ;;
esac
source "$HOME/emsdk/emsdk_env.sh" >/dev/null
here="$(cd "$(dirname "$0")" && pwd)"
work="$HOME/holo-cores/$name"
mkdir -p "$HOME/holo-cores"
[ -d "$work" ] || git clone --depth 1 "$repo" "$work"
commit="$(git -C "$work" rev-parse HEAD)"
cd "$model/compute/workspace/$dir"
# One job at a time: this machine is short of memory.
# On this platform the makefiles leave out the shared libretro-common files (they expect RetroArch to bring them)
# and only archive the objects. STATIC_LINKING=0 makes them compile everything; their own last step (a shared
# library) is not wanted and may fail, so it is allowed to; the objects are then linked here.
emmake make -f "$mk" platform=emscripten STATIC_LINKING=0 -j1 -k || true
objects="$(find . -name "*.o" | sort)"
[ -n "$objects" ] || { echo "no objects were made" >&2; exit 1; }
factory="$(echo "$name" | sed 's/^./\U&/')Core"
em++ $objects $extra -O3 -o "$here/fetched/$name.mjs" \
  -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME="$factory" -sENVIRONMENT=web,worker,node \
  -sINCOMING_MODULE_JS_API=wasmBinary,locateFile,print,printErr,onRuntimeInitialized -sALLOW_MEMORY_GROWTH=1 -sALLOW_TABLE_GROWTH=1 -sINITIAL_MEMORY=67108864 \
  -sEXPORTED_FUNCTIONS=_malloc,_free,_retro_set_environment,_retro_init,_retro_deinit,_retro_api_version,_retro_get_system_info,_retro_get_system_av_info,_retro_set_video_refresh,_retro_set_audio_sample,_retro_set_audio_sample_batch,_retro_set_input_poll,_retro_set_input_state,_retro_load_game,_retro_unload_game,_retro_reset,_retro_run,_retro_serialize_size,_retro_serialize,_retro_unserialize \
  -sEXPORTED_RUNTIME_METHODS=cwrap,ccall,addFunction,getValue,setValue,FS,HEAPU8,HEAP16,UTF8ToString
echo "$name $commit $repo" >> "$here/fetched/BUILT.txt"
ls -l "$here/fetched/$name.wasm" "$here/fetched/$name.mjs"
