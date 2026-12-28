#!/usr/bin/env bash
# Build clingo 6 with Lua for the web: src/lib/clingo6/clingo.{js,wasm} and clingo64.{js,wasm} (64 bits: up to 16 GB of memory),
# and the same with clingo-dl: clingo-dl.{js,wasm} and clingo-dl64.{js,wasm}.
# Needs git, cmake, make, re2c and Emscripten (emcc in the PATH). Usage: clingo6/build.sh [work folder]; JOBS=8 for less cores
# The code that is executed the most is optimized for speed, according to clingo.profdata. It is made again (with train.mjs, and
# one more build) if something changed since the last build: see clingo.sha256.
set -euo pipefail
CLINGO_COMMIT=efd47ffee8fbf9d21b9b0a1ace6145838aaa0546      # branch wip-20 of potassco/clingo, 2026-12-23 (no release yet)
CLINGO_DL_COMMIT=03592190c5ea0b8b7cc5f9b15d08cf03cb8a27cc   # branch wip-20 of potassco/clingo-dl, 2026-12-27 (no release yet)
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
if [ "$(git -C clingo rev-parse HEAD)" != "$CLINGO_COMMIT" ]; then
    echo "$work/clingo has another commit of clingo: remove it, or use another work folder" >&2
    exit 1
fi
if [ ! -d clingo-dl ]; then
    git init -q clingo-dl
    git -C clingo-dl fetch -q --depth 1 https://github.com/potassco/clingo-dl.git "$CLINGO_DL_COMMIT"
    git -C clingo-dl checkout -q FETCH_HEAD
fi
if [ "$(git -C clingo-dl rev-parse HEAD)" != "$CLINGO_DL_COMMIT" ]; then
    echo "$work/clingo-dl has another commit of clingo-dl: remove it, or use another work folder" >&2
    exit 1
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
# exact decimals in &diff
git -C clingo-dl checkout -q . && git -C clingo-dl clean -fdq lib && git -C clingo-dl apply "$here/clingo-dl.patch"
[ -z "${ONLY_SOURCES:-}" ] || exit 0     # for test.sh
cp "$here"/{CMakeLists.txt,main.cc,output.js,lua_script.cc,lua_script.hh,templates.cc,templates.hh,theory.cc,theory.hh} clingo/web/
mkdir -p "$here/../src/lib/clingo6"
build() {   # name, flags, maximum memory, more options of the linker, name of the engine with clingo-dl
    # no paths of this computer inside, also in the names of the profile: the result is always the same
    local flags="$2 -ffile-prefix-map=$PWD/= -mllvm -static-func-full-module-prefix=false"
    emcmake cmake -S clingo -B "web-$1" -DCMAKE_BUILD_TYPE=Release -DCLINGO_BUILD_WEB=On -DCLINGO_BUILD_APP=Off \
        -DCLINGO_BUILD_EXAMPLES=Off -DLUA_DIR="$work/$LUA" -DWEB_OUTPUT_NAME="$1" ${5:+-DDL_DIR="$work/clingo-dl" -DWEB_DL_OUTPUT_NAME="$5"} -DCMAKE_C_FLAGS="$flags" -DCMAKE_CXX_FLAGS="$flags" \
        -DWEB_LINK_OPTIONS="-sMAXIMUM_MEMORY=$3;-sSTACK_SIZE=8mb${4:-}"
    cmake --build "web-$1" -j "${JOBS:-$(nproc)}" --target clingo-web ${5:+clingo-dl-web}
}
# what the engines are made from, and the results: a unit test checks that clingo.sha256 is up to date
sources() {
    echo "# $(emcc --version | head -n 1)"
    (cd "$here" && sha256sum build.sh train.mjs clasp-64.patch decimals.patch clingo-dl.patch CMakeLists.txt main.cc output.js lua_script.cc lua_script.hh templates.cc templates.hh theory.cc theory.hh)
}
results() { (cd "$here" && sha256sum clingo.profdata ../src/lib/clingo6/clingo{,64,-dl,-dl64}.{js,wasm}); }
sources=$(sources)
if [ -f "$here/clingo.profdata" ] && [ "$sources" = "$(head -n "$(wc -l <<< "$sources")" "$here/clingo.sha256" 2> /dev/null)" ] &&
    (cd "$here" && grep ' clingo.profdata$' clingo.sha256 | sha256sum -c --status); then
    echo "clingo.profdata is up to date"
else
    echo "clingo.profdata is not up to date: training"
    build training "-fprofile-generate" 4GB ";-fprofile-generate;-sEXPORTED_FUNCTIONS=_run,___llvm_profile_write_file;-sEXPORTED_RUNTIME_METHODS=ccall,stringToNewUTF8,FS" training-dl
    node "$here/train.mjs" web-training/bin/web/training.js clingo.profraw & runs=$!
    node "$here/train.mjs" web-training/bin/web/training-dl.js clingo-dl.profraw dl & runs="$runs $!"
    for pid in $runs; do wait "$pid"; done
    # most programs do not need clingo-dl: with its programs counted as the others, clingo.wasm would be larger
    "$(em-config LLVM_ROOT)/llvm-profdata" merge --sparse -o "$here/clingo.profdata" -weighted-input=20,clingo.profraw -weighted-input=1,clingo-dl.profraw
fi
# code without a profile (e.g., what is only in the 64-bit version) is compiled as usual
profile="-fprofile-use=$here/clingo.profdata -Wno-profile-instr-unprofiled -Wno-profile-instr-out-of-date -Wno-backend-plugin"
build clingo "$profile" 4GB "" clingo-dl & builds=$!
build clingo64 "-m64 $profile" 16GB "" clingo-dl64 & builds="$builds $!"
for pid in $builds; do wait "$pid"; done
for name in clingo clingo64; do cp "web-$name/bin/web/"clingo*.{js,wasm} "$here/../src/lib/clingo6/"; done
# the licenses of what is in clingo.wasm and clingo-dl.wasm, distributed with it
{
    for name in clingo clingo/third_party/{clasp,clasp/libpotassco,hopscotch-map,imath,ordered-map}; do
        printf '===== %s =====\n\n' "${name#clingo/third_party/}"
        cat "$name"/LICENSE*
        printf '\n'
    done
    printf '===== clingo-dl =====\n\n'
    cat clingo-dl/LICENSE.md
    printf '\n===== Lua =====\n\n'
    sed -n '/^\* Copyright (C)/,/^\*\*\*/p' $LUA/src/lua.h | sed '$d; s/^\* \?//'
} > "$here/../src/lib/clingo6/LICENSES.txt"
{ echo "$sources"; results; } > "$here/clingo.sha256"
