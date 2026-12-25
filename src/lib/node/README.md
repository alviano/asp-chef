# asp-chef

Run recipes of [ASP Chef](https://asp-chef.alviano.net) from the command line: no browser, and no solver to install
(clingo 6 runs in WebAssembly). It needs Node 22 or later.

```bash
npx asp-chef '<recipe link>'                  # without installing it
npm install --global asp-chef                 # or installed
asp-chef '<recipe link>' --input input.lp
echo 'a. b.' | asp-chef '<recipe link>' --input -
```

The recipe is a link copied from the app (also a short link). Quote it, as it contains characters that are special for
the shell. The output is printed as in the app, or as JSON with `--json`.

Clingo can use up to 4 GB of memory, or 16 GB with `--more-memory` (it needs Node 24 or later).

`asp-chef --help` lists the options, the environment variables (GitHub token, API keys) and the exit status.

## What does not run

Operations that only show data do nothing. Not available: Documentation, and the operations that
need a user or a page (e.g., Image Capture). `@dumbo` and `@opa` operations need their server (`--server-url`).
`Timer` gives the time once. MiniZinc runs too, in WebAssembly.

JavaScript operations run only with `--allow-javascript`: their code is not confined as in the browser, and can access your
files and the network. Allow it only for recipes you trust.
The programs of a recipe (clingo with Lua, SWI Prolog) cannot run commands or read your files.

The GitHub token and the API keys that you give in the environment are used by the recipe without asking: with a recipe you
don't trust, don't give them.

The Python package `asp-chef-cli` is another tool: it opens recipes in a browser, and has the server for `@dumbo`
operations.
