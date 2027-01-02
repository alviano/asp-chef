#!/usr/bin/env bash
# Checks of the patches, for who changes them or updates clingo (CI runs only src/lib/clingo.*.test.ts, on the engines in
# the repository). Builds clingo for this computer: original, with the patches, and with the patches and the sanitizers of
# addresses and undefined behaviour. Then runs the tests of clingo, clasp, clingo-dl, clingcon and clingo-lpx, and random programs (fuzz.py).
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

build() {   # name, sources, type, flags, more options
    cmake -S "$2" -B "native-$1" -DCMAKE_BUILD_TYPE="$3" -DCMAKE_CXX_FLAGS="$4" -DCMAKE_C_FLAGS="$4" -DCLINGO_BUILD_PYTHON=Off \
        -DCLINGO_BUILD_EXAMPLES=Off -DCLINGO_BUILD_TESTS=On -DCLASP_BUILD_TESTS=On -DLIB_POTASSCO_BUILD_TESTS=On "${@:5}" > "native-$1.log" 2>&1 &&
    cmake --build "native-$1" -j "$(((JOBS + 3) / 4))" >> "native-$1.log" 2>&1 || { echo "build failed: $PWD/native-$1.log"; return 1; }
}
# clingo-dl, clingcon and clingo-lpx have a clingo in their own build
for name in DL CON LPX; do
    case $name in DL) folder=clingo-dl ;; CON) folder=clingcon ;; *) folder=clingo-lpx ;; esac
    mkdir -p with-$folder && cat > with-$folder/CMakeLists.txt <<EOF
cmake_minimum_required(VERSION 3.22)
project(clingo-with-theory LANGUAGES C CXX)
enable_testing()
set(CLINGO${name}_BUILD_TESTS On CACHE BOOL "")
set(CLINGO${name}_BUILD_PYTHON Off CACHE BOOL "")
set(CLINGO${name}_BUILD_APP On CACHE BOOL "")
add_subdirectory("$PWD/clingo" clingo EXCLUDE_FROM_ALL)
add_subdirectory("$PWD/$folder" theory)
EOF
done
sed -i 's/CLINGOCON_/CLINGCON_/' with-clingcon/CMakeLists.txt
git -C clingo-dl submodule update -q --init --depth 1 third_party/catch
git -C clingcon submodule update -q --init --depth 1 third_party/catch
git -C clingo-lpx submodule update -q --init --depth 1 third_party/{catch,imath}
build original original Release "" & builds=$!
build patched clingo Release "" & builds="$builds $!"
build sanitized clingo RelWithDebInfo "-O1 -fsanitize=address,undefined -fno-omit-frame-pointer" & builds="$builds $!"
for name in clingo-dl clingcon clingo-lpx; do
    build $name with-$name RelWithDebInfo "-O1 -fsanitize=address,undefined -fno-omit-frame-pointer" -DCLINGO_BUILD_TESTS=Off -DCLASP_BUILD_TESTS=Off -DLIB_POTASSCO_BUILD_TESTS=Off -DCLINGOLPX_MATH_LIBRARY=imath & builds="$builds $!"
done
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

for name in clingo-dl clingcon clingo-lpx; do
    (cd native-$name/theory && ctest -j "$JOBS" > ../../tests-$name.log 2>&1) || failed=1
    grep -E 'tests passed|\((Failed|SEGFAULT|Subprocess aborted|Timeout|Not Run)\)' tests-$name.log | sed "s/^/$name: /" || { echo "$name: no tests"; failed=1; }
done
# decimals in difference constraints (many random programs are in src/lib/clingo.theories.test.ts)
python3 - native-clingo-dl/bin/clingo-dl <<'EOF' || failed=1
import random, re, subprocess, sys
random.seed(1)
def values(program):
    done = subprocess.run([sys.argv[1], "0", "-"], input=program, capture_output=True, text=True)
    assert "runtime error" not in done.stderr and "Sanitizer" not in done.stderr, program + done.stderr
    assert "SATISFIABLE" in done.stdout, program + done.stdout + done.stderr
    return sorted(re.findall(r"^Answer: .*\n((?:.*\n)*?)(?=Answer|[A-Z]+\n)", done.stdout, re.M))
def scaled(models):
    return sorted(re.sub(r"(?<==)-?[0-9.]+|(?<=,)-?[0-9.]+(?=\))", lambda x: str(round(float(x[0]) * 100)), x) for x in models)
different = 0
for _ in range(100):
    atoms = [(random.randrange(4), random.randrange(4), random.choice(["<=", ">=", "<", ">", "=", "!="]), random.randint(-600, 600), random.randint(1, 3)) for _ in range(8)]
    program = lambda number: "{a(1..3)}.\n&diff{ digits - 0 } >= %s.\n" % number(1) + "".join(
        "&diff{ x%s - x%s } %s %s :- a(%s).\n" % (x, y, op, number(c), a) for x, y, op, c, a in atoms)
    decimals, integers = values(program(lambda x: f"{x / 100:.2f}")), values(program(str))
    if scaled(decimals) != sorted(integers) or not integers:
        different += 1
        print(program(lambda x: f"{x / 100:.2f}"), scaled(decimals)[:2], integers[:2])
print(f"clingo-dl: {100 - different} of 100 programs with decimals are right")
sys.exit(different > 0)
EOF

echo "random programs from seed $SEED"
fuzz() { python3 "$here/fuzz.py" "$1" "native-$2/bin/clingo" native-original/bin/clingo --jobs "$JOBS" --seed "$SEED" "${@:3}" || failed=1; }
for check in arithmetic ranges scaled weights; do fuzz $check patched; done
echo "with the sanitizers:"
fuzz arithmetic sanitized --count 2; fuzz ranges sanitized --count 2; fuzz scaled sanitized --count 500; fuzz weights sanitized --count 100
if [ -n "$programs" ]; then
    SEED=0; fuzz programs patched --file "$programs"; fuzz programs sanitized --file "$programs"
fi
[ $failed = 0 ] && echo "all good" || { echo "something is wrong: see above"; exit 1; }
