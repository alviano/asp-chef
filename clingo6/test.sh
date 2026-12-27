#!/usr/bin/env bash
# Checks of the patches, for who changes them or updates clingo (CI runs only src/lib/clingo.*.test.ts, on the engines in
# the repository). Builds clingo for this computer: original, with the patches, and with the patches and the sanitizers of
# addresses and undefined behaviour. Then runs the tests of clingo and clasp, and random programs (fuzz.py).
# Needs git, cmake, make, re2c 3, python3 and g++ 13 (not Emscripten): some minutes with many cores.
# Usage: clingo6/test.sh [work folder] [file.json with programs, see fuzz.py]; JOBS=8 for less cores, SEED=N for other programs.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
programs=${2:+$(realpath "$2")}
JOBS=${JOBS:-$(nproc)}
SEED=${SEED:-$RANDOM}
mkdir -p "${1:-$here/build}" && cd "${1:-$here/build}"
ONLY_SOURCES=1 "$here/build.sh" "$PWD"
rm -rf original && cp -r clingo original
git -C original checkout -q . && git -C original/third_party/clasp checkout -q . && git -C original/third_party/clasp/libpotassco checkout -q .
rm -f original/third_party/clasp/clasp/cost_scale.h

build() {   # name, sources, type, flags
    cmake -S "$2" -B "native-$1" -DCMAKE_BUILD_TYPE="$3" -DCMAKE_CXX_FLAGS="$4" -DCMAKE_C_FLAGS="$4" -DCLINGO_BUILD_PYTHON=Off \
        -DCLINGO_BUILD_EXAMPLES=Off -DCLINGO_BUILD_TESTS=On -DCLASP_BUILD_TESTS=On -DLIB_POTASSCO_BUILD_TESTS=On > "native-$1.log" 2>&1 &&
    cmake --build "native-$1" -j "$(((JOBS + 2) / 3))" >> "native-$1.log" 2>&1 || { echo "build failed: $PWD/native-$1.log"; return 1; }
}
build original original Release "" & builds=$!
build patched clingo Release "" & builds="$builds $!"
build sanitized clingo RelWithDebInfo "-O1 -fsanitize=address,undefined -fno-omit-frame-pointer" & builds="$builds $!"
for pid in $builds; do wait "$pid"; done

failed=0
export ASAN_OPTIONS=detect_leaks=0
# what fails also in the original is not of the patches
for name in original patched; do
    (cd "native-$name" && ctest -j "$JOBS" > ../"tests-$name.log" 2>&1) || true
    grep -E 'tests passed' "tests-$name.log" | sed "s/^/$name: /" || { echo "$name: no tests"; failed=1; }
    sed -nE 's/^[[:space:]]*[0-9]+ - (.*) \((Failed|SEGFAULT|Subprocess aborted|Timeout|Not Run)\).*/\1/p' "tests-$name.log" | sort > "failed-$name.txt"
done
if [ -n "$(comm -13 failed-original.txt failed-patched.txt)" ]; then
    echo "fail only with the patches:"; comm -13 failed-original.txt failed-patched.txt; failed=1
fi

echo "random programs from seed $SEED"
fuzz() { python3 "$here/fuzz.py" "$1" "native-$2/bin/clingo" native-original/bin/clingo --jobs "$JOBS" --seed "$SEED" "${@:3}" || failed=1; }
for check in arithmetic ranges scaled weights; do fuzz $check patched; done
echo "with the sanitizers:"
fuzz arithmetic sanitized --count 2; fuzz ranges sanitized --count 2; fuzz scaled sanitized --count 500; fuzz weights sanitized --count 100
if [ -n "$programs" ]; then
    SEED=0; fuzz programs patched --file "$programs"; fuzz programs sanitized --file "$programs"
fi
[ $failed = 0 ] && echo "all good" || { echo "something is wrong: see above"; exit 1; }
