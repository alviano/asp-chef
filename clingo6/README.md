# clingo 6 in ASP Chef

`build.sh` builds clingo 6 for the web with Lua 5.4, and writes `src/lib/clingo6/` (which is in the repository):

- `clingo.js`, `clingo.wasm`: up to 4 GB of memory;
- `clingo64.js`, `clingo64.wasm`: 64-bit addresses, up to 16 GB, the limit of browsers. About 5-20% slower;
- `clingo-dl.js`, `clingo-dl.wasm`, `clingo-dl64.js`, `clingo-dl64.wasm`: the same with clingo-dl, for difference constraints;
- `clingcon.js`, `clingcon.wasm`, `clingcon64.js`, `clingcon64.wasm`: the same with clingcon, for constraints on integers;
- `clingo-lpx.js`, `clingo-lpx.wasm`, `clingo-lpx64.js`, `clingo-lpx64.wasm`: the same with clingo-lpx, for linear constraints on rational numbers.

It needs Emscripten (7.0.5 was used), cmake and re2c, and takes a few minutes. To update clingo, change `CLINGO_COMMIT`; clingo-dl,
clingcon and clingo-lpx, `CLINGO_DL_COMMIT`, `CLINGCON_COMMIT` and `CLINGO_LPX_COMMIT`: their versions for clingo 6 are not released yet, and they need a version of clingo that is close in time.

clingo 6 has no Lua: `lua_script.cc` adds it through `clingo_script_register`, with the part of the `clingo` module of
clingo 5 used by `@name(...)`. The function `main(prg)` is not supported.

## Templates

`templates.cc` expands the templates of dumbo-asp (`__apply_template__("name", (its predicate, yours), ...)`), on the syntax
tree given by clingo, without changes to clingo. A program without `__template__`, `__apply_template__` and `__theory__` does not
pass from there.

- The rules are those of `dumbo_asp/primitives/templates.py`, also its checks on names and arities. `expand` writes them, and `describe`
  gives the name, the documentation, the predicates and the rules of the templates defined by a program.
- `__apply_template__`, `__template__` and `__end__` in a choice, a disjunction or a pool are errors. For dumbo-asp they are atoms, but
  here the next ingredient would read them as facts, and apply the template.
- `templates.py` (it needs dumbo-asp) writes `src/lib/clingo6/templates.json`, the core templates, and
  `templates.expected.json.gz`, what dumbo-asp gives for their examples and tests: run it when dumbo-asp changes. The page
  downloads the first one only for programs that name a core template.
- `src/lib/clingo.templates.test.ts` compares the two expansions, and the answer sets and costs. A case of `EXPANSIONS` in `templates.py` is checked on both.
- Local predicates (`__x`) become `__x_h<digest of the program>_<number>`: ingredients do not mix theirs.
- An error in a core template is reported at the line that applies it; in a template of the program, at its own line.
- `__theory__(dl, "--option=value", ...)` asks for a theory, as in dumbo-asp: see below. So do `clingcon` and `lpx`; two theories are an error.
- Not supported: `__clingo_option__`, that is ignored.
- A remote clingo receives the program already expanded.

## Theories: clingo-dl, clingcon and clingo-lpx

`&diff{ x - y } <= 3` needs clingo-dl, and `&sum{ 2*x; y } <= 3` clingcon. Each is in engines of its own, downloaded and run only by programs
with their atoms, or `__theory__(NAME)` in them or in the templates that they name (`theory_of` in `src/lib/core/theories.ts`). With
`&diff`, and `&show` and `&minimize` for its variables, it is clingo-dl; with other atoms, clingcon. clingo-lpx has the same atoms
as clingcon: it is chosen by `__theory__(lpx)`, or by `&int`, that only it has. A program that defines these atoms with `#theory` stays on the engines without a theory.

- `theory.cc` is the bridge to the solver, by the functions that Potassco's solvers have in common. Without `THEORY_DL`, `THEORY_CLINGCON` or
  `THEORY_LPX` it does nothing.
- The values are atoms `__value__(Variable,Value)` of each model, as in dumbo-asp (clingo-dl writes `__dl(...)`). Not with
  `--enum-mode=cautious` or `brave`: they would be those of the last model.
- The options of a solver are given only by `__theory__`, that an expanded program keeps if it has options. `--minimize-variable` of clingo-dl is refused: `&minimize` is
  the same.
- `clingo-dl.patch` adds exact decimals, and is ours to maintain like `decimals.patch`. If a constant of a `&diff` is a decimal, all of them
  are multiplied by the power of 10 of the one with the most digits, and the values, that are decimals, divided. So variables
  go by the last digit: `< 1.5` is `<= 1.4`. Constants are calculated as in clingo (divisions rounded to 10 digits). The sum of all
  constants, once multiplied, has to be below 2^60, otherwise there is an error; also if a later step of `#include <incmode>` has more digits
  than the first. With integers only, nothing changes: 32 bits, values that are integers.
- The patch also makes clingo-dl as fast here as on a computer. The standard library of Emscripten is another: with it, inserting in
  a multimap was quadratic in the number of `&diff` facts, and so was adding the edges of a long path in an unlucky order. And
  the times of its statistics, which nobody reads here, were a quarter of a search (`CLINGODL_NO_TIMERS`).
- The patch adds also `&minimize{ x }` and `&show{ x; name/arity }` to clingo-dl, that Potassco's does not have. `&minimize` runs its own search for
  `--minimize-variable`, extended to decimals: solve calls with a lower and lower bound, the last one unsatisfiable. A variable without a smallest value is an
  error, and so are weak constraints together. dumbo-asp refuses these atoms.
- With `--rdl`, numbers are floating point, and values are strings (`"1.5"`), as in dumbo-asp.
- `clingcon.patch` makes decimals an error (`3.5` was the name of a variable, so `&sum{ x } <= 3.5` was accepted and meant something else), names
  the values `__value__`, only for the variables of `&show` if there is one (dumbo-asp gives them all), and does not measure times.
- clingcon translates an objective (`&minimize`) for clingo if its variables have few values (`--translate-opt`): then it is as `#minimize`. Otherwise,
  and always in clingo-dl, clingo does not know it: `--opt-mode=optN` is ignored, and each model is better than the previous one. `with_costs` in
  `src/lib/clingo.module.ts` does it in steps, with hidden options of our patches:
  1. `--probe-objective`: stops at once if the objective is not known to clingo, with a warning. If it is, this is the answer.
  2. The program is run until the end: the last model is the best one, and its cost is in the atom `__csp_cost`, that is removed.
  3. For more models, and for consequences, `--fix-costs=COSTS` replaces the objective by upper bounds for the costs, so that all the models are optimal.

  With `--weak-in-objective`, `theory.cc` changes weak constraints and `#minimize` to atoms `__csp_weak(Weight,Priority,Terms)` in the `&minimize` of clingcon,
  that otherwise refuses them. To translate always (`--translate-opt=max`) is not an alternative: with some thousands of values it takes minutes and all the memory.
- `clingcon.patch` tightens the bounds along a chain of sums before the search in a linear time. It was quadratic, and 20,000 variables took all the memory: new
  bounds were seen only after a round on all the constraints, always in the same order.
- `clingo-lpx.patch` adds functions that only `theory.cc` calls, so that clingo-lpx alone is as before, with its tests:
  - `clingolpx_add_values`: `__value__(x,"1/3",0.3333333333)`, with a number as in the divisions of clingo (dumbo-asp has only the string, and numbers
    for integers), and the exact cost in an atom that is removed (`take_exact_cost`).
  - `clingolpx_automatic`: `--rewrite-constraints` always, and `--strict`, that makes numbers slower, only if a constraint needs it.
  - `--improve`, `--probe-objective`, `--fix-costs`: the steps above. By default clingo-lpx finds the best values for each model, and this is what Search
    Models gives. An objective without a best value is an error in Optimize, and a warning in Search Models.
  - Decimals are exact, also in products; before, `3.5` was the name of a variable. And `&show`.

  Its library for large numbers (imath) is the one that clingo has already.
- A program with a theory cannot be reified: clingo writes the constraints as facts `theory_*`, that nobody here reads.
- A remote clingo receives these atoms as they are, and gives its own error.

## Tests

`src/lib/clingo.module.test.ts`, `src/lib/clingo.decimals.test.ts`, `src/lib/clingo.templates.test.ts` and `src/lib/clingo.theories.test.ts` run in CI, on the engines in the repository. After a
change of the patches or of `CLINGO_COMMIT`, run also `test.sh`: it builds clingo for this computer, with and without the
patches and with sanitizers, and runs the tests of clingo and clasp and many random programs (`fuzz.py`).

## Input and output

- `run` takes the program from the heap. As a string of `ccall` it was in the stack: from 1 MB clingo crashed or never ended.
- The stack has 8 MB: a recursion that is too deep stops with an exception of JavaScript, and does not write in other memory.
- `output.js` gives the output to `print` by lines. Emscripten calls a function for each byte: up to 3 times slower with
  many models.

## Optimization with a profile

`build.sh` compiles for speed the code that is executed the most, and for size the rest, according to `clingo.profdata`.
If a source, a patch, `train.mjs`, `build.sh` or the version of Emscripten changed since the last build, `build.sh` first
makes that file again: it builds engines that count, without a theory and with each of them, and runs the programs of `train.mjs` on them (one more minute).
`clingo.sha256` has the checksums of the last build. A unit test (`src/lib/clingo.build.test.ts`) fails if they are not
those of the repository: then run `build.sh`, and commit all that it writes. Training twice gives a slightly different
file; from the same file, the engines are always the same.

Measured on the programs of the short links, which are not in `train.mjs`: 1% less time when a program is executed for the
first time, 19% less the second, 23% less from the third (JavaScript engines compile WebAssembly again while it is in use,
and the worker of clingo stays alive between the bakes). `clingo.wasm` has 1047 KB instead of 896, compressed with Brotli.
Many models with few atoms take 3-5% more.

## The commit of clasp

`build.sh` takes clasp from its branch `dev-20`, four commits after the one that our commit of clingo has:

- `SboEdgeVec` marked its pointers with the bits 2 and 3, so blocks of memory had to start at multiples of 16. `malloc` of
  Emscripten guarantees 8: with 64 bits, bit 3 was lost and clasp crashed, e.g., on `a :- not b. b :- not a. c :- a. c :- b.`
  We had a patch (https://github.com/potassco/clasp/pull/145); clasp solved it by using the bits 0-2.
- A wrong optimum with an initial bound (clasp#144), atoms and bodies skipped in the search of cycles (clasp#147), and
  clingo#738.

When `CLINGO_COMMIT` changes, remove `CLASP_COMMIT` if clingo has that commit or a later one.

## Compared with clingo 5.8.1 (clingo-wasm 0.6.0), 2026-12-25

- The 2724 programs of the 208 short links: the same models, or models of the same cost, but for 2 programs of `cluedo`,
  which are refused, and those with random numbers. 32 and 64 bits give the same answers, in the same order.
- Size: 3.1 MB (0.84 MB with brotli); it was 2.5 MB (0.64). Total time of the programs: about 10% less.
- Memory: a program that needs 5.4 GB is solved with 64 bits (Node, Chromium); clingo 5 stopped at 2 GB.

## What changes for programs

- `not p(_)` is an error, now `not p(*)`: `to_clingo_6` in `src/lib/core/clingo6.ts` changes it. Not the `_` of conditional
  literals in heads.
- Atoms are sorted by default: `--sort-atoms=no` keeps the order of the program, which can still differ from clingo 5.
- `#show b : c1. #show b : c2.`: with cautious consequences, `b` is not a consequence of `c1 | c2`.
- `--output=reify` is `--convert=reify`, with `outputAtom(symbol, atom)` instead of `output(symbol, tuple)`: converted.
- Consequences with `#minimize`: by default clingo 6 ignores the costs, with a warning, and clingo 5 gave one optimal
  model. `ClingoCalls` asks for the consequences of all the optimal models (`--opt-mode=optN`).
- `{a}. d :- a. d : a :- a. a : d :- not c. c.` has the answer set `{a, c, d}`: clingo 5 did not find it.
- Integer divisions round down: `-7/2` is -4, it was -3 (as in C++ and Java).
- Errors have other texts; those of Lua name the function and the line, and do not crash clingo.

## Decimals

`decimals.patch` changes clingo and clasp; nothing of it is in Potassco's repositories: it is ours to maintain, and recipes
with decimals need the clingo of ASP Chef (not a remote clingo, nor the one of a terminal).

- `1.5`, `-0.25`: exact decimals, up to 30 digits after the point. `1.50` is `1.5`, but `1.0` and `1` are different terms:
  `1 = 1.0` is false; `<=`, `<`, `>=`, `>` compare the values.
- `+ - * |X|` are exact; a decimal operand gives a decimal (`3.5+3.5` is `7.0`). `7/2` is 3, `7.0/2` is 3.5; divisions are
  rounded to 10 digits. `@round(X,N)` rounds half away from zero, `@int(X)` drops the digits after the point.
- `X = 1.0..3.0`: the step is the last digit written, here 0.1 (`1.00..3.00`: 0.01). At least one end is a written decimal;
  the other can be an expression (`0.0..N*0.3`), and it is an error if it has more digits than the step.
- `#sum` and `#minimize`: weights are multiplied by a power of 10, so they are exact. A sum of integers compared with a
  decimal by `=` or `!=`, or vice versa, is an error. Weights have 64 bits, and their sum has to be below 4.6e18 once the
  point is dropped (4.6e12 with 6 digits), and each of them below 2^60, 1.15e18; otherwise there is an error, never a wrong result.
- `**`, `\`, `&`, `?`, `^`, `~` and the ranges of integers (`1..X`) are not defined for decimals: they are errors, not
  messages as other undefined operations. `X = @int(X)` in the body keeps only the integers.
- Lua: a function with a decimal among its arguments, also inside of terms, gives `2.0` for the number 2.0; otherwise it
  gives `2`, as with clingo 5 (`X.number/2`). Numbers from 2^63 are errors (they were 0).
- In theory atoms, a decimal is a string without quotes for the solver of the theory: ours knows it (see above).
- Not supported: `--convert=reify` writes the weights without the point.
- Without decimals nothing changes: the 2724 programs above give the same output.
- Errors about decimals have a position, as syntax errors; `src/lib/core/clingo_errors.ts` changes it to the line of the
  ingredient.

The build has no paths of the computer inside: from the same sources, in any folder, the files are the same.

Weights of 64 bits need addresses that are multiples of 8: `RuleBuilder` of clasp puts the bound and the literals of sums
there. WebAssembly works also without, but C++ does not allow it.

What clingo remembers of decimals is global: `run` calls `clingo_reset_decimals()` first.
