#!/usr/bin/env bash
# Build clingo 6 with Lua for the web: src/lib/clingo6/clingo.{js,wasm} and clingo64.{js,wasm} (64 bits: up to 16 GB of memory).
# Needs git, cmake, make, re2c and Emscripten (emcc in the PATH). Usage: clingo6/build.sh [work folder]
set -euo pipefail
CLINGO_COMMIT=efd47ffee8fbf9d21b9b0a1ace6145838aaa0546      # branch wip-20 of potassco/clingo, 2026-12-23 (no release yet)
LUA=lua-5.4.8
LUA_SHA256=4f18ddae154e793e46eeab727c59ef1c0c0c2b744e7b94219710d76f530629ae

here=$(cd "$(dirname "$0")" && pwd)
work=${1:-$here/build}
mkdir -p "$work" && cd "$work"
if [ ! -d clingo ]; then
    git init -q clingo
    git -C clingo fetch -q --depth 1 https://github.com/potassco/clingo.git "$CLINGO_COMMIT"
    git -C clingo checkout -q FETCH_HEAD
    git -C clingo remote add origin https://github.com/potassco/clingo.git
    git -C clingo submodule update -q --init --depth 1 --recursive third_party/{hopscotch-map,imath,ordered-map,clasp}
fi
if [ ! -d $LUA ]; then
    curl -sSfO https://www.lua.org/ftp/$LUA.tar.gz
    echo "$LUA_SHA256  $LUA.tar.gz" | sha256sum -c --quiet
    tar xf $LUA.tar.gz
fi
# without it the 64-bit version crashes: malloc of Emscripten aligns to 8 bytes, clasp needs 16
git -C clingo/third_party/clasp checkout -q . && git -C clingo/third_party/clasp apply "$here/clasp-64.patch"
# decimals (1.5), and 64 bits for weights: see README.md
git -C clingo checkout -q lib && git -C clingo/third_party/clasp/libpotassco checkout -q . && rm -f clingo/third_party/clasp/clasp/cost_scale.h
patch -d clingo -p1 --batch --quiet < "$here/decimals.patch"
[ -z "${ONLY_SOURCES:-}" ] || exit 0     # for test.sh
cp "$here"/{CMakeLists.txt,main.cc,output.js,lua_script.cc,lua_script.hh} clingo/web/
mkdir -p "$here/../src/lib/clingo6"
build() {   # name, flags, maximum memory
    local flags="$2 -ffile-prefix-map=$PWD/="     # no paths of this computer inside: the result is always the same
    emcmake cmake -S clingo -B "web-$1" -DCMAKE_BUILD_TYPE=Release -DCLINGO_BUILD_WEB=On -DCLINGO_BUILD_APP=Off \
        -DCLINGO_BUILD_EXAMPLES=Off -DLUA_DIR="$work/$LUA" -DWEB_OUTPUT_NAME="$1" -DCMAKE_C_FLAGS="$flags" -DCMAKE_CXX_FLAGS="$flags" \
        -DWEB_LINK_OPTIONS="-sMAXIMUM_MEMORY=$3;-sSTACK_SIZE=8mb"
    cmake --build "web-$1" --target clingo-web -j "$(nproc)"
    cp "web-$1"/bin/web/"$1".{js,wasm} "$here/../src/lib/clingo6/"
}
build clingo "" 4GB
build clingo64 "-m64" 16GB
# the licenses of what is in clingo.wasm, distributed with it
{
    for name in clingo clingo/third_party/{clasp,clasp/libpotassco,hopscotch-map,imath,ordered-map}; do
        printf '===== %s =====\n\n' "${name#clingo/third_party/}"
        cat "$name"/LICENSE*
        printf '\n'
    done
    printf '===== Lua =====\n\n'
    sed -n '/^\* Copyright (C)/,/^\*\*\*/p' $LUA/src/lua.h | sed '$d; s/^\* \?//'
} > "$here/../src/lib/clingo6/LICENSES.txt"
