#!/usr/bin/env bash
# Build clingo 6 with Lua for the web: src/lib/clingo6/clingo.{js,wasm} and clingo64.{js,wasm} (64 bits: up to 16 GB of memory),
# the same with clingo-dl: clingo-dl.{js,wasm} and clingo-dl64.{js,wasm}, with clingcon and with clingo-lpx.
# Needs git, cmake, make, re2c and Emscripten (emcc in the PATH). Usage: clingo6/build.sh [work folder]; JOBS=8 for less cores
# The code that is executed the most is optimized for speed, according to clingo.profdata. It is made again (with train.mjs, and
# one more build) if something changed since the last build: see clingo.sha256.
set -euo pipefail
CLINGO_COMMIT=efd47ffee8fbf9d21b9b0a1ace6145838aaa0546      # branch wip-20 of potassco/clingo, 2026-12-23 (no release yet)
# branch dev-20 of potassco/clasp, 2027-01-02: four commits after the one of clingo, for the alignment of pointers with 64 bits
# (see README.md) and some wrong answers. Remove it when clingo has this commit or a later one
CLASP_COMMIT=52b22d6117524f3dbf11361738d3261bc6f3bb13
CLINGO_DL_COMMIT=03592190c5ea0b8b7cc5f9b15d08cf03cb8a27cc   # branch wip-20 of potassco/clingo-dl, 2026-12-27 (no release yet)
CLINGCON_COMMIT=6fe00bb5c1738e2ce118c3d27b5ebba80e7113cc    # branch wip-20 of potassco/clingcon, 2026-12-28 (no release yet)
CLINGO_LPX_COMMIT=ef7fa4a11a5b6b5860a5e8338e553fe09cb54309  # branch master-20 of potassco/clingo-lpx, 2026-12-27 (no release yet)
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
clasp=clingo/third_party/clasp
if [ "$(git -C $clasp rev-parse HEAD)" != "$CLASP_COMMIT" ]; then
    git -C $clasp fetch -q --depth 1 https://github.com/potassco/clasp.git "$CLASP_COMMIT"
    git -C $clasp checkout -q --force FETCH_HEAD
    git -C $clasp submodule update -q --init --depth 1 --recursive libpotassco
fi
for name in clingo-dl clingcon clingo-lpx; do
    case $name in clingo-dl) commit=$CLINGO_DL_COMMIT ;; clingcon) commit=$CLINGCON_COMMIT ;; *) commit=$CLINGO_LPX_COMMIT ;; esac
    if [ ! -d $name ]; then
        git init -q $name
        git -C $name remote add origin https://github.com/potassco/$name.git    # some submodules of the tests are relative to it
        git -C $name fetch -q --depth 1 https://github.com/potassco/$name.git "$commit"
        git -C $name checkout -q FETCH_HEAD
    fi
    if [ "$(git -C $name rev-parse HEAD)" != "$commit" ]; then
        echo "$work/$name has another commit of $name: remove it, or use another work folder" >&2
        exit 1
    fi
done
if [ ! -d $LUA ]; then
    curl -sSfO https://www.lua.org/ftp/$LUA.tar.gz
    echo "$LUA_SHA256  $LUA.tar.gz" | sha256sum -c --quiet
    tar xf $LUA.tar.gz
fi
# decimals (1.5), and 64 bits for weights: see README.md
git -C clingo checkout -q lib && git -C $clasp checkout -q . && git -C $clasp/libpotassco checkout -q . && rm -f $clasp/clasp/cost_scale.h
patch -d clingo -p1 --batch --quiet < "$here/decimals.patch"
# exact decimals in &diff
git -C clingo-dl checkout -q . && git -C clingo-dl clean -fdq lib && git -C clingo-dl apply "$here/clingo-dl.patch"
# decimals are an error, and the values are atoms __value__(Variable,Value)
git -C clingcon checkout -q . && git -C clingcon apply "$here/clingcon.patch"
# decimals, best values, and the atoms __value__(Variable,"Fraction",Number)
git -C clingo-lpx checkout -q . && git -C clingo-lpx apply "$here/clingo-lpx.patch"
[ -z "${ONLY_SOURCES:-}" ] || exit 0     # for test.sh
cp "$here"/{CMakeLists.txt,main.cc,output.js,lua_script.cc,lua_script.hh,templates.cc,templates.hh,theory.cc,theory.hh} clingo/web/
mkdir -p "$here/../src/lib/clingo6"
build() {   # name, flags, maximum memory, more options of the linker, names of the engines with clingo-dl, clingcon and clingo-lpx
    # no paths of this computer inside, also in the names of the profile: the result is always the same
    local flags="$2 -ffile-prefix-map=$PWD/= -mllvm -static-func-full-module-prefix=false"
    emcmake cmake -S clingo -B "web-$1" -DCMAKE_BUILD_TYPE=Release -DCLINGO_BUILD_WEB=On -DCLINGO_BUILD_APP=Off \
        -DCLINGO_BUILD_EXAMPLES=Off -DLUA_DIR="$work/$LUA" -DWEB_OUTPUT_NAME="$1" ${5:+-DDL_DIR="$work/clingo-dl" -DWEB_DL_OUTPUT_NAME="$5" -DCLINGCON_DIR="$work/clingcon" -DWEB_CLINGCON_OUTPUT_NAME="$6" -DLPX_DIR="$work/clingo-lpx" -DWEB_LPX_OUTPUT_NAME="$7"} -DCMAKE_C_FLAGS="$flags" -DCMAKE_CXX_FLAGS="$flags" \
        -DWEB_LINK_OPTIONS="-sMAXIMUM_MEMORY=$3;-sSTACK_SIZE=8mb${4:-}"
    cmake --build "web-$1" -j "${JOBS:-$(nproc)}" --target clingo-web ${5:+clingo-dl-web clingcon-web clingo-lpx-web}
}
# what the engines are made from, and the results: a unit test checks that clingo.sha256 is up to date
sources() {
    echo "# $(emcc --version | head -n 1)"
    (cd "$here" && sha256sum build.sh train.mjs decimals.patch clingo-dl.patch clingcon.patch clingo-lpx.patch CMakeLists.txt main.cc output.js lua_script.cc lua_script.hh templates.cc templates.hh theory.cc theory.hh)
}
results() { (cd "$here" && sha256sum clingo.profdata ../src/lib/clingo6/{clingo,clingo64,clingo-dl,clingo-dl64,clingcon,clingcon64,clingo-lpx,clingo-lpx64}.{js,wasm}); }
sources=$(sources)
if [ -f "$here/clingo.profdata" ] && [ "$sources" = "$(head -n "$(wc -l <<< "$sources")" "$here/clingo.sha256" 2> /dev/null)" ] &&
    (cd "$here" && grep ' clingo.profdata$' clingo.sha256 | sha256sum -c --status); then
    echo "clingo.profdata is up to date"
else
    echo "clingo.profdata is not up to date: training"
    build training "-fprofile-generate" 4GB ";-fprofile-generate;-sEXPORTED_FUNCTIONS=_run,___llvm_profile_write_file;-sEXPORTED_RUNTIME_METHODS=ccall,stringToNewUTF8,FS" training-dl training-clingcon training-lpx
    node "$here/train.mjs" web-training/bin/web/training.js clingo.profraw & runs=$!
    node "$here/train.mjs" web-training/bin/web/training-dl.js clingo-dl.profraw dl & runs="$runs $!"
    node "$here/train.mjs" web-training/bin/web/training-clingcon.js clingcon.profraw clingcon & runs="$runs $!"
    node "$here/train.mjs" web-training/bin/web/training-lpx.js clingo-lpx.profraw lpx & runs="$runs $!"
    for pid in $runs; do wait "$pid"; done
    # most programs do not need a theory: with those programs counted as the others, clingo.wasm would be larger
    "$(em-config LLVM_ROOT)/llvm-profdata" merge --sparse -o "$here/clingo.profdata" -weighted-input=60,clingo.profraw -weighted-input=1,clingo-dl.profraw -weighted-input=1,clingcon.profraw -weighted-input=1,clingo-lpx.profraw
fi
# code without a profile (e.g., what is only in the 64-bit version) is compiled as usual
profile="-fprofile-use=$here/clingo.profdata -Wno-profile-instr-unprofiled -Wno-profile-instr-out-of-date -Wno-backend-plugin"
build clingo "$profile" 4GB "" clingo-dl clingcon clingo-lpx & builds=$!
build clingo64 "-m64 $profile" 16GB "" clingo-dl64 clingcon64 clingo-lpx64 & builds="$builds $!"
for pid in $builds; do wait "$pid"; done
for name in clingo clingo64; do cp "web-$name/bin/web/"*.{js,wasm} "$here/../src/lib/clingo6/"; done
# the licenses of what is in the engines, distributed with them
{
    for name in clingo clingo/third_party/{clasp,clasp/libpotassco,hopscotch-map,imath,ordered-map}; do
        printf '===== %s =====\n\n' "${name#clingo/third_party/}"
        cat "$name"/LICENSE*
        printf '\n'
    done
    printf '===== clingo-dl =====\n\n'
    cat clingo-dl/LICENSE.md
    printf '\n===== clingcon =====\n\n'
    cat clingcon/LICENSE.md
    printf '\n===== clingo-lpx =====\n\n'
    cat clingo-lpx/LICENSE.md
    printf '\n===== Lua =====\n\n'
    sed -n '/^\* Copyright (C)/,/^\*\*\*/p' $LUA/src/lua.h | sed '$d; s/^\* \?//'
} > "$here/../src/lib/clingo6/LICENSES.txt"
{ echo "$sources"; results; } > "$here/clingo.sha256"
