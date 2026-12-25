# clingo 6 in ASP Chef

`build.sh` builds clingo 6 for the web with Lua 5.4, and writes `src/lib/clingo6/` (which is in the repository):

- `clingo.js`, `clingo.wasm`: up to 4 GB of memory;
- `clingo64.js`, `clingo64.wasm`: 64-bit addresses, up to 16 GB, the limit of browsers. About 5-20% slower.

It needs Emscripten (7.0.5 was used), cmake and re2c, and takes a few minutes. To update clingo, change `CLINGO_COMMIT`.

clingo 6 has no Lua: `lua_script.cc` adds it through `clingo_script_register`, with the part of the `clingo` module of
clingo 5 used by `@name(...)`. The function `main(prg)` is not supported.

## The patch for 64 bits

`clasp-64.patch`: `SboEdgeVec` of clasp marks its pointers with the bits 2 and 3, so blocks of memory must start at multiples
of 16. `malloc` of Emscripten guarantees 8: bit 3 was lost, and clasp crashed, e.g., on
`a :- not b. b :- not a. c :- a. c :- b.` The patch asks for the alignment. 32-bit clasp does not have the problem.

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
- Integer divisions round down: `-7/2` is -4, it was -3 (as in C++ and Java).
- Errors have other texts; those of Lua name the function and the line, and do not crash clingo.
