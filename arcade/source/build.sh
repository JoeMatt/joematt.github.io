#!/bin/sh
# Emscripten 7.0.1, GNU make. Rebuild offline with the two adjacent source archives.
set -eu
cd "$(dirname "$0")"
out="$(pwd)/../cores"
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
for system in gb nes; do
    dir="$tmp/$system"
    mkdir "$dir"
    tar xzf "$system.tar.gz" -C "$dir"
    # Link bundled libretro-common since RetroArch is not the frontend.
    if [ "$system" = gb ]; then
        sed 's/^ifneq ($(STATIC_LINKING), 1)/ifeq (1, 1)/' "$dir/Makefile.common" >"$dir/common.tmp"
        mv "$dir/common.tmp" "$dir/Makefile.common"
    fi
    emmake make -C "$dir" -j4 platform=emscripten CC=emcc CXX=em++ AR=emar
    mv "$dir"/*.bc "$dir/core.a"
    for wasm in 1 0; do
        name=$system
        if [ "$wasm" = 0 ]; then name="$system-compat"; fi
        em++ -O3 -I"$(dirname "$(find "$dir" -name libretro.h |head -1)")" bridge.cpp "$dir"/core.a \
            --no-entry -sMODULARIZE -sEXPORT_ES6 -sENVIRONMENT=web -sDYNAMIC_EXECUTION=0 \
            -sEXPORTED_FUNCTIONS=_malloc -sEXPORTED_RUNTIME_METHODS=HEAPU8,HEAP16 \
            -sWASM="$wasm" -o "$out/$name.js"
    done
done
