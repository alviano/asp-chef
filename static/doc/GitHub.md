The **GitHub** operation reads a public file of GitHub, and adds its content to each model.

The content is Base64-encoded in an atom of **Predicate** (default `__base64__`), ready for **Search Models** (as rules), **Markdown**, **JSON Path Plus** and similar operations.

**URL** has the form `https://github.com/user/repo/blob/version/filepath`. With `*`, the URLs are taken from the atoms of **Predicate**, and each one is replaced by the content of its file.

If GitHub refuses the request, and there is a **GitHub API Token** in the **Options** of ASP Chef, you are asked whether the recipe can use it. Accept only if you trust the recipe: it can send the files elsewhere.

[Open an example](/example/GitHub)

§§§§

#### Example

With the URL of a file with rules, such as `https://github.com/potassco/clingo/blob/master/examples/gringo/queens/queens1.lp`, a **Search Models** after **GitHub** needs no rules: it decodes the atoms `__base64__` and runs what they contain.

#### Options

- **URL** (default empty): the address of the file, or `*`. If it is empty, the input does not change.
- **Predicate** (default `__base64__`): wraps the content of the file.

The version in the URL is a branch, a tag or a commit: with a commit, or a tag, the file does not change when the repository does. `HEAD` is the default branch.

#### URLs from the model

With `*`, all the atoms of **Predicate** must contain a URL of GitHub, or of jsDelivr for a file of GitHub, Base64-encoded. **List GitHub** gives such atoms for the files in a folder. For one address, use **Encode**, and **Expand Mustache Queries** if a part of it comes from the model.

For example, the atom
```asp
__base64__("aHR0cHM6Ly9naXRodWIuY29tL2V4YW1wbGUvcmVwby9ibG9iL21haW4vZGF0YS5qc29u").
```
contains `https://github.com/example/repo/blob/main/data.json`, and is replaced by an atom with the content of `data.json`.

#### Limits and cache

Without a token, GitHub accepts 60 requests per hour from a network. After that, public files are taken from other addresses (jsDelivr is one of them), which may be some minutes or hours behind.

Files are remembered for 5 minutes, so that a change of the input does not download them again. If you have just changed a file, reload the recipe (key `R`), or add **Set HTTP Cache Policy** with value `reload` before this ingredient.

#### Errors

- `invalid URL, must point to https://github.com`: also addresses of `raw.githubusercontent.com` are refused.
- `Not Found`: the file does not exist, or its repository is private.

For files of packages, use **npm**; for notes, **HackMD**.
